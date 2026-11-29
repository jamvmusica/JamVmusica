import { sanitizeConfig, configToSource } from '../core/config-schema.js';
import { saveConfig, clearConfig } from '../core/storage.js';
import { el } from './dom.js';
import { toast } from './toast.js';

const TAP_WINDOW_MS = 900;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 30000;

const FIELDS = Object.freeze([
  ['adm-title', 'featuredEvent.title'], ['adm-tag', 'featuredEvent.tag'], ['adm-celebrant', 'featuredEvent.celebrant'],
  ['adm-date', 'featuredEvent.isoDate'], ['adm-time', 'featuredEvent.time'], ['adm-duration', 'featuredEvent.durationHours'],
  ['adm-venue', 'featuredEvent.venue'], ['adm-price', 'featuredEvent.price'], ['adm-desc', 'featuredEvent.description'],
  ['adm-back', 'featuredEvent.backSummary'], ['adm-next-title', 'nextJam.title'], ['adm-next-sub', 'nextJam.subtitle'],
  ['adm-next-badge', 'nextJam.badge'], ['adm-next-soon', 'nextJam.comingSoon'], ['adm-webhook', 'googleSheetsWebhookUrl'],
  ['adm-pin', 'adminPin'], ['adm-film-src', 'film.src'], ['adm-film-pattern', 'film.framesPattern'], ['adm-film-count', 'film.frameCount']
]);

const getPath = (obj, path) => path.split('.').reduce((acc, key) => acc?.[key], obj);
const setPath = (obj, path, value) => {
  const [head, ...rest] = path.split('.');
  return { ...obj, [head]: rest.length ? setPath(obj?.[head] ?? {}, rest.join('.'), value) : value };
};

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = el('textarea', { style: { position: 'fixed', opacity: '0' } });
    area.value = text;
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

/**
 * Hidden admin: triple-tap the logo → PIN → drawer that edits the config.
 * NOTE: this is a convenience lock for friends, not security — the site is static and public.
 * @param {{ logo: HTMLElement, getConfig: () => any, defaults: any, onChange: (config: any) => void, onSingleTap: () => void, lockScroll: (locked: boolean) => void }} deps
 */
export function initAdmin({ logo, getConfig, defaults, onChange, onSingleTap, lockScroll }) {
  const pinDialog = document.getElementById('pinDialog');
  const pinForm = document.getElementById('pinForm');
  const pinInput = document.getElementById('pinInput');
  const pinError = document.getElementById('pinError');
  const drawer = document.getElementById('adminDrawer');
  const jamsBox = document.getElementById('adm-jams');
  let taps = 0;
  let tapTimer = 0;
  let attempts = 0;
  let lockedUntil = 0;
  let draftJams = [];

  [pinDialog, drawer].forEach((d) => {
    // 'close' fires async — only unlock when no admin dialog is still open (PIN → drawer hand-off).
    d.addEventListener('close', () => { if (!document.querySelector('dialog[open]')) lockScroll(false); });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  });

  logo.addEventListener('click', () => {
    taps += 1;
    clearTimeout(tapTimer);
    logo.style.setProperty('--taps', String(taps));
    if (taps >= 3) {
      taps = 0;
      logo.style.setProperty('--taps', '0');
      pinError.textContent = '';
      pinInput.value = '';
      lockScroll(true);
      pinDialog.showModal();
      return;
    }
    tapTimer = window.setTimeout(() => {
      if (taps === 1) onSingleTap();
      taps = 0;
      logo.style.setProperty('--taps', '0');
    }, TAP_WINDOW_MS);
  });

  pinForm.addEventListener('submit', (e) => {
    const action = e.submitter?.value;
    if (action === 'cancel') return;
    e.preventDefault();
    if (Date.now() < lockedUntil) { pinError.textContent = 'יותר מדי ניסיונות. נסו שוב בעוד חצי דקה.'; return; }
    if (pinInput.value.trim() !== String(getConfig().adminPin)) {
      attempts += 1;
      if (attempts >= MAX_ATTEMPTS) { attempts = 0; lockedUntil = Date.now() + LOCKOUT_MS; }
      pinError.textContent = 'קוד שגוי';
      pinInput.select();
      return;
    }
    attempts = 0;
    pinDialog.close();
    openDrawer();
  });

  const renderJamRows = () => {
    if (!draftJams.length) {
      jamsBox.replaceChildren(el('p', { class: 'muted small', text: 'אין עדיין ג׳אמים נוספים.' }));
      return;
    }
    jamsBox.replaceChildren(...draftJams.map((jam, i) => el('div', { class: 'adm-jam' }, [
      el('input', { type: 'text', value: jam.title, 'aria-label': 'שם הג׳אם', 'data-i': i, 'data-f': 'title', maxlength: 80 }),
      el('input', { type: 'date', value: jam.isoDate, 'aria-label': 'תאריך', 'data-i': i, 'data-f': 'isoDate', dir: 'ltr' }),
      el('input', { type: 'text', value: jam.venue, 'aria-label': 'מיקום', 'data-i': i, 'data-f': 'venue', maxlength: 120 }),
      el('input', { type: 'url', value: jam.videos || '', placeholder: 'קישור לסרטונים', 'aria-label': 'קישור לסרטונים', 'data-i': i, 'data-f': 'videos', dir: 'ltr', maxlength: 300 }),
      el('button', { type: 'button', class: 'btn btn--ghost btn--sm', 'data-remove': i, 'aria-label': 'מחיקה' }, ['✕'])
    ])));
  };

  jamsBox.addEventListener('input', (e) => {
    const input = e.target;
    const i = Number(input.getAttribute('data-i'));
    const field = input.getAttribute('data-f');
    if (!field) return;
    draftJams = draftJams.map((jam, j) => (j === i ? { ...jam, [field]: input.value } : jam));
  });
  jamsBox.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-remove]') : null;
    if (!btn) return;
    const i = Number(btn.getAttribute('data-remove'));
    draftJams = draftJams.filter((_, j) => j !== i);
    renderJamRows();
  });
  document.getElementById('adm-add-jam').addEventListener('click', () => {
    draftJams = [...draftJams, { title: 'ג׳אם חברים 🎸', isoDate: '', venue: getConfig().featuredEvent.venue }];
    renderJamRows();
  });

  function openDrawer() {
    const cfg = getConfig();
    FIELDS.forEach(([id, path]) => {
      const input = document.getElementById(id);
      const value = getPath(cfg, path);
      if (input.type === 'checkbox') input.checked = Boolean(value);
      else input.value = value ?? '';
    });
    draftJams = cfg.extraJams.map((jam) => ({ ...jam }));
    renderJamRows();
    lockScroll(true);
    drawer.showModal();
  }

  const collect = () => {
    const raw = FIELDS.reduce((acc, [id, path]) => {
      const input = document.getElementById(id);
      return setPath(acc, path, input.type === 'checkbox' ? input.checked : input.value);
    }, getConfig());
    return sanitizeConfig({ ...raw, extraJams: draftJams }, defaults);
  };

  document.getElementById('adm-save').addEventListener('click', () => {
    const next = collect();
    if (!saveConfig(next)) toast('השמירה בדפדפן נכשלה (מצב פרטי?) — השינויים יחולו רק עד רענון');
    onChange(next);
    drawer.close();
    toast('נשמר והוחל לתצוגה בדפדפן הזה 💾 — כדי לפרסם לכולם, העתיקו את ההגדרות ל-GitHub');
  });
  document.getElementById('adm-copy').addEventListener('click', async () => {
    const ok = await copyText(configToSource(collect()));
    toast(ok ? 'ההגדרות הועתקו! הדביקו במקום כל התוכן של js/config.js ב-GitHub 📋' : 'ההעתקה נכשלה — נסו שוב');
  });
  document.getElementById('adm-reset').addEventListener('click', () => {
    clearConfig();
    onChange(sanitizeConfig(defaults, defaults));
    drawer.close();
    toast('התצוגה המקומית אופסה להגדרות מה-GitHub');
  });
  document.getElementById('adm-close').addEventListener('click', () => drawer.close());
}

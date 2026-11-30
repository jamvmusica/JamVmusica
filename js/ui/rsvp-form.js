import { ROLES, toggleRole, roleLabels } from '../core/roles.js';
import { rsvpSerial, buildShareText } from '../core/rsvp.js';
import { validateRegistration, DUPLICATE_TEXT, phoneKey } from '../core/dedupe.js';
import { formatDisplayDate } from '../core/dates.js';
import { strum, crowdCheer, blip } from '../audio/instruments.js';
import { burst } from '../fx/confetti.js';
import { el } from './dom.js';
import { toast } from './toast.js';
import { updatePass, issuePass, downloadPassPng } from './pass.js';
import { downloadIcs, eventIsPast } from './event-panel.js';

const TIMEOUT_MS = 10000;
const FIELDS = ['name', 'phone', 'role', 'note', 'youtube'];

function withTimeout(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

/**
 * Ask the sheet whether this name / phone is already signed up for the event.
 * Older sheet scripts don't answer this — then we only know what the page already lists.
 * @returns {Promise<'name' | 'phone' | ''>}
 */
async function remoteDuplicate(url, eventKey, { name, phone }) {
  if (!url) return '';
  const t = withTimeout(6000);
  try {
    const q = new URLSearchParams({ check: '1', event: eventKey, name, phone: phoneKey(phone) });
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}${q}`, { signal: t.signal });
    const data = await res.json();
    if (data?.nameTaken === true) return 'name';
    if (data?.phoneTaken === true) return 'phone';
    return '';
  } catch (error) {
    console.warn('[rsvp] duplicate check unavailable', error);
    return '';
  } finally {
    t.done();
  }
}

/**
 * Send to the Apps Script web app as a "simple" text/plain POST (no preflight). Apps Script answers
 * through a redirect that allows reading the reply; if a browser refuses, fall back to a blind send.
 * @returns {Promise<{ outcome: 'sent' | 'local' | 'failed', duplicate?: 'name' | 'phone' }>}
 */
async function postRsvp(url, payload) {
  if (!url) return { outcome: 'local' };
  const body = JSON.stringify(payload);
  const headers = { 'Content-Type': 'text/plain;charset=utf-8' };
  const t = withTimeout(TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'POST', headers, body, signal: t.signal });
    const data = await res.json().catch(() => null);
    if (data?.ok === false && data.error === 'duplicate') return { outcome: 'failed', duplicate: data.field === 'phone' ? 'phone' : 'name' };
    if (data?.ok === false) return { outcome: 'failed' };
    return { outcome: 'sent' };
  } catch (error) {
    if (error?.name === 'AbortError') return { outcome: 'failed' };
    try { // the reply couldn't be read (CORS) — send blind; the sheet still refuses duplicates
      await fetch(url, { method: 'POST', mode: 'no-cors', headers, body });
      return { outcome: 'sent' };
    } catch (fallbackError) {
      console.warn('[rsvp] webhook failed', fallbackError);
      return { outcome: 'failed' };
    }
  } finally {
    t.done();
  }
}

/**
 * @param {{ getConfig: () => any, getRows: () => unknown[], onSubmitted: (value: any) => void }} deps
 */
export function initRsvpForm({ getConfig, getRows, onSubmitted }) {
  const form = document.getElementById('rsvpForm');
  const inputs = {
    name: document.getElementById('rsvpName'),
    phone: document.getElementById('rsvpPhone'),
    note: document.getElementById('rsvpNote'),
    youtube: document.getElementById('rsvpYoutube'),
  };
  const chips = document.getElementById('roleChips');
  const status = document.getElementById('rsvpStatus');
  const submitBtn = document.getElementById('rsvpSubmit');
  const passCard = document.getElementById('passCard');
  const done = document.getElementById('rsvpDone');
  let roles = [];
  let busy = false;
  let registered = null;

  const passData = () => {
    const event = getConfig().featuredEvent;
    const name = (registered?.name ?? inputs.name.value).trim();
    return {
      name,
      roleLabel: roleLabels(registered?.roles ?? roles, ' + '),
      guests: 1,
      total: 0,
      eventTitle: event.title,
      dateLabel: formatDisplayDate(event.isoDate),
      venue: event.venue,
      serial: rsvpSerial(name || 'guest', event.isoDate),
    };
  };

  const setError = (field, msg) => {
    const node = document.getElementById(`err-${field}`);
    if (node) node.textContent = msg;
    inputs[field]?.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };

  const sync = () => {
    chips.querySelectorAll('.chip').forEach((chip) => chip.setAttribute('aria-pressed', String(roles.includes(chip.dataset.role))));
    updatePass(passData());
  };

  chips.replaceChildren(...ROLES.map((role) => el('button', {
    type: 'button', class: 'chip', 'aria-pressed': 'false', 'data-role': role.id,
  }, [role.label])));
  chips.addEventListener('click', (e) => {
    const chip = e.target instanceof Element ? e.target.closest('.chip') : null;
    if (!chip) return;
    roles = toggleRole(roles, chip.dataset.role);
    setError('role', '');
    blip(roles.includes(chip.dataset.role) ? 740 : 520);
    sync();
  });
  Object.entries(inputs).forEach(([field, input]) => input?.addEventListener('input', () => {
    setError(field, '');
    if (field === 'name') sync();
  }));
  // The phone keyboard's ⏎ says "next": go to the next thing to fill in instead of sending a
  // half-empty form (the instrument chips come after the phone; the last field sends).
  const NEXT = { name: () => inputs.phone, phone: () => chips.querySelector('.chip'), note: () => inputs.youtube };
  Object.entries(NEXT).forEach(([field, next]) => inputs[field]?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    const target = next();
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  }));

  const showErrors = (errors) => {
    FIELDS.forEach((f) => setError(f, errors[f] ?? ''));
    const first = FIELDS.find((f) => errors[f]);
    const target = first === 'role' ? chips.querySelector('.chip') : inputs[first];
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  /** The long form becomes a short confirmation: show it right where the visitor's eyes were (the
   * button they pressed), instead of letting everything below slide up under their finger. */
  const keepInView = (buttonTop) => {
    const navH = document.getElementById('nav')?.offsetHeight ?? 64;
    const box = done.getBoundingClientRect();
    const visible = window.visualViewport?.height ?? window.innerHeight; // the part the keyboard doesn't cover
    const target = Math.max(navH + 12, Math.min(buttonTop - box.height * 0.5, visible - box.height - 16));
    if (Math.abs(box.top - target) > 1) window.scrollBy(0, box.top - target);
  };

  const finish = (value) => {
    const buttonTop = submitBtn.getBoundingClientRect().top;
    registered = value;
    form.hidden = true;
    done.hidden = false;
    document.getElementById('rsvpDoneTitle').textContent = `נתראה, ${value.name.split(' ')[0]}.`;
    const plays = roleLabels(value.roles, ' + ');
    const parts = ['נרשמת ל', el('b', { text: getConfig().featuredEvent.title })];
    if (plays) parts.push(` · ${plays}`);
    if (value.note) parts.push('. השיר ', el('b', { text: value.note }), ' נכנס לסט של הערב.');
    else parts.push('.');
    document.getElementById('rsvpDoneText').replaceChildren(...parts);
    keepInView(buttonTop);
    done.focus({ preventScroll: true });
    updatePass(passData());
    document.getElementById('passActions')?.classList.add('is-ready');
    issuePass(passCard);
    const pass = passCard.getBoundingClientRect();
    const r = pass.bottom > 0 && pass.top < window.innerHeight ? pass : done.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, { count: 140, power: 12 });
    strum();
    setTimeout(crowdCheer, 350);
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy || registered) return;
    const cfg = getConfig();
    const event = cfg.featuredEvent;
    if (eventIsPast(event)) { toast('הערב הזה כבר היה — נתראה בג׳אם הבא!'); return; }
    const input = { name: inputs.name.value, roles, phone: inputs.phone.value, note: inputs.note.value, youtube: inputs.youtube?.value };
    const result = validateRegistration(input, getRows());
    if (!result.ok) {
      showErrors(result.errors);
      const duplicate = result.errors.name === DUPLICATE_TEXT.name || result.errors.phone === DUPLICATE_TEXT.phone;
      status.textContent = duplicate ? 'כבר יש הרשמה כזאת לערב.' : 'חסרים או לא תקינים כמה פרטים — סימנו מה לתקן.';
      return;
    }

    busy = true;
    submitBtn.disabled = true;
    status.textContent = 'בודקים ושולחים…';
    try {
      const taken = await remoteDuplicate(cfg.googleSheetsWebhookUrl, event.isoDate, result.value);
      if (taken) {
        showErrors({ [taken]: DUPLICATE_TEXT[taken] });
        status.textContent = 'כבר יש הרשמה כזאת לערב.';
        return;
      }
      const sent = await postRsvp(cfg.googleSheetsWebhookUrl, {
        brand: 'JAMUSICA',
        eventKey: event.isoDate,
        event: `${event.title} (${formatDisplayDate(event.isoDate)})`,
        ...result.value,
        phone: phoneKey(result.value.phone),
        song: result.value.note,
        amount: 0,
      });
      if (sent.duplicate) {
        showErrors({ [sent.duplicate]: DUPLICATE_TEXT[sent.duplicate] });
        status.textContent = 'כבר יש הרשמה כזאת לערב.';
        return;
      }
      if (sent.outcome === 'failed') {
        status.textContent = 'השליחה נכשלה. בדקו חיבור לאינטרנט ונסו שוב.';
        toast('השליחה נכשלה — נסו שוב בעוד רגע');
        return;
      }
      status.textContent = '';
      onSubmitted(result.value);
      finish(result.value);
      toast(sent.outcome === 'sent' ? 'האישור התקבל 🎉 נתראה על הבמה!' : 'נשמר — שלחו גם למארגנים בוואטסאפ');
    } catch (error) {
      console.error('[rsvp] submit failed', error);
      status.textContent = 'משהו השתבש — נסו שוב.';
    } finally {
      busy = false;
      submitBtn.disabled = Boolean(registered);
    }
  });

  document.getElementById('passPng')?.addEventListener('click', () => downloadPassPng(passData()));
  document.getElementById('passIcs')?.addEventListener('click', () => downloadIcs(getConfig().featuredEvent));
  document.getElementById('passShare')?.addEventListener('click', () => {
    const event = getConfig().featuredEvent;
    const who = registered ?? { name: inputs.name.value.trim() || 'חבר/ה', roles };
    const text = buildShareText({
      rsvp: { name: who.name, guests: 1 },
      event,
      dateLabel: formatDisplayDate(event.isoDate),
      roleLabel: roleLabels(who.roles, ' + ') || 'באים לחגוג',
      price: 0,
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  });

  return { refresh: sync };
}

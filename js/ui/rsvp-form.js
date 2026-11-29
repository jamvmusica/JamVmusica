import { ROLES, findRole } from '../core/roles.js';
import { validateRsvp, rsvpSerial, totalPrice, clampGuests, buildShareText } from '../core/rsvp.js';
import { formatDisplayDate } from '../core/dates.js';
import { loadOwnRsvp, saveOwnRsvp } from '../core/storage.js';
import { strum, crowdCheer, blip } from '../audio/instruments.js';
import { burst } from '../fx/confetti.js';
import { el } from './dom.js';
import { toast } from './toast.js';
import { updatePass, issuePass, downloadPassPng } from './pass.js';
import { downloadIcs, eventIsPast } from './event-panel.js';
import { PICK_ROLE_EVENT } from './instruments.js';

const SUBMIT_COOLDOWN_MS = 4000;
const SEND_TIMEOUT_MS = 10000;

/**
 * Send to the Apps Script web app. Uses text/plain + no-cors (a "simple request", no preflight);
 * the response is opaque, so success means "the request left the browser".
 */
async function postRsvp(url, payload) {
  if (!url) return 'local';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    return 'sent';
  } catch (error) {
    console.warn('[rsvp] webhook failed', error);
    return 'failed';
  } finally {
    clearTimeout(timer);
  }
}

const STATUS_TEXT = Object.freeze({
  sent: (name) => `יש! ${name}, האישור נשלח למארגנים והכרטיס שלך מוכן.`,
  local: (name) => `${name}, הכרטיס שלך מוכן! האישור נשמר במכשיר — שלחו אותו גם בוואטסאפ למארגנים.`,
  failed: () => 'השליחה למארגנים נכשלה. בדקו חיבור לאינטרנט ונסו שוב.'
});

/**
 * @param {{ getConfig: () => any, onSubmitted: () => void, scrollTo: (el: HTMLElement) => void }} deps
 */
export function initRsvpForm({ getConfig, onSubmitted, scrollTo }) {
  const form = document.getElementById('rsvpForm');
  const nameInput = document.getElementById('rsvpName');
  const phoneInput = document.getElementById('rsvpPhone');
  const noteInput = document.getElementById('rsvpNote');
  const guestsOut = document.getElementById('rsvpGuests');
  const chips = document.getElementById('roleChips');
  const status = document.getElementById('rsvpStatus');
  const submitBtn = document.getElementById('rsvpSubmit');
  const passCard = document.getElementById('passCard');
  let state = { role: '', guests: 1 };
  let busy = false;

  const passData = () => {
    const cfg = getConfig();
    const event = cfg.featuredEvent;
    const name = nameInput.value.trim();
    return {
      name,
      roleLabel: findRole(state.role)?.label ?? '',
      guests: state.guests,
      total: totalPrice(state.guests, event.price),
      eventTitle: event.title,
      dateLabel: formatDisplayDate(event.isoDate),
      venue: event.venue,
      serial: rsvpSerial(name || 'guest', event.isoDate)
    };
  };

  const sync = () => {
    const cfg = getConfig();
    guestsOut.textContent = String(state.guests);
    document.getElementById('rsvpTotal').textContent = `₪${totalPrice(state.guests, cfg.featuredEvent.price)}`;
    chips.querySelectorAll('[role="radio"]').forEach((chip) => {
      const on = chip.getAttribute('data-role') === state.role;
      chip.setAttribute('aria-checked', String(on));
      chip.tabIndex = on || (!state.role && chip === chips.firstElementChild) ? 0 : -1;
    });
    updatePass(passData());
  };

  const setRole = (role) => { state = { ...state, role }; setError('role', ''); sync(); };

  const setError = (field, msg) => {
    const node = document.getElementById(`err-${field}`);
    if (node) node.textContent = msg;
    const input = { name: nameInput, phone: phoneInput }[field];
    input?.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };

  chips.replaceChildren(...ROLES.map((role) => el('button', {
    type: 'button', class: 'chip', role: 'radio', 'aria-checked': 'false', 'data-role': role.id
  }, [role.label])));
  chips.addEventListener('click', (e) => {
    const chip = e.target instanceof Element ? e.target.closest('[data-role]') : null;
    if (chip) { setRole(chip.getAttribute('data-role')); blip(660); }
  });
  chips.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const ids = ROLES.map((r) => r.id);
    const forward = e.key === 'ArrowLeft' || e.key === 'ArrowDown';
    const idx = Math.max(0, ids.indexOf(state.role));
    const next = ids[(idx + (forward ? 1 : -1) + ids.length) % ids.length];
    setRole(next);
    chips.querySelector(`[data-role="${next}"]`)?.focus();
  });

  form.querySelectorAll('[data-step]').forEach((btn) => btn.addEventListener('click', () => {
    state = { ...state, guests: clampGuests(state.guests + Number(btn.getAttribute('data-step'))) };
    sync();
  }));
  nameInput.addEventListener('input', () => { setError('name', ''); sync(); });
  phoneInput.addEventListener('input', () => setError('phone', ''));

  document.addEventListener(PICK_ROLE_EVENT, (e) => {
    setRole(e.detail.role);
    toast(`נבחר: ${findRole(e.detail.role)?.label ?? ''} — עוד רגע את/ה על הבמה`);
    if (e.detail.scroll) scrollTo(document.getElementById('rsvp'));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const cfg = getConfig();
    if (eventIsPast(cfg.featuredEvent)) { toast('האירוע כבר חלף — נתראה בג׳אם הבא!'); return; }
    const result = validateRsvp({ name: nameInput.value, role: state.role, guests: state.guests, phone: phoneInput.value, note: noteInput.value });
    ['name', 'role', 'phone'].forEach((f) => setError(f, result.errors[f] ?? ''));
    if (!result.ok) {
      (result.errors.name ? nameInput : result.errors.phone ? phoneInput : chips.querySelector('[role="radio"]'))?.focus();
      status.textContent = 'חסרים כמה פרטים — סימנו לך מה לתקן.';
      return;
    }

    busy = true;
    submitBtn.disabled = true;
    status.textContent = 'שולחים…';
    const event = cfg.featuredEvent;
    let cooldown = 0;
    try {
      const outcome = await postRsvp(cfg.googleSheetsWebhookUrl, {
        brand: 'JAMUSICA',
        eventKey: event.isoDate,
        event: `${event.title} (${formatDisplayDate(event.isoDate)})`,
        ...result.value,
        amount: totalPrice(result.value.guests, event.price)
      });
      status.textContent = STATUS_TEXT[outcome](result.value.name);
      if (outcome === 'failed') {
        toast('השליחה נכשלה — נסו שוב בעוד רגע');
        return;
      }
      saveOwnRsvp(event.isoDate, { ...result.value, savedAt: new Date().toISOString() });
      document.getElementById('passActions')?.classList.add('is-ready');
      onSubmitted(result.value);
      cooldown = SUBMIT_COOLDOWN_MS;
      issuePass(passCard);
      const r = passCard.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, { count: 140, power: 12 });
      strum();
      setTimeout(crowdCheer, 350);
      toast(outcome === 'sent' ? 'האישור התקבל 🎉 נתראה על הבמה!' : 'הכרטיס מוכן 🎟️ אל תשכחו לשלוח למארגנים');
    } catch (error) {
      console.error('[rsvp] submit failed', error);
      status.textContent = 'משהו השתבש — נסו שוב.';
    } finally {
      setTimeout(() => { busy = false; submitBtn.disabled = false; }, cooldown);
    }
  });

  document.getElementById('passPng')?.addEventListener('click', () => downloadPassPng(passData()));
  document.getElementById('passIcs')?.addEventListener('click', () => downloadIcs(getConfig().featuredEvent));
  document.getElementById('passShare')?.addEventListener('click', () => {
    const cfg = getConfig();
    const result = validateRsvp({ name: nameInput.value || 'חבר/ה', role: state.role || 'party', guests: state.guests });
    const text = buildShareText({
      rsvp: result.value,
      event: cfg.featuredEvent,
      dateLabel: formatDisplayDate(cfg.featuredEvent.isoDate),
      roleLabel: findRole(result.value.role)?.label ?? '',
      price: cfg.featuredEvent.price
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  });

  const own = loadOwnRsvp(getConfig().featuredEvent.isoDate);
  if (own?.name) {
    nameInput.value = own.name;
    phoneInput.value = own.phone ?? '';
    noteInput.value = own.note ?? '';
    state = { role: findRole(own.role) ? own.role : '', guests: clampGuests(own.guests) };
    status.textContent = 'כבר אישרת הגעה מהמכשיר הזה ✓ אפשר לעדכן ולשלוח שוב.';
    document.getElementById('passActions')?.classList.add('is-ready');
  }

  return { refresh: sync };
}

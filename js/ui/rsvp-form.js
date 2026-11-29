import { ROLES, rolesOf, toggleRole, roleLabels } from '../core/roles.js';
import { validateRsvp, rsvpSerial, totalPrice, clampGuests, buildShareText } from '../core/rsvp.js';
import { formatDisplayDate } from '../core/dates.js';
import { loadOwnRsvp, saveOwnRsvp } from '../core/storage.js';
import { strum, crowdCheer, blip } from '../audio/instruments.js';
import { burst } from '../fx/confetti.js';
import { el } from './dom.js';
import { toast } from './toast.js';
import { updatePass, issuePass, downloadPassPng } from './pass.js';
import { downloadIcs, eventIsPast } from './event-panel.js';
import { TOGGLE_ROLE_EVENT, ROLES_CHANGED_EVENT } from './role-events.js';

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
 * @param {{ getConfig: () => any, onSubmitted: (value: import('../core/rsvp.js').RsvpValue) => void }} deps
 */
export function initRsvpForm({ getConfig, onSubmitted }) {
  const form = document.getElementById('rsvpForm');
  const nameInput = document.getElementById('rsvpName');
  const phoneInput = document.getElementById('rsvpPhone');
  const noteInput = document.getElementById('rsvpNote');
  const guestsOut = document.getElementById('rsvpGuests');
  const chips = document.getElementById('roleChips');
  const status = document.getElementById('rsvpStatus');
  const submitBtn = document.getElementById('rsvpSubmit');
  const passCard = document.getElementById('passCard');
  /** One person can be on several instruments: `roles` is a list. */
  let state = { roles: [], guests: 1 };
  let announced = null;
  let busy = false;

  const passData = () => {
    const cfg = getConfig();
    const event = cfg.featuredEvent;
    const name = nameInput.value.trim();
    return {
      name,
      roleLabel: roleLabels(state.roles),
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
    chips.querySelectorAll('[data-role]').forEach((chip) => {
      chip.setAttribute('aria-pressed', String(state.roles.includes(chip.getAttribute('data-role'))));
    });
    updatePass(passData());
    // the stage mirrors this selection
    const key = state.roles.join();
    if (key !== announced) {
      announced = key;
      document.dispatchEvent(new CustomEvent(ROLES_CHANGED_EVENT, { detail: { roles: [...state.roles] } }));
    }
  };

  const setError = (field, msg) => {
    const node = document.getElementById(`err-${field}`);
    if (node) node.textContent = msg;
    const input = { name: nameInput, phone: phoneInput }[field];
    input?.setAttribute('aria-invalid', msg ? 'true' : 'false');
  };

  const toggle = (id) => {
    state = { ...state, roles: toggleRole(state.roles, id) };
    setError('role', '');
    sync();
  };

  const playable = ROLES.filter((role) => role.instrument);
  chips.replaceChildren(...playable.map((role) => el('button', {
    type: 'button', class: 'chip', 'aria-pressed': 'false', 'data-role': role.id
  }, [role.label])));
  chips.addEventListener('click', (e) => {
    const chip = e.target instanceof Element ? e.target.closest('[data-role]') : null;
    if (!chip) return;
    toggle(chip.getAttribute('data-role'));
    blip(660);
  });

  form.querySelectorAll('[data-step]').forEach((btn) => btn.addEventListener('click', () => {
    state = { ...state, guests: clampGuests(state.guests + Number(btn.getAttribute('data-step'))) };
    sync();
  }));
  nameInput.addEventListener('input', () => { setError('name', ''); sync(); });
  phoneInput.addEventListener('input', () => setError('phone', ''));

  // a tap on a stage position toggles the same selection
  document.addEventListener(TOGGLE_ROLE_EVENT, (e) => toggle(e.detail?.role));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const cfg = getConfig();
    if (eventIsPast(cfg.featuredEvent)) { toast('האירוע כבר חלף — נתראה בג׳אם הבא!'); return; }
    const result = validateRsvp({ name: nameInput.value, roles: state.roles, guests: state.guests, phone: phoneInput.value, note: noteInput.value });
    ['name', 'role', 'phone'].forEach((f) => setError(f, result.errors[f] ?? ''));
    if (!result.ok) {
      (result.errors.name ? nameInput : result.errors.phone ? phoneInput : chips.querySelector('[data-role]'))?.focus();
      status.textContent = 'חסרים כמה פרטים — סימנו לך מה לתקן.';
      return;
    }

    busy = true;
    submitBtn.disabled = true;
    status.textContent = 'שולחים…';
    const event = cfg.featuredEvent;
    let cooldown = 0;
    try {
      // `roles` carries every instrument; `role` (the first one) keeps older sheets working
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
      toast(outcome === 'sent' ? 'האישור התקבל. השם שלך כבר על הבמה!' : 'הכרטיס מוכן, והשם שלך על הבמה. אל תשכחו לשלוח למארגנים.');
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
    const result = validateRsvp({ name: nameInput.value || 'חבר/ה', roles: state.roles, guests: state.guests });
    if (!result.ok) { toast('קודם בוחרים במה לנגן או לשיר'); return; }
    const text = buildShareText({
      rsvp: result.value,
      event: cfg.featuredEvent,
      dateLabel: formatDisplayDate(cfg.featuredEvent.isoDate),
      roleLabel: roleLabels(result.value.roles),
      price: cfg.featuredEvent.price
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  });

  const own = loadOwnRsvp(getConfig().featuredEvent.isoDate);
  if (own?.name) {
    nameInput.value = own.name;
    phoneInput.value = own.phone ?? '';
    noteInput.value = own.note ?? '';
    state = { roles: rolesOf(own).filter((id) => playable.some((role) => role.id === id)), guests: clampGuests(own.guests) };
    status.textContent = 'כבר אישרת הגעה מהמכשיר הזה. אפשר לעדכן ולשלוח שוב.';
    document.getElementById('passActions')?.classList.add('is-ready');
  }

  return { refresh: sync };
}

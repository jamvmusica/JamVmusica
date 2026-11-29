import { rolesOf } from './roles.js';

export const RSVP_LIMITS = Object.freeze({ nameMin: 2, nameMax: 40, guestsMin: 1, guestsMax: 4, noteMax: 120, youtubeMax: 200 });

/**
 * Trim, collapse whitespace, strip control characters and clip to max length.
 * @param {unknown} value
 * @param {number} max
 * @returns {string}
 */
export function sanitizeText(value, max) {
  return String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F‎‏‪-‮]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * Keep digits and a single leading "+".
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizePhone(raw) {
  const str = String(raw ?? '').trim();
  const digits = str.replace(/\D/g, '');
  if (!digits) return '';
  return str.startsWith('+') ? `+${digits}` : digits;
}

/**
 * Empty is allowed (phone is optional).
 * @param {string} phone normalized phone
 * @returns {boolean}
 */
export function isValidPhone(phone) {
  return phone === '' || /^\+?\d{9,13}$/.test(phone);
}

/**
 * A YouTube watch, short, or playlist link, rewritten to a clean https URL.
 * Anything else — including an empty field — becomes ''.
 * @param {unknown} value
 * @returns {string}
 */
export function youtubeUrl(value) {
  let raw = String(value ?? '').trim().slice(0, RSVP_LIMITS.youtubeMax);
  if (!raw) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return '';
  }
  if (url.username || url.password || (url.protocol !== 'https:' && url.protocol !== 'http:')) return '';
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const bare = host.replace(/^(?:www|m|music)\./, '');
  const id = (part) => /^[\w-]{6,20}$/.test(part);
  if (bare === 'youtu.be') {
    const video = url.pathname.split('/').filter(Boolean)[0] ?? '';
    return id(video) ? `https://youtu.be/${video}` : '';
  }
  if (bare !== 'youtube.com' && bare !== 'youtube-nocookie.com') return '';
  const short = url.pathname.match(/^\/(shorts|embed|live)\/([\w-]{6,20})\/?$/);
  if (short) return `https://www.youtube.com/${short[1]}/${short[2]}`;
  if (url.pathname === '/watch' || url.pathname === '/watch/') {
    const video = url.searchParams.get('v') ?? '';
    return id(video) ? `https://www.youtube.com/watch?v=${video}` : '';
  }
  if (url.pathname === '/playlist' || url.pathname === '/playlist/') {
    const list = url.searchParams.get('list') ?? '';
    return /^[\w-]{10,80}$/.test(list) ? `https://www.youtube.com/playlist?list=${list}` : '';
  }
  return '';
}

/**
 * The video id inside a YouTube link (for a cover image), or '' for playlists / anything else.
 * @param {unknown} value
 * @returns {string}
 */
export function youtubeId(value) {
  const url = youtubeUrl(value);
  if (!url) return '';
  const short = url.match(/youtu\.be\/([\w-]{6,20})$/) || url.match(/youtube\.com\/(?:shorts|embed|live)\/([\w-]{6,20})$/) || url.match(/[?&]v=([\w-]{6,20})$/);
  return short ? short[1] : '';
}

/**
 * @param {unknown} value
 * @returns {number} integer clamped to the allowed guests range
 */
export function clampGuests(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return RSVP_LIMITS.guestsMin;
  return Math.min(RSVP_LIMITS.guestsMax, Math.max(RSVP_LIMITS.guestsMin, n));
}

/**
 * @typedef {Object} RsvpValue
 * @property {string} name
 * @property {string[]} roles  everything this person plays (or just the no-instrument role)
 * @property {string} role     first of `roles` — kept for RSVPs and sheets from before several were allowed
 * @property {number} guests
 * @property {string} phone
 * @property {string} note
 * @property {string} youtube
 */

/**
 * Validate raw form input. Takes `roles` (several) or a single legacy `role`.
 * @param {{ name?: unknown, roles?: unknown, role?: unknown, guests?: unknown, phone?: unknown, note?: unknown, youtube?: unknown }} input
 * @returns {{ ok: boolean, errors: Record<string, string>, value: RsvpValue }}
 */
export function validateRsvp(input) {
  const roles = rolesOf(input);
  const value = {
    name: sanitizeText(input?.name, RSVP_LIMITS.nameMax),
    roles,
    role: roles[0] ?? '',
    guests: clampGuests(input?.guests),
    phone: normalizePhone(input?.phone),
    note: sanitizeText(input?.note, RSVP_LIMITS.noteMax),
    youtube: youtubeUrl(input?.youtube)
  };
  const errors = {};
  if (value.name.length < RSVP_LIMITS.nameMin) errors.name = 'נא להזין שם (לפחות 2 תווים)';
  if (!value.roles.length) errors.role = 'בחרו על מה אתם עולים';
  if (!isValidPhone(value.phone)) errors.phone = 'מספר הטלפון לא נראה תקין';
  if (String(input?.youtube ?? '').trim() && !value.youtube) errors.youtube = 'הקישור צריך להיות מיוטיוב';
  if (value.youtube && !value.note) errors.note = 'כתבו גם את שם השיר';
  return { ok: Object.keys(errors).length === 0, errors, value };
}

/**
 * Deterministic short serial for a pass (djb2 hash, base36).
 * @param {string} name
 * @param {string} eventKey
 * @returns {string} e.g. "JM-4F2K9Q"
 */
export function rsvpSerial(name, eventKey) {
  const input = `${eventKey}|${name}`;
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) + hash + input.charCodeAt(i)) >>> 0;
  }
  return `JM-${hash.toString(36).toUpperCase().padStart(6, '0').slice(-6)}`;
}

/**
 * @param {number} guests
 * @param {number} price
 * @returns {number}
 */
export function totalPrice(guests, price) {
  const p = Number(price);
  return clampGuests(guests) * (Number.isFinite(p) && p > 0 ? p : 0);
}

/**
 * WhatsApp share text.
 * @param {{ rsvp: RsvpValue, event: { title: string, venue: string }, dateLabel: string, roleLabel: string, price: number }} args
 * @returns {string}
 */
export function buildShareText({ rsvp, event, dateLabel, roleLabel, price }) {
  const total = totalPrice(rsvp.guests, price);
  return [
    `אישרתי הגעה ל${event.title} 🎸`,
    `📅 ${dateLabel} · 📍 ${event.venue}`,
    `${rsvp.name} — ${roleLabel}${rsvp.guests > 1 ? ` (+${rsvp.guests - 1})` : ''}`,
    total > 0 ? `₪${total}` : '',
    'נתראה על הבמה!'
  ].filter(Boolean).join('\n');
}

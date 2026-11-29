const pad2 = (n) => String(n).padStart(2, '0');

const WEEKDAYS = Object.freeze(['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']);

/**
 * Parse a strict YYYY-MM-DD string into its parts (rejects impossible dates).
 * @param {unknown} iso
 * @returns {{ y: number, m: number, d: number } | null}
 */
export function parseIsoDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? '').trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return { y, m, d };
}

/**
 * Parse HH:MM (24h).
 * @param {unknown} time
 * @returns {{ h: number, min: number } | null}
 */
export function parseTime(time) {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(time ?? '').trim());
  return match ? { h: Number(match[1]), min: Number(match[2]) } : null;
}

/**
 * @param {unknown} iso
 * @returns {string} DD.MM.YYYY or '' when invalid
 */
export function formatDisplayDate(iso) {
  const p = parseIsoDate(iso);
  return p ? `${pad2(p.d)}.${pad2(p.m)}.${p.y}` : '';
}

/**
 * @param {unknown} iso
 * @returns {string} DD.MM or '' when invalid
 */
export function formatShortDate(iso) {
  const p = parseIsoDate(iso);
  return p ? `${pad2(p.d)}.${pad2(p.m)}` : '';
}

/**
 * @param {unknown} iso
 * @returns {string} e.g. "יום ראשון" or ''
 */
export function hebrewWeekday(iso) {
  const p = parseIsoDate(iso);
  if (!p) return '';
  return `יום ${WEEKDAYS[new Date(p.y, p.m - 1, p.d).getDay()]}`;
}

/**
 * Local start Date of an event. Missing/invalid time falls back to 20:00.
 * @param {unknown} iso
 * @param {unknown} [time]
 * @returns {Date | null}
 */
export function eventStart(iso, time) {
  const p = parseIsoDate(iso);
  if (!p) return null;
  const t = parseTime(time) ?? { h: 20, min: 0 };
  return new Date(p.y, p.m - 1, p.d, t.h, t.min, 0, 0);
}

/**
 * @param {{ isoDate?: string, time?: string, durationHours?: number }} event
 * @returns {Date | null}
 */
export function eventEnd(event) {
  const start = eventStart(event?.isoDate, event?.time);
  if (!start) return null;
  const hours = Number(event?.durationHours);
  const safeHours = Number.isFinite(hours) && hours > 0 ? hours : 5;
  return new Date(start.getTime() + safeHours * 3600 * 1000);
}

/**
 * True once the event has ended. Invalid dates are never "past".
 * @param {{ isoDate?: string, time?: string, durationHours?: number }} event
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isEventPast(event, now = new Date()) {
  const end = eventEnd(event);
  return Boolean(end) && now.getTime() > end.getTime();
}

/**
 * Remaining time split into units, clamped at zero.
 * @param {Date | null} target
 * @param {Date} [now]
 * @returns {{ total: number, days: number, hours: number, minutes: number, seconds: number }}
 */
export function countdownParts(target, now = new Date()) {
  const total = target ? Math.max(0, target.getTime() - now.getTime()) : 0;
  const secs = Math.floor(total / 1000);
  return {
    total,
    days: Math.floor(secs / 86400),
    hours: Math.floor((secs % 86400) / 3600),
    minutes: Math.floor((secs % 3600) / 60),
    seconds: secs % 60
  };
}

/**
 * Short countdown for tight spaces (the navigation): days in words, the rest as a clock.
 * @param {{ total: number, days: number, hours: number, minutes: number, seconds: number }} parts
 * @returns {{ days: string, clock: string }} both empty once the countdown is over
 */
export function countdownLabel(parts) {
  if (!parts || parts.total <= 0) return { days: '', clock: '' };
  const days = parts.days === 0 ? '' : parts.days === 1 ? 'יום אחד' : parts.days === 2 ? 'יומיים' : `${parts.days} ימים`;
  return { days, clock: `${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)}` };
}

const icsEscape = (s) => String(s ?? '')
  .replace(/\\/g, '\\\\')
  .replace(/;/g, '\\;')
  .replace(/,/g, '\\,')
  .replace(/\r?\n/g, '\\n');

const icsStamp = (date) => `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}T${pad2(date.getHours())}${pad2(date.getMinutes())}00`;

const utcStamp = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/**
 * Build an iCalendar file (floating local time, which suits a local friends jam).
 * @param {{ title: string, isoDate: string, time?: string, durationHours?: number, venue?: string, description?: string }} event
 * @param {{ url?: string, now?: Date }} [opts]
 * @returns {string} '' when the event date is invalid
 */
export function buildIcs(event, opts = {}) {
  const start = eventStart(event?.isoDate, event?.time);
  const end = eventEnd(event);
  if (!start || !end) return '';
  const now = opts.now ?? new Date();
  const uid = `${event.isoDate}-${utcStamp(now)}@jamusica`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Jamusica//Friends Jam//HE',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${icsStamp(start)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${icsEscape(event.title)}`,
    `LOCATION:${icsEscape(event.venue)}`,
    `DESCRIPTION:${icsEscape([event.description, opts.url].filter(Boolean).join('\n'))}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ];
  return `${lines.join('\r\n')}\r\n`;
}

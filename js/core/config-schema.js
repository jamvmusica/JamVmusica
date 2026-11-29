import { parseIsoDate, parseTime } from './dates.js';
import { sanitizeText } from './rsvp.js';

const MAX_EXTRA_JAMS = 12;

const str = (value, fallback, max) => {
  const clean = sanitizeText(value, max);
  return clean || fallback;
};

const optionalStr = (value, max) => sanitizeText(value, max);

const intInRange = (value, fallback, min, max) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};

/**
 * Accept only https URLs (empty string disables the integration).
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeHttpsUrl(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

/**
 * Relative asset path (no protocol, no "..") or https URL.
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeAssetPath(value) {
  const raw = String(value ?? '').trim().slice(0, 300);
  if (!raw) return '';
  if (/^https:\/\//i.test(raw)) return sanitizeHttpsUrl(raw);
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.includes('..') || raw.startsWith('//')) return '';
  return raw;
}

const validIso = (value, fallback) => (parseIsoDate(value) ? String(value).trim() : fallback);

/**
 * Produce a complete, safe config from untrusted input, falling back to defaults per field.
 * Never mutates its inputs.
 * @param {any} raw
 * @param {any} defaults
 * @returns {any}
 */
export function sanitizeConfig(raw, defaults) {
  const fe = raw?.featuredEvent ?? {};
  const dfe = defaults.featuredEvent;
  const nj = raw?.nextJam ?? {};
  const dnj = defaults.nextJam;
  const film = raw?.film ?? {};
  const dfilm = defaults.film;
  const pin = sanitizeText(raw?.adminPin, 12);

  return {
    adminPin: pin.length >= 4 ? pin : defaults.adminPin,
    googleSheetsWebhookUrl: sanitizeHttpsUrl(raw?.googleSheetsWebhookUrl),
    featuredEvent: {
      tag: optionalStr(fe.tag ?? dfe.tag, 80),
      title: str(fe.title, dfe.title, 80),
      celebrant: optionalStr(fe.celebrant ?? dfe.celebrant, 30),
      isoDate: validIso(fe.isoDate, dfe.isoDate),
      time: parseTime(fe.time) ? String(fe.time).trim() : dfe.time,
      durationHours: intInRange(fe.durationHours, dfe.durationHours, 1, 12),
      venue: str(fe.venue, dfe.venue, 120),
      price: intInRange(fe.price, dfe.price, 0, 9999),
      description: optionalStr(fe.description ?? dfe.description, 400),
      backSummary: optionalStr(fe.backSummary ?? dfe.backSummary, 400)
    },
    nextJam: {
      comingSoon: typeof nj.comingSoon === 'boolean' ? nj.comingSoon : dnj.comingSoon,
      title: str(nj.title, dnj.title, 80),
      subtitle: optionalStr(nj.subtitle ?? dnj.subtitle, 160),
      badge: str(nj.badge, dnj.badge, 24)
    },
    extraJams: (Array.isArray(raw?.extraJams) ? raw.extraJams : defaults.extraJams)
      .slice(0, MAX_EXTRA_JAMS)
      .map((jam) => {
        const item = {
          title: str(jam?.title, 'ג׳אם חברים', 80),
          isoDate: validIso(jam?.isoDate, ''),
          venue: optionalStr(jam?.venue, 120)
        };
        const videos = sanitizeHttpsUrl(jam?.videos);
        return videos ? { ...item, videos } : item;
      }),
    film: {
      src: sanitizeAssetPath(film.src ?? dfilm.src),
      framesPattern: sanitizeAssetPath(film.framesPattern ?? dfilm.framesPattern),
      frameCount: intInRange(film.frameCount ?? dfilm.frameCount, 0, 0, 300),
      eyebrow: optionalStr(film.eyebrow ?? dfilm.eyebrow, 40),
      title: optionalStr(film.title ?? dfilm.title, 80),
      subtitle: optionalStr(film.subtitle ?? dfilm.subtitle, 160)
    }
  };
}

/**
 * Overlay a (possibly partial / stale) saved config on top of defaults.
 * @param {any} defaults
 * @param {any} saved
 * @returns {any}
 */
export function mergeConfig(defaults, saved) {
  if (!saved || typeof saved !== 'object') return sanitizeConfig(defaults, defaults);
  return sanitizeConfig({
    ...defaults,
    ...saved,
    featuredEvent: { ...defaults.featuredEvent, ...(saved.featuredEvent ?? {}) },
    nextJam: { ...defaults.nextJam, ...(saved.nextJam ?? {}) },
    film: { ...defaults.film, ...(saved.film ?? {}) },
    extraJams: Array.isArray(saved.extraJams) ? saved.extraJams : defaults.extraJams
  }, defaults);
}

/**
 * Source text for js/config.js, ready to paste into the repo.
 * @param {any} config
 * @returns {string}
 */
export function configToSource(config) {
  return [
    '/**',
    ' * JAMUSICA_CONFIG — בלוק ההגדרות המרכזי של האתר (נוצר מפאנל הניהול)',
    ' */',
    `export const JAMUSICA_CONFIG = Object.freeze(${JSON.stringify(config, null, 2)});`,
    ''
  ].join('\n');
}

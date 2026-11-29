/**
 * @typedef {Object} Role
 * @property {string} id
 * @property {string} label    Hebrew display label
 * @property {string} latin    Short latin label
 * @property {string} image    Photo path
 * @property {string} blurb    One-line description
 * @property {boolean} instrument  false for the "crew" (no-instrument) role
 */

/** @type {ReadonlyArray<Readonly<Role>>} */
export const ROLES = Object.freeze([
  { id: 'guitar', label: 'גיטרה', latin: 'GUITAR', image: 'assets/img/inst-guitar.jpg', blurb: 'ריפים, אקורדים וסולואים שנמתחים עד הבוקר.', instrument: true },
  { id: 'bass', label: 'בס', latin: 'BASS', image: 'assets/img/inst-bass.jpg', blurb: 'הדופק העמוק שמחזיק את כל החדר ביחד.', instrument: true },
  { id: 'drums', label: 'תופים', latin: 'DRUMS', image: 'assets/img/inst-drums.jpg', blurb: 'קיק, סנר ומצילה — הלב של הג׳אם.', instrument: true },
  { id: 'keys', label: 'קלידים', latin: 'KEYS', image: 'assets/img/inst-keys.jpg', blurb: 'אקורדים חמים ופאדים שעוטפים את הכל.', instrument: true },
  { id: 'vocals', label: 'שירה', latin: 'VOCALS', image: 'assets/img/inst-vocals.jpg', blurb: 'מיקרופון פתוח לכל מי שמרגיש את זה.', instrument: true },
  { id: 'winds', label: 'נשיפה', latin: 'WINDS', image: 'assets/img/inst-sax.jpg', blurb: 'סקסופון, חצוצרה, מפוחית — מה שיש לך.', instrument: true },
  { id: 'party', label: 'באים לחגוג', latin: 'CREW', image: 'assets/img/inst-party.jpg', blurb: 'בלי כלי? מעולה. גם קהל זה חלק מהלהקה.', instrument: false }
].map((role) => Object.freeze(role)));

/** @type {ReadonlyArray<string>} */
export const ROLE_IDS = Object.freeze(ROLES.map((role) => role.id));

/** Role used when an unknown role id arrives from outside. */
export const FALLBACK_ROLE_ID = 'party';

/**
 * @param {unknown} id
 * @returns {Readonly<Role> | null}
 */
export function findRole(id) {
  return ROLES.find((role) => role.id === id) ?? null;
}

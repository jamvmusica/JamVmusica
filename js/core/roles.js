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

/**
 * Clean any role input into a list of known role ids: unique, in the canonical ROLES order.
 * Accepts an array, a comma-separated string ("drums,vocals") or a single id.
 * Someone who plays an instrument is not also listed as coming without one.
 * @param {unknown} input
 * @returns {string[]}
 */
export function normalizeRoles(input) {
  const raw = (Array.isArray(input) ? input : String(input ?? '').split(',')).map((item) => String(item).trim());
  const ids = ROLE_IDS.filter((id) => raw.includes(id));
  const instruments = ids.filter((id) => id !== FALLBACK_ROLE_ID);
  return instruments.length ? instruments : ids;
}

/**
 * Roles of a stored or remote RSVP row. `roles` (several instruments) wins;
 * rows saved before that existed only have a single `role`.
 * @param {{ roles?: unknown, role?: unknown } | null | undefined} row
 * @returns {string[]} may be empty when nothing valid was stored
 */
export function rolesOf(row) {
  const list = normalizeRoles(row?.roles);
  return list.length ? list : normalizeRoles(row?.role);
}

/**
 * Add or remove one role from a selection.
 * Picking "coming without an instrument" replaces any instruments, and the other way round.
 * @param {unknown} roles current selection
 * @param {string} id role to toggle
 * @returns {string[]} new selection (never mutates the input)
 */
export function toggleRole(roles, id) {
  const current = normalizeRoles(roles);
  if (!ROLE_IDS.includes(id)) return current;
  if (current.includes(id)) return current.filter((role) => role !== id);
  if (id === FALLBACK_ROLE_ID) return [id];
  return normalizeRoles([...current, id]);
}

/**
 * Hebrew labels for a selection, e.g. "תופים · שירה".
 * @param {unknown} roles
 * @param {string} [separator]
 * @returns {string}
 */
export function roleLabels(roles, separator = ' · ') {
  return normalizeRoles(roles).map((id) => findRole(id)?.label ?? '').filter(Boolean).join(separator);
}

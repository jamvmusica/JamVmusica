import { sanitizeText, normalizePhone, validateRsvp } from './rsvp.js';

/**
 * Comparable form of a person's name: no punctuation (׳ ' " . - _), one space between words,
 * lower case. "איתי  לוי", "איתי לוי." and "איתי-לוי" all match.
 * @param {unknown} name
 * @returns {string}
 */
export function nameKey(name) {
  return sanitizeText(name, 60)
    .replace(/[׳״'"`.\-_,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Comparable form of a phone number. Israeli numbers written as +972 / 00972 / 972 / 0 all
 * become the local 0-prefixed digits. Too short to be a phone → ''.
 * @param {unknown} phone
 * @returns {string}
 */
export function phoneKey(phone) {
  let digits = normalizePhone(phone).replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('972')) digits = `0${digits.slice(3)}`;
  return digits.length >= 9 ? digits : '';
}

/**
 * Which field already belongs to someone on the list: 'name', 'phone' or ''.
 * Rows from the sheet carry names; a row only carries `phoneKey` when this device added it.
 * @param {unknown} rows
 * @param {{ name: string, phone?: string }} candidate
 * @returns {'name' | 'phone' | ''}
 */
export function findDuplicate(rows, { name, phone }) {
  const list = Array.isArray(rows) ? rows : [];
  const nk = nameKey(name);
  const pk = phoneKey(phone);
  if (nk && list.some((row) => nameKey(row?.name) === nk)) return 'name';
  if (pk && list.some((row) => row?.phoneKey && row.phoneKey === pk)) return 'phone';
  return '';
}

export const DUPLICATE_TEXT = Object.freeze({
  name: 'השם הזה כבר רשום לערב. אם זה מישהו אחר — הוסיפו שם משפחה.',
  phone: 'המספר הזה כבר רשום לערב.',
});

/**
 * Everything the sign-up form checks before sending: the usual fields, a phone (required, so
 * nobody signs up twice), and no name already on the list.
 * @param {{ name?: unknown, roles?: unknown, role?: unknown, phone?: unknown, note?: unknown, youtube?: unknown }} input
 * @param {unknown} rows people already signed up
 */
export function validateRegistration(input, rows) {
  const result = validateRsvp({ ...input, guests: 1 });
  const errors = { ...result.errors };
  if (!result.value.phone && !errors.phone) errors.phone = 'נא להזין מספר טלפון';
  else if (result.value.phone && !phoneKey(result.value.phone) && !errors.phone) errors.phone = 'מספר הטלפון לא נראה תקין';
  if (!errors.name && !errors.phone) {
    const dup = findDuplicate(rows, { name: result.value.name, phone: result.value.phone });
    if (dup) errors[dup] = DUPLICATE_TEXT[dup];
  }
  return { ok: Object.keys(errors).length === 0, errors, value: result.value };
}

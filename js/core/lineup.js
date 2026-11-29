import { ROLE_IDS, FALLBACK_ROLE_ID } from './roles.js';
import { sanitizeText, clampGuests } from './rsvp.js';

/**
 * @param {unknown} name
 * @returns {string} first word of the name (for greetings)
 */
export function firstName(name) {
  return sanitizeText(name, 40).split(' ')[0] ?? '';
}

/**
 * Name as shown on the public lineup (full name, cleaned).
 * @param {unknown} name
 * @returns {string}
 */
export function displayName(name) {
  return sanitizeText(name, 40);
}

const sameName = (a, b) => displayName(a).toLowerCase() === displayName(b).toLowerCase();

/**
 * @typedef {Object} LineupSummary
 * @property {number} people        number of RSVPs
 * @property {number} total         people including their guests
 * @property {number} coveredRoles  instrument roles with at least one player
 * @property {Record<string, { count: number, names: string[] }>} byRole
 */

/**
 * Summarize untrusted RSVP rows into per-role counts.
 * @param {unknown} rows
 * @param {ReadonlyArray<string>} [instrumentRoleIds] roles counted as "instruments"
 * @returns {LineupSummary}
 */
export function summarizeLineup(rows, instrumentRoleIds = ROLE_IDS.filter((id) => id !== FALLBACK_ROLE_ID)) {
  const list = Array.isArray(rows) ? rows : [];
  const empty = Object.fromEntries(ROLE_IDS.map((id) => [id, { count: 0, names: [] }]));
  const byRole = list.reduce((acc, row) => {
    const name = displayName(row?.name);
    if (!name) return acc;
    const role = ROLE_IDS.includes(row?.role) ? row.role : FALLBACK_ROLE_ID;
    const prev = acc[role];
    return { ...acc, [role]: { count: prev.count + 1, names: [...prev.names, name] } };
  }, empty);
  const valid = list.filter((row) => displayName(row?.name));
  return {
    people: valid.length,
    total: valid.reduce((sum, row) => sum + clampGuests(row?.guests ?? 1), 0),
    coveredRoles: instrumentRoleIds.filter((id) => byRole[id]?.count > 0).length,
    byRole
  };
}

/**
 * Add the local user's own RSVP if the remote list doesn't already contain it.
 * @param {unknown[]} rows
 * @param {{ name: string, role: string, guests: number } | null} own
 * @returns {unknown[]} new array
 */
export function withOwnRsvp(rows, own) {
  const list = Array.isArray(rows) ? rows : [];
  if (!own?.name) return list;
  // the sheet may already hold this RSVP (same person, maybe with an older role) — never count twice
  const exists = list.some((row) => sameName(row?.name, own.name));
  return exists
    ? list.map((row) => (sameName(row?.name, own.name) ? { ...row, role: own.role, guests: own.guests } : row))
    : [...list, { name: own.name, role: own.role, guests: own.guests }];
}

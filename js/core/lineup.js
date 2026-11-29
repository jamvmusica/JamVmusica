import { ROLE_IDS, FALLBACK_ROLE_ID, rolesOf } from './roles.js';
import { sanitizeText, clampGuests, youtubeUrl, youtubeId } from './rsvp.js';
import { nameKey } from './dedupe.js';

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
 * Roles a row counts under on the lineup: everything it lists, or the no-instrument role
 * when it lists nothing we know (a row is never dropped just because its role is unknown).
 * @param {unknown} row
 * @returns {string[]}
 */
export function lineupRoles(row) {
  const roles = rolesOf(row);
  return roles.length ? roles : [FALLBACK_ROLE_ID];
}

/**
 * Summarize untrusted RSVP rows into per-role counts.
 * One person may play several instruments and then appears under each of them;
 * `people` and `total` still count that person once.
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
    return lineupRoles(row).reduce((next, role) => {
      const prev = next[role];
      return { ...next, [role]: { count: prev.count + 1, names: [...prev.names, name] } };
    }, acc);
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
 * Works for RSVPs saved with several `roles` and for older ones saved with a single `role`.
 * @param {unknown[]} rows
 * @param {{ name: string, roles?: string[], role?: string, guests: number } | null} own
 * @returns {unknown[]} new array
 */
export function withOwnRsvp(rows, own) {
  const list = Array.isArray(rows) ? rows : [];
  if (!own?.name) return list;
  const roles = lineupRoles(own);
  const mine = { roles, role: roles[0], guests: own.guests };
  const song = sanitizeText(own.song ?? own.note, 120);
  if (song) mine.song = song;
  const youtube = youtubeUrl(own.youtube);
  if (youtube) mine.youtube = youtube;
  // the sheet may already hold this RSVP (same person, maybe with older roles) — never count twice
  const exists = list.some((row) => sameName(row?.name, own.name));
  return exists
    ? list.map((row) => (sameName(row?.name, own.name) ? { ...row, ...mine } : row))
    : [...list, { name: own.name, ...mine }];
}

/**
 * @param {unknown} name
 * @param {unknown} other
 * @returns {boolean} same person, ignoring case and extra spaces
 */
export function isSamePerson(name, other) {
  return Boolean(displayName(name)) && sameName(name, other);
}

/** Same song however it was typed: case, spaces and punctuation don't matter. */
const songKey = (title) => nameKey(title).replace(/\s+/g, ' ');

/**
 * The evening's setlist: songs people asked to play, grouped by title, with everyone who asked
 * and what they play. Most-wanted first; ties keep the order people signed up in.
 * A row may call the song `song` (from the sheet) or `note` (from this device).
 * @param {unknown} rows
 * @returns {{ title: string, youtube: string, videoId: string, people: { name: string, role: string, roles: string[] }[] }[]}
 */
export function collectSongs(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const map = new Map();
  list.forEach((row) => {
    const title = sanitizeText(row?.song ?? row?.note, 120);
    const name = displayName(row?.name);
    if (!title || !name) return;
    const key = songKey(title);
    const entry = map.get(key) ?? { title, youtube: '', videoId: '', people: [], order: map.size };
    if (!entry.people.some((person) => sameName(person.name, name))) {
      const roles = lineupRoles(row);
      entry.people.push({ name, role: roles[0] ?? '', roles });
    }
    if (!entry.youtube) {
      entry.youtube = youtubeUrl(row?.youtube);
      entry.videoId = youtubeId(row?.youtube);
    }
    map.set(key, entry);
  });
  return [...map.values()]
    .sort((a, b) => b.people.length - a.people.length || a.order - b.order)
    .map(({ order, ...song }) => song);
}

export function mergePeople(remote, locals) {
  const base = Array.isArray(remote) ? remote : [];
  return (Array.isArray(locals) ? locals : []).reduce((rows, person) => withOwnRsvp(rows, person), base);
}

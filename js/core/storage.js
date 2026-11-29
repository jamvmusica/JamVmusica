import { mergeConfig } from './config-schema.js';
import { youtubeUrl } from './rsvp.js';

const CONFIG_KEY = 'jamusica_config_v2';
const RSVP_PREFIX = 'jamusica_rsvp_';
const ROSTER_PREFIX = 'jamusica_roster_';

const readJson = (key) => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn('[storage] read failed', key, error);
    return null;
  }
};

const writeJson = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn('[storage] write failed', key, error);
    return false;
  }
};

/**
 * Defaults from js/config.js overlaid with the admin's local preview (if any).
 * @param {any} defaults
 * @returns {any}
 */
export const loadConfig = (defaults) => mergeConfig(defaults, readJson(CONFIG_KEY));

/** @param {any} config @returns {boolean} */
export const saveConfig = (config) => writeJson(CONFIG_KEY, config);

export function clearConfig() {
  try { window.localStorage.removeItem(CONFIG_KEY); } catch (error) { console.warn('[storage] clear failed', error); }
}

/** @returns {boolean} */
export const hasLocalConfig = () => readJson(CONFIG_KEY) !== null;

/** @param {string} eventKey @returns {any} */
export const loadOwnRsvp = (eventKey) => readJson(RSVP_PREFIX + eventKey);

/**
 * Everyone who confirmed on this device, not only the latest one.
 * @param {string} eventKey
 * @returns {any[]}
 */
export function loadRoster(eventKey) {
  const data = readJson(ROSTER_PREFIX + eventKey);
  return Array.isArray(data) ? data : [];
}

const samePerson = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

const slimRsvp = (person) => ({
  name: person.name,
  roles: person.roles,
  role: person.role,
  guests: 1,
  song: String(person.song ?? person.note ?? '').trim().slice(0, 120),
  youtube: youtubeUrl(person.youtube)
});

/**
 * Keep this device's confirmation, and add it to the roster beside anyone already saved.
 * A second drummer must not replace the first.
 * @param {string} eventKey
 * @param {any} rsvp
 * @returns {boolean}
 */
export function saveOwnRsvp(eventKey, rsvp) {
  const previous = readJson(RSVP_PREFIX + eventKey);
  const people = loadRoster(eventKey);
  [previous, rsvp].filter((person) => person?.name).forEach((person) => {
    const at = people.findIndex((row) => samePerson(row?.name, person.name));
    if (at >= 0) people[at] = { ...people[at], ...slimRsvp(person) };
    else people.push(slimRsvp(person));
  });
  writeJson(ROSTER_PREFIX + eventKey, people.slice(-40));
  return writeJson(RSVP_PREFIX + eventKey, rsvp);
}

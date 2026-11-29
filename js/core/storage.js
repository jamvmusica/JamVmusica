import { mergeConfig } from './config-schema.js';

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

/**
 * Drop every RSVP this phone saved. The public lists come only from the sheet.
 */
export function forgetDeviceRsvps() {
  try {
    const keys = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && (key.startsWith(RSVP_PREFIX) || key.startsWith(ROSTER_PREFIX))) keys.push(key);
    }
    keys.forEach((key) => window.localStorage.removeItem(key));
  } catch (error) {
    console.warn('[storage] rsvp clear failed', error);
  }
}

/** The phone does not keep a registration. @returns {null} */
export const loadOwnRsvp = () => null;

/** The phone does not keep a roster. @returns {any[]} */
export const loadRoster = () => [];

/** Registrations are written to the sheet only. @returns {boolean} */
export function saveOwnRsvp() {
  forgetDeviceRsvps();
  return false;
}

import { mergeConfig } from './config-schema.js';

const CONFIG_KEY = 'jamusica_config_v2';
const RSVP_PREFIX = 'jamusica_rsvp_';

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

/** @param {string} eventKey @param {any} rsvp @returns {boolean} */
export const saveOwnRsvp = (eventKey, rsvp) => writeJson(RSVP_PREFIX + eventKey, rsvp);

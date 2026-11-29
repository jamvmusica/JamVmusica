import { summarizeLineup, withOwnRsvp } from '../core/lineup.js';
import { loadOwnRsvp } from '../core/storage.js';

const FETCH_TIMEOUT_MS = 8000;

/**
 * GET the RSVP list from the Google Apps Script web app (names + roles; phones never leave the sheet).
 * @param {string} url
 * @param {string} eventKey
 * @returns {Promise<{ rows: unknown[], ok: boolean }>} ok=false when a configured sheet could not be read
 */
export async function fetchRemoteLineup(url, eventKey) {
  if (!url) return { rows: [], ok: true };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}event=${encodeURIComponent(eventKey)}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { rows: Array.isArray(data?.rows) ? data.rows.slice(0, 500) : [], ok: true };
  } catch (error) {
    console.warn('[lineup] remote list unavailable', error);
    return { rows: [], ok: false };
  } finally {
    clearTimeout(timer);
  }
}

/** What this device knows without the network: its own RSVP, if any. */
export function localLineup(config) {
  return summarizeLineup(withOwnRsvp([], loadOwnRsvp(config.featuredEvent.isoDate)));
}

let requestSeq = 0;

/**
 * The lineup for the featured event: the shared sheet (when configured) plus this device's own RSVP.
 * @param {any} config
 * @returns {Promise<{ summary: import('../core/lineup.js').LineupSummary, ok: boolean } | null>}
 *   null when a newer request started meanwhile (drop the stale answer)
 */
export async function loadLineup(config) {
  const eventKey = config.featuredEvent.isoDate;
  requestSeq += 1;
  const seq = requestSeq;
  const remote = await fetchRemoteLineup(config.googleSheetsWebhookUrl, eventKey);
  if (seq !== requestSeq) return null;
  return { summary: summarizeLineup(withOwnRsvp(remote.rows, loadOwnRsvp(eventKey))), ok: remote.ok };
}

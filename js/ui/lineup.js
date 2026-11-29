import { ROLES } from '../core/roles.js';
import { summarizeLineup, withOwnRsvp } from '../core/lineup.js';
import { loadOwnRsvp } from '../core/storage.js';
import { el } from './dom.js';
import { updateInstrumentCounts } from './instruments.js';

const FETCH_TIMEOUT_MS = 8000;
const MAX_NAMES = 4;

/**
 * GET the RSVP list from the Google Apps Script web app (returns first names + roles only).
 * @param {string} url
 * @param {string} eventKey
 * @returns {Promise<unknown[]>}
 */
export async function fetchRemoteLineup(url, eventKey) {
  if (!url) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}event=${encodeURIComponent(eventKey)}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return Array.isArray(data?.rows) ? data.rows.slice(0, 500) : [];
  } catch (error) {
    console.warn('[lineup] remote list unavailable', error);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function slot(role, info) {
  const extra = info.names.length - MAX_NAMES;
  const names = info.names.slice(0, MAX_NAMES).join(' · ') + (extra > 0 ? ` +${extra}` : '');
  return el('li', { class: `slot${info.count > 0 ? ' is-filled' : ''}` }, [
    el('div', { class: 'slot__img' }, [el('img', { src: role.image, alt: '', loading: 'lazy' })]),
    el('div', { class: 'slot__body' }, [
      el('span', { class: 'slot__label', text: role.label }),
      el('span', { class: 'slot__names', text: info.count > 0 ? names : 'מחכה לך' })
    ]),
    el('span', { class: 'slot__count', dir: 'ltr', text: String(info.count) })
  ]);
}

let requestSeq = 0;

function animateNumber(node, value, gsap) {
  if (!node) return;
  if (!gsap) { node.textContent = String(value); return; }
  gsap.killTweensOf(node);
  const from = Number(node.textContent) || 0;
  const obj = { v: from };
  gsap.to(obj, { v: value, duration: 1.2, ease: 'power3.out', onUpdate: () => { node.textContent = String(Math.round(obj.v)); } });
}

/**
 * Fetch + render the band grid and stats. Always includes this device's own RSVP.
 * @param {any} config
 * @param {any} [gsap]
 */
export async function refreshLineup(config, gsap) {
  const eventKey = config.featuredEvent.isoDate;
  requestSeq += 1;
  const seq = requestSeq;
  const remote = await fetchRemoteLineup(config.googleSheetsWebhookUrl, eventKey);
  if (seq !== requestSeq) return null; // a newer refresh started meanwhile — drop this stale result
  const rows = withOwnRsvp(remote, loadOwnRsvp(eventKey));
  const summary = summarizeLineup(rows);
  const instruments = ROLES.filter((r) => r.instrument).length;

  const grid = document.getElementById('lineupGrid');
  grid?.replaceChildren(...ROLES.map((role) => slot(role, summary.byRole[role.id])));
  animateNumber(document.getElementById('statPeople'), summary.total, gsap);
  animateNumber(document.getElementById('statRoles'), summary.coveredRoles, gsap);
  const rolesOf = document.getElementById('statRolesOf');
  if (rolesOf) rolesOf.textContent = `/${instruments}`;
  updateInstrumentCounts(summary.byRole);

  const note = document.getElementById('lineupNote');
  if (note) {
    note.textContent = config.googleSheetsWebhookUrl
      ? 'הרשימה מתעדכנת בזמן אמת מכל אישורי ההגעה. מוצגים שמות פרטיים בלבד.'
      : 'הרשימה המלאה תופיע כאן ברגע שהמארגנים יחברו את גיליון האישורים.';
  }
  return summary;
}

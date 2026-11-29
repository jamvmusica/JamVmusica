import { ROLES } from '../core/roles.js';
import { summarizeLineup, mergePeople } from '../core/lineup.js';
import { loadOwnRsvp, loadRoster } from '../core/storage.js';
import { el } from './dom.js';
import { updateInstrumentCounts } from './instruments.js';
import { renderSongs } from './songs.js';

const FETCH_TIMEOUT_MS = 8000;
const MAX_NAMES = 8;

/**
 * GET the RSVP list from the Google Apps Script web app (names + roles; phones never leave the sheet).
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

/** One festival-poster row: the instrument, then every person on it as their own line. */
function row(role, info, { celebrant, ownName }) {
  const shown = info.names.slice(0, MAX_NAMES);
  const extra = info.names.length - shown.length;
  const names = shown.length
    ? shown.map((name) => el('span', { class: 'poster__person' }, [
      el('span', {
        class: `poster__name${celebrant && name.includes(celebrant) ? ' is-star' : ''}${ownName && name.toLowerCase() === ownName ? ' is-you' : ''}`,
        text: name,
      }),
      celebrant && name.includes(celebrant) ? el('span', { class: 'poster__tag', text: 'יום הולדת' }) : null,
    ]))
    : [el('span', { class: 'poster__name is-open', text: 'מחכה לך' })];
  return el('li', { class: `poster__row${info.count ? ' is-filled' : ''}`, 'data-role': role.id }, [
    el('span', { class: 'poster__img', 'aria-hidden': 'true' }, [el('img', { src: role.image, alt: '', loading: 'lazy', decoding: 'async' })]),
    el('span', { class: 'poster__role' }, [el('span', { class: 'poster__latin', dir: 'ltr', text: role.latin }), role.label]),
    el('span', { class: 'poster__names' }, [
      ...names,
      extra > 0 ? el('span', { class: 'poster__more', text: `ועוד ${extra}` }) : null,
    ]),
    el('span', { class: 'poster__count' }, [
      el('span', { class: 'poster__count-num', dir: 'ltr', text: String(info.count) }),
      info.count > 1 ? el('span', { class: 'poster__count-label', text: 'אנשים' }) : null,
    ]),
  ]);
}

let requestSeq = 0;
let lastSummary = null;

function localsFor(eventKey) {
  const own = loadOwnRsvp(eventKey);
  return mergePeople(loadRoster(eventKey), own ? [own] : []);
}

/** Latest lineup (remote + everyone saved on this device). */
export function getLineupSummary(config) {
  return lastSummary ?? summarizeLineup(localsFor(config.featuredEvent.isoDate));
}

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
  const rows = mergePeople(remote, localsFor(eventKey));
  const summary = summarizeLineup(rows);
  lastSummary = summary;
  const playable = ROLES.filter((r) => r.instrument);
  const instruments = playable.length;

  const grid = document.getElementById('lineupGrid');
  const own = loadOwnRsvp(eventKey);
  const ctx = { celebrant: config.featuredEvent.celebrant, ownName: own?.name ? String(own.name).trim().toLowerCase() : '' };
  grid?.replaceChildren(...playable.map((role) => row(role, summary.byRole[role.id], ctx)));
  animateNumber(document.getElementById('statPeople'), summary.total, gsap);
  animateNumber(document.getElementById('statRoles'), summary.coveredRoles, gsap);
  const rolesOf = document.getElementById('statRolesOf');
  if (rolesOf) rolesOf.textContent = `/${instruments}`;
  updateInstrumentCounts(summary.byRole);
  renderSongs(rows, config.featuredEvent);

  const note = document.getElementById('lineupNote');
  if (note) {
    note.textContent = config.googleSheetsWebhookUrl
      ? 'בכל כלי ובשירה יש מקום לכמה אנשים. כל שם כאן הוא מישהו שאישר הגעה.'
      : 'הרשימה המלאה תופיע כאן ברגע שהמארגנים יחברו את גיליון האישורים.';
  }
  return summary;
}

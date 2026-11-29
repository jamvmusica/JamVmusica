import { ROLES } from '../core/roles.js';
import { summarizeLineup } from '../core/lineup.js';
import { phoneKey, nameKey } from '../core/dedupe.js';
import { renderStage } from './instruments.js';
import { renderSongs } from './songs.js';

const FETCH_TIMEOUT_MS = 8000;

/**
 * GET the RSVP list from the Google Apps Script web app (names, instruments, songs; phones never leave the sheet).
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

let requestSeq = 0;
let remoteRows = [];
let sessionRows = []; // people who signed up from this page just now (until the sheet has them)
let lastSummary = null;
let afterRender = () => {};

/** Everyone known right now: the sheet, plus sign-ups made on this page the sheet hasn't returned yet. */
export function getRows() {
  const names = new Set(remoteRows.map((r) => nameKey(r?.name)));
  return [...remoteRows, ...sessionRows.filter((r) => !names.has(nameKey(r.name)))];
}

/** Latest lineup summary (sheet + this session). */
export function getLineupSummary() {
  return lastSummary ?? summarizeLineup([]);
}

/** Called after every render — the page height may have changed. */
export function onLineupRendered(fn) {
  afterRender = fn;
}

function animateNumber(node, value, gsap) {
  if (!node) return;
  if (!gsap) { node.textContent = String(value); return; }
  gsap.killTweensOf(node);
  const obj = { v: Number(node.textContent) || 0 };
  gsap.to(obj, { v: value, duration: 1.2, ease: 'power3.out', onUpdate: () => { node.textContent = String(Math.round(obj.v)); } });
}

/**
 * Run `paint` without moving what the visitor is looking at: when the band / setlist above the
 * screen grow (someone signs up while you're at the form), hold the view in place. Safari has no
 * native scroll anchoring, so we do it by hand; elsewhere the delta is already 0.
 */
function holdView(paint) {
  const songs = document.getElementById('songs');
  const ref = document.getElementById('jams');
  const above = Boolean(songs && ref && songs.getBoundingClientRect().bottom < 0);
  const before = above ? ref.getBoundingClientRect().top : 0;
  const result = paint();
  if (above) {
    const delta = ref.getBoundingClientRect().top - before;
    if (Math.abs(delta) > 0.5) window.scrollBy(0, delta);
  }
  return result;
}

function render(config, gsap) {
  return holdView(() => paint(config, gsap));
}

function paint(config, gsap) {
  const rows = getRows();
  const summary = summarizeLineup(rows);
  lastSummary = summary;
  renderStage(summary, { celebrant: config.featuredEvent.celebrant });
  animateNumber(document.getElementById('statPeople'), summary.people, gsap);
  animateNumber(document.getElementById('statRoles'), summary.coveredRoles, gsap);
  const of = document.getElementById('statRolesOf');
  if (of) of.textContent = `/${ROLES.filter((r) => r.instrument).length}`;
  renderSongs(rows);
  const note = document.getElementById('lineupNote');
  if (note) {
    note.textContent = config.googleSheetsWebhookUrl
      ? 'כל שם כאן הוא מישהו שאישר הגעה. בכל כלי יש מקום לכמה אנשים.'
      : 'הרשימה תופיע כאן ברגע שהמארגנים יחברו את גיליון האישורים.';
  }
  afterRender();
  return summary;
}

/**
 * Fetch from the sheet and render the band, the stats and the setlist.
 * @param {any} config
 * @param {any} [gsap]
 */
export async function refreshLineup(config, gsap) {
  requestSeq += 1;
  const seq = requestSeq;
  const remote = await fetchRemoteLineup(config.googleSheetsWebhookUrl, config.featuredEvent.isoDate);
  if (seq !== requestSeq) return null; // a newer refresh started meanwhile — drop this stale result
  remoteRows = remote;
  return render(config, gsap);
}

/**
 * Show someone who just signed up right away (and remember their phone for this visit,
 * so the same number can't be used again before the sheet answers).
 * @param {any} config
 * @param {{ name: string, roles: string[], role: string, phone: string, note: string, youtube: string }} value
 * @param {any} [gsap]
 */
export function addSessionSignup(config, value, gsap) {
  sessionRows = [...sessionRows, {
    name: value.name,
    roles: value.roles,
    role: value.role,
    guests: 1,
    song: value.note,
    youtube: value.youtube,
    phoneKey: phoneKey(value.phone),
  }];
  render(config, gsap);
}

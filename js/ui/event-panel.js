import {
  formatDisplayDate, formatShortDate, hebrewWeekday, eventStart, isEventPast, countdownParts, buildIcs
} from '../core/dates.js';
import { el, setText, downloadBlob } from './dom.js';
import { birthdaySong } from '../audio/instruments.js';
import { burst, rain } from '../fx/confetti.js';
import { toast } from './toast.js';

let ticker = 0;
let lastValues = {};

/** ?past=1 previews the post-event state. */
const forcedPast = () => new URLSearchParams(window.location.search).get('past') === '1';

/**
 * @param {any} event featuredEvent config
 * @returns {boolean}
 */
export const eventIsPast = (event) => forcedPast() || isEventPast(event);

function renderMaskDate(event) {
  const mask = document.getElementById('eventMaskDate');
  if (!mask) return;
  const [dd, mm] = (formatShortDate(event.isoDate) || '00.00').split('.');
  mask.replaceChildren(dd, el('span', { class: 'mask-dot', id: 'eventMaskDot', text: '.' }), mm);
}

function tick(target) {
  const parts = countdownParts(target);
  ['days', 'hours', 'minutes', 'seconds'].forEach((unit) => {
    const value = String(parts[unit]).padStart(2, '0');
    if (lastValues[unit] === value) return;
    lastValues = { ...lastValues, [unit]: value };
    const node = document.querySelector(`[data-unit="${unit}"]`);
    if (!node) return;
    node.textContent = value;
    node.classList.remove('is-flip');
    void node.offsetWidth;
    node.classList.add('is-flip');
  });
  return parts.total;
}

/** @param {any} event */
export function downloadIcs(event) {
  const ics = buildIcs(event, { url: window.location.href.split('#')[0] });
  if (!ics) { toast('התאריך באירוע לא תקין'); return; }
  downloadBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), `jamusica-${event.isoDate}.ics`);
  toast('קובץ יומן ירד — פתחו אותו כדי להוסיף את הג׳אם 📅');
}

/**
 * Render the featured event (text, facts, countdown or post-event recap).
 * @param {any} config
 */
export function renderEventPanel(config) {
  const event = config.featuredEvent;
  const past = eventIsPast(event);
  const dateLabel = formatDisplayDate(event.isoDate);

  setText('eventTag', event.tag);
  setText('eventTitle', event.title);
  setText('eventDesc', event.description);
  document.getElementById('eventDesc')?.toggleAttribute('hidden', !String(event.description || '').trim());
  setText('eventWhen', `${hebrewWeekday(event.isoDate)} · ${dateLabel} · ${event.time}`);
  setText('eventWhere', event.venue);
  setText('portalKicker', `${hebrewWeekday(event.isoDate)} · ${event.time}`);
  setText('portalVenue', event.venue);
  setText('eventPrice', event.price > 0 ? `₪${event.price} למשתתף` : 'חינם');
  setText('eventBackSummary', event.backSummary);
  setText('studioPriceValue', event.price > 0 ? `₪${event.price}` : 'חינם');
  renderMaskDate(event);

  const waze = document.getElementById('wazeBtn');
  if (waze) waze.setAttribute('href', `https://waze.com/ul?q=${encodeURIComponent(event.venue)}&navigate=yes`);

  document.getElementById('eventTag')?.toggleAttribute('hidden', !event.tag);
  document.getElementById('portalRsvp')?.toggleAttribute('hidden', past);
  document.getElementById('cakeBtn')?.toggleAttribute('hidden', !event.celebrant);
  document.getElementById('eventPast')?.toggleAttribute('hidden', !past);
  document.getElementById('countdown')?.toggleAttribute('hidden', past);
  document.getElementById('eventActions')?.classList.toggle('is-past', past);

  clearInterval(ticker);
  lastValues = {};
  if (!past) {
    const target = eventStart(event.isoDate, event.time);
    tick(target);
    ticker = window.setInterval(() => { if (tick(target) <= 0) clearInterval(ticker); }, 1000);
  }
}

/**
 * Wire buttons once; handlers read the latest config through getConfig.
 * @param {() => any} getConfig
 */
export function bindEventPanel(getConfig) {
  document.getElementById('icsBtn')?.addEventListener('click', () => downloadIcs(getConfig().featuredEvent));
  const cake = document.getElementById('cakeBtn');
  if (!cake) return;
  let cooldown = false;
  const celebrate = () => {
    if (cooldown) return;
    cooldown = true;
    setTimeout(() => { cooldown = false; }, 4500);
    const r = cake.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height * 0.35, { count: 120, power: 11 });
    rain(120);
    birthdaySong();
    cake.classList.add('is-lit');
    setTimeout(() => cake.classList.remove('is-lit'), 4500);
    toast(`🎂 מזל טוב ל${getConfig().featuredEvent.celebrant}!`);
  };
  cake.addEventListener('click', celebrate);
  cake.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); celebrate(); }
  });
}

import {
  formatDisplayDate, formatShortDate, hebrewWeekday, eventStart, isEventPast, countdownParts, countdownLabel, buildIcs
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

/** A number (or Latin text) that keeps its own direction inside Hebrew text. */
const num = (text) => el('span', { class: 'num', text });
const sep = () => el('span', { class: 'facts__sep', 'aria-hidden': 'true', text: ' · ' });

/**
 * "₪100" must read as one left-to-right unit inside a right-to-left sentence.
 * @param {number} price
 * @returns {string}
 */
export const formatPrice = (price) => `\u2066₪${price}\u2069`;

function tick(target) {
  const parts = countdownParts(target);
  ['days', 'hours', 'minutes', 'seconds'].forEach((unit) => {
    const value = String(parts[unit]).padStart(2, '0');
    if (lastValues[unit] === value) return;
    lastValues = { ...lastValues, [unit]: value };
    document.querySelectorAll(`[data-unit="${unit}"]`).forEach((node) => {
      node.textContent = value;
      if (unit === 'seconds') return; // seconds just tick; the slower units get a soft fade
      node.classList.remove('is-flip');
      void node.offsetWidth;
      node.classList.add('is-flip');
    });
  });
  // the small countdown in the nav
  const label = countdownLabel(parts);
  setText('navDays', label.days);
  setText('navClock', label.clock);
  document.getElementById('navWhen')?.classList.toggle('is-soon', !label.days);
  return parts.total;
}

/** @param {any} event */
export function downloadIcs(event) {
  const ics = buildIcs(event, { url: window.location.href.split('#')[0] });
  if (!ics) { toast('התאריך באירוע לא תקין'); return; }
  downloadBlob(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), `jamusica-${event.isoDate}.ics`);
  toast('קובץ יומן ירד. פתחו אותו כדי להוסיף את הג׳אם ליומן.');
}

/**
 * Render the featured event everywhere it appears: hero, event section, nav chip.
 * @param {any} config
 */
export function renderEventPanel(config) {
  const event = config.featuredEvent;
  const past = eventIsPast(event);
  const dateLabel = formatDisplayDate(event.isoDate);
  const shortDate = formatShortDate(event.isoDate);
  const weekday = hebrewWeekday(event.isoDate);
  document.documentElement.classList.toggle('is-past', past);

  // hero: what, when, where
  setText('heroLabel', past ? 'הג׳אם האחרון' : 'הג׳אם הקרוב');
  setText('heroEventTitle', event.title);
  setText('heroDate', shortDate);
  setText('heroWhen', `${weekday} · ${event.time}`);
  setText('heroWhere', event.venue);
  setText('navDate', shortDate);
  document.querySelectorAll('[data-rsvp-cta]').forEach((link) => {
    link.setAttribute('href', past ? '#jams' : '#rsvp');
    const label = link.querySelector('[data-cta-label]') ?? link;
    label.textContent = past ? 'הג׳אמים הבאים' : link.getAttribute('data-label') ?? '';
  });

  // event section
  setText('eventTag', event.tag);
  setText('eventTitle', event.title);
  setText('eventDesc', event.description);
  document.getElementById('eventWhen')?.replaceChildren(weekday, sep(), num(dateLabel), sep(), num(event.time));
  setText('eventWhere', event.venue);
  setText('eventPrice', event.price > 0 ? `${formatPrice(event.price)} למשתתף` : 'חינם');
  setText('eventBackSummary', event.backSummary);
  setText('studioPriceValue', event.price > 0 ? `₪${event.price}` : 'חינם');
  setText('cakeTitle', event.celebrant ? `יום הולדת שמח, ${event.celebrant}` : '');

  const waze = document.getElementById('wazeBtn');
  if (waze) waze.setAttribute('href', `https://waze.com/ul?q=${encodeURIComponent(event.venue)}&navigate=yes`);

  document.getElementById('eventTag')?.toggleAttribute('hidden', !event.tag);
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
  cake.addEventListener('click', () => {
    if (cooldown) return;
    cooldown = true;
    setTimeout(() => { cooldown = false; }, 4500);
    const r = cake.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height * 0.4, { count: 110, power: 10 });
    rain(100);
    birthdaySong();
    cake.classList.add('is-lit');
    setTimeout(() => cake.classList.remove('is-lit'), 4500);
    toast(`מזל טוב ל${getConfig().featuredEvent.celebrant}!`);
  });
}

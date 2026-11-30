/*
 * The page's idea of "one screen", measured once and then held still.
 *
 * Every scene is a few screens tall. If "a screen" followed the visible area, a phone keyboard
 * (or WhatsApp's / Instagram's in-app browser shrinking the page around a focused field) would
 * shrink every scene above the form by thousands of pixels while you type, and closing the
 * keyboard would leave you looking at the guitar. So the height is pinned in pixels, and it is
 * measured again only when the screen really changes shape: the phone turns, or a desktop
 * window is resized. Even then, never while someone is typing.
 */
const FIELD = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]), textarea, select, [contenteditable=""], [contenteditable="true"]';
const SETTLE_MS = 250;
const KEYBOARD_CLOSE_MS = 650;
const QUIET_MS = 220; // the page must have been still this long (a refresh would kill a fling)
const RETRY_MS = 200;
const KEYBOARD_WAIT_MS = 2500; // a zoomed-in page looks like an open keyboard: don't wait forever

let size = { w: 0, h: 0 };
let onChange = () => {};
let wantRefresh = false;
let timer = 0;
let touching = false;
let lastScrollAt = 0;
let waitingSince = 0;

/**
 * May the page re-measure now? Never under the visitor's fingers: not while they type, touch the
 * screen or the page is still moving, and not while the keyboard is still sliding away.
 * @param {{ typing: boolean, touching: boolean, sinceScroll: number, keyboardUp: boolean, waited: number }} s
 */
export function readyToMeasure({ typing, touching: touch, sinceScroll, keyboardUp, waited }) {
  if (typing || touch || sinceScroll < QUIET_MS) return false;
  return !keyboardUp || waited >= KEYBOARD_WAIT_MS;
}

/** The visible area is much shorter than the window: on a phone, the keyboard is (still) up. */
const keyboardUp = () => Boolean(window.visualViewport && window.visualViewport.height < window.innerHeight * 0.85);

/** A text field has the focus (on a phone: the keyboard is, or is about to be, up). */
export function isTyping(doc = globalThis.document) {
  const active = doc?.activeElement;
  return Boolean(active && typeof active.matches === 'function' && active.matches(FIELD));
}

const touchOnly = () => Boolean(window.matchMedia?.('(hover: none) and (pointer: coarse)').matches);

/** One screen in px: stable while the keyboard is up. */
export const screenHeight = () => size.h || window.innerHeight;
export const screenWidth = () => size.w || window.innerWidth;

/** 100svh = the screen with the browser's bars showing, which is what the layout is drawn for. */
function smallViewport() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h > 120 ? h : window.innerHeight;
}

function measure() {
  size = { w: window.innerWidth, h: Math.round(smallViewport()) };
  const root = document.documentElement.style;
  root.setProperty('--vh', `${size.h}px`);
  root.setProperty('--sv', `${(size.h / 100).toFixed(3)}px`);
}

function reshaped() {
  if (window.innerWidth !== size.w) return true; // turned, or the window got wider/narrower
  if (touchOnly()) return false; // on a phone a height-only change is the keyboard or the address bar
  return Math.abs(smallViewport() - size.h) > 1; // a desktop window got taller or shorter
}

function flush() {
  timer = 0;
  const typing = isTyping();
  if (typing) { waitingSince = 0; return; } // field to field: wait until they leave the form (focusout)
  const now = performance.now();
  waitingSince ||= now;
  const state = { typing, touching, sinceScroll: now - lastScrollAt, keyboardUp: keyboardUp(), waited: now - waitingSince };
  if (!readyToMeasure(state)) { later(RETRY_MS); return; }
  waitingSince = 0;
  const changed = reshaped();
  if (changed) {
    measure();
    window.dispatchEvent(new CustomEvent('screenchange', { detail: { ...size } }));
  }
  if (changed || wantRefresh) {
    wantRefresh = false;
    onChange();
  }
}

function later(ms = SETTLE_MS) {
  clearTimeout(timer);
  timer = window.setTimeout(flush, ms);
}

/**
 * Ask for the scenes to be measured again (content above them changed). If someone is typing,
 * it waits until they leave the form, so the page never moves under their fingers.
 */
export function requestRefresh() {
  wantRefresh = true;
  later();
}

/**
 * @param {{ onChange?: () => void }} [opts] called after the screen changed shape or a refresh was requested
 */
export function initViewport({ onChange: fn } = {}) {
  if (fn) onChange = fn;
  measure();
  window.addEventListener('resize', () => later(), { passive: true });
  window.addEventListener('orientationchange', () => later(400), { passive: true });
  document.addEventListener('focusout', () => later(KEYBOARD_CLOSE_MS)); // catch up once the keyboard is down
  document.addEventListener('visibilitychange', () => { if (!document.hidden) later(); });
  window.addEventListener('scroll', () => { lastScrollAt = performance.now(); }, { passive: true });
  window.addEventListener('touchstart', () => { touching = true; }, { passive: true });
  const lift = () => { touching = false; lastScrollAt = performance.now(); }; // a fling may follow
  window.addEventListener('touchend', lift, { passive: true });
  window.addEventListener('touchcancel', lift, { passive: true });
  if (document.readyState !== 'complete') window.addEventListener('load', requestRefresh, { once: true });
}

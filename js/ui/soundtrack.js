import { startGroove, stopGroove, setScene, setStems, onStep, grooveLevel, accent, nextStepIn, isGrooveRunning, SCENES } from '../audio/groove.js';
import { setSound, isSoundOn, restSilentSwitch } from '../audio/engine.js';
import { pluck, blip, strum } from '../audio/instruments.js';

/*
 * Glue between the page and the groove: which mix plays where, beat-synced visuals,
 * and musical (quantised) reactions to the exploded scenes.
 */
const SECTION_SCENES = [
  ['hero', 'hero'], ['manifesto', 'manifesto'], ['snare', 'snare'], ['event', 'event'], ['film', 'event'],
  ['guitar', 'guitar'], ['studio', 'studio'], ['instruments', 'rail'], ['lineup', 'lineup'],
  ['rsvp', 'rsvp'], ['jams', 'lineup'], ['finale', 'finale'],
];
const ROLE_STEM = { drums: 'drums', bass: 'bass', keys: 'keys', guitar: 'guitar', vocals: 'vox', winds: 'lead', party: 'perc' };
let current = 'hero';
let soloTimer = 0;
let duckTimer = 0; // the band stepped back for an instrument card

/** Crossfade the mix as sections scroll into view. */
export function bindSceneMixer(ScrollTrigger) {
  SECTION_SCENES.forEach(([id, scene]) => {
    const node = document.getElementById(id);
    if (!node) return;
    ScrollTrigger.create({
      trigger: node,
      start: 'top 55%',
      end: 'bottom 45%',
      onToggle: (self) => {
        if (!self.isActive) return;
        current = scene;
        if (!soloTimer && !duckTimer) setScene(scene);
      },
    });
  });
}

/** Alternate two identical keyframe classes on every beat — restarts the animation without a reflow. */
export function startBeatVisuals() {
  const root = document.documentElement;
  let flip = false;
  onStep(({ beat }) => {
    if (!beat) return;
    flip = !flip;
    root.classList.toggle('beat-a', flip);
    root.classList.toggle('beat-b', !flip);
  });
  const meter = document.getElementById('soundToggle');
  let last = -1;
  let lastAt = 0;
  const loop = (now) => {
    if (meter && isGrooveRunning() && now - lastAt > 33) { // ~30 Hz is plenty for a glow
      lastAt = now;
      const v = Math.round(grooveLevel() * 40) / 40;
      if (v !== last) {
        last = v;
        meter.style.setProperty('--level', String(v));
      }
    }
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
}

/**
 * Turn the soundtrack on/off from the nav button.
 * @param {boolean} on
 */
export async function toggleSoundtrack(on) {
  setSound(on);
  if (on) await startGroove(current);
  else {
    stopGroove();
    restSilentSwitch();
  }
  return isSoundOn();
}

/** Start (or keep) the groove after the loader. */
export async function startSoundtrack(scene = 'silent') {
  if (!isSoundOn()) return false;
  return startGroove(scene);
}

/** Snare scene: every separating part answers with a drum hit on the grid. */
export const snareAccent = (sound) => accent(sound, sound === 'crash' ? 0.55 : 0.85);

const NOTES = { pluckLow: 87.31, pluckMid: 174.61, pluckHigh: 329.63 };
let lastAccentAt = 0;
/** Guitar scene: plucks quantised to the next 16th so they sit in the groove (rate-limited for fast scrubbing). */
export function guitarAccent(sound) {
  if (!isSoundOn()) return;
  const now = performance.now();
  if (now - lastAccentAt < 120) return;
  lastAccentAt = now;
  const play = () => {
    if (sound === 'strum') strum([87.31, 130.81, 174.61, 220, 261.63, 329.63], 0.025, 0.24);
    else if (sound === 'tick') blip(1318.5);
    else pluck(NOTES[sound] ?? 174.61, { vol: 0.42, dur: 1.6 });
  };
  window.setTimeout(play, nextStepIn() * 1000);
}

/** After an RSVP: the new player's instrument takes a 2-bar solo, then the mix returns. */
export function celebrateRole(role) {
  if (!isGrooveRunning()) return;
  const stem = ROLE_STEM[role] ?? 'perc';
  const base = SCENES[current] ?? SCENES.hero;
  const ducked = Object.fromEntries(Object.keys(ROLE_STEM).map((r) => [ROLE_STEM[r], (base[ROLE_STEM[r]] ?? 0) * 0.35]));
  setStems({ ...ducked, drums: Math.max(0.6, base.drums ?? 0), [stem]: 1.3, filter: 18000 }, 0.3);
  accent('crash', 0.6);
  clearTimeout(soloTimer);
  soloTimer = window.setTimeout(() => { soloTimer = 0; setScene(current, 1.4); }, 4300);
}

/**
 * Someone tapped an instrument card while the soundtrack plays: drop the band back so the
 * instrument can be heard (it plays its own tempo), then bring the mix back.
 * @param {number} seconds
 */
export function duckFor(seconds) {
  if (!isGrooveRunning() || seconds <= 0) return;
  const base = SCENES[current] ?? SCENES.hero;
  const quiet = Object.fromEntries(Object.keys(base).filter((k) => k !== 'filter').map((k) => [k, (base[k] ?? 0) * 0.15]));
  setStems({ ...quiet, filter: 1800 }, 0.25);
  clearTimeout(duckTimer);
  duckTimer = window.setTimeout(endDuck, seconds * 1000);
}

/** The instrument cards went quiet (rang out or were stopped): bring the band back. */
export function endDuck() {
  if (!duckTimer) return;
  clearTimeout(duckTimer);
  duckTimer = 0;
  if (!soloTimer && isGrooveRunning()) setScene(current, 1.2);
}

export const currentScene = () => current;

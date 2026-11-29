import { startGroove, stopGroove, setScene, setStems, grooveLevel, accent, isGrooveRunning, SCENES } from '../audio/groove.js';
import { setSound, isSoundOn } from '../audio/engine.js';

/*
 * Glue between the page and the groove: which mix plays where, and the sound control's glow.
 * Sound is off until the visitor turns it on.
 */
const SECTION_SCENES = [
  ['hero', 'hero'], ['event', 'event'], ['film', 'event'], ['manifesto', 'manifesto'],
  ['stage', 'lineup'], ['studio', 'studio'], ['rsvp', 'rsvp'], ['jams', 'lineup'], ['finale', 'finale'],
];
const ROLE_STEM = { drums: 'drums', bass: 'bass', keys: 'keys', guitar: 'guitar', vocals: 'vox', winds: 'lead', party: 'perc' };
let current = 'jam';
let soloTimer = 0;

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
        if (!soloTimer) setScene(scene);
      },
    });
  });
}

/** The nav sound control glows with the level of the music (opacity only). */
export function startLevelMeter() {
  const meter = document.getElementById('soundToggle');
  if (!meter) return;
  let last = -1;
  let lastAt = 0;
  const loop = (now) => {
    if (isGrooveRunning() && now - lastAt > 33) { // ~30 Hz is plenty for a glow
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
 * Turn the soundtrack on/off from a sound control.
 * @param {boolean} on
 */
export async function toggleSoundtrack(on) {
  setSound(on);
  if (!on) {
    stopGroove();
    return isSoundOn();
  }
  await startGroove('jam');
  return isSoundOn();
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

export const currentScene = () => current;

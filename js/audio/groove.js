import { getAudio, isSoundOn } from './engine.js';
import { renderDrumKit } from './drumkit.js';
import { ePiano, bass, voxPad, renderGuitar, loadSax, sax } from './band-voices.js';

/*
 * The site's soundtrack: a 4-bar nu-disco/funk loop (Fmaj9 – Em7 – Dm9 – G13, 112 BPM) split into stems.
 * Sections of the page call setScene() so instruments enter and leave as you scroll; the entrance
 * sequence brings each stem in as the matching musician's name appears.
 */
export const BPM = 112;
const STEP = 60 / BPM / 4;
const LOOKAHEAD = 0.2;
const TICK_MS = 25;
const midi = (m) => 440 * 2 ** ((m - 69) / 12);

const CHORDS = [
  { bass: [41, 53], keys: [57, 60, 64, 67], vox: [57, 60, 64], gtr: [69, 72, 77] }, // Fmaj9
  { bass: [40, 52], keys: [55, 59, 62, 64], vox: [55, 59, 64], gtr: [67, 71, 76] }, // Em7
  { bass: [38, 50], keys: [53, 57, 60, 64], vox: [53, 57, 62], gtr: [65, 69, 74] }, // Dm9
  { bass: [43, 55], keys: [53, 59, 64, 69], vox: [53, 59, 64], gtr: [65, 71, 76] }, // G13
];
// [bar, step, midi, lengthInSteps] — the sax hook (only notes we have real samples for)
const HOOK = [
  [0, 2, 76, 2], [0, 4, 79, 1], [0, 6, 81, 2], [0, 9, 79, 1], [0, 10, 76, 3],
  [1, 2, 74, 2], [1, 4, 76, 1], [1, 6, 74, 2], [1, 8, 72, 4],
  [2, 10, 69, 2], [2, 12, 72, 2], [2, 14, 74, 2],
  [3, 0, 76, 5], [3, 8, 79, 1], [3, 10, 76, 2], [3, 12, 74, 2], [3, 14, 72, 2],
];
const SAX_FILES = { 67: 'G4', 69: 'A4', 72: 'C5', 74: 'D5', 76: 'E5', 79: 'G5', 81: 'A5' };
export const STEMS = Object.freeze(['drums', 'perc', 'bass', 'keys', 'guitar', 'vox', 'lead']);
const PUMPED = ['bass', 'keys', 'guitar', 'vox', 'lead'];

/** Mix presets per page section (0 = muted). `filter` is the master low-pass cutoff in Hz. */
export const SCENES = Object.freeze({
  silent: { drums: 0, perc: 0, bass: 0, keys: 0, guitar: 0, vox: 0, lead: 0, filter: 18000 },
  loader: { drums: 0, perc: 0.5, bass: 0, keys: 0.8, guitar: 0, vox: 0.6, lead: 0, filter: 1400 },
  hero: { drums: 1.05, perc: 0.9, bass: 1, keys: 0.95, guitar: 0.9, vox: 0.62, lead: 1, filter: 18000 },
  jam: { drums: 1.05, perc: 0.9, bass: 1, keys: 0.95, guitar: 0.9, vox: 0.62, lead: 1, filter: 18000 },
  manifesto: { drums: 0.55, perc: 0.5, bass: 0.9, keys: 1, guitar: 0, vox: 0.9, lead: 0, filter: 5200 },
  snare: { drums: 1.15, perc: 0.9, bass: 0.55, keys: 0.3, guitar: 0, vox: 0, lead: 0, filter: 18000 },
  event: { drums: 1, perc: 0.8, bass: 1, keys: 0.8, guitar: 0.7, vox: 0.6, lead: 0.9, filter: 18000 },
  guitar: { drums: 0.8, perc: 0.6, bass: 0.85, keys: 0.35, guitar: 1.25, vox: 0, lead: 0, filter: 18000 },
  studio: { drums: 1, perc: 0.8, bass: 1, keys: 0.85, guitar: 0.8, vox: 0.5, lead: 0.6, filter: 18000 },
  rail: { drums: 1, perc: 0.9, bass: 1, keys: 0.8, guitar: 0.8, vox: 0.4, lead: 0.8, filter: 18000 },
  lineup: { drums: 1, perc: 0.9, bass: 1, keys: 0.85, guitar: 0.8, vox: 0.7, lead: 0.5, filter: 18000 },
  rsvp: { drums: 0.45, perc: 0.4, bass: 0.75, keys: 1, guitar: 0.2, vox: 0.8, lead: 0, filter: 2600 },
  finale: { drums: 1.05, perc: 1, bass: 1, keys: 0.9, guitar: 0.9, vox: 0.8, lead: 1, filter: 18000 },
});

let g = null; // graph + buffers, built once
let building = null; // in-flight build (so concurrent starts share one graph)
let startToken = 0; // bumps on every start/stop so a stale start can't resurrect a stopped groove
let running = false;
let timer = 0;
let step = 0;
let loop = 0;
let nextTime = 0;
let levels = { ...SCENES.silent };
let sceneName = 'hero';
const listeners = new Set();

async function build(audio) {
  const { ctx } = audio;
  const bus = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 18000;
  filter.Q.value = 0.8;
  const out = ctx.createGain();
  out.gain.value = 0.85;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  bus.connect(filter);
  filter.connect(out);
  out.connect(analyser);
  out.connect(audio.out);

  const pump = ctx.createGain();
  pump.connect(bus);
  const reverb = ctx.createGain();
  reverb.gain.value = 0.5;
  reverb.connect(audio.reverb);
  const delay = ctx.createDelay(1);
  delay.delayTime.value = STEP * 3;
  const fb = ctx.createGain();
  fb.gain.value = 0.32;
  const delayOut = ctx.createGain();
  delayOut.gain.value = 0.28;
  delay.connect(fb);
  fb.connect(delay);
  delay.connect(delayOut);
  delayOut.connect(bus);

  const stems = Object.fromEntries(STEMS.map((name) => {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(PUMPED.includes(name) ? pump : bus);
    return [name, gain];
  }));
  const leadSend = ctx.createGain();
  leadSend.gain.value = 0.55;
  stems.lead.connect(leadSend);
  leadSend.connect(delay);
  const accentBus = ctx.createGain();
  accentBus.gain.value = 0.9;
  accentBus.connect(bus);
  const kit = await renderDrumKit(ctx);
  const guitar = renderGuitar(ctx, CHORDS.map((c) => c.gtr.map(midi)));
  const graph = { ctx, bus, filter, out, analyser, pump, reverb, delay, stems, accentBus, kit, guitar, sax: {}, data: new Uint8Array(analyser.frequencyBinCount) };
  loadSax(ctx, Object.fromEntries(Object.values(SAX_FILES).map((n) => [n, `assets/audio/sax/${n}.mp3`])))
    .then((buffers) => { graph.sax = buffers; });
  return graph;
}

function hit(name, stem, t, vel = 1, send = 0) {
  const buffer = g.kit[name];
  if (!buffer) return;
  const src = g.ctx.createBufferSource();
  src.buffer = buffer;
  const v = g.ctx.createGain();
  v.gain.value = vel;
  src.connect(v);
  v.connect(stem === 'accent' ? g.accentBus : g.stems[stem]);
  if (send) {
    const s = g.ctx.createGain();
    s.gain.value = send;
    v.connect(s);
    s.connect(g.reverb);
  }
  src.start(t);
}

function playBuffer(buffer, dest, t, vel) {
  const src = g.ctx.createBufferSource();
  src.buffer = buffer;
  const v = g.ctx.createGain();
  v.gain.value = vel;
  src.connect(v);
  v.connect(dest);
  src.start(t);
}

function synthLead(freq, t, steps, vel = 1) {
  const ctx = g.ctx;
  const dur = Math.max(STEP * steps * 0.92, 0.05);
  const osc = ctx.createOscillator();
  const bright = ctx.createOscillator();
  osc.type = 'square';
  bright.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, t);
  bright.frequency.setValueAtTime(freq, t);
  bright.detune.setValueAtTime(7, t);
  const mix = ctx.createGain();
  mix.gain.value = 0.4;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(7, t);
  lp.frequency.setValueAtTime(700, t);
  lp.frequency.exponentialRampToValueAtTime(4400, t + 0.03);
  lp.frequency.exponentialRampToValueAtTime(1500, t + dur);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(0.22 * vel, t + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.1 * vel, t + dur * 0.6);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(lp);
  bright.connect(mix);
  mix.connect(lp);
  lp.connect(amp);
  amp.connect(g.stems.lead);
  osc.start(t);
  bright.start(t);
  const end = t + dur + 0.03;
  osc.stop(end);
  bright.stop(end);
}

function schedule(s64, t) {
  const bar = Math.floor(s64 / 16);
  const s = s64 % 16;
  const chord = CHORDS[bar];
  const fill = bar === 3 && s >= 12;

  // drums: four on the floor, a pushed kick, and a fill into every repeat
  if (s % 4 === 0) {
    hit('kick', 'drums', t, 1);
    g.pump.gain.cancelScheduledValues(t);
    g.pump.gain.setValueAtTime(0.74, t);
    g.pump.gain.linearRampToValueAtTime(1, t + 0.16);
  }
  if (s === 10) hit('kick', 'drums', t, 0.62);
  if (s === 4 || s === 12) { hit('snare', 'drums', t, 0.85, 0.22); hit('clap', 'drums', t, 0.8, 0.3); }
  if (fill) hit('snare', 'drums', t, 0.28 + (s - 12) * 0.2, 0.18);
  else if (s === 7 && bar % 2 === 1) hit('snare', 'drums', t, 0.16);
  if (s % 4 === 2) hit('hatOpen', 'drums', t, bar === 3 ? 0.62 : 0.48);
  else if (s % 2 === 0) hit('hatClosed', 'drums', t, 0.2);
  if (bar % 2 === 1 && s >= 14) hit('hatClosed', 'drums', t, 0.28);
  if (s === 0 && bar === 0 && loop % 2 === 0) hit('crash', 'drums', t, 0.55, 0.28);
  // percussion: offbeats only, so the groove moves without a constant hiss
  if (s % 2 === 1) hit('shaker', 'perc', t, s % 4 === 3 ? 0.24 : 0.12);
  if (bar % 2 === 1 && (s === 6 || s === 14)) hit('rim', 'perc', t, 0.42);
  if (bar === 2 && s === 14) hit('clap', 'perc', t, 0.4, 0.2);

  // bass: disco octaves + ghost notes + chromatic approach into the next bar
  const [lo, hi] = chord.bass;
  const B = { 0: [lo, 1], 2: [hi, 0.75], 3: [hi, 0.4], 4: [lo, 0.9], 6: [hi, 0.75], 8: [lo, 0.95], 10: [hi, 0.75], 11: [hi, 0.4], 12: [lo, 0.9], 14: [hi, 0.75] };
  if (B[s]) bass(g.ctx, g.stems.bass, midi(B[s][0]), t, STEP * (B[s][1] < 0.5 ? 0.6 : 1.5), B[s][1]);
  if (s === 15) bass(g.ctx, g.stems.bass, midi(CHORDS[(bar + 1) % 4].bass[0] - 1), t, STEP * 0.9, 0.6);

  // keys: a soft pad hit on the one + syncopated stabs
  const K = { 0: [0.6, 8], 6: [1, 2], 10: [1, 2], 14: [0.8, 1.6] };
  if (K[s] && K[s][0]) {
    chord.keys.forEach((m) => {
      ePiano(g.ctx, g.stems.keys, midi(m), t, STEP * K[s][1], K[s][0]);
    });
  }

  // guitar: open stabs on the offbeats, a mute only on the backbeat — not every 16th
  if (s % 4 === 2) playBuffer(g.guitar.stabs[bar], g.stems.guitar, t, 1);
  else if (s === 4 || s === 12) playBuffer(g.guitar.mute, g.stems.guitar, t, 0.4);

  // vocal "ooh" pad, one chord per bar
  if (s === 0) voxPad(g.ctx, g.stems.vox, chord.vox.map(midi), t, STEP * 15);

  // hook: a synth line that is always there, with the sax on top once its samples arrive.
  // every other loop the last two bars answer an octave up.
  const lift = loop % 2 === 1 && bar >= 2 ? 12 : 0;
  HOOK.filter(([b, st]) => b === bar && st === s).forEach(([, , m, len]) => {
    const buffer = lift ? null : g.sax[SAX_FILES[m]];
    synthLead(midi(m + lift), t, len, buffer ? 0.4 : 1);
    if (buffer) sax(g.ctx, g.stems.lead, buffer, t, STEP * len, 0.85);
  });
}

function tick() {
  if (!g) return;
  // after a main-thread stall, skip what we missed instead of firing a burst of late notes
  if (nextTime < g.ctx.currentTime - 0.05) nextTime = g.ctx.currentTime + 0.02;
  while (nextTime < g.ctx.currentTime + LOOKAHEAD) {
    const s64 = step % 64;
    schedule(s64, nextTime);
    const at = nextTime;
    const info = { step: s64 % 16, bar: Math.floor(s64 / 16), beat: s64 % 4 === 0 };
    if (listeners.size) {
      setTimeout(() => listeners.forEach((fn) => fn(info)), Math.max(0, (at - g.ctx.currentTime) * 1000));
    }
    nextTime += STEP;
    step += 1;
    if (step % 64 === 0) loop += 1;
  }
}

function applyLevels(ramp) {
  if (!g) return;
  const now = g.ctx.currentTime;
  STEMS.forEach((name) => {
    const p = g.stems[name].gain;
    p.cancelScheduledValues(now);
    p.setTargetAtTime(levels[name] ?? 0, now, ramp / 3);
  });
  g.filter.frequency.cancelScheduledValues(now);
  g.filter.frequency.setTargetAtTime(levels.filter ?? 18000, now, ramp / 3);
}

/** Build the band (drum kit, guitar, sax samples). Safe to call repeatedly. */
export async function initGroove() {
  const audio = getAudio();
  if (!audio) return false;
  if (!g) {
    building ??= build(audio);
    g = await building;
  }
  return true;
}

/** Start the loop on the next step (no-op if sound is off). */
export async function startGroove(scene = 'hero') {
  const token = ++startToken;
  const ok = await initGroove();
  if (!ok || token !== startToken || !isSoundOn()) return false;
  if (running) return true;
  running = true;
  step = 0;
  loop = 0;
  nextTime = g.ctx.currentTime + 0.06;
  setScene(scene, 0.05);
  timer = window.setInterval(tick, TICK_MS);
  tick();
  return true;
}

export function stopGroove() {
  startToken += 1;
  running = false;
  clearInterval(timer);
  if (g) STEMS.forEach((name) => g.stems[name].gain.setTargetAtTime(0, g.ctx.currentTime, 0.05));
}

export const isGrooveRunning = () => running;

/**
 * Crossfade to a named mix (see SCENES).
 * @param {keyof SCENES | string} name
 * @param {number} [ramp] seconds
 */
export function setScene(name, ramp = 1.2) {
  sceneName = SCENES[name] ? name : 'hero';
  levels = { ...SCENES[sceneName] };
  applyLevels(ramp);
}

/**
 * Override individual stem levels on top of the current mix (entrance sequence).
 * @param {Partial<Record<string, number>>} overrides
 * @param {number} [ramp]
 */
export function setStems(overrides, ramp = 0.4) {
  levels = { ...levels, ...overrides };
  applyLevels(ramp);
}

/** Subscribe to steps (16ths) — for visuals that pulse in time. @returns {() => void} unsubscribe */
export function onStep(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Current output level 0..1 (for audio-reactive visuals). */
export function grooveLevel() {
  if (!g || !running) return 0;
  g.analyser.getByteFrequencyData(g.data);
  let sum = 0;
  for (let i = 0; i < 24; i += 1) sum += g.data[i];
  return sum / (24 * 255);
}

/** Seconds until the next 16th (for quantising one-shot hits). */
export function nextStepIn() {
  return g && running ? Math.max(0, nextTime - g.ctx.currentTime) : 0;
}

/** Quantised one-shot drum hit through the drums stem (e.g. exploded-snare parts). */
export function accent(name = 'snare', vel = 0.8) {
  if (!g || !running) return;
  hit(name, 'accent', g.ctx.currentTime + nextStepIn(), vel, 0.3);
}

// Pause with the tab; pick up where the page left off when it comes back.
let paused = null; // { scene, levels } while the tab is hidden
function resumeFromHide() {
  if (!paused || document.hidden) return;
  const snapshot = paused;
  Promise.resolve(g.ctx.resume?.())
    .then(() => startGroove(snapshot.scene))
    .then((ok) => {
      if (!ok) throw new Error('groove did not restart');
      paused = null;
      levels = { ...snapshot.levels }; // exact mix (incl. entrance overrides), not just the preset
      applyLevels(0.3);
    })
    .catch(() => {
      // iOS may need a fresh gesture after an interruption: retry on the next tap
      if (isSoundOn()) window.addEventListener('pointerdown', resumeFromHide, { once: true });
    });
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (!g) return;
  if (document.hidden && running) {
    paused = { scene: sceneName, levels: { ...levels } };
    stopGroove();
    g.ctx.suspend?.().catch(() => {});
  } else if (!document.hidden) {
    resumeFromHide();
  }
});

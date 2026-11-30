import { getAudio } from './engine.js';

let forced = null;
/** Where these synth voices play: the soundtrack (only when it's on), or a bus handed in by withAudio. */
const current = () => forced ?? getAudio();

/**
 * Run synth calls on a given output (e.g. the always-audible stage bus) instead of the soundtrack.
 * Every voice here schedules synchronously, so the override only lives for this call.
 * @param {{ ctx: AudioContext, out: AudioNode, reverb: AudioNode, noise: AudioBuffer }} audio
 * @param {() => void} fn
 */
export function withAudio(audio, fn) {
  forced = audio;
  try {
    fn();
  } finally {
    forced = null;
  }
}

/** Envelope helper: quick attack, exponential release. */
function envGain(ctx, t, peak, attack, release) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  return g;
}

function route(audio, node, wet = true) {
  node.connect(audio.out);
  if (wet) node.connect(audio.reverb);
}

/** Karplus–Strong plucked string. */
export function pluck(freq, { dur = 2.4, vol = 0.45, bright = 3600, delay = 0 } = {}) {
  const audio = current();
  if (!audio) return;
  const { ctx } = audio;
  const sr = ctx.sampleRate;
  const period = Math.max(2, Math.round(sr / freq));
  const total = Math.round(sr * dur);
  const buffer = ctx.createBuffer(1, total, sr);
  const out = buffer.getChannelData(0);
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i += 1) ring[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / period);
  const damp = 0.996 - freq / 32000;
  let ptr = 0;
  for (let i = 0; i < total; i += 1) {
    const next = (ptr + 1) % period;
    out[i] = ring[ptr];
    ring[ptr] = 0.5 * (ring[ptr] + ring[next]) * damp;
    ptr = next;
  }
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(bright, t);
  lp.frequency.exponentialRampToValueAtTime(700, t + dur * 0.9);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(lp);
  lp.connect(g);
  route(audio, g);
  src.start(t);
}

/** Fmaj9-family strum — in key with the site groove (C major). */
export function strum(chord = [87.31, 130.81, 174.61, 220, 261.63, 329.63], spread = 0.03, vol = 0.3) {
  chord.forEach((f, i) => pluck(f, { vol, delay: i * spread }));
}

function osc(audio, { type, freq, t, dur, vol, detune = 0, wet = true, filter = 0 }) {
  const { ctx } = audio;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.detune.value = detune;
  const g = envGain(ctx, t, vol, 0.012, dur);
  if (filter) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = filter;
    o.connect(lp);
    lp.connect(g);
  } else {
    o.connect(g);
  }
  route(audio, g, wet);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noiseHit(audio, { t, dur, vol, type, freq, q = 0.8 }) {
  const { ctx } = audio;
  const src = ctx.createBufferSource();
  src.buffer = audio.noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = envGain(ctx, t, vol, 0.002, dur);
  src.connect(f);
  f.connect(g);
  route(audio, g, type !== 'highpass');
  src.start(t);
  src.stop(t + dur + 0.05);
}

function kick(audio, t, vol = 0.7) {
  const { ctx } = audio;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.14);
  const g = envGain(ctx, t, vol, 0.002, 0.32);
  o.connect(g);
  route(audio, g, false);
  o.start(t);
  o.stop(t + 0.4);
}

const snare = (audio, t) => { noiseHit(audio, { t, dur: 0.18, vol: 0.32, type: 'bandpass', freq: 1800 }); osc(audio, { type: 'triangle', freq: 190, t, dur: 0.1, vol: 0.18, wet: false }); };
const hat = (audio, t, vol = 0.08) => noiseHit(audio, { t, dur: 0.05, vol, type: 'highpass', freq: 8000 });
const crash = (audio, t) => noiseHit(audio, { t, dur: 1.4, vol: 0.16, type: 'highpass', freq: 5200, q: 0.4 });

/** Short rock fill ending on a crash. */
export function drumFill() {
  const audio = current();
  if (!audio) return;
  const t = audio.ctx.currentTime + 0.02;
  const step = 0.11;
  kick(audio, t); hat(audio, t);
  hat(audio, t + step);
  snare(audio, t + step * 2); hat(audio, t + step * 2);
  kick(audio, t + step * 3);
  kick(audio, t + step * 4); hat(audio, t + step * 4);
  snare(audio, t + step * 5); snare(audio, t + step * 5.5);
  snare(audio, t + step * 6); snare(audio, t + step * 6.5);
  kick(audio, t + step * 7.5, 0.8); crash(audio, t + step * 7.5);
}

/** Warm electric-piano style chord. */
export function keysChord(freqs = [174.61, 220, 261.63, 329.63, 392]) {
  const audio = current();
  if (!audio) return;
  const t = audio.ctx.currentTime + 0.02;
  freqs.forEach((f, i) => {
    osc(audio, { type: 'triangle', freq: f, t: t + i * 0.012, dur: 1.9, vol: 0.09, detune: -6, filter: 2400 });
    osc(audio, { type: 'sine', freq: f * 2, t: t + i * 0.012, dur: 1.1, vol: 0.035, detune: 5 });
  });
}

/** Sung "aah" using two formant filters on a vibrato sawtooth. */
export function vocalAah(freqs = [220, 261.63, 329.63]) {
  const audio = current();
  if (!audio) return;
  const { ctx } = audio;
  const t = ctx.currentTime + 0.02;
  freqs.forEach((freq, i) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.4;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = freq * 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(o.frequency);
    const g = envGain(ctx, t + i * 0.08, 0.11, 0.25, 1.6);
    [800, 1150].forEach((formant) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = formant;
      bp.Q.value = 6;
      o.connect(bp);
      bp.connect(g);
    });
    route(audio, g);
    o.start(t);
    lfo.start(t);
    o.stop(t + 2.1);
    lfo.stop(t + 2.1);
  });
}

/** Saxophone lick (A minor / C major pentatonic, in key with the groove). */
export function saxLick() {
  const audio = current();
  if (!audio) return;
  const t = audio.ctx.currentTime + 0.02;
  [[440, 0, 0.16], [523.25, 0.14, 0.16], [587.33, 0.28, 0.14], [659.25, 0.42, 0.3], [783.99, 0.75, 0.16], [659.25, 0.92, 0.14], [587.33, 1.06, 0.14], [523.25, 1.2, 0.6]]
    .forEach(([f, at, d]) => osc(audio, { type: 'sawtooth', freq: f, t: t + at, dur: d, vol: 0.1, filter: 1900 }));
}

/** Deep bass groove. */
export function bassLine() {
  [[43.65, 0], [87.31, 0.2], [43.65, 0.4], [87.31, 0.6], [82.41, 0.8], [73.42, 1.0]]
    .forEach(([f, d]) => pluck(f, { vol: 0.65, bright: 900, dur: 1.2, delay: d }));
}

/** Crowd swell + major chord. */
export function crowdCheer() {
  const audio = current();
  if (!audio) return;
  const t = audio.ctx.currentTime + 0.02;
  noiseHit(audio, { t, dur: 1.6, vol: 0.2, type: 'bandpass', freq: 1300, q: 0.5 });
  keysChord([261.63, 329.63, 392, 523.25]);
}

/** Happy birthday melody on the keys voice. */
export function birthdaySong() {
  const audio = current();
  if (!audio) return;
  const t = audio.ctx.currentTime + 0.05;
  const beat = 0.36;
  [[392, 0, 0.6], [392, 0.75, 0.25], [440, 1, 1], [392, 2, 1], [523.25, 3, 1], [493.88, 4, 2],
    [392, 6, 0.6], [392, 6.75, 0.25], [440, 7, 1], [392, 8, 1], [587.33, 9, 1], [523.25, 10, 2]]
    .forEach(([f, at, len]) => {
      osc(audio, { type: 'triangle', freq: f, t: t + at * beat, dur: len * beat * 1.1, vol: 0.16, filter: 3000 });
      osc(audio, { type: 'sine', freq: f / 2, t: t + at * beat, dur: len * beat, vol: 0.06, wet: false });
    });
}

/** Tiny UI blip. */
export function blip(freq = 880) {
  const audio = current();
  if (!audio) return;
  osc(audio, { type: 'sine', freq, t: audio.ctx.currentTime, dur: 0.18, vol: 0.08 });
}

/** @type {Record<string, () => void>} */
export const ROLE_SOUNDS = Object.freeze({
  guitar: () => strum(),
  bass: bassLine,
  drums: drumFill,
  keys: () => keysChord(),
  vocals: () => vocalAah(),
  winds: saxLick,
  party: crowdCheer
});

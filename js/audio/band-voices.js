/*
 * Melodic voices for the groove: FM electric piano, disco bass, "ooh" vocal pad,
 * pre-rendered muted funk guitar, and a sampler for the real saxophone notes.
 */

function adsr(ctx, t, { peak, attack, decay = 0.25, sustain = 0.6, release = 0.12, dur }) {
  const g = ctx.createGain();
  const end = t + Math.max(attack + 0.01, dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setTargetAtTime(peak * sustain, t + attack, decay / 3);
  g.gain.setTargetAtTime(0.0001, end, release / 3);
  return { gain: g, stop: end + release * 2 };
}

/** 2-operator FM "Rhodes": bell-like attack from a fast-decaying modulation index. */
export function ePiano(ctx, dest, freq, t, dur, vel = 1) {
  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const tine = ctx.createOscillator();
  const modGain = ctx.createGain();
  const tineGain = ctx.createGain();
  car.frequency.value = freq;
  mod.frequency.value = freq;
  tine.frequency.value = freq * 14;
  modGain.gain.setValueAtTime(freq * 2.4 * vel, t);
  modGain.gain.exponentialRampToValueAtTime(freq * 0.25, t + 0.7);
  tineGain.gain.setValueAtTime(freq * 0.5 * vel, t);
  tineGain.gain.exponentialRampToValueAtTime(1, t + 0.06);
  mod.connect(modGain);
  tine.connect(tineGain);
  modGain.connect(car.frequency);
  tineGain.connect(car.frequency);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 3400;
  const { gain, stop } = adsr(ctx, t, { peak: 0.16 * vel, attack: 0.004, decay: 0.9, sustain: 0.45, release: 0.25, dur });
  car.connect(lp);
  lp.connect(gain);
  gain.connect(dest);
  [car, mod, tine].forEach((o) => { o.start(t); o.stop(stop); });
}

/** Plucky disco bass: saw + sine sub through an enveloped resonant low-pass. */
export function bass(ctx, dest, freq, t, dur, vel = 1) {
  const saw = ctx.createOscillator();
  const sub = ctx.createOscillator();
  saw.type = 'sawtooth';
  saw.frequency.value = freq;
  sub.frequency.value = freq;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 5;
  lp.frequency.setValueAtTime(220 + 1300 * vel, t);
  lp.frequency.exponentialRampToValueAtTime(230, t + 0.2);
  const subGain = ctx.createGain();
  subGain.gain.value = 0.9;
  const { gain, stop } = adsr(ctx, t, { peak: 0.34 * vel, attack: 0.004, decay: 0.3, sustain: 0.7, release: 0.06, dur });
  saw.connect(lp);
  sub.connect(subGain);
  subGain.connect(gain);
  lp.connect(gain);
  gain.connect(dest);
  [saw, sub].forEach((o) => { o.start(t); o.stop(stop); });
}

/** Soft "ooh" choir pad: detuned saws through two vowel formants, gentle vibrato. */
export function voxPad(ctx, dest, freqs, t, dur) {
  const f1 = ctx.createBiquadFilter();
  const f2 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.frequency.value = 420;
  f1.Q.value = 3.5;
  f2.type = 'bandpass';
  f2.frequency.value = 950;
  f2.Q.value = 5;
  const { gain, stop } = adsr(ctx, t, { peak: 0.22, attack: 0.35, decay: 1, sustain: 0.85, release: 0.6, dur });
  f1.connect(gain);
  f2.connect(gain);
  gain.connect(dest);
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.2;
  lfo.start(t);
  lfo.stop(stop);
  freqs.forEach((freq) => {
    [-6, 6].forEach((cents) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      o.detune.value = cents;
      const vib = ctx.createGain();
      vib.gain.value = freq * 0.006;
      lfo.connect(vib);
      vib.connect(o.frequency);
      o.connect(f1);
      o.connect(f2);
      o.start(t);
      o.stop(stop);
    });
  });
}

/** Karplus–Strong into a buffer (offline, once). */
function ksBuffer(ctx, freqs, seconds, damping, spread = 0.008) {
  const sr = ctx.sampleRate;
  const len = Math.ceil(sr * seconds);
  const buffer = ctx.createBuffer(1, len, sr);
  const out = buffer.getChannelData(0);
  freqs.forEach((freq, n) => {
    const period = Math.max(2, Math.round(sr / freq));
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i += 1) ring[i] = Math.random() * 2 - 1;
    const offset = Math.round(n * spread * sr);
    let p = 0;
    for (let i = offset; i < len; i += 1) {
      const next = (p + 1) % period;
      out[i] += ring[p] * 0.22;
      ring[p] = 0.5 * (ring[p] + ring[next]) * damping;
      p = next;
    }
  });
  return buffer;
}

/**
 * Funk guitar: one bright chord stab per chord + a muted "chk".
 * @param {BaseAudioContext} ctx
 * @param {number[][]} chords
 */
export function renderGuitar(ctx, chords) {
  return {
    stabs: chords.map((freqs) => ksBuffer(ctx, freqs, 0.32, 0.986)),
    mute: ksBuffer(ctx, [196, 246.94, 293.66, 392], 0.07, 0.9, 0.003),
  };
}

/** Real saxophone samples (CC-BY 3.0, nbrosowsky/tonejs-instruments). */
export async function loadSax(ctx, notes) {
  const entries = await Promise.all(Object.entries(notes).map(async ([name, url]) => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.arrayBuffer();
      const buffer = await new Promise((resolve, reject) => {
        const p = ctx.decodeAudioData(data, resolve, reject);
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      });
      return [name, buffer];
    } catch (error) {
      console.warn('[sax] sample unavailable', name, error);
      return [name, null];
    }
  }));
  return Object.fromEntries(entries.filter(([, b]) => b));
}

/** Play one sax note with a breath-like envelope. */
export function sax(ctx, dest, buffer, t, dur, vel = 1) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const { gain, stop } = adsr(ctx, t, { peak: 0.5 * vel, attack: 0.03, decay: 0.5, sustain: 0.8, release: 0.18, dur });
  src.connect(gain);
  gain.connect(dest);
  src.start(t, 0.02);
  src.stop(Math.min(stop, t + buffer.duration));
}

/*
 * A sung "aah", made from scratch: a glottal-like buzz (two slightly detuned saws, tilted down
 * like a real voice) through five vowel formants, with a breath of noise, a little scoop into
 * the first note, legato glides between notes and a vibrato that blooms on held notes.
 */
const VOWELS = Object.freeze({
  // [frequency Hz, bandwidth Hz, level dB] — female / alto voice
  aa: [[800, 80, 0], [1150, 90, -5], [2900, 120, -22], [3900, 130, -27], [4950, 140, -40]],
  oo: [[450, 70, 0], [800, 80, -10], [2830, 100, -30], [3800, 120, -34], [4950, 120, -50]],
});
const dbToGain = (db) => 10 ** (db / 20);
const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);

function formantBank(ctx, input, out, vowel, morphFrom, t) {
  VOWELS[vowel].forEach(([f, bw, db], i) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const start = morphFrom ? VOWELS[morphFrom][i] : [f, bw];
    bp.frequency.setValueAtTime(start[0], t);
    bp.frequency.setTargetAtTime(f, t + 0.03, 0.06); // "ooh" opening into "aah"
    bp.Q.value = f / bw;
    const level = ctx.createGain();
    level.gain.value = dbToGain(db) * (1 + i * 0.6); // narrow high formants need a little help
    input.connect(bp);
    bp.connect(level);
    level.connect(out);
  });
}

/**
 * Sing a legato line.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {Array<[number, number, number]>} notes  [midi, start (s, from t0), length (s)]
 * @param {{ t0: number, gain?: number, vowel?: 'aa' | 'oo', vibratoRate?: number, breath?: number, noise?: AudioBuffer }} o
 * @returns {{ end: number, stop: (t: number) => void }} end: when the voice has faded out (ctx time)
 */
export function sing(ctx, dest, notes, { t0, gain = 0.5, vowel = 'aa', vibratoRate = 5.5, breath = 0.04, noise }) {
  if (!notes.length) return { end: t0, stop: () => {} };
  const first = notes[0];
  const last = notes[notes.length - 1];
  const start = t0 + first[1];
  const end = t0 + last[1] + last[2];
  const release = 0.35;

  const saws = [-5, 5].map((cents) => {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.detune.value = cents;
    return o;
  });
  // the melody: scoop into the first note, then glide note to note
  saws.forEach((o) => {
    o.frequency.setValueAtTime(midiHz(first[0]) * 2 ** (-70 / 1200), start);
    o.frequency.setTargetAtTime(midiHz(first[0]), start + 0.01, 0.05);
    notes.slice(1).forEach(([m, at]) => o.frequency.setTargetAtTime(midiHz(m), t0 + at - 0.02, 0.028));
  });

  // vibrato that only blooms once a note is held
  const lfo = ctx.createOscillator();
  lfo.frequency.value = vibratoRate;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, start);
  notes.forEach(([, at, len]) => {
    const s = t0 + at;
    depth.gain.setTargetAtTime(0, s, 0.03);
    if (len > 0.45) depth.gain.setTargetAtTime(24, s + 0.28, 0.18);
  });
  lfo.connect(depth);
  saws.forEach((o) => depth.connect(o.detune));

  // a real voice loses ~12 dB per octave: saw (−6) + a soft low-pass (−6)
  const tilt = ctx.createBiquadFilter();
  tilt.type = 'lowpass';
  tilt.frequency.value = 1100;
  tilt.Q.value = 0.4;
  saws.forEach((o) => o.connect(tilt));

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.09);
  // tiny dips between notes so syllables read, a swell on the long ones
  notes.slice(1).forEach(([, at]) => {
    amp.gain.setTargetAtTime(gain * 0.78, t0 + at - 0.03, 0.015);
    amp.gain.setTargetAtTime(gain, t0 + at + 0.02, 0.04);
  });
  amp.gain.setTargetAtTime(gain * 1.08, end - Math.min(0.8, last[2] * 0.6), 0.3);
  amp.gain.setTargetAtTime(0.0001, end, release / 3);
  formantBank(ctx, tilt, amp, vowel, 'oo', start);

  let air = null;
  if (noise && breath > 0) { // breath, shaped by the same mouth
    air = ctx.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    const airGain = ctx.createGain();
    airGain.gain.value = breath;
    air.connect(airGain);
    formantBank(ctx, airGain, amp, vowel, null, start);
    air.start(start);
    air.stop(end + release * 2);
  }
  amp.connect(dest);

  const stopAt = end + release * 2 + 0.05;
  const sources = [...saws, lfo];
  sources.forEach((o) => { o.start(start); o.stop(stopAt); });
  if (air) sources.push(air);
  return {
    end: stopAt,
    stop(t) {
      sources.forEach((o) => { try { o.stop(Math.max(t, start)); } catch { /* already stopped */ } });
    },
  };
}

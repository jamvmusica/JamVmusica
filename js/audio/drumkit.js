/*
 * Drum kit rendered once into AudioBuffers with an OfflineAudioContext.
 * Playing buffers at runtime is far cheaper (and steadier) than building
 * oscillator graphs for every 16th note.
 */

function noise(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function env(ctx, peak, attack, decay, t = 0) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
}

function filter(ctx, type, frequency, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

function noiseVoice(ctx, out, { t = 0, len, chain, peak, attack = 0.001, decay }) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx, len);
  const g = env(ctx, peak, attack, decay, t);
  let node = src;
  chain.forEach((f) => { node.connect(f); node = f; });
  node.connect(g);
  g.connect(out);
  src.start(t);
}

const METAL = [2, 3, 4.16, 5.43, 6.79, 8.21].map((r) => r * 40);

function metal(ctx, out, { decay, peak }) {
  const hp = filter(ctx, 'highpass', 7200);
  const bp = filter(ctx, 'bandpass', 10500, 0.9);
  const g = env(ctx, peak, 0.001, decay);
  bp.connect(hp);
  hp.connect(g);
  g.connect(out);
  METAL.forEach((f) => {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = f;
    o.connect(bp);
    o.start(0);
    o.stop(decay + 0.05);
  });
}

const VOICES = {
  kick: [0.5, (ctx, out) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, 0);
    o.frequency.exponentialRampToValueAtTime(46, 0.11);
    const g = env(ctx, 1, 0.002, 0.44);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i += 1) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 1.8);
    }
    shaper.curve = curve;
    o.connect(g);
    g.connect(shaper);
    shaper.connect(out);
    o.start(0);
    o.stop(0.5);
    noiseVoice(ctx, out, { len: 0.02, chain: [filter(ctx, 'highpass', 2800)], peak: 0.35, decay: 0.012 });
  }],
  snare: [0.32, (ctx, out) => {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(205, 0);
    o.frequency.exponentialRampToValueAtTime(165, 0.08);
    const g = env(ctx, 0.55, 0.001, 0.11);
    o.connect(g);
    g.connect(out);
    o.start(0);
    o.stop(0.2);
    noiseVoice(ctx, out, { len: 0.3, chain: [filter(ctx, 'bandpass', 1900, 0.8)], peak: 0.75, decay: 0.2 });
    noiseVoice(ctx, out, { len: 0.2, chain: [filter(ctx, 'highpass', 5200)], peak: 0.35, decay: 0.11 });
  }],
  clap: [0.4, (ctx, out) => {
    [0, 0.011, 0.023].forEach((t) => noiseVoice(ctx, out, { t, len: 0.05, chain: [filter(ctx, 'bandpass', 1250, 1.3)], peak: 0.8, decay: 0.012 }));
    noiseVoice(ctx, out, { t: 0.03, len: 0.35, chain: [filter(ctx, 'bandpass', 1150, 1.1)], peak: 0.55, decay: 0.2 });
  }],
  rim: [0.08, (ctx, out) => {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 1750;
    const g = env(ctx, 0.35, 0.0005, 0.025);
    const bp = filter(ctx, 'bandpass', 2200, 2);
    o.connect(bp);
    bp.connect(g);
    g.connect(out);
    o.start(0);
    o.stop(0.06);
  }],
  hatClosed: [0.1, (ctx, out) => metal(ctx, out, { decay: 0.045, peak: 0.5 })],
  hatOpen: [0.4, (ctx, out) => metal(ctx, out, { decay: 0.3, peak: 0.42 })],
  shaker: [0.12, (ctx, out) => noiseVoice(ctx, out, {
    len: 0.12, chain: [filter(ctx, 'highpass', 6500), filter(ctx, 'bandpass', 9000, 0.6)], peak: 0.5, attack: 0.012, decay: 0.06,
  })],
  crash: [1.9, (ctx, out) => {
    metal(ctx, out, { decay: 1.7, peak: 0.28 });
    noiseVoice(ctx, out, { len: 1.9, chain: [filter(ctx, 'highpass', 4200)], peak: 0.35, decay: 1.6 });
  }],
};

/**
 * Render every drum voice into an AudioBuffer.
 * @param {BaseAudioContext} live  the running context (for sample rate)
 * @returns {Promise<Record<string, AudioBuffer>>}
 */
export async function renderDrumKit(live) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return {};
  const entries = await Promise.all(Object.entries(VOICES).map(async ([name, [seconds, build]]) => {
    try {
      const ctx = new Offline(1, Math.ceil(live.sampleRate * seconds), live.sampleRate);
      const out = ctx.createGain();
      out.connect(ctx.destination);
      build(ctx, out);
      return [name, await ctx.startRendering()];
    } catch (error) {
      console.warn('[drumkit] render failed', name, error);
      return [name, null];
    }
  }));
  return Object.fromEntries(entries.filter(([, buffer]) => buffer));
}

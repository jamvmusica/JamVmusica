/*
 * Recorded instrument samples: fetched early (bytes only — no AudioContext before a tap),
 * decoded once on first use, then played with a per-note envelope and pitch shift.
 */
const bytes = new Map(); // url → Promise<ArrayBuffer | null>
const decoded = new WeakMap(); // ctx → Map<url, Promise<AudioBuffer | null>>

function fetchBytes(url) {
  if (!bytes.has(url)) {
    bytes.set(url, fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .catch((error) => {
        console.warn('[sampler] could not fetch', url, error);
        bytes.delete(url); // let a later attempt retry (e.g. after the connection is back)
        return null;
      }));
  }
  return bytes.get(url);
}

/** Start downloading (no decoding, no audio context). @returns {Promise<ArrayBuffer | null>[]} */
export function prefetch(urls) {
  return urls.map(fetchBytes);
}

function decode(ctx, data) {
  return new Promise((resolve, reject) => {
    // Safari before 14.1 only has the callback form; newer browsers return a promise too
    const p = ctx.decodeAudioData(data, resolve, reject);
    if (p && typeof p.then === 'function') p.then(resolve, reject);
  });
}

/**
 * @param {BaseAudioContext} ctx
 * @param {string} url
 * @returns {Promise<AudioBuffer | null>}
 */
export function load(ctx, url) {
  if (!decoded.has(ctx)) decoded.set(ctx, new Map());
  const cache = decoded.get(ctx);
  if (!cache.has(url)) {
    cache.set(url, fetchBytes(url)
      .then((data) => (data ? decode(ctx, data.slice(0)) : null))
      .catch((error) => {
        console.warn('[sampler] could not decode', url, error);
        return null;
      })
      .then((buffer) => {
        if (!buffer) cache.delete(url);
        return buffer;
      }));
  }
  return cache.get(url);
}

/**
 * Decode a named set: { name: url } → { name: AudioBuffer } (missing ones are left out).
 * @returns {Promise<Record<string, AudioBuffer>>}
 */
export async function loadBank(ctx, urls) {
  const entries = await Promise.all(Object.entries(urls).map(async ([name, url]) => [name, await load(ctx, url)]));
  return Object.fromEntries(entries.filter(([, buffer]) => buffer));
}

/**
 * Pick the recorded note nearest to `midi` and the playback rate that retunes it.
 * @param {Record<string, AudioBuffer>} bank  keyed by MIDI number
 * @param {number} midi
 * @returns {{ buffer: AudioBuffer, rate: number } | null}
 */
export function nearest(bank, midi) {
  const keys = Object.keys(bank).map(Number);
  if (!keys.length) return null;
  const best = keys.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a));
  return { buffer: bank[best], rate: 2 ** ((midi - best) / 12) };
}

/**
 * Play a buffer once.
 * @param {BaseAudioContext} ctx
 * @param {AudioNode} dest
 * @param {AudioBuffer} buffer
 * @param {{ at: number, rate?: number, gain?: number, dur?: number, release?: number, attack?: number, detune?: number, scoop?: number }} o
 *   dur: seconds before the release starts (default: the whole sample); scoop: cents to slide up from
 * @returns {{ choke: (t: number) => void, stop: (t: number) => void }} choke: cut the note short
 *   (another strum on the same string); stop: silence it for good (the part was stopped)
 */
export function playSample(ctx, dest, buffer, { at, rate = 1, gain = 1, dur, release = 0.08, attack = 0.002, detune = 0, scoop = 0 }) {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.setValueAtTime(rate, at);
  if (src.detune) {
    src.detune.setValueAtTime(detune - scoop, at);
    if (scoop) src.detune.setTargetAtTime(detune, at + 0.01, 0.035);
  }
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.linearRampToValueAtTime(gain, at + attack);
  const length = buffer.duration / rate;
  const end = Math.min(length, dur ?? length);
  if (end < length) amp.gain.setTargetAtTime(0.0001, at + end, release / 3);
  src.connect(amp);
  amp.connect(dest);
  src.start(at);
  src.stop(at + Math.min(length, end + release * 2) + 0.02);
  return {
    choke(t) {
      amp.gain.cancelScheduledValues(t);
      amp.gain.setTargetAtTime(0.0001, t, 0.012);
    },
    stop(t) {
      try { src.stop(Math.max(t, at)); } catch { /* already stopped */ }
    },
  };
}

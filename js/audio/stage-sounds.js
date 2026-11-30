import { getStage, restSilentSwitch } from './engine.js';
import { prefetch, loadBank, nearest, playSample } from './sampler.js';
import { sing } from './voice.js';
import {
  BANKS, CHORDS, GUITAR, BASS, KEYS, SAX, DRUMS, VOCALS, CLAPS, S16, LAND, strumNotes, startAt, partLength, createPartTracker,
} from './stage-parts.js';
import { ROLE_SOUNDS, withAudio } from './instruments.js';

/*
 * The instrument cards: tap one and that instrument plays a bar, recorded (guitar, bass, piano,
 * drums, sax, claps) or sung by the voice synth. Tap more and they come in together, in time.
 * Plays whether or not the site's soundtrack is on: the visitor asked for it.
 */
const WET = Object.freeze({ guitar: 0.22, bass: 0.05, keys: 0.3, winds: 0.32, drums: 0.12, vocals: 0.42, party: 0.25 });
const FALLBACK_SECONDS = 2.4;
const DOUBLE_TAP_MS = 350; // a second tap this soon is the same tap (a bouncy finger), not "stop"
const tracker = createPartTracker(); // role → the part starting / playing (bus, voices, end)
const endTimers = new Map();
let clock = null;
let onIdle = () => {};

/** Called whenever the last playing instrument has stopped or rung out. */
export function onStageIdle(fn) {
  onIdle = fn;
}

const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1500 }) : window.setTimeout(fn, 250));

/** Download the recordings, one instrument at a time (no audio context, no sound). */
export function prefetchStage() {
  if (navigator.connection?.saveData) return; // data saver: the first tap fetches only what it needs
  const queue = Object.values(BANKS).map((bank) => Object.values(bank)).filter((urls) => urls.length);
  const next = () => {
    const urls = queue.shift();
    if (urls) Promise.all(prefetch(urls)).finally(next);
  };
  next();
}

let warmed = false;
/** After the first tap: decode the other instruments quietly, one by one, so later taps are instant. */
function warmOthers(ctx) {
  if (warmed) return;
  warmed = true;
  const queue = Object.values(BANKS).filter((bank) => Object.keys(bank).length);
  const next = () => {
    const bank = queue.shift();
    if (bank) loadBank(ctx, bank).finally(() => idle(next));
  };
  idle(next);
}

function bus(stage, role) {
  const { ctx } = stage;
  const out = ctx.createGain();
  out.connect(stage.out);
  const send = ctx.createGain();
  send.gain.value = WET[role] ?? 0.2;
  out.connect(send);
  send.connect(stage.reverb);
  return {
    out,
    disconnect() {
      out.disconnect();
      send.disconnect();
    },
  };
}

/* ---------- the parts: each schedules its notes and collects them in `voices` ---------- */
function guitar(ctx, out, bank, t0, voices) {
  const strings = new Map(); // string → the note still ringing on it
  GUITAR.forEach(([step, dir, chord, vel]) => {
    strumNotes(CHORDS[chord], dir, vel).forEach(({ midi, offset, gain, string }) => {
      const pick = nearest(bank, midi);
      if (!pick) return;
      const at = t0 + step * S16 + offset;
      strings.get(string)?.choke(at); // a new stroke stops what the string was doing
      const note = playSample(ctx, out, pick.buffer, { at, rate: pick.rate, gain: gain * 0.34, release: 0.12 });
      strings.set(string, note);
      voices.push(note);
    });
  });
}

function bass(ctx, out, bank, t0, voices) {
  BASS.forEach(([midi, step, len, vel]) => {
    const pick = nearest(bank, midi);
    if (pick) voices.push(playSample(ctx, out, pick.buffer, { at: t0 + step * S16, rate: pick.rate, gain: 0.85 * vel, dur: len * S16 * 0.92, release: 0.07 }));
  });
}

function keys(ctx, out, bank, t0, voices) {
  KEYS.forEach(([notes, step, len, vel]) => notes.forEach((midi, k) => {
    const pick = nearest(bank, midi);
    const roll = step === 0 || step === LAND ? 0.028 : 0.006;
    if (pick) voices.push(playSample(ctx, out, pick.buffer, { at: t0 + step * S16 + k * roll, rate: pick.rate, gain: 0.3 * vel, dur: len * S16, release: 0.35 }));
  }));
}

function winds(ctx, out, bank, t0, voices) {
  SAX.forEach(([midi, step, len, vel]) => {
    const pick = nearest(bank, midi);
    if (pick) {
      voices.push(playSample(ctx, out, pick.buffer, {
        at: t0 + step * S16, rate: pick.rate, gain: 0.62 * vel, dur: len * S16 * 0.96, attack: 0.025, release: 0.12, scoop: 45,
      }));
    }
  });
}

function drums(ctx, out, bank, t0, voices) {
  DRUMS.forEach(([sound, step, vel]) => {
    const buffer = bank[sound];
    // humanise a touch: real drummers are never exactly on the grid or at the same strength
    const at = t0 + step * S16 + (step ? (Math.random() - 0.5) * 0.008 : 0);
    if (buffer) voices.push(playSample(ctx, out, buffer, { at, gain: 0.8 * vel * (0.92 + Math.random() * 0.08), rate: 0.99 + Math.random() * 0.02 }));
  });
}

function vocals(ctx, out, bank, t0, voices, stage) {
  const line = (notes) => notes.map(([m, step, len]) => [m, step * S16, len * S16]);
  voices.push(
    sing(ctx, out, line(VOCALS.lead), { t0, gain: 0.5, vowel: 'aa', noise: stage.noise, breath: 0.05 }),
    sing(ctx, out, line(VOCALS.high), { t0, gain: 0.17, vowel: 'oo', vibratoRate: 5.1, noise: stage.noise, breath: 0.02 }),
    sing(ctx, out, line(VOCALS.low), { t0, gain: 0.15, vowel: 'oo', vibratoRate: 5.9, noise: stage.noise, breath: 0.02 }),
  );
}

const stopper = (src, at) => ({ stop: (t) => { try { src.stop(Math.max(t, at)); } catch { /* already stopped */ } } });

function whistle(ctx, out, at) {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(1900, at);
  o.frequency.exponentialRampToValueAtTime(2900, at + 0.16);
  o.frequency.setValueAtTime(2900, at + 0.3);
  o.frequency.exponentialRampToValueAtTime(2100, at + 0.62);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.09, at + 0.05);
  g.gain.setValueAtTime(0.09, at + 0.26);
  g.gain.exponentialRampToValueAtTime(0.03, at + 0.32);
  g.gain.exponentialRampToValueAtTime(0.08, at + 0.38);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.66);
  o.connect(g);
  g.connect(out);
  o.start(at);
  o.stop(at + 0.7);
  return stopper(o, at);
}

function cheer(ctx, out, noise, at) {
  // a room full of "yeah": band-passed noise with a fast, random flutter of many voices
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1100;
  band.Q.value = 0.7;
  const flutter = ctx.createGain();
  const shape = ctx.createGain();
  shape.gain.setValueAtTime(0.0001, at);
  shape.gain.exponentialRampToValueAtTime(0.28, at + 0.35);
  shape.gain.setTargetAtTime(0.0001, at + 0.9, 0.35);
  for (let k = 0; k < 24; k += 1) flutter.gain.setValueAtTime(0.6 + Math.random() * 0.4, at + k * 0.07);
  src.connect(band);
  band.connect(flutter);
  flutter.connect(shape);
  shape.connect(out);
  src.start(at);
  src.stop(at + 2.4);
  return stopper(src, at);
}

function party(ctx, out, bank, t0, voices, stage) {
  const claps = Object.values(bank);
  CLAPS.forEach((step, i) => {
    const crowd = step === LAND ? 7 : 3 + Math.min(3, i); // more and more people join in
    for (let k = 0; k < crowd && claps.length; k += 1) {
      const buffer = claps[(i + k) % claps.length];
      voices.push(playSample(ctx, out, buffer, { at: t0 + step * S16 + Math.random() * 0.028, rate: 0.9 + Math.random() * 0.2, gain: 0.32 + Math.random() * 0.22 }));
    }
  });
  voices.push(whistle(ctx, out, t0 + 13 * S16), cheer(ctx, out, stage.noise, t0 + LAND * S16));
}

const PARTS = Object.freeze({ guitar, bass, keys, winds, drums, vocals, party });

/* ---------- playing ---------- */
function settle() {
  if (tracker.size) return;
  restSilentSwitch();
  onIdle();
}

/** Rang out on its own: let go of its nodes. */
function finish(role, token) {
  const part = tracker.release(role, token);
  if (!part) return;
  part.bus?.disconnect();
  settle();
}

/** Stopped by a tap: fade, stop every note it still had coming, let go of its nodes. */
function stop(role, ctx) {
  clearTimeout(endTimers.get(role));
  const part = tracker.release(role);
  if (part?.bus) {
    const now = ctx.currentTime;
    part.bus.out.gain.setTargetAtTime(0.0001, now, 0.05);
    part.voices.forEach((voice) => voice.stop(now + 0.25));
    window.setTimeout(() => part.bus.disconnect(), 400);
  }
  settle();
}

function scheduleEnd(role, token, seconds) {
  clearTimeout(endTimers.get(role));
  endTimers.set(role, window.setTimeout(() => finish(role, token), seconds * 1000));
}

/**
 * Tap handler: play this instrument's bar (or stop it if it is already playing).
 * Call it synchronously from the tap, so phones let the audio start.
 * @param {string} role
 * @param {{ onLoading?: () => void }} [hooks]
 * @returns {Promise<{ start: number, end: number, stopped?: boolean, busy?: boolean } | null>} seconds from now
 *   (stopped: the tap stopped it; busy: it is still starting from an earlier tap)
 */
export async function playRole(role, { onLoading } = {}) {
  const stage = getStage();
  if (!stage || !PARTS[role]) return null;
  const { ctx } = stage;
  const now = tracker.state(role);
  if (now === 'starting') return { start: 0, end: 0, busy: true };
  if (now === 'playing') {
    if (performance.now() - (tracker.get(role).tappedAt ?? 0) < DOUBLE_TAP_MS) return { start: 0, end: 0, busy: true };
    stop(role, ctx);
    return { start: 0, end: 0, stopped: true };
  }
  const token = tracker.claim(role); // synchronously, before any await: a re-tap can't double it
  const tappedAt = performance.now();
  try {
    let bank = {};
    if (Object.keys(BANKS[role]).length) {
      onLoading?.();
      bank = await loadBank(ctx, BANKS[role]);
      if (!Object.keys(bank).length) { // offline / blocked: the synthesized version instead
        withAudio({ ...stage }, () => ROLE_SOUNDS[role]?.());
        tracker.started(role, token, { bus: null, voices: [], tappedAt });
        scheduleEnd(role, token, FALLBACK_SECONDS);
        return { start: 0, end: FALLBACK_SECONDS };
      }
    }
    if (ctx.state !== 'running') { // never hang the tap on a context that won't wake (iOS after a call)
      await Promise.race([ctx.resume().catch(() => {}), new Promise((resolve) => { window.setTimeout(resolve, 400); })]);
    }
    const timing = startAt(ctx.currentTime + 0.04, clock);
    clock = timing.clock;
    const t0 = timing.at;
    const b = bus(stage, role);
    const voices = [];
    PARTS[role](ctx, b.out, bank, t0, voices, stage);
    const end = t0 + partLength(role);
    tracker.started(role, token, { bus: b, voices, end, tappedAt });
    scheduleEnd(role, token, end - ctx.currentTime);
    warmOthers(ctx);
    return { start: Math.max(0, t0 - ctx.currentTime), end: Math.max(0, end - ctx.currentTime) };
  } catch (error) {
    tracker.release(role, token);
    settle();
    throw error;
  }
}

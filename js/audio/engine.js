/**
 * Lazy Web Audio graph: voices → master → compressor → speakers, plus a shared reverb send.
 * Every instrument asks getAudio() and silently does nothing when sound is off.
 */
let ctx = null;
let master = null;
let stage = null; // instruments the visitor taps: always audible, whatever the soundtrack switch says
let reverb = null;
let noise = null;
let enabled = false;
let silentTrack = null;

const MASTER_LEVEL = 0.8;

function makeImpulse(context, seconds = 2.4, decay = 3.2) {
  const length = Math.round(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay;
  }
  return buffer;
}

function makeNoise(context) {
  const length = Math.round(context.sampleRate * 1.5);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function buildGraph() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const context = new AC();
  const comp = context.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 14;
  comp.ratio.value = 4;
  master = context.createGain();
  master.gain.value = enabled ? MASTER_LEVEL : 0;
  master.connect(comp);
  comp.connect(context.destination);
  stage = context.createGain();
  stage.gain.value = 0.72;
  stage.connect(comp);

  const convolver = context.createConvolver();
  convolver.buffer = makeImpulse(context);
  const wet = context.createGain();
  wet.gain.value = 0.28;
  reverb = context.createGain();
  reverb.connect(convolver);
  convolver.connect(wet);
  wet.connect(comp);
  noise = makeNoise(context);
  return context;
}

/** A second of silence as a WAV data URI (for the older-iPhone trick below). */
function silentWav() {
  const rate = 8000;
  const n = rate;
  const view = new DataView(new ArrayBuffer(44 + n));
  const text = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + n, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  text(36, 'data'); view.setUint32(40, n, true);
  for (let i = 0; i < n; i += 1) view.setUint8(44 + i, 128);
  let bin = '';
  new Uint8Array(view.buffer).forEach((b) => { bin += String.fromCharCode(b); });
  return `data:audio/wav;base64,${btoa(bin)}`;
}

/**
 * iPhones mute Web Audio when the ring/silent switch is on. iOS 17+ lets a page say it plays
 * music (audioSession); older iOS only does so while a media element is playing — so we
 * play a silent one, looped, from the same tap.
 */
function playThroughSilentSwitch() {
  if (navigator.audioSession) {
    if (navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
    return;
  }
  const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!iOS) return;
  if (!silentTrack) {
    silentTrack = document.createElement('audio');
    silentTrack.src = silentWav();
    silentTrack.loop = true;
    silentTrack.setAttribute('playsinline', '');
    silentTrack.setAttribute('x-webkit-airplay', 'deny');
    silentTrack.disableRemotePlayback = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) silentTrack.pause();
    });
  }
  silentTrack.play()?.catch?.(() => {});
}

/** Nothing is playing and the soundtrack is off: stop the older-iPhone silent track (battery, lock screen). */
export function restSilentSwitch() {
  if (!enabled && silentTrack && !silentTrack.paused) silentTrack.pause();
}

/** Create/resume the context. Must be called from a user gesture at least once. */
export function unlockAudio() {
  try {
    playThroughSilentSwitch();
    if (!ctx) ctx = buildGraph();
    if (ctx?.state === 'suspended' || ctx?.state === 'interrupted') ctx.resume().catch((error) => console.warn('[audio] resume failed', error));
  } catch (error) {
    console.warn('[audio] init failed', error);
    ctx = null;
  }
  return ctx;
}

/**
 * For sounds the visitor asked for with a tap (an instrument card): plays even when the
 * soundtrack is off. Call it from inside the tap handler.
 * @returns {{ ctx: AudioContext, out: AudioNode, reverb: AudioNode, noise: AudioBuffer } | null}
 */
export function getStage() {
  const context = unlockAudio();
  return context ? { ctx: context, out: stage, reverb, noise } : null;
}

/** @returns {boolean} */
export const isSoundOn = () => enabled;

/**
 * @param {boolean} on
 * @returns {boolean} new state
 */
export function setSound(on) {
  enabled = Boolean(on);
  if (enabled) unlockAudio();
  if (ctx && master) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(enabled ? MASTER_LEVEL : 0, t, 0.06);
  }
  return enabled;
}

/**
 * @returns {{ ctx: AudioContext, out: AudioNode, reverb: AudioNode, noise: AudioBuffer } | null}
 */
export function getAudio() {
  if (!enabled) return null;
  const context = unlockAudio();
  return context ? { ctx: context, out: master, reverb, noise } : null;
}

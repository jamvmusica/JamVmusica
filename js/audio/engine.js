/**
 * Lazy Web Audio graph: voices → master → compressor → speakers, plus a shared reverb send.
 * Every instrument asks getAudio() and silently does nothing when sound is off.
 */
let ctx = null;
let master = null;
let reverb = null;
let noise = null;
let enabled = false;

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

/** Create/resume the context. Must be called from a user gesture at least once. */
export function unlockAudio() {
  try {
    // iOS 17+: play through the silent switch like a music app does.
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
    if (!ctx) ctx = buildGraph();
    if (ctx?.state === 'suspended') ctx.resume().catch((error) => console.warn('[audio] resume failed', error));
  } catch (error) {
    console.warn('[audio] init failed', error);
    ctx = null;
  }
  return ctx;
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

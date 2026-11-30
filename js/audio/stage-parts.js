/*
 * What each instrument plays when you tap its card — pure data, no Web Audio.
 * Every part is one bar in C at 100 BPM that lands on F, all on one tempo and in one key, and a
 * part tapped while others play comes in on their half bar — so tapping a few cards in a row
 * sounds like a band coming in, not like a pile of ringtones.
 */
export const BPM = 100;
export const S16 = 60 / BPM / 4; // a sixteenth, in seconds
export const BEAT = S16 * 4;
export const LAND = 16; // the step everyone lands on
const AUDIO = 'assets/audio/';

const PITCH = Object.freeze({ C: 0, Cs: 1, D: 2, Ds: 3, E: 4, F: 5, Fs: 6, G: 7, Gs: 8, A: 9, As: 10, B: 11 });

/** "Cs3" → 49 (MIDI). */
export function midiOf(name) {
  const m = /^([A-G]s?)(-?\d)$/.exec(String(name));
  if (!m) throw new Error(`not a note name: ${name}`);
  return 12 * (Number(m[2]) + 1) + PITCH[m[1]];
}

/** { midi: url } for recorded notes in a folder. */
export function noteBank(folder, names) {
  return Object.fromEntries(names.map((n) => [midiOf(n), `${AUDIO}${folder}/${n}.mp3`]));
}

const files = (folder, names) => Object.fromEntries(names.map((n) => [n, `${AUDIO}${folder}/${n}.mp3`]));

/** Every recording the stage can play, per instrument (vocals are synthesized). */
export const BANKS = Object.freeze({
  guitar: noteBank('guitar', ['C3', 'Ds3', 'Fs3', 'A3', 'C4', 'Ds4', 'Fs4']),
  bass: noteBank('bass', ['Cs2', 'E2', 'G2', 'As2', 'Cs3']),
  keys: noteBank('keys', ['F2', 'C3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'G4']),
  winds: noteBank('sax', ['G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5']),
  drums: files('drums', ['kick', 'snare', 'snare2', 'tom-hi', 'tom-lo', 'hat', 'hat-open', 'crash']),
  party: files('party', ['clap1', 'clap2', 'clap3']),
  vocals: {},
});

/* ---------- guitar: a pop strum on Cadd9, landing on Fmaj7 ---------- */
export const CHORDS = Object.freeze({ C: [48, 52, 55, 62, 67], F: [48, 53, 57, 60, 64] });
// [step, direction, chord, velocity]
export const GUITAR = Object.freeze([
  [0, 'D', 'C', 1], [4, 'D', 'C', 0.72], [6, 'U', 'C', 0.5], [10, 'U', 'C', 0.5],
  [12, 'D', 'C', 0.82], [14, 'U', 'C', 0.5], [LAND, 'D', 'F', 1],
]);

/**
 * One strum: a down-strum sweeps every string low → high; an up-strum catches the top four, high → low.
 * @returns {Array<{ midi: number, offset: number, gain: number, string: number }>}
 */
export function strumNotes(chord, dir, vel, gap = 0.011) {
  const strings = chord.map((midi, string) => ({ midi, string }));
  const order = dir === 'U' ? strings.slice(-4).reverse() : strings;
  return order.map(({ midi, string }, k) => ({
    midi,
    string,
    offset: k * (dir === 'U' ? gap * 0.75 : gap),
    gain: vel * (dir === 'U' ? 0.8 : 1) * (1 - k * 0.04),
  }));
}

/* ---------- bass: a walking riff under it ---------- */
// [midi, step, length in steps, velocity]
export const BASS = Object.freeze([
  [36, 0, 3, 1], [36, 3, 1, 0.55], [48, 4, 1, 0.8], [43, 6, 2, 0.9], [45, 8, 3, 0.95],
  [43, 11, 1, 0.7], [40, 12, 2, 0.85], [43, 14, 2, 0.85], [41, LAND, 9, 1],
]);

/* ---------- keys: rolled piano chords ---------- */
// [notes, step, length in steps, velocity]
export const KEYS = Object.freeze([
  [[48, 55, 59, 62, 64], 0, 6, 0.85], [[55, 59, 62, 64], 6, 4, 0.5], [[55, 59, 62, 64], 10, 6, 0.55],
  [[41, 57, 60, 64, 67], LAND, 14, 0.9],
]);

/* ---------- sax: a pentatonic lick ---------- */
export const SAX = Object.freeze([
  [69, 0, 2, 0.8], [72, 2, 2, 0.85], [74, 4, 1, 0.8], [76, 5, 3, 0.95], [79, 8, 2, 0.9],
  [76, 10, 1, 0.8], [74, 11, 1, 0.75], [72, 12, 4, 0.85], [69, LAND, 9, 0.9],
]);

/* ---------- drums: a groove, a fill, a crash ---------- */
// [sound, step, velocity]
export const DRUMS = Object.freeze([
  ['kick', 0, 1], ['hat', 0, 0.75], ['hat', 2, 0.45], ['snare', 4, 0.95], ['hat', 4, 0.6], ['hat', 6, 0.45],
  ['kick', 6, 0.75], ['snare2', 7, 0.22], ['kick', 8, 0.95], ['hat', 8, 0.65], ['hat', 10, 0.45], ['kick', 10, 0.6],
  ['snare', 12, 0.9], ['snare2', 13, 0.6], ['tom-hi', 14, 0.85], ['tom-lo', 15, 0.9],
  ['kick', LAND, 1], ['crash', LAND, 0.9],
]);

/* ---------- vocals: a lead "aah" and two backing "ooh"s ---------- */
// [midi, step, length in steps]
export const VOCALS = Object.freeze({
  lead: [[67, 0, 2], [69, 2, 2], [72, 4, 6], [69, 10, 2], [67, 12, 4], [69, LAND, 10]],
  high: [[64, 4, 12], [65, LAND, 10]],
  low: [[60, 4, 12], [60, LAND, 10]],
});

/* ---------- the party: a crowd clapping along, then cheering ---------- */
export const CLAPS = Object.freeze([0, 4, 8, 12, 14, LAND]);

/** Seconds from a part's first note until it has rung out. */
export const RING = Object.freeze({ guitar: 2.2, bass: 1.4, keys: 2.4, winds: 1.5, drums: 2.4, vocals: 1.9, party: 1.8 });
export const partLength = (role) => LAND * S16 + (RING[role] ?? 1.5);

/** Parts join on the half bar: the backbeats (2 and 4) of everything playing line up. */
export const JOIN = BEAT * 2;

/**
 * When to start a new part. Alone, it starts now; while others play it waits for their next
 * half bar (≤ 1.2 s), so the band stays in time.
 * @param {number} now  audio clock
 * @param {{ anchor: number, busyUntil: number }} clock
 * @returns {{ at: number, clock: { anchor: number, busyUntil: number } }}
 */
export function startAt(now, clock, length = LAND * S16) {
  if (!clock || now >= clock.busyUntil) return { at: now, clock: { anchor: now, busyUntil: now + length } };
  const at = clock.anchor + Math.ceil((now - clock.anchor) / JOIN - 1e-9) * JOIN;
  return { at, clock: { anchor: clock.anchor, busyUntil: Math.max(clock.busyUntil, at + length) } };
}

/**
 * Which instrument parts are starting or playing. A role is claimed synchronously on the tap,
 * so a second tap while the first is still loading can't start it twice.
 */
export function createPartTracker() {
  const parts = new Map(); // role → { token, state: 'starting' | 'playing', ...data }
  let serial = 0;
  return {
    /** @returns {number | null} a token for this part, or null if the role is already busy */
    claim(role) {
      if (parts.has(role)) return null;
      serial += 1;
      parts.set(role, { token: serial, state: 'starting' });
      return serial;
    },
    /** @returns {'idle' | 'starting' | 'playing'} */
    state: (role) => parts.get(role)?.state ?? 'idle',
    get: (role) => parts.get(role) ?? null,
    /** The claimed part is now sounding (ignored if it was released meanwhile). */
    started(role, token, data = {}) {
      const part = parts.get(role);
      if (!part || part.token !== token) return false;
      parts.set(role, { ...part, ...data, state: 'playing' });
      return true;
    },
    /** Forget a part (only the given one, when a token is passed). @returns the released part or null */
    release(role, token) {
      const part = parts.get(role);
      if (!part || (token !== undefined && part.token !== token)) return null;
      parts.delete(role);
      return part;
    },
    get size() { return parts.size; },
  };
}

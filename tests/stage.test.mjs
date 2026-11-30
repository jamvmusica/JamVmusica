import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  midiOf, noteBank, BANKS, CHORDS, GUITAR, BASS, KEYS, SAX, DRUMS, VOCALS, CLAPS, LAND, S16, BEAT,
  strumNotes, startAt, partLength, createPartTracker, JOIN,
} from '../js/audio/stage-parts.js';
import { isTyping, readyToMeasure } from '../js/motion/viewport.js';

test('midiOf reads note names, sharps written as "s"', () => {
  assert.equal(midiOf('C4'), 60);
  assert.equal(midiOf('A4'), 69);
  assert.equal(midiOf('Cs2'), 37);
  assert.equal(midiOf('As1'), 34);
  assert.throws(() => midiOf('H2'), /not a note name/);
  assert.throws(() => midiOf(''), /not a note name/);
});

test('noteBank keys recordings by MIDI number', () => {
  assert.deepEqual(noteBank('keys', ['C4', 'E4']), { 60: 'assets/audio/keys/C4.mp3', 64: 'assets/audio/keys/E4.mp3' });
});

test('every recording the stage asks for is in the repo', () => {
  const urls = Object.values(BANKS).flatMap((bank) => Object.values(bank));
  assert.ok(urls.length >= 40);
  urls.forEach((url) => assert.ok(existsSync(new URL(`../${url}`, import.meta.url)), `missing ${url}`));
});

test('every drum hit and clap has a sample', () => {
  DRUMS.forEach(([sound]) => assert.ok(BANKS.drums[sound], `no sample for ${sound}`));
  assert.ok(Object.keys(BANKS.party).length >= 2);
});

test('melodic parts stay within a semitone or two of a recording (no chipmunk notes)', () => {
  const near = (bank, midi) => Math.min(...Object.keys(bank).map((k) => Math.abs(Number(k) - midi)));
  Object.values(CHORDS).flat().forEach((m) => assert.ok(near(BANKS.guitar, m) <= 2, `guitar ${m}`));
  BASS.forEach(([m]) => assert.ok(near(BANKS.bass, m) <= 2, `bass ${m}`));
  KEYS.forEach(([notes]) => notes.forEach((m) => assert.equal(near(BANKS.keys, m), 0, `piano ${m}`)));
  SAX.forEach(([m]) => assert.equal(near(BANKS.winds, m), 0, `sax ${m}`));
});

test('every part plays one bar and lands together on the downbeat', () => {
  const lastStep = (events, at) => Math.max(...events.map(at));
  assert.equal(lastStep(GUITAR, (e) => e[0]), LAND);
  assert.equal(lastStep(BASS, (e) => e[1]), LAND);
  assert.equal(lastStep(KEYS, (e) => e[1]), LAND);
  assert.equal(lastStep(SAX, (e) => e[1]), LAND);
  assert.equal(lastStep(DRUMS, (e) => e[1]), LAND);
  assert.equal(Math.max(...CLAPS), LAND);
  Object.values(VOCALS).forEach((line) => assert.equal(lastStep(line, (e) => e[1]), LAND));
});

test('down-strums sweep all strings low to high; up-strums catch the top four high to low', () => {
  const down = strumNotes(CHORDS.C, 'D', 1);
  assert.equal(down.length, 5);
  assert.deepEqual(down.map((n) => n.midi), CHORDS.C);
  assert.ok(down.every((n, i) => i === 0 || n.offset > down[i - 1].offset));
  const up = strumNotes(CHORDS.C, 'U', 1);
  assert.equal(up.length, 4);
  assert.deepEqual(up.map((n) => n.midi), CHORDS.C.slice(-4).reverse());
  assert.ok(up[0].gain < down[0].gain);
  assert.ok(up.every((n) => n.gain > 0 && n.gain <= 1));
});

test('startAt: alone a part starts now; with others playing it joins on their next half bar', () => {
  assert.equal(JOIN, 2 * BEAT);
  const first = startAt(10, null);
  assert.equal(first.at, 10);
  assert.equal(first.clock.anchor, 10);
  const second = startAt(10.35, first.clock);
  assert.ok(Math.abs(second.at - (10 + JOIN)) < 1e-9);
  assert.equal(second.clock.anchor, 10);
  assert.ok(second.clock.busyUntil > first.clock.busyUntil);
  const onTheHalfBar = startAt(10 + JOIN, first.clock);
  assert.ok(Math.abs(onTheHalfBar.at - (10 + JOIN)) < 1e-9);
  assert.ok(startAt(10 + 0.01, first.clock).at - (10 + 0.01) <= JOIN); // never waits more than a half bar
  const later = startAt(second.clock.busyUntil + 1, second.clock);
  assert.equal(later.at, second.clock.busyUntil + 1);
  assert.equal(later.clock.anchor, later.at);
});

test('part tracker: a role is claimed once, until it is released', () => {
  const t = createPartTracker();
  assert.equal(t.state('guitar'), 'idle');
  const token = t.claim('guitar');
  assert.ok(token);
  assert.equal(t.state('guitar'), 'starting');
  assert.equal(t.claim('guitar'), null); // an impatient second tap
  assert.equal(t.started('guitar', token + 1), false); // a stale part can't take over
  assert.equal(t.started('guitar', token, { end: 5 }), true);
  assert.equal(t.state('guitar'), 'playing');
  assert.equal(t.get('guitar').end, 5);
  assert.equal(t.size, 1);
  assert.equal(t.release('guitar', token + 1), null); // only the given part
  assert.equal(t.release('guitar', token).end, 5);
  assert.equal(t.state('guitar'), 'idle');
  assert.equal(t.size, 0);
  assert.equal(t.release('guitar'), null);
  const again = t.claim('guitar');
  assert.ok(again > token);
  assert.equal(t.started('drums', again), false);
});

test('readyToMeasure: never while typing, touching, scrolling or with the keyboard still up', () => {
  const calm = { typing: false, touching: false, sinceScroll: 1000, keyboardUp: false, waited: 0 };
  assert.equal(readyToMeasure(calm), true);
  assert.equal(readyToMeasure({ ...calm, typing: true }), false);
  assert.equal(readyToMeasure({ ...calm, typing: true, waited: 1e6 }), false);
  assert.equal(readyToMeasure({ ...calm, touching: true }), false);
  assert.equal(readyToMeasure({ ...calm, sinceScroll: 50 }), false);
  assert.equal(readyToMeasure({ ...calm, sinceScroll: 50, waited: 1e6 }), false);
  assert.equal(readyToMeasure({ ...calm, keyboardUp: true }), false);
  assert.equal(readyToMeasure({ ...calm, keyboardUp: true, waited: 3000 }), true); // zoomed in, not a keyboard
});

test('partLength covers the bar plus the ring-out', () => {
  ['guitar', 'bass', 'keys', 'winds', 'drums', 'vocals', 'party'].forEach((role) => {
    assert.ok(partLength(role) > LAND * S16, role);
    assert.ok(partLength(role) < 6, role);
  });
  assert.ok(partLength('unknown') > LAND * S16);
});

test('isTyping is true only for text fields', () => {
  const doc = (matches) => ({ activeElement: { matches: (sel) => matches && sel.includes('input') } });
  assert.equal(isTyping(doc(true)), true);
  assert.equal(isTyping(doc(false)), false);
  assert.equal(isTyping({ activeElement: null }), false);
  assert.equal(isTyping({ activeElement: {} }), false);
  assert.equal(isTyping(undefined), false);
});

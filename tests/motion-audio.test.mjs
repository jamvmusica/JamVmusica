import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amount, partTransform, easeInOut, headOpacity, crossing, clamp01 } from '../js/motion/exploded.js';
import { SCENES, STEMS, BPM } from '../js/audio/groove.js';
import { GUITAR_DATA } from '../js/motion/data/guitar-data.js';
import { SNARE_DATA } from '../js/motion/data/snare-data.js';

const part = { start: 0.1, end: 0.4 };

test('explode amount: out, hold, back together', () => {
  assert.equal(amount(0, part), 0);
  assert.equal(amount(0.4, part), 1);
  assert.equal(amount(0.55, part), 1);
  assert.ok(amount(0.25, part) > 0 && amount(0.25, part) < 1);
  assert.equal(amount(1, part), 0);
});

test('easing and clamping are bounded', () => {
  assert.equal(easeInOut(0), 0);
  assert.equal(easeInOut(1), 1);
  assert.equal(clamp01(-3), 0);
  assert.equal(clamp01(7), 1);
});

test('partTransform scales offsets by amount and unit', () => {
  assert.match(partTransform({ x: 0.5, y: -1, z: 0.1 }, 1, 200), /^translate3d\(100\.00px, -200\.00px, 20\.00px\)/);
  assert.match(partTransform({ x: 0.5 }, 0, 200), /translate3d\(0\.00px, 0\.00px, 0\.00px\)/);
  assert.match(partTransform({ s: 1.2 }, 0.5, 100), /scale\(1\.1000\)$/);
});

test('headline steps aside while the instrument is apart', () => {
  assert.equal(headOpacity(0), 1);
  assert.equal(headOpacity(0.5), 0);
  assert.equal(headOpacity(1), 1);
});

test('crossing fires once per upward crossing', () => {
  let n = 0;
  const cue = crossing(0.5, () => { n += 1; });
  [0, 0.4, 0.6, 0.9, 0.3, 0.7].forEach(cue);
  assert.equal(n, 2);
});

test('every mix preset defines every stem and a filter', () => {
  assert.equal(BPM, 112);
  Object.entries(SCENES).forEach(([name, mix]) => {
    STEMS.forEach((stem) => assert.equal(typeof mix[stem], 'number', `${name}.${stem}`));
    assert.ok(mix.filter > 100, `${name}.filter`);
  });
});

test('generated exploded-view data is well formed', () => {
  [GUITAR_DATA, SNARE_DATA].forEach((data) => {
    assert.ok(data.aspect > 0);
    data.parts.forEach((p) => {
      assert.match(p.src, /^assets\/parts\/(guitar|snare)\/\w+\.webp$/);
      ['x', 'y', 'w', 'h'].forEach((k) => assert.ok(Number.isFinite(p[k]), `${p.id}.${k}`));
    });
  });
  assert.equal(GUITAR_DATA.strings.length, 6);
  const ids = new Set(GUITAR_DATA.parts.map((p) => p.id));
  GUITAR_DATA.strings.forEach((s) => ['nut', 'saddle', 'tail'].forEach((k) => assert.ok(ids.has(s[k].part))));
});

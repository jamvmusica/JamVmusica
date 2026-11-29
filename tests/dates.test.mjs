import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseIsoDate, parseTime, formatDisplayDate, formatShortDate, hebrewWeekday,
  eventStart, eventEnd, isEventPast, countdownParts, countdownLabel, buildIcs
} from '../js/core/dates.js';

test('parseIsoDate accepts valid and rejects impossible dates', () => {
  assert.deepEqual(parseIsoDate('2026-12-06'), { y: 2026, m: 12, d: 6 });
  assert.equal(parseIsoDate('2026-02-30'), null);
  assert.equal(parseIsoDate('06.12.2026'), null);
  assert.equal(parseIsoDate(undefined), null);
});

test('parseTime validates 24h times', () => {
  assert.deepEqual(parseTime('20:30'), { h: 20, min: 30 });
  assert.deepEqual(parseTime('9:05'), { h: 9, min: 5 });
  assert.equal(parseTime('24:00'), null);
  assert.equal(parseTime('ab'), null);
});

test('display formatting', () => {
  assert.equal(formatDisplayDate('2026-12-06'), '06.12.2026');
  assert.equal(formatShortDate('2026-12-06'), '06.12');
  assert.equal(formatDisplayDate('bad'), '');
  assert.equal(hebrewWeekday('2026-12-06'), 'יום ראשון');
  assert.equal(hebrewWeekday('nope'), '');
});

test('eventStart falls back to 20:00 and eventEnd adds duration', () => {
  assert.equal(eventStart('2026-12-06', 'x').getHours(), 20);
  const end = eventEnd({ isoDate: '2026-12-06', time: '20:30', durationHours: 5 });
  assert.equal(end.getDate(), 7);
  assert.equal(end.getHours(), 1);
  assert.equal(eventEnd({ isoDate: 'bad' }), null);
  assert.equal(eventEnd({ isoDate: '2026-12-06', time: '10:00', durationHours: -1 }).getHours(), 15);
});

test('isEventPast respects event end', () => {
  const ev = { isoDate: '2026-12-06', time: '20:30', durationHours: 5 };
  assert.equal(isEventPast(ev, new Date(2026, 11, 6, 23, 0)), false);
  assert.equal(isEventPast(ev, new Date(2026, 11, 7, 2, 0)), true);
  assert.equal(isEventPast({ isoDate: 'bad' }, new Date()), false);
});

test('countdownParts splits and clamps', () => {
  const now = new Date(2026, 0, 1, 0, 0, 0);
  const target = new Date(2026, 0, 2, 3, 4, 5);
  assert.deepEqual(
    { ...countdownParts(target, now), total: 0 },
    { total: 0, days: 1, hours: 3, minutes: 4, seconds: 5 }
  );
  assert.equal(countdownParts(now, target).total, 0);
  assert.equal(countdownParts(null, now).days, 0);
});

test('countdownLabel words the days and pads the clock', () => {
  const at = (days, hours, minutes, seconds) => ({ total: 1, days, hours, minutes, seconds });
  assert.deepEqual(countdownLabel(at(6, 3, 4, 5)), { days: '6 ימים', clock: '03:04:05' });
  assert.equal(countdownLabel(at(2, 0, 0, 0)).days, 'יומיים');
  assert.equal(countdownLabel(at(1, 0, 0, 0)).days, 'יום אחד');
  assert.deepEqual(countdownLabel(at(0, 23, 59, 9)), { days: '', clock: '23:59:09' });
  assert.deepEqual(countdownLabel({ total: 0, days: 0, hours: 0, minutes: 0, seconds: 0 }), { days: '', clock: '' });
  assert.deepEqual(countdownLabel(null), { days: '', clock: '' });
});

test('buildIcs escapes text and uses CRLF', () => {
  const ics = buildIcs(
    { title: 'ג׳אם, חברים; ערב', isoDate: '2026-12-06', time: '20:30', durationHours: 5, venue: 'אולפן', description: 'שורה\nשנייה' },
    { now: new Date(Date.UTC(2026, 10, 29, 12, 0, 0)), url: 'https://example.com' }
  );
  assert.match(ics, /DTSTART:20261206T203000\r\n/);
  assert.match(ics, /DTEND:20261207T013000\r\n/);
  assert.match(ics, /SUMMARY:ג׳אם\\, חברים\\; ערב/);
  assert.match(ics, /DESCRIPTION:שורה\\nשנייה\\nhttps:\/\/example.com/);
  assert.equal(buildIcs({ title: 'x', isoDate: 'bad' }), '');
});

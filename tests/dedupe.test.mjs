import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameKey, phoneKey, findDuplicate, validateRegistration, DUPLICATE_TEXT } from '../js/core/dedupe.js';
import { youtubeId } from '../js/core/rsvp.js';
import { collectSongs } from '../js/core/lineup.js';

test('nameKey ignores spacing, punctuation and case', () => {
  assert.equal(nameKey('  איתי   לוי '), 'איתי לוי');
  assert.equal(nameKey('איתי-לוי.'), 'איתי לוי');
  assert.equal(nameKey('ג׳וני'), 'ג וני');
  assert.equal(nameKey('Dana  COHEN'), 'dana cohen');
  assert.equal(nameKey(undefined), '');
  assert.equal(nameKey(42), '42');
});

test('phoneKey folds +972 / 00972 / 972 into the local number', () => {
  assert.equal(phoneKey('050-123-4567'), '0501234567');
  assert.equal(phoneKey('+972 50 123 4567'), '0501234567');
  assert.equal(phoneKey('00972501234567'), '0501234567');
  assert.equal(phoneKey('972501234567'), '0501234567');
  assert.equal(phoneKey('(03) 123-4567'), '031234567');
  assert.equal(phoneKey('12345'), '');
  assert.equal(phoneKey(''), '');
  assert.equal(phoneKey(null), '');
});

test('findDuplicate spots a taken name before a taken phone', () => {
  const rows = [
    { name: 'איתי לוי', role: 'drums' },
    { name: 'נועה', role: 'vocals', phoneKey: '0521112222' },
    null,
  ];
  assert.equal(findDuplicate(rows, { name: 'איתי  לוי', phone: '' }), 'name');
  assert.equal(findDuplicate(rows, { name: 'דנה', phone: '+972-52-111-2222' }), 'phone');
  assert.equal(findDuplicate(rows, { name: 'נועה', phone: '0521112222' }), 'name');
  assert.equal(findDuplicate(rows, { name: 'דנה', phone: '0509999999' }), '');
  assert.equal(findDuplicate('garbage', { name: 'דנה', phone: '' }), '');
  // a row without a phone never matches an empty phone
  assert.equal(findDuplicate([{ name: 'עומר' }], { name: 'דנה', phone: '' }), '');
});

test('validateRegistration requires a valid phone and blocks duplicates', () => {
  const base = { name: 'דנה כהן', roles: ['keys'], phone: '0501234567', note: '', youtube: '' };
  assert.equal(validateRegistration(base, []).ok, true);
  assert.equal(validateRegistration(base, []).value.guests, 1);

  const noPhone = validateRegistration({ ...base, phone: '' }, []);
  assert.equal(noPhone.ok, false);
  assert.equal(noPhone.errors.phone, 'נא להזין מספר טלפון');

  const badPhone = validateRegistration({ ...base, phone: '12' }, []);
  assert.equal(badPhone.ok, false);
  assert.ok(badPhone.errors.phone);

  const takenName = validateRegistration(base, [{ name: 'דנה  כהן' }]);
  assert.equal(takenName.ok, false);
  assert.equal(takenName.errors.name, DUPLICATE_TEXT.name);

  const takenPhone = validateRegistration(base, [{ name: 'מישהו', phoneKey: '0501234567' }]);
  assert.equal(takenPhone.ok, false);
  assert.equal(takenPhone.errors.phone, DUPLICATE_TEXT.phone);

  const noRole = validateRegistration({ ...base, roles: [] }, []);
  assert.equal(noRole.ok, false);
  assert.ok(noRole.errors.role);
});

test('youtubeId reads watch, short, shorts and embed links', () => {
  assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtu.be/dQw4w9WgXcQ?t=30'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://evil.example/watch?v=dQw4w9WgXcQ'), '');
  assert.equal(youtubeId(''), '');
});

test('collectSongs puts the most-wanted song first and keeps a video id', () => {
  const songs = collectSongs([
    { name: 'א', role: 'drums', song: 'Redbone' },
    { name: 'ב', role: 'bass', song: 'Superstition', youtube: 'https://youtu.be/0CFuCYNx-1g' },
    { name: 'ג', role: 'keys', song: 'superstition' },
    { name: 'ד', role: 'vocals', song: 'Superstition.' },
    { name: 'א', role: 'drums', song: 'Superstition' },
  ]);
  assert.equal(songs[0].title, 'Superstition');
  assert.equal(songs[0].people.length, 4);
  assert.equal(songs[0].videoId, '0CFuCYNx-1g');
  assert.equal(songs[1].title, 'Redbone');
  assert.equal(songs[1].videoId, '');
  assert.deepEqual(collectSongs(null), []);
});

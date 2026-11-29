import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeText, normalizePhone, isValidPhone, clampGuests, validateRsvp, youtubeUrl,
  rsvpSerial, totalPrice, buildShareText
} from '../js/core/rsvp.js';
import { findRole, ROLE_IDS, normalizeRoles, rolesOf, toggleRole, roleLabels } from '../js/core/roles.js';

test('sanitizeText trims, collapses and strips control/bidi chars', () => {
  assert.equal(sanitizeText('  שלום \n\t עולם‮ ', 50), 'שלום עולם');
  assert.equal(sanitizeText('abcdef', 3), 'abc');
  assert.equal(sanitizeText(null, 5), '');
});

test('phone normalization and validation', () => {
  assert.equal(normalizePhone('050-123 4567'), '0501234567');
  assert.equal(normalizePhone('+972 50 123 4567'), '+972501234567');
  assert.equal(normalizePhone(''), '');
  assert.ok(isValidPhone(''));
  assert.ok(isValidPhone('0501234567'));
  assert.ok(!isValidPhone('123'));
});

test('clampGuests keeps 1..4', () => {
  assert.equal(clampGuests(0), 1);
  assert.equal(clampGuests(9), 4);
  assert.equal(clampGuests('2'), 2);
  assert.equal(clampGuests('x'), 1);
});

test('youtubeUrl keeps a watch link and drops anything else', () => {
  assert.equal(youtubeUrl(''), '');
  assert.equal(youtubeUrl('https://youtu.be/dQw4w9WgXcQ?t=12'), 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(youtubeUrl('www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(youtubeUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'https://www.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(youtubeUrl('javascript:alert(1)'), '');
  assert.equal(youtubeUrl('https://evil.youtube.com.attacker.test/watch?v=dQw4w9WgXcQ'), '');
  const bad = validateRsvp({ name: 'עומר לוי', role: 'drums', youtube: 'https://vimeo.com/1' });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.youtube, 'הקישור צריך להיות מיוטיוב');
  const linkOnly = validateRsvp({ name: 'עומר לוי', role: 'drums', youtube: 'https://youtu.be/dQw4w9WgXcQ' });
  assert.equal(linkOnly.errors.note, 'כתבו גם את שם השיר');
});

test('validateRsvp reports field errors', () => {
  const bad = validateRsvp({ name: ' א ', role: 'kazoo', phone: '12' });
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ['name', 'phone', 'role']);

  const good = validateRsvp({ name: 'עומר לוי', role: 'drums', guests: 2, phone: '050-1234567', note: ' Superstition ' });
  assert.equal(good.ok, true);
  assert.deepEqual(good.value, { name: 'עומר לוי', roles: ['drums'], role: 'drums', guests: 2, phone: '0501234567', note: 'Superstition', youtube: '' });
});

test('validateRsvp accepts several instruments for one person', () => {
  const two = validateRsvp({ name: 'דנה כהן', roles: ['vocals', 'drums', 'kazoo'], guests: 1 });
  assert.equal(two.ok, true);
  assert.deepEqual(two.value.roles, ['drums', 'vocals']);
  assert.equal(two.value.role, 'drums');

  const none = validateRsvp({ name: 'דנה כהן', roles: [] });
  assert.equal(none.ok, false);
  assert.ok(none.errors.role);
});

test('normalizeRoles cleans arrays, comma strings and single ids', () => {
  assert.deepEqual(normalizeRoles(['vocals', 'drums', 'drums', 'nope']), ['drums', 'vocals']);
  assert.deepEqual(normalizeRoles('keys, guitar'), ['guitar', 'keys']);
  assert.deepEqual(normalizeRoles('bass'), ['bass']);
  assert.deepEqual(normalizeRoles(undefined), []);
  assert.deepEqual(normalizeRoles(['party']), ['party']);
  assert.deepEqual(normalizeRoles(['party', 'bass']), ['bass']);
});

test('rolesOf reads new rows and rows saved with a single role', () => {
  assert.deepEqual(rolesOf({ roles: ['keys', 'vocals'], role: 'keys' }), ['keys', 'vocals']);
  assert.deepEqual(rolesOf({ role: 'drums' }), ['drums']);
  assert.deepEqual(rolesOf({ roles: [], role: 'bass' }), ['bass']);
  assert.deepEqual(rolesOf({ role: 'unknown' }), []);
  assert.deepEqual(rolesOf(null), []);
});

test('toggleRole adds, removes, and keeps "no instrument" apart from instruments', () => {
  const start = ['drums'];
  assert.deepEqual(toggleRole(start, 'vocals'), ['drums', 'vocals']);
  assert.deepEqual(start, ['drums']);
  assert.deepEqual(toggleRole(['drums', 'vocals'], 'drums'), ['vocals']);
  assert.deepEqual(toggleRole(['drums', 'vocals'], 'party'), ['party']);
  assert.deepEqual(toggleRole(['party'], 'bass'), ['bass']);
  assert.deepEqual(toggleRole(['party'], 'party'), []);
  assert.deepEqual(toggleRole(['bass'], 'kazoo'), ['bass']);
});

test('roleLabels joins the Hebrew names', () => {
  assert.equal(roleLabels(['vocals', 'drums']), 'תופים · שירה');
  assert.equal(roleLabels(['keys'], ' + '), 'קלידים');
  assert.equal(roleLabels([]), '');
});

test('rsvpSerial is deterministic and formatted', () => {
  const a = rsvpSerial('עומר', '2026-12-06');
  assert.equal(a, rsvpSerial('עומר', '2026-12-06'));
  assert.notEqual(a, rsvpSerial('דנה', '2026-12-06'));
  assert.match(a, /^JM-[0-9A-Z]{6}$/);
});

test('totalPrice and share text', () => {
  assert.equal(totalPrice(3, 100), 300);
  assert.equal(totalPrice(2, -5), 0);
  const text = buildShareText({
    rsvp: { name: 'עומר', role: 'drums', guests: 2, phone: '', note: '' },
    event: { title: 'ג׳אםהולדת לגלית', venue: 'אולפני ג׳וי' },
    dateLabel: '06.12.2026',
    roleLabel: 'תופים',
    price: 100
  });
  assert.match(text, /עומר — תופים \(\+1\)/);
  assert.match(text, /₪200/);
});

test('roles lookup', () => {
  assert.equal(findRole('keys').label, 'קלידים');
  assert.equal(findRole('nope'), null);
  assert.ok(ROLE_IDS.includes('party'));
});

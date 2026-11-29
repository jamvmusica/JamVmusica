import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeLineup, firstName, displayName, withOwnRsvp, isSamePerson, mergePeople, collectSongs } from '../js/core/lineup.js';
import {
  sanitizeConfig, mergeConfig, configToSource, sanitizeHttpsUrl, sanitizeAssetPath
} from '../js/core/config-schema.js';
import { JAMUSICA_CONFIG } from '../js/config.js';

test('firstName keeps only the first word; displayName keeps the full cleaned name', () => {
  assert.equal(firstName('  עומר   לוי '), 'עומר');
  assert.equal(firstName(undefined), '');
  assert.equal(displayName('  איתי   לוי '), 'איתי לוי');
});

test('summarizeLineup counts roles, guests and covered instruments', () => {
  const s = summarizeLineup([
    { name: 'דנה כהן', role: 'drums', guests: 2 },
    { name: 'עומר', role: 'drums', guests: 1 },
    { name: 'נועה', role: 'unknown-role', guests: 9 },
    { name: '', role: 'bass' },
    null
  ]);
  assert.equal(s.people, 3);
  assert.equal(s.total, 7);
  assert.equal(s.byRole.drums.count, 2);
  assert.deepEqual(s.byRole.drums.names, ['דנה כהן', 'עומר']);
  assert.equal(s.byRole.party.count, 1);
  assert.equal(s.coveredRoles, 1);
  assert.equal(summarizeLineup('garbage').people, 0);
});

test('summarizeLineup lists a person under every instrument they play, but counts them once', () => {
  const s = summarizeLineup([
    { name: 'דנה כהן', roles: ['drums', 'vocals'], role: 'drums', guests: 1 },
    { name: 'עומר', role: 'drums', guests: 2 },
    { name: 'גלית', role: 'vocals,keys', guests: 1 },
    { name: 'נועה', roles: ['party'], guests: 1 }
  ]);
  assert.equal(s.people, 4);
  assert.equal(s.total, 5);
  assert.deepEqual(s.byRole.drums.names, ['דנה כהן', 'עומר']);
  assert.deepEqual(s.byRole.vocals.names, ['דנה כהן', 'גלית']);
  assert.deepEqual(s.byRole.keys.names, ['גלית']);
  assert.equal(s.byRole.party.count, 1);
  assert.equal(s.coveredRoles, 3);
});

test('withOwnRsvp appends only when missing, updates changed roles, never mutates', () => {
  const rows = [{ name: 'דנה', role: 'keys', guests: 1 }];
  const added = withOwnRsvp(rows, { name: 'עומר לוי', role: 'bass', guests: 1 });
  assert.equal(added.length, 2);
  assert.deepEqual(added[1], { name: 'עומר לוי', roles: ['bass'], role: 'bass', guests: 1 });
  assert.equal(rows.length, 1);
  assert.equal(withOwnRsvp(rows, { name: 'דנה', role: 'keys', guests: 1 }).length, 1);
  const switched = withOwnRsvp(rows, { name: 'דנה', roles: ['vocals', 'guitar'], guests: 2 });
  assert.deepEqual(switched, [{ name: 'דנה', roles: ['guitar', 'vocals'], role: 'guitar', guests: 2 }]);
  assert.equal(rows[0].role, 'keys');
  assert.equal(withOwnRsvp(rows, null), rows);
});

test('a second drummer is added beside the first, and the same person only updates', () => {
  const first = [{ name: 'נועה', role: 'drums', guests: 1 }];
  const both = mergePeople(first, [{ name: 'עומר', roles: ['drums'], guests: 1 }]);
  assert.deepEqual(summarizeLineup(both).byRole.drums.names, ['נועה', 'עומר']);
  const updated = mergePeople(both, [{ name: 'עומר', roles: ['drums', 'vocals'], guests: 2 }]);
  assert.deepEqual(summarizeLineup(updated).byRole.drums.names, ['נועה', 'עומר']);
  assert.deepEqual(summarizeLineup(updated).byRole.vocals.names, ['עומר']);
  assert.equal(updated.length, 2);
});

test('an RSVP saved on this device before several instruments were allowed still shows up', () => {
  const legacy = { name: 'איתי לוי', role: 'drums', guests: 1, phone: '', note: '', savedAt: '2026-11-20T10:00:00.000Z' };
  const s = summarizeLineup(withOwnRsvp([], legacy));
  assert.deepEqual(s.byRole.drums.names, ['איתי לוי']);
  assert.equal(isSamePerson(' איתי  לוי ', 'איתי לוי'), true);
  assert.equal(isSamePerson('', ''), false);
});

test('collectSongs groups the same title and keeps who asked', () => {
  const songs = collectSongs([
    { name: 'איתי לוי', role: 'winds', song: 'Superstition' },
    { name: 'נועה', role: 'vocals', note: 'superstition' },
    { name: 'עומר', role: 'guitar', song: '  ' },
    { name: 'דנה', roles: ['keys'], note: 'Redbone', youtube: 'https://youtu.be/dQw4w9WgXcQ' }
  ]);
  assert.equal(songs.length, 2);
  assert.equal(songs[0].title, 'Superstition');
  assert.deepEqual(songs[0].people.map((person) => person.name), ['איתי לוי', 'נועה']);
  assert.equal(songs[0].people[0].role, 'winds');
  assert.equal(songs[1].title, 'Redbone');
  assert.equal(songs[1].youtube, 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(songs[0].youtube, '');
  const kept = withOwnRsvp([{ name: 'איתי לוי', role: 'winds', song: 'Superstition' }], { name: 'איתי לוי', role: 'winds', guests: 1, note: 'Redbone' });
  assert.equal(kept[0].song, 'Redbone');
});

test('url and asset sanitizers', () => {
  assert.equal(sanitizeHttpsUrl('http://x.com'), '');
  assert.equal(sanitizeHttpsUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpsUrl('https://script.google.com/macros/s/abc/exec'), 'https://script.google.com/macros/s/abc/exec');
  assert.equal(sanitizeAssetPath('assets/film/a.mp4'), 'assets/film/a.mp4');
  assert.equal(sanitizeAssetPath('../secret'), '');
  assert.equal(sanitizeAssetPath('data:video/mp4;base64,AA'), '');
  assert.equal(sanitizeAssetPath('//evil.com/a.mp4'), '');
});

test('sanitizeConfig falls back per field', () => {
  const c = sanitizeConfig({
    adminPin: '12',
    googleSheetsWebhookUrl: 'http://insecure',
    featuredEvent: { title: '', isoDate: '2026-13-40', time: '99:99', price: -4, durationHours: 50 },
    nextJam: { comingSoon: 'yes' },
    extraJams: [{ title: 'A', isoDate: 'bad', venue: 'X' }],
    film: { src: 'javascript:1', frameCount: 9999 }
  }, JAMUSICA_CONFIG);
  assert.equal(c.adminPin, JAMUSICA_CONFIG.adminPin);
  assert.equal(c.googleSheetsWebhookUrl, '');
  assert.equal(c.featuredEvent.title, JAMUSICA_CONFIG.featuredEvent.title);
  assert.equal(c.featuredEvent.isoDate, '2026-12-06');
  assert.equal(c.featuredEvent.time, JAMUSICA_CONFIG.featuredEvent.time);
  assert.equal(c.featuredEvent.price, JAMUSICA_CONFIG.featuredEvent.price);
  assert.equal(c.featuredEvent.durationHours, JAMUSICA_CONFIG.featuredEvent.durationHours);
  assert.equal(c.nextJam.comingSoon, true);
  assert.deepEqual(c.extraJams, [{ title: 'A', isoDate: '', venue: 'X' }]);
  const withVideos = sanitizeConfig({
    extraJams: [{
      title: 'ג׳אםהולדת לאורן',
      isoDate: '2026-11-19',
      videos: 'https://www.youtube.com/playlist?list=PLGsh4ytr2GF0'
    }, {
      title: 'בלי קישור',
      isoDate: '2026-01-01',
      videos: 'javascript:alert(1)'
    }]
  }, JAMUSICA_CONFIG);
  assert.equal(withVideos.extraJams[0].videos, 'https://www.youtube.com/playlist?list=PLGsh4ytr2GF0');
  assert.equal('videos' in withVideos.extraJams[1], false);
  assert.equal(c.film.src, '');
  assert.equal(c.film.frameCount, 0);
});

test('mergeConfig overlays partial saved config', () => {
  const merged = mergeConfig(JAMUSICA_CONFIG, { featuredEvent: { price: 120 }, extraJams: 'nope' });
  assert.equal(merged.featuredEvent.price, 120);
  assert.equal(merged.featuredEvent.title, JAMUSICA_CONFIG.featuredEvent.title);
  assert.equal(merged.extraJams[0].title, 'ג׳אםהולדת לאורן');
  assert.equal(merged.extraJams[0].videos, 'https://www.youtube.com/playlist?list=PLGsh4ytr2GF0');
  assert.equal(mergeConfig(JAMUSICA_CONFIG, null).adminPin, '2026');
});

test('configToSource round-trips through JSON', () => {
  const src = configToSource(mergeConfig(JAMUSICA_CONFIG, null));
  assert.match(src, /^\/\*\*/);
  const json = src.slice(src.indexOf('Object.freeze(') + 14, src.lastIndexOf(');'));
  assert.equal(JSON.parse(json).featuredEvent.isoDate, '2026-12-06');
});

test('framePath pads the #### placeholder', async () => {
  const { framePath } = await import('../js/motion/scroll-film.js');
  assert.equal(framePath('assets/film/####.webp', 7), 'assets/film/0007.webp');
  assert.equal(framePath('f/##.jpg', 123), 'f/123.jpg');
});

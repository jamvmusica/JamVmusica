import { collectSongs } from '../core/lineup.js';
import { findRole } from '../core/roles.js';
import { el } from './dom.js';

/*
 * The evening's setlist: a deck of song sleeves you flick through sideways (with momentum),
 * and the full numbered list beside it. Vertical swipes always belong to the page.
 */
const pad = (n) => String(n + 1).padStart(2, '0');
const playsOf = (person) => person.roles.map((id) => findRole(id)).filter((r) => r?.instrument).map((r) => r.label).join(' + ');
const whoLine = (song) => song.people.map((p) => (playsOf(p) ? `${p.name} · ${playsOf(p)}` : p.name)).join(' · ');
const votesText = (n) => (n > 1 ? `${n} רוצים לנגן` : '');

const glyph = (song) => el('p', { class: 'sleeve__glyph', 'aria-hidden': 'true', text: song.title.trim().charAt(0) || '♪' });

function sleeve(song, i) {
  // a removed or private video has no cover: fall back to the song's first letter
  const art = song.videoId
    ? el('img', {
      src: `https://i.ytimg.com/vi/${song.videoId}/hqdefault.jpg`, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false', referrerpolicy: 'no-referrer',
      onerror: (e) => e.currentTarget.replaceWith(glyph(song)),
    })
    : glyph(song);
  const body = [
    el('span', { class: 'sleeve__art' }, [art, el('span', { class: 'sleeve__num', dir: 'ltr', text: pad(i) })]),
    el('span', { class: 'sleeve__body' }, [
      el('span', { class: 'sleeve__title', text: song.title }),
      el('ul', { class: 'sleeve__who' }, song.people.slice(0, 3).map((p) => el('li', {}, [
        el('b', { text: p.name }), playsOf(p) ? ` · ${playsOf(p)}` : '',
      ]))),
      el('span', { class: 'sleeve__meta' }, [
        el('span', { class: 'sleeve__votes', text: votesText(song.people.length) }),
        song.youtube ? el('span', { class: 'sleeve__play', text: 'לצפייה' }) : null,
      ]),
    ]),
  ];
  const face = song.youtube
    ? el('a', { class: 'sleeve__face', href: song.youtube, target: '_blank', rel: 'noopener noreferrer', draggable: 'false', 'aria-label': `${song.title} — לצפייה ביוטיוב` }, body)
    : el('div', { class: 'sleeve__face' }, body);
  return el('li', { class: 'sleeve', dataset: { tone: String(i % 3) } }, [el('span', { class: 'sleeve__vinyl', 'aria-hidden': 'true' }), face]);
}

function track(song, i) {
  return el('li', { class: 'track', dataset: { index: String(i) } }, [
    el('button', { class: 'track__btn', type: 'button', 'aria-label': `${song.title} — ${whoLine(song)}` }, [
      el('span', { class: 'track__num', dir: 'ltr', text: pad(i) }),
      el('span', { class: 'track__main' }, [
        el('span', { class: 'track__title', text: song.title }),
        el('span', { class: 'track__who', text: whoLine(song) }),
      ]),
      el('span', { class: 'track__end' }, [
        song.people.length > 1 ? el('span', { class: 'track__votes', dir: 'ltr', text: `×${song.people.length}` }) : null,
      ]),
    ]),
    song.youtube ? el('a', { class: 'track__yt', href: song.youtube, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${song.title} ביוטיוב` }) : null,
  ]);
}

const EMPTY = { title: 'הסט עוד ריק', people: [], youtube: '', videoId: '' };

/* ---------- deck physics ---------- */
const deck = { index: 0, count: 0, drag: null, swallowClick: false, root: null };

function layout(snap) {
  const { root } = deck;
  if (!root) return;
  root.classList.toggle('is-snap', snap);
  const narrow = window.innerWidth < 700;
  const step = narrow ? 34 : 56;
  const sleeves = [...root.querySelectorAll('.sleeve')];
  const cardH = sleeves[0]?.offsetHeight || 420;
  root.style.setProperty('--card-h', `${cardH}px`);
  sleeves.forEach((node, i) => {
    const d = i - deck.index;
    const gone = d < 0; // already played: slides off to the start side and fades
    const x = gone ? -d * 120 : -d * step;
    const y = gone ? d * -6 : Math.min(d, 4) * 10;
    const rot = gone ? -d * 8 : -d * 4.5;
    const scale = 1 - Math.min(Math.abs(d), 4) * 0.04;
    const hidden = d > 4.2 || d < -1.1;
    node.style.zIndex = String(200 - Math.round(Math.abs(d) * 10) - (gone ? 50 : 0));
    node.style.opacity = hidden ? '0' : String(Math.max(0, 1 - Math.max(0, d - 2.5) * 0.4 - Math.max(0, -d) * 0.8));
    node.style.pointerEvents = Math.abs(d) < 0.5 ? 'auto' : 'none';
    node.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rot}deg) scale(${scale})`;
    node.classList.toggle('is-front', Math.abs(d) < 0.5);
  });
  const at = Math.round(deck.index);
  document.querySelectorAll('#songList .track').forEach((row, i) => row.classList.toggle('is-active', i === at && deck.count > 0));
  const many = deck.count > 1;
  const countEl = document.getElementById('songCount');
  if (countEl) { countEl.hidden = !many; countEl.textContent = `${at + 1} / ${deck.count}`; }
  const prev = document.getElementById('songPrev');
  const next = document.getElementById('songNext');
  if (prev) prev.disabled = !many || deck.index <= 0.05;
  if (next) next.disabled = !many || deck.index >= deck.count - 1.05;
}

const clamp = (n) => Math.max(0, Math.min(Math.max(0, deck.count - 1), n));
/** Show song n at the front of the deck (never moves the page). */
export function showSong(n) {
  deck.index = clamp(Math.round(n));
  layout(true);
}

function bindDeck(root) {
  if (deck.root) return;
  deck.root = root;
  document.getElementById('songPrev')?.addEventListener('click', () => showSong(deck.index - 1));
  document.getElementById('songNext')?.addEventListener('click', () => showSong(deck.index + 1));
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); showSong(deck.index + 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); showSong(deck.index - 1); }
  });

  // finger / mouse: horizontal drags flick the deck, vertical ones are left to the page
  root.addEventListener('pointerdown', (e) => {
    if (deck.count < 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    deck.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: deck.index, axis: '', samples: [[performance.now(), e.clientX]] };
  });
  root.addEventListener('pointermove', (e) => {
    const drag = deck.drag;
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'x' : 'y';
      if (drag.axis === 'y') { deck.drag = null; return; }
      root.setPointerCapture?.(e.pointerId);
      root.classList.add('is-drag');
    }
    drag.samples = [...drag.samples.slice(-5), [performance.now(), e.clientX]];
    const per = window.innerWidth < 700 ? 120 : 150;
    // rubber band past the ends
    const raw = drag.start - dx / per;
    deck.index = raw < 0 ? raw * 0.3 : raw > deck.count - 1 ? deck.count - 1 + (raw - deck.count + 1) * 0.3 : raw;
    layout(false);
  });
  const release = (e) => {
    const drag = deck.drag;
    if (!drag || (e && e.pointerId !== drag.id)) return;
    deck.drag = null;
    root.classList.remove('is-drag');
    if (drag.axis !== 'x') return;
    deck.swallowClick = true;
    window.setTimeout(() => { deck.swallowClick = false; }, 350); // touch drags never produce a click
    const [t0, x0] = drag.samples[0];
    const [t1, x1] = drag.samples[drag.samples.length - 1];
    const velocity = (x1 - x0) / Math.max(16, t1 - t0); // px per ms
    const fling = Math.max(-3, Math.min(3, -velocity * 2.2)); // a fast flick skips a few songs
    showSong(deck.index + fling);
  };
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);
  // a drag must not open the song it ended on
  root.addEventListener('click', (e) => {
    if (!deck.swallowClick) return;
    deck.swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  // sideways trackpad / shift-wheel riffles; vertical wheel stays with the page
  let settle = 0;
  root.addEventListener('wheel', (e) => {
    if (deck.count < 2 || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    deck.index = clamp(deck.index + e.deltaX / 240);
    layout(false);
    clearTimeout(settle);
    settle = window.setTimeout(() => showSong(deck.index), 140);
  }, { passive: false });

  document.getElementById('songList')?.addEventListener('click', (e) => {
    const row = e.target instanceof Element ? e.target.closest('.track') : null;
    if (!row || (e.target instanceof Element && e.target.closest('a'))) return;
    showSong(Number(row.dataset.index));
  });
  window.addEventListener('screenchange', () => layout(false)); // turned / resized, not the keyboard
}

/**
 * Paint the setlist from RSVP rows (most-wanted songs first).
 * @param {unknown[]} rows
 */
export function renderSongs(rows) {
  const root = document.getElementById('songDeck');
  const roll = document.getElementById('songRoll');
  const list = document.getElementById('songList');
  if (!root || !roll || !list) return;
  bindDeck(root);
  const songs = collectSongs(rows);
  const front = songs[Math.round(deck.index)]?.title;
  deck.count = songs.length;
  roll.replaceChildren(...(songs.length ? songs.map(sleeve) : [sleeve(EMPTY, 0)]));
  if (!songs.length) roll.firstElementChild?.classList.add('sleeve--empty');
  list.replaceChildren(...(songs.length
    ? songs.map(track)
    : [el('li', { class: 'tracklist__empty', text: 'עוד אין שירים. בסוף העמוד, באישור ההגעה, אפשר לבקש שיר לערב.' })]));
  const lead = document.getElementById('songLead');
  if (lead) {
    const people = new Set(songs.flatMap((s) => s.people.map((p) => p.name))).size;
    lead.textContent = songs.length
      ? `${songs.length} שירים ש־${people} אנשים ביקשו לנגן. הכי מבוקשים ראשונים.`
      : 'השירים שאנשים מבקשים כשהם מאשרים הגעה יופיעו כאן.';
  }
  const hint = document.getElementById('songHint');
  if (hint) hint.hidden = songs.length < 2;
  // keep the same song in front when the list refreshes
  const keep = songs.findIndex((s) => s.title === front);
  deck.index = clamp(keep >= 0 ? keep : 0);
  requestAnimationFrame(() => layout(false));
}

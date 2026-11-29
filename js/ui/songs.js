import { collectSongs } from '../core/lineup.js';
import { findRole } from '../core/roles.js';
import { el } from './dom.js';

const whoOf = (song) => song.people.map((person) => {
  const role = findRole(person.role);
  const label = role?.instrument ? role.label : '';
  return el('span', { text: label ? `${person.name} · ${label}` : person.name });
});

const face = (song, index) => {
  const body = [
    el('span', { class: 'card__mark', dir: 'ltr', 'aria-hidden': 'true', text: String(index + 1).padStart(2, '0') }),
    el('span', { class: 'card__kicker', dir: 'ltr', text: 'SETLIST' }),
    el('span', { class: 'card__title', text: song.title }),
    el('span', { class: 'card__who' }, whoOf(song)),
    song.youtube ? el('span', { class: 'card__play', text: 'לצפייה' }) : null
  ];
  return song.youtube
    ? el('a', { class: 'card__face', href: song.youtube, target: '_blank', rel: 'noopener noreferrer' }, body)
    : el('div', { class: 'card__face' }, body);
};

/**
 * @param {{ title: string, youtube?: string, people: { name: string, role: string }[] }} song
 * @param {number} index
 */
const card = (song, index) => el('li', { class: 'card', dataset: { tone: String(index % 3) } }, [
  face(song, index)
]);

let bound = false;

/** Drag, wheel and arrows. The page keeps vertical scroll; the row takes the sideways motion. */
function bindReel(reel) {
  if (bound || !reel) return;
  bound = true;
  const prev = document.getElementById('songPrev');
  const next = document.getElementById('songNext');
  let startX = 0;
  let startScroll = 0;
  let dragging = false;
  let moved = false;
  let suppressClick = false;

  const max = () => Math.max(0, reel.scrollWidth - reel.clientWidth);
  const pad = () => parseFloat(getComputedStyle(reel).paddingInlineStart) || 0;
  const edges = () => {
    const limit = max();
    const first = reel.querySelector('.card');
    const last = reel.querySelector('.card:last-child');
    if (!first || !last || limit < 2) return { start: true, end: true };
    const box = reel.getBoundingClientRect();
    const inset = pad();
    const firstRight = first.getBoundingClientRect().right;
    const lastLeft = last.getBoundingClientRect().left;
    return {
      start: Math.abs(firstRight - (box.right - inset)) < 48,
      end: lastLeft >= box.left + inset - 48
    };
  };
  // scrollLeft += sign * (card.right - startLine) lands that card on the start edge.
  let sign = 1;
  const line = () => reel.getBoundingClientRect().right - pad();
  const bring = (node, behavior) => {
    if (!node) return;
    const delta = node.getBoundingClientRect().right - line();
    if (Math.abs(delta) < 2) return;
    if (behavior === 'smooth') {
      reel.scrollTo({ left: reel.scrollLeft + sign * delta, behavior: 'smooth' });
      return;
    }
    const before = reel.scrollLeft;
    const rightBefore = node.getBoundingClientRect().right;
    reel.scrollLeft = before + delta;
    const moved = node.getBoundingClientRect().right - rightBefore;
    if (Math.abs(moved) > 4 && Math.sign(moved) !== Math.sign(-delta)) {
      sign = -1;
      reel.scrollLeft = before - delta;
    } else {
      sign = 1;
    }
  };
  const alignStart = () => bring(reel.querySelector('.card'), 'auto');
  const indexNear = () => {
    const cards = [...reel.querySelectorAll('.card')];
    const mark = line();
    let best = 0;
    let dist = Infinity;
    cards.forEach((node, i) => {
      const gap = Math.abs(node.getBoundingClientRect().right - mark);
      if (gap < dist) { dist = gap; best = i; }
    });
    return { cards, best };
  };
  const paint = () => {
    const { start, end } = edges();
    if (prev) prev.disabled = start;
    if (next) next.disabled = end;
  };
  const by = (dir) => {
    const { cards, best } = indexNear();
    bring(cards[Math.max(0, Math.min(cards.length - 1, best + dir))], 'smooth');
  };

  prev?.addEventListener('click', () => by(-1));
  next?.addEventListener('click', () => by(1));
  reel.addEventListener('scroll', paint, { passive: true });
  reel.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); by(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); by(1); }
  });

  reel.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    startScroll = reel.scrollLeft;
    reel.classList.add('is-drag');
    reel.setPointerCapture(e.pointerId);
  });
  reel.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 5) moved = true;
    reel.scrollLeft = startScroll - dx;
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    reel.classList.remove('is-drag');
    if (moved) suppressClick = true;
    paint();
  };
  reel.addEventListener('pointerup', endDrag);
  reel.addEventListener('pointercancel', endDrag);
  reel.addEventListener('click', (e) => {
    if (!suppressClick) return;
    e.preventDefault();
    e.stopPropagation();
    suppressClick = false;
  }, true);

  reel.addEventListener('wheel', (e) => {
    const limit = max();
    if (limit < 2) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!delta) return;
    const { start, end } = edges();
    const forward = delta > 0;
    if ((forward && end) || (!forward && start)) return;
    e.preventDefault();
    e.stopPropagation();
    reel.style.scrollSnapType = 'none';
    reel.scrollLeft -= delta * sign;
    clearTimeout(reel._snap);
    reel._snap = setTimeout(() => { reel.style.scrollSnapType = ''; }, 120);
  }, { passive: false });

  alignStart();
  paint();
  reel._paint = () => { alignStart(); paint(); };
}

/**
 * Paint the horizontal setlist from RSVP rows.
 * @param {unknown[]} rows
 */
export function renderSongs(rows) {
  const roll = document.getElementById('songRoll');
  const reel = document.getElementById('songReel');
  if (!roll || !reel) return;
  bindReel(reel);

  const songs = collectSongs(rows);
  roll.replaceChildren();
  if (!songs.length) {
    roll.append(el('li', { class: 'card card--empty', dataset: { tone: '0' } }, [
      el('div', { class: 'card__face' }, [
        el('span', { class: 'card__kicker', dir: 'ltr', text: 'SETLIST' }),
        el('span', { class: 'card__title', text: 'עוד אין שירים' }),
        el('span', { class: 'card__who' }, [el('span', { text: 'כתבו באישור ההגעה מה בא לכם לנגן' })])
      ])
    ]));
  } else {
    roll.append(...songs.map(card));
  }
  reel._paint?.();
}

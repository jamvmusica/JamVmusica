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

/** A fanned deck. Drag, sideways wheel and arrows riffle one card at a time. Vertical scroll stays with the page. */
function bindReel(reel) {
  if (bound || !reel) return;
  bound = true;
  const roll = reel.querySelector('.reel__track');
  const prev = document.getElementById('songPrev');
  const next = document.getElementById('songNext');
  const countEl = document.getElementById('songCount');
  const hint = document.getElementById('songHint');
  let index = 0;
  let drag = null;
  let suppressClick = false;

  const cards = () => [...roll.querySelectorAll('.card')];
  const last = () => Math.max(0, cards().length - 1);
  const clamp = (n) => Math.max(0, Math.min(last(), n));
  const realDeck = () => {
    const list = cards();
    return list.length > 1 && !list[0].classList.contains('card--empty');
  };

  const layout = (snap) => {
    reel.classList.toggle('is-snap', snap);
    const list = cards();
    const spread = window.innerWidth < 700 ? 46 : 74;
    list.forEach((card, i) => {
      const d = i - index;
      const passed = d < 0;
      const x = passed ? d * 150 : -d * spread;
      const y = passed ? -d * 4 : Math.min(d, 3) * 8;
      const rot = passed ? d * 10 : -d * 6.5;
      const scale = 1 - Math.min(Math.abs(d), 3) * 0.035;
      const hidden = d > 3.15 || d < -1.15;
      card.style.zIndex = String(100 - Math.round(Math.abs(d) * 20));
      card.style.opacity = hidden ? '0' : String(1 - Math.max(0, d - 3) * 0.35);
      card.style.pointerEvents = hidden ? 'none' : 'auto';
      card.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rot}deg) scale(${scale})`;
    });
    const many = realDeck();
    if (countEl) {
      countEl.hidden = !many;
      if (many) countEl.textContent = `${Math.round(index) + 1} / ${list.length}`;
    }
    if (hint) hint.hidden = !many;
    if (prev) prev.disabled = !many || index <= 0.05;
    if (next) next.disabled = !many || index >= last() - 0.05;
  };
  const go = (dir) => {
    index = clamp(Math.round(index) + dir);
    layout(true);
  };

  prev?.addEventListener('click', () => go(-1));
  next?.addEventListener('click', () => go(1));
  reel.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(-1); }
  });

  reel.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !realDeck()) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, index, moved: false, axis: '' };
  });
  reel.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (drag.axis === 'y') { drag = null; return; }
      reel.setPointerCapture(e.pointerId);
      reel.classList.add('is-drag');
    }
    drag.moved = true;
    index = clamp(drag.index - dx / 140);
    layout(false);
  });
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (drag.moved) suppressClick = true;
    drag = null;
    reel.classList.remove('is-drag');
    index = clamp(Math.round(index));
    layout(true);
  };
  reel.addEventListener('pointerup', endDrag);
  reel.addEventListener('pointercancel', endDrag);
  roll.addEventListener('click', (e) => {
    const card = e.target instanceof Element ? e.target.closest('.card') : null;
    if (!card) return;
    const at = cards().indexOf(card);
    if (suppressClick || at > index + 0.4) {
      e.preventDefault();
      e.stopPropagation();
      if (!suppressClick && at > index + 0.4) {
        index = at;
        layout(true);
      }
      suppressClick = false;
    }
  }, true);

  reel.addEventListener('wheel', (e) => {
    if (!realDeck() || Math.abs(e.deltaY) >= Math.abs(e.deltaX) || !e.deltaX) return;
    e.preventDefault();
    e.stopPropagation();
    index = clamp(index + e.deltaX / 220);
    layout(false);
    clearTimeout(reel._snap);
    reel._snap = setTimeout(() => {
      index = clamp(Math.round(index));
      layout(true);
    }, 160);
  }, { passive: false });

  window.addEventListener('resize', () => layout(false), { passive: true });
  layout(false);
  reel._paint = () => {
    index = 0;
    layout(false);
  };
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

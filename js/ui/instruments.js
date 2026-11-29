import { ROLES } from '../core/roles.js';
import { ROLE_SOUNDS } from '../audio/instruments.js';
import { isSoundOn } from '../audio/engine.js';
import { burst } from '../fx/confetti.js';
import { el } from './dom.js';

export const PICK_ROLE_EVENT = 'jam:pick-role';

function card(role, index) {
  const pick = el('button', { class: 'icard__pick btn btn--glass', type: 'button', 'data-pick': role.id }, [
    role.instrument ? `אני על ה${role.label}` : 'אני בא/ה לחגוג'
  ]);
  return el('li', { class: 'icard', 'data-role': role.id, 'data-cursor': isSoundOn() ? 'האזינו' : 'לחצו' }, [
    el('div', { class: 'icard__media' }, [
      el('img', { src: role.image, alt: role.label, loading: 'lazy', decoding: 'async' })
    ]),
    el('div', { class: 'icard__shade', 'aria-hidden': 'true' }),
    el('div', { class: 'icard__body' }, [
      el('div', { class: 'icard__top' }, [
        el('span', { class: 'icard__num', text: String(index + 1).padStart(2, '0') }),
        el('span', { class: 'icard__latin', text: role.latin })
      ]),
      el('div', { class: 'icard__bottom' }, [
        el('h3', { class: 'icard__title', text: role.label }),
        el('p', { class: 'icard__blurb', text: role.blurb }),
        el('div', { class: 'icard__row' }, [
          el('span', { class: 'icard__count', 'data-count-for': role.id, text: '' }),
          pick
        ])
      ])
    ])
  ]);
}

/**
 * Render instrument cards. Tapping a card plays its instrument; the button picks it for RSVP.
 * @param {HTMLElement} track
 */
export function renderInstruments(track) {
  track.replaceChildren(...ROLES.map(card));
  track.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    const pickBtn = target?.closest('[data-pick]');
    if (pickBtn) {
      document.dispatchEvent(new CustomEvent(PICK_ROLE_EVENT, { detail: { role: pickBtn.getAttribute('data-pick'), scroll: true } }));
      return;
    }
    const item = target?.closest('.icard');
    if (!item) return;
    ROLE_SOUNDS[item.getAttribute('data-role')]?.();
    item.classList.remove('is-hit');
    void item.offsetWidth;
    item.classList.add('is-hit');
    if (!isSoundOn()) burst(e.clientX, e.clientY, { count: 40, power: 7 });
  });
}

/**
 * @param {Record<string, { count: number }>} byRole
 */
export function updateInstrumentCounts(byRole) {
  document.querySelectorAll('[data-count-for]').forEach((node) => {
    const count = byRole[node.getAttribute('data-count-for')]?.count ?? 0;
    node.textContent = count > 0 ? `${count} כבר בפנים` : 'עוד פנוי';
    node.classList.toggle('is-filled', count > 0);
  });
}

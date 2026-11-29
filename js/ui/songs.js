import { collectSongs } from '../core/lineup.js';
import { findRole } from '../core/roles.js';
import { formatShortDate } from '../core/dates.js';
import { el } from './dom.js';

const tune = (song, index) => el('li', { class: 'tune' }, [
  el('span', { class: 'tune__n', dir: 'ltr', text: String(index + 1).padStart(2, '0') }),
  el('span', { class: 'tune__title', text: song.title }),
  el('span', { class: 'tune__who' }, song.people.map((person) => {
    const role = findRole(person.role);
    const label = role?.instrument ? role.label : '';
    return el('span', { text: label ? `${person.name} · ${label}` : person.name });
  })),
  song.youtube
    ? el('a', {
      class: 'tune__watch',
      href: song.youtube,
      target: '_blank',
      rel: 'noopener noreferrer',
      text: 'לצפייה ביוטיוב'
    })
    : null
]);

/**
 * Paint the moving setlist ticket from RSVP rows. The sheet calls the request `song`.
 * @param {unknown[]} rows
 * @param {{ isoDate?: string }} event
 */
export function renderSongs(rows, event) {
  const roll = document.getElementById('songRoll');
  const ticket = document.getElementById('songTicket');
  const when = document.getElementById('songWhen');
  if (!roll || !ticket) return;
  if (when) when.textContent = formatShortDate(event?.isoDate) || '';

  const songs = collectSongs(rows);
  roll.replaceChildren();
  roll.style.removeProperty('--roll');
  ticket.classList.remove('is-rolling', 'is-empty');

  if (!songs.length) {
    ticket.classList.add('is-empty');
    roll.append(el('li', { class: 'tune tune--empty' }, [
      el('span', { class: 'tune__title', text: 'עוד אין שירים' }),
      el('span', { class: 'tune__who' }, [el('span', { text: 'כתבו באישור ההגעה מה בא לכם לנגן' })])
    ]));
    return;
  }

  const items = songs.map(tune);
  roll.append(...items);
  if (songs.length > 2) {
    roll.append(...songs.map((song, index) => {
      const copy = tune(song, index);
      copy.setAttribute('aria-hidden', 'true');
      return copy;
    }));
    roll.style.setProperty('--roll', `${Math.max(18, songs.length * 5)}s`);
    ticket.classList.add('is-rolling');
  }
}

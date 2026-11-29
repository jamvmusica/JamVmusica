import { ROLES } from '../core/roles.js';
import { ROLE_SOUNDS } from '../audio/instruments.js';
import { el } from './dom.js';

const MAX_SHOWN = 5;

const countText = (n) => (n > 1 ? `${n} על זה` : n === 1 ? 'אחד על זה' : 'מקום פנוי');

/** One instrument: its photo, and every person on it on their own line. */
function card(role, info, celebrant) {
  const names = info?.names ?? [];
  const shown = names.slice(0, MAX_SHOWN);
  const people = shown.map((name) => {
    const star = Boolean(celebrant) && name.includes(celebrant);
    return el('li', { class: `inst__person${star ? ' is-star' : ''}` }, [
      el('span', { class: 'inst__name', text: name }),
      star ? el('span', { class: 'inst__tag', text: 'יום הולדת' }) : null,
    ]);
  });
  if (names.length > shown.length) people.push(el('li', { class: 'inst__more', text: `ועוד ${names.length - shown.length}` }));
  return el('li', {
    class: `inst${names.length ? ' is-filled' : ''}`,
    'data-role': role.id,
    tabindex: '0',
    role: 'button',
    'aria-label': `${role.label}: ${names.length ? names.join(', ') : 'מקום פנוי'}. לחצו כדי לשמוע`,
  }, [
    el('span', { class: 'inst__img', 'aria-hidden': 'true' }, [el('img', { src: role.image, alt: '', loading: 'lazy', decoding: 'async' })]),
    el('span', { class: 'inst__top', 'aria-hidden': 'true' }, [
      el('span', { class: 'inst__latin', dir: 'ltr', text: role.latin }),
      el('span', { class: 'inst__count', text: countText(names.length) }),
    ]),
    el('h3', { class: 'inst__title', text: role.label }),
    people.length ? el('ul', { class: 'inst__people' }, people) : el('p', { class: 'inst__open', text: 'עוד אף אחד — אולי את/ה?' }),
  ]);
}

let bound = false;

function bindSounds(grid) {
  if (bound) return;
  bound = true;
  const play = (item) => {
    ROLE_SOUNDS[item.getAttribute('data-role')]?.();
    item.classList.remove('is-hit');
    void item.offsetWidth;
    item.classList.add('is-hit');
  };
  grid.addEventListener('click', (e) => {
    const item = e.target instanceof Element ? e.target.closest('.inst') : null;
    if (item) play(item);
  });
  grid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const item = e.target instanceof Element ? e.target.closest('.inst') : null;
    if (!item) return;
    e.preventDefault();
    play(item);
  });
}

/**
 * The band, straight: every instrument with the people on it, and who comes just to party.
 * @param {import('../core/lineup.js').LineupSummary} summary
 * @param {{ celebrant?: string }} ctx
 */
export function renderStage(summary, { celebrant = '' } = {}) {
  const grid = document.getElementById('stageGrid');
  if (!grid) return;
  bindSounds(grid);
  grid.replaceChildren(...ROLES.filter((r) => r.instrument).map((role) => card(role, summary.byRole[role.id], celebrant)));
  const crew = document.getElementById('stageCrew');
  const party = summary.byRole.party?.names ?? [];
  if (crew) {
    crew.hidden = !party.length;
    crew.replaceChildren(...(party.length ? [el('strong', { text: 'באים לחגוג: ' }), party.join(' · ')] : []));
  }
}

import { ROLES } from '../core/roles.js';
import { playRole, prefetchStage, onStageIdle } from '../audio/stage-sounds.js';
import { duckFor, endDuck } from './soundtrack.js';
import { el } from './dom.js';

const MAX_SHOWN = 5;

const countText = (n) => (n > 0 ? `${n} על זה` : 'מקום פנוי');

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
      // the "tap to hear" pill: ▶ when idle, dancing bars while this instrument plays
      el('span', { class: 'inst__play' }, [
        el('span', { class: 'inst__eq' }, [el('i'), el('i'), el('i'), el('i')]),
        el('span', { class: 'inst__play-text' }),
      ]),
      el('span', { class: 'inst__count', text: countText(names.length) }),
    ]),
    el('span', { class: 'inst__latin', dir: 'ltr', 'aria-hidden': 'true', text: role.latin }),
    el('h3', { class: 'inst__title', text: role.label }),
    people.length ? el('ul', { class: 'inst__people' }, people) : el('p', { class: 'inst__open', text: 'עוד אף אחד — אולי את/ה?' }),
  ]);
}

let bound = false;
const state = new Map(); // role → 'loading' | 'playing' (survives the grid being re-rendered)
const timers = new Map();

function paintState(grid) {
  grid.querySelectorAll('.inst').forEach((item) => {
    const s = state.get(item.dataset.role);
    item.classList.toggle('is-loading', s === 'loading');
    item.classList.toggle('is-playing', s === 'playing');
    item.setAttribute('aria-pressed', String(s === 'playing'));
  });
}

function setState(grid, role, value) {
  if (value) state.set(role, value);
  else state.delete(role);
  paintState(grid);
}

/** Fetch the recordings once the band is a screen or so away — the first tap should just play. */
function prefetchWhenNear(grid) {
  if (!('IntersectionObserver' in window)) { prefetchStage(); return; }
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    prefetchStage();
  }, { rootMargin: '0px 0px 150% 0px' });
  io.observe(grid);
}

function bindSounds(grid) {
  if (bound) return;
  bound = true;
  prefetchWhenNear(grid);
  onStageIdle(endDuck);
  const play = (item) => {
    const role = item.getAttribute('data-role');
    item.classList.remove('is-hit');
    void item.offsetWidth;
    item.classList.add('is-hit');
    playRole(role, { onLoading: () => setState(grid, role, 'loading') })
      .then((res) => {
        if (res?.busy) return; // a second tap while its recordings are still arriving
        [`${role}:on`, `${role}:off`].forEach((k) => clearTimeout(timers.get(k)));
        if (!res || res.stopped) { setState(grid, role, null); return; }
        duckFor(res.end);
        setState(grid, role, res.start > 0.05 ? 'loading' : 'playing'); // waiting for the band's next beat
        timers.set(`${role}:on`, window.setTimeout(() => setState(grid, role, 'playing'), res.start * 1000));
        timers.set(`${role}:off`, window.setTimeout(() => setState(grid, role, null), res.end * 1000));
      })
      .catch((error) => {
        console.warn('[stage] could not play', role, error);
        setState(grid, role, null);
      });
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
  paintState(grid);
  const crew = document.getElementById('stageCrew');
  const party = summary.byRole.party?.names ?? [];
  if (crew) {
    crew.hidden = !party.length;
    crew.replaceChildren(...(party.length ? [el('strong', { text: 'באים לחגוג: ' }), party.join(' · ')] : []));
  }
}

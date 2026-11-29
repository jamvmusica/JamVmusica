import { formatDisplayDate, parseIsoDate } from '../core/dates.js';
import { blip } from '../audio/instruments.js';
import { el } from './dom.js';
import { toast } from './toast.js';

const sortKey = (iso) => (parseIsoDate(iso) ? iso : '9999-99-99');

function row({ date, title, sub, badge, soon }) {
  return el('li', { class: `jam${soon ? ' jam--soon' : ''}` }, [
    el('button', { class: 'jam__btn', type: 'button', 'data-toast': [title, sub, date].filter(Boolean).join(' · ') }, [
      el('span', { class: 'jam__date', dir: 'ltr', text: date || '—' }),
      el('span', { class: 'jam__main' }, [
        el('span', { class: 'jam__title', text: title }),
        sub ? el('span', { class: 'jam__sub', text: sub }) : null
      ]),
      badge ? el('span', { class: 'jam__badge', text: badge }) : null,
      el('span', { class: 'jam__arrow', 'aria-hidden': 'true', text: '←' })
    ])
  ]);
}

/**
 * @param {any} config
 */
export function renderJams(config) {
  const list = document.getElementById('jamsList');
  if (!list) return;
  const nj = config.nextJam;
  const extras = [...config.extraJams]
    .sort((a, b) => sortKey(a.isoDate).localeCompare(sortKey(b.isoDate)))
    .map((jam) => row({ date: formatDisplayDate(jam.isoDate), title: jam.title, sub: jam.venue }));
  const next = row({ date: nj.comingSoon ? 'TBA' : '', title: nj.title, sub: nj.subtitle, badge: nj.badge, soon: nj.comingSoon });
  list.replaceChildren(next, ...extras);
}

export function bindJams() {
  document.getElementById('jamsList')?.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-toast]') : null;
    if (!btn) return;
    blip(988);
    toast(btn.getAttribute('data-toast'));
  });
}

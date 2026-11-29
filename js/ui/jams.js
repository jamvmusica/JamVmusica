import { formatDisplayDate, parseIsoDate } from '../core/dates.js';
import { blip } from '../audio/instruments.js';
import { el } from './dom.js';
import { toast } from './toast.js';

function row({ date, title, sub, badge, soon, href }) {
  const inner = [
    el('span', { class: 'jam__date', dir: 'ltr', text: date || '—' }),
    el('span', { class: 'jam__main' }, [
      el('span', { class: 'jam__title', text: title }),
      sub ? el('span', { class: 'jam__sub', text: sub }) : null
    ]),
    badge ? el('span', { class: 'jam__badge', text: badge }) : null,
    el('span', { class: 'jam__arrow', 'aria-hidden': 'true', text: '←' })
  ];
  const control = href
    ? el('a', { class: 'jam__btn', href, target: '_blank', rel: 'noopener noreferrer' }, inner)
    : el('button', { class: 'jam__btn', type: 'button', 'data-toast': [title, sub, date].filter(Boolean).join(' · ') }, inner);
  const kind = soon ? ' jam--soon' : href ? ' jam--past' : '';
  return el('li', { class: `jam${kind}` }, [control]);
}

/**
 * @param {any} config
 */
export function renderJams(config) {
  const list = document.getElementById('jamsList');
  if (!list) return;
  const nj = config.nextJam;
  const extras = [...config.extraJams]
    .sort((a, b) => {
      const ak = parseIsoDate(a.isoDate) ? a.isoDate : '';
      const bk = parseIsoDate(b.isoDate) ? b.isoDate : '';
      if (!ak) return 1;
      if (!bk) return -1;
      return bk.localeCompare(ak);
    })
    .map((jam) => row({
      date: formatDisplayDate(jam.isoDate),
      title: jam.title,
      sub: jam.videos ? 'הסרטונים מהערב' : jam.venue,
      badge: jam.videos ? 'היה' : '',
      href: jam.videos || ''
    }));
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

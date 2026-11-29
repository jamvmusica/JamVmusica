import { findRole } from '../core/roles.js';
import { firstName, displayName } from '../core/lineup.js';
import { formatShortDate } from '../core/dates.js';
import { onStep, setStems, setScene, isGrooveRunning, BPM } from '../audio/groove.js';
import { el } from './dom.js';

/*
 * "Tonight's band": right after the loader, every musician who confirmed is announced on the beat,
 * and their instrument joins the groove at that moment — the band literally assembles as you watch.
 * Returning visitors are greeted by name; the birthday person gets top billing.
 */
const ORDER = ['drums', 'bass', 'keys', 'guitar', 'vocals', 'winds', 'party'];
const STEM = { drums: 'drums', bass: 'bass', keys: 'keys', guitar: 'guitar', vocals: 'vox', winds: 'lead', party: 'perc' };
const LEVEL = { drums: 1, bass: 1, keys: 0.8, guitar: 0.7, vox: 0.6, lead: 0.7, perc: 0.8 };
const BEAT_MS = 60000 / BPM;

const isCelebrant = (name, celebrant) => Boolean(celebrant) && displayName(name).includes(celebrant);
const sameName = (a, b) => displayName(a).toLowerCase() === displayName(b).toLowerCase();

function act(role, names, { celebrant, own }) {
  const meta = findRole(role);
  const filled = names.length > 0;
  return el('li', { class: `act${filled ? ' is-filled' : ''}`, 'data-role': role }, [
    el('span', { class: 'act__media' }, [el('img', { src: meta.image, alt: '', decoding: 'async' })]),
    el('span', { class: 'act__role' }, [el('span', { dir: 'ltr', class: 'act__latin', text: meta.latin }), ` ${meta.label}`]),
    el('span', { class: 'act__names' }, filled
      ? names.slice(0, 4).map((name) => el('span', { class: 'act__who' }, [
        el('span', { class: `act__name${isCelebrant(name, celebrant) ? ' is-star' : ''}`, text: name }),
        isCelebrant(name, celebrant) ? el('span', { class: 'act__tag act__tag--star', text: '🎂 יום הולדת' }) : null,
        own && sameName(name, own.name) ? el('span', { class: 'act__tag', text: 'את/ה' }) : null,
      ]))
      : [el('span', { class: 'act__name is-open', text: 'פנוי · אולי את/ה?' })]),
    names.length > 4 ? el('span', { class: 'act__more', text: `+${names.length - 4}` }) : null,
  ]);
}

/**
 * @param {{ root: HTMLElement, summary: import('../core/lineup.js').LineupSummary, own: any, config: any, gsap?: any }} opts
 * @returns {Promise<void>}
 */
export function runEntrance({ root, summary, own, config, gsap }) {
  const event = config.featuredEvent;
  const people = summary.people;
  const roles = ORDER.filter((r) => people === 0 || summary.byRole[r].count > 0 || r !== 'party');
  root.querySelector('#entranceEyebrow').textContent = `${formatShortDate(event.isoDate)} · ${event.title}`;
  root.querySelector('#entranceTitle').textContent = people > 0 ? 'הלהקה של הערב' : 'הבמה מחכה לכם';
  const greet = root.querySelector('#entranceGreet');
  const ownRole = own ? findRole(own.role) : null;
  greet.textContent = own?.name ? `איזה כיף שחזרת, ${firstName(own.name)}${ownRole ? ` · ${ownRole.label}` : ''}` : '';
  greet.hidden = !own?.name;
  const list = root.querySelector('#entranceLineup');
  list.replaceChildren(...roles.map((r) => act(r, summary.byRole[r].names, { celebrant: event.celebrant, own })));
  const foot = root.querySelector('#entranceFoot');
  foot.textContent = people > 0
    ? `${people} כבר אישרו · עוד מקום על הבמה — גללו`
    : 'עוד אף אחד לא אישר — תהיו הראשונים. גללו';
  root.hidden = false;
  document.documentElement.classList.add('is-entrance');

  // modal for real: everything behind the overlay is inert until it closes
  const behind = ['nav', 'main', 'finale'].map((id) => document.getElementById(id)).filter(Boolean);
  behind.forEach((node) => node.setAttribute('inert', ''));

  return new Promise((resolve) => {
    const items = Array.from(list.children);
    const beatsPer = items.length > 4 ? 1 : 2;
    let beats = 0;
    let index = 0;
    let done = false;
    let lastBeat = 0;
    let lastGrooveBeat = 0;

    const reveal = () => {
      if (index >= items.length) return false;
      const item = items[index];
      item.classList.add('is-in');
      const stem = STEM[item.dataset.role];
      if (stem) setStems({ [stem]: LEVEL[stem] }, 0.25);
      index += 1;
      return true;
    };
    const onKey = (e) => { if (e.key === 'Escape') finish(); };
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(fallback);
      unsubscribe();
      document.removeEventListener('keydown', onKey);
      setScene('hero', 1.6);
      document.documentElement.classList.remove('is-entrance');
      behind.forEach((node) => node.removeAttribute('inert'));
      const main = document.getElementById('main');
      if (main) {
        main.setAttribute('tabindex', '-1');
        main.focus({ preventScroll: true });
      }
      const close = () => { root.hidden = true; resolve(); };
      if (gsap) gsap.to(root, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.1, ease: 'expo.inOut', onComplete: close });
      else close();
    };
    // one beat source: the groove when it plays, a steady clock otherwise (never both, never neither)
    const advance = (isBeat, fromGroove = false) => {
      if (!isBeat || done) return;
      const now = performance.now();
      if (fromGroove) lastGrooveBeat = now;
      else if (now - lastGrooveBeat < BEAT_MS * 1.5) return;
      if (now - lastBeat < BEAT_MS * 0.6) return;
      lastBeat = now;
      root.classList.remove('is-beat');
      void root.offsetWidth;
      root.classList.add('is-beat');
      beats += 1;
      if (beats < 3) return; // let the first bar breathe
      if ((beats - 3) % beatsPer === 0 && reveal()) return;
      if (index >= items.length && beats >= 3 + items.length * beatsPer + 5) finish();
    };
    const unsubscribe = onStep((info) => advance(info.beat, true));
    const fallback = window.setInterval(() => advance(true), BEAT_MS);
    if (isGrooveRunning()) setStems({ perc: 0.6, keys: 0.35 }, 0.4);

    const skip = root.querySelector('#entranceSkip');
    skip.addEventListener('click', finish, { once: true });
    document.addEventListener('keydown', onKey);
    skip.focus({ preventScroll: true });
  });
}

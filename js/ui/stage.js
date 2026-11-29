import { ROLES, findRole, roleLabels, rolesOf } from '../core/roles.js';
import { isSamePerson } from '../core/lineup.js';
import { loadOwnRsvp } from '../core/storage.js';
import { ROLE_SOUNDS } from '../audio/instruments.js';
import { isSoundOn } from '../audio/engine.js';
import { onStep, setStems, setScene, isGrooveRunning, BPM, STEMS } from '../audio/groove.js';
import { currentScene } from './soundtrack.js';
import { eventIsPast } from './event-panel.js';
import { loadLineup, localLineup } from './lineup.js';
import { TOGGLE_ROLE_EVENT, ROLES_CHANGED_EVENT } from './role-events.js';
import { SOUND_EVENT } from './nav.js';
import { el, prefersReducedMotion } from './dom.js';

/*
 * The stage: one drawing that shows who is coming and on what.
 * Every role is a position; confirmed friends stand on theirs by name, an empty position
 * stays dim. Tapping a position plays the instrument and toggles it in the RSVP form.
 * The first time the stage scrolls into view the lights come up one position per beat —
 * and when the soundtrack is playing, each friend's instrument joins the groove with them.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
const ORDER = ['drums', 'bass', 'keys', 'guitar', 'vocals', 'winds', 'party'];
const STEM = { drums: 'drums', bass: 'bass', keys: 'keys', guitar: 'guitar', vocals: 'vox', winds: 'lead', party: 'perc' };
const LEVEL = { drums: 1, bass: 1, keys: 0.8, guitar: 0.7, vox: 0.6, lead: 0.7, perc: 0.8 };
const BEAT_MS = 60000 / BPM;
const MAX_NAMES = 8;
const INSTRUMENT_COUNT = ROLES.filter((role) => role.instrument).length;

/** A quiet invitation on each empty position. */
const INVITE = Object.freeze({
  drums: 'יש מקום לכמה מתופפים',
  bass: 'יש מקום לכמה נגני בס',
  keys: 'יש מקום לכמה קלידנים',
  guitar: 'יש מקום לכמה גיטריסטים',
  vocals: 'יש מקום לכמה זמרים',
  winds: 'יש מקום לכמה כלי נשיפה',
  party: 'בלי כלי? יש מקום לכולם מול הבמה.',
});

const num = (value) => el('span', { class: 'num', text: String(value) });

function icon(id) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'spot__icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#i-${id}`);
  svg.append(use);
  return svg;
}

function buildSpot(role) {
  const names = el('ul', { class: 'spot__names' });
  const count = el('span', { class: 'spot__count num', hidden: true });
  const button = el('button', { class: 'spot__btn', type: 'button', 'aria-pressed': 'false', 'data-role': role.id }, [
    el('span', { class: 'spot__ring' }, [icon(role.id), count]),
    el('span', { class: 'spot__label', text: role.label }),
  ]);
  const node = el('li', { class: `spot${role.instrument ? '' : ' spot--room'}`, 'data-role': role.id }, [
    el('span', { class: 'spot__light', 'aria-hidden': 'true' }),
    button,
    el('div', { class: 'spot__who' }, [
      names,
      el('p', { class: 'spot__invite', text: INVITE[role.id] ?? '' }),
      el('p', { class: 'spot__picked', text: 'הבחירה שלך' }),
    ]),
  ]);
  return { node, button, names, count };
}

/** "3 אישורי הגעה (5 עם האורחים) · 4 מתוך 6 עמדות מאוישות" — numbers isolated so they read correctly in RTL. */
function leadParts(summary) {
  const people = summary.people === 1 ? ['אישור הגעה אחד'] : [num(summary.people), ' אישורי הגעה'];
  const guests = summary.total > summary.people ? [' (', num(summary.total), ' עם האורחים)'] : [];
  const covered = summary.coveredRoles;
  const spots = covered === 0
    ? ['עוד אין כלים על הבמה']
    : covered >= INSTRUMENT_COUNT
      ? ['כל העמדות מאוישות']
      : covered === 1
        ? ['עמדה אחת מתוך ', num(INSTRUMENT_COUNT), ' מאוישת']
        : [num(covered), ' מתוך ', num(INSTRUMENT_COUNT), ' עמדות מאוישות'];
  return [...people, ...guests, ' · ', ...spots];
}

/**
 * @param {{ getConfig: () => any }} deps
 * @returns {{ refresh: () => Promise<void>, celebrateOwn: () => void }}
 */
export function initStage({ getConfig }) {
  const section = document.getElementById('stage');
  const room = document.getElementById('stageRoom');
  const title = document.getElementById('stageTitle');
  const lead = document.getElementById('stageLead');
  const hintText = document.getElementById('stageHintText');
  const hintSound = document.getElementById('stageSound');
  const statusBox = document.getElementById('stageStatus');
  const statusText = document.getElementById('stageStatusText');
  const retry = document.getElementById('stageRetry');
  const pick = document.getElementById('stagePick');
  const pickRoles = document.getElementById('stagePickRoles');
  const pickCta = document.getElementById('stagePickCta');

  const spots = Object.fromEntries(ROLES.map((role) => [role.id, buildSpot(role)]));
  document.getElementById('stageSpots').replaceChildren(...ORDER.filter((id) => findRole(id)?.instrument).map((id) => spots[id].node));
  document.getElementById('stageCrowd').replaceChildren(...ORDER.filter((id) => !findRole(id)?.instrument).map((id) => spots[id].node));

  let summary = localLineup(getConfig());
  let state = 'ready'; // 'loading' | 'ready' | 'error'
  let selected = [];
  let inView = false;
  let lights = 'off'; // 'off' (not animated) | 'armed' | 'running' | 'up'
  let flarePending = false;

  const own = () => loadOwnRsvp(getConfig().featuredEvent.isoDate);
  const past = () => eventIsPast(getConfig().featuredEvent);

  function renderHint() {
    const sound = isSoundOn();
    const room = 'בכל עמדה יש מקום לכמה נגנים. ';
    hintText.textContent = past()
      ? `${room}לחצו על עמדה כדי לשמוע אותה.`
      : sound ? `${room}לחצו כדי לשמוע ולבחור.` : `${room}לחצו כדי לבחור. רוצים גם לשמוע?`;
    hintSound.hidden = sound;
  }

  function renderPick() {
    const mine = own();
    const unchanged = mine?.name && rolesOf(mine).join() === selected.join();
    pick.hidden = past() || !selected.length || Boolean(unchanged);
    pickRoles.textContent = roleLabels(selected);
    pickCta.textContent = mine?.name ? 'לעדכון האישור' : 'לאישור הגעה';
    ORDER.forEach((id) => {
      const on = !past() && selected.includes(id);
      spots[id].node.classList.toggle('is-picked', on);
      if (past()) spots[id].button.removeAttribute('aria-pressed');
      else spots[id].button.setAttribute('aria-pressed', String(on));
    });
  }

  function render() {
    const config = getConfig();
    const isPast = past();
    const mine = own();
    const celebrant = config.featuredEvent.celebrant;
    section.classList.toggle('is-past', isPast);
    room.dataset.state = state;

    ORDER.forEach((id) => {
      const info = summary.byRole[id];
      const shown = info.names.slice(0, MAX_NAMES);
      const extra = info.names.length - shown.length;
      const items = shown.map((name) => el('li', { class: `spot__name${mine?.name && isSamePerson(name, mine.name) ? ' is-you' : ''}` }, [
        name,
        celebrant && name.includes(celebrant) ? el('span', { class: 'spot__tag', text: 'יום הולדת' }) : null,
      ]));
      if (extra > 0) items.push(el('li', { class: 'spot__more num', text: `+${extra}` }));
      spots[id].names.replaceChildren(...items);
      const many = info.count > 1;
      spots[id].count.hidden = !many;
      spots[id].count.textContent = String(info.count);
      spots[id].node.classList.toggle('is-filled', info.count > 0);
      spots[id].node.classList.toggle('is-shared', many);
      spots[id].node.classList.toggle('is-mine', Boolean(mine?.name) && rolesOf(mine).includes(id)); // already confirmed here
    });

    // "empty" is only said when we actually know the list; while it loads (or failed) nothing is claimed
    const empty = summary.people === 0;
    const known = state === 'ready';
    title.textContent = isPast ? 'מי היה על הבמה.' : empty && known ? 'הבמה עוד ריקה.' : 'מי כבר על הבמה?';
    if (!empty) lead.replaceChildren(...leadParts(summary));
    else if (state === 'loading') lead.textContent = 'רגע, בודקים מי כבר אישר הגעה…';
    else if (state === 'error') lead.textContent = 'לא הצלחנו לבדוק כרגע מי כבר אישר הגעה.';
    else if (isPast) lead.textContent = 'אין כאן אישורי הגעה שמורים מהערב הזה.';
    else lead.textContent = 'כל מי שמאשר הגעה מופיע כאן בשמו, בעמדה שלו. אפשר להיות הראשונים.';

    statusBox.classList.toggle('is-error', state === 'error');
    retry.hidden = state !== 'error';
    statusText.textContent = state === 'loading'
      ? 'טוענים את רשימת החברים…'
      : state === 'error'
        ? `רשימת החברים לא נטענה כרגע.${mine?.name ? ' בינתיים מוצג רק האישור שלך.' : ''}`
        : '';

    renderHint();
    renderPick();
    if (flarePending && inView && lights !== 'armed' && lights !== 'running') flare();
  }

  /** My own name glows for a moment (after I confirm, the next time the stage is on screen). */
  function flare() {
    const mine = Array.from(room.querySelectorAll('.spot__name.is-you'));
    if (!mine.length) return;
    flarePending = false;
    mine.forEach((node) => {
      node.classList.remove('is-flare');
      void node.offsetWidth;
      node.classList.add('is-flare');
    });
  }

  /** Lights up one position per beat; the groove (when playing) is the clock, a timer otherwise. */
  function lightUp() {
    lights = 'running';
    const band = isGrooveRunning() && summary.people > 0;
    if (band) setStems({ ...Object.fromEntries(STEMS.map((stem) => [stem, 0])), perc: 0.5 }, 0.5);
    let index = 0;
    let lastBeat = 0;
    let lastGrooveBeat = 0;
    let unsubscribe = () => {};
    let fallback = 0;

    const finish = () => {
      lights = 'up';
      unsubscribe();
      clearInterval(fallback);
      if (band) window.setTimeout(() => setScene(currentScene(), 1.6), BEAT_MS * 4);
      window.setTimeout(() => { room.classList.remove('is-dark'); if (flarePending && inView) flare(); }, 1400);
    };
    // one beat source: the groove when it plays, a steady clock otherwise (never both)
    const advance = (fromGroove) => {
      if (lights !== 'running') return;
      const now = performance.now();
      if (fromGroove) lastGrooveBeat = now;
      else if (now - lastGrooveBeat < BEAT_MS * 1.5) return;
      if (now - lastBeat < BEAT_MS * 0.6) return;
      lastBeat = now;
      const id = ORDER[index];
      spots[id].node.classList.add('is-on');
      if (band && summary.byRole[id].count > 0) setStems({ [STEM[id]]: LEVEL[STEM[id]] }, 0.25);
      index += 1;
      if (index >= ORDER.length) finish();
    };
    unsubscribe = onStep((info) => { if (info.beat) advance(true); });
    fallback = window.setInterval(() => advance(false), BEAT_MS);
  }

  // The dark state is only ever applied together with the observer that lifts it.
  if ('IntersectionObserver' in window) {
    if (!prefersReducedMotion()) {
      lights = 'armed';
      room.classList.add('is-dark');
    }
    new IntersectionObserver((entries) => {
      inView = entries.some((entry) => entry.isIntersecting);
      if (!inView) return;
      if (lights === 'armed') lightUp();
      else if (flarePending && lights !== 'running') flare();
    }, { threshold: 0.3 }).observe(room);
  }

  const onTap = (event) => {
    const button = event.target instanceof Element ? event.target.closest('.spot__btn') : null;
    if (!button) return;
    const id = button.getAttribute('data-role');
    ROLE_SOUNDS[id]?.();
    const { node } = spots[id];
    node.classList.remove('is-hit');
    void node.offsetWidth;
    node.classList.add('is-hit');
    if (!past()) document.dispatchEvent(new CustomEvent(TOGGLE_ROLE_EVENT, { detail: { role: id } }));
  };
  room.addEventListener('click', onTap);
  document.addEventListener(ROLES_CHANGED_EVENT, (event) => {
    selected = Array.isArray(event.detail?.roles) ? event.detail.roles : [];
    renderPick();
  });
  document.addEventListener(SOUND_EVENT, renderHint);

  async function refresh() {
    const config = getConfig();
    if (config.googleSheetsWebhookUrl) {
      state = 'loading';
      if (summary.people === 0) summary = localLineup(config);
      render();
    }
    const result = await loadLineup(config);
    if (!result) return; // a newer refresh is on its way
    summary = result.summary;
    state = result.ok ? 'ready' : 'error';
    render();
  }
  retry.addEventListener('click', refresh);

  render();
  return {
    refresh,
    celebrateOwn: () => { flarePending = true; },
  };
}

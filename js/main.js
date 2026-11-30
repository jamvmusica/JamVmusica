import { JAMUSICA_CONFIG } from './config.js';
import { loadConfig, hasLocalConfig, forgetDeviceRsvps } from './core/storage.js';
import { toast } from './ui/toast.js';
import { setSound } from './audio/engine.js';
import { accent, isGrooveRunning } from './audio/groove.js';
import { initConfetti } from './fx/confetti.js';
import { initCursor } from './fx/cursor.js';
import { $, $$, prefersReducedMotion, splitChars } from './ui/dom.js';
import { runLoader, exitLoader } from './ui/loader.js';
import { initNav } from './ui/nav.js';
import { renderEventPanel, bindEventPanel } from './ui/event-panel.js';
import { refreshLineup, getLineupSummary, getRows, onLineupRendered, addSessionSignup } from './ui/lineup.js';
import { initRsvpForm } from './ui/rsvp-form.js';
import { initPassTilt } from './ui/pass.js';
import { renderJams, bindJams } from './ui/jams.js';
import { initAdmin } from './ui/admin.js';
import { renderCredits } from './ui/credits.js';
import { runEntrance } from './ui/entrance.js';
import { bindSceneMixer, startBeatVisuals, snareAccent, guitarAccent, celebrateRole } from './ui/soundtrack.js';
import { initSmoothScroll, scrollToTop } from './motion/smooth.js';
import { initViewport, requestRefresh } from './motion/viewport.js';
import { initHeroShatter, buildStaticHero, HERO_IMAGES } from './motion/hero-shatter.js';
import { initDatePortal, initManifesto, initStudioStack, initReveals } from './motion/scenes.js';
import { initScrollFilm } from './motion/scroll-film.js';
import { initSnareScene } from './motion/snare-scene.js';
import { initGuitarScene } from './motion/guitar-scene.js';

let config = loadConfig(JAMUSICA_CONFIG);
const getConfig = () => config;

const libs = { gsap: window.gsap, ScrollTrigger: window.ScrollTrigger, Lenis: window.Lenis };
const canAnimate = Boolean(libs.gsap && libs.ScrollTrigger) && !prefersReducedMotion();
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// The site is a story read top to bottom: every visit starts at the opening, never mid-page.
if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search);

function renderAll() {
  renderEventPanel(config);
  renderJams(config);
  $('#filmEyebrow').textContent = config.film.eyebrow;
  $('#filmTitle').textContent = config.film.title;
  $('#filmSub').textContent = config.film.subtitle;
}

function initMotion() {
  const { gsap, ScrollTrigger } = libs;
  gsap.registerPlugin(ScrollTrigger);
  // ScrollTrigger must never re-measure by itself: a refresh scrolls to the top and back, and on a
  // phone with the keyboard up that can land you anywhere. viewport.js decides when (never mid-typing).
  ScrollTrigger.config({ ignoreMobileResize: true, autoRefreshEvents: 'DOMContentLoaded' });

  initDatePortal(libs, {
    section: $('#hero'),
    mask: $('.portal__mask'),
    getFocus: () => document.getElementById('eventMaskDot'),
    stage: $('.portal__stage'),
    party: $('#portalParty'),
    veil: $('.portal__veil'),
    hint: $('.portal__hint'),
    mark: $('.portal__mark'),
    bloom: $('#portalBloom'),
  });
  const hero = initHeroShatter(libs, {
    section: $('#band'),
    stage: $('#shatter'),
    title: $('#heroTitle'),
    captions: $$('.cap'),
    cue: $('.hero__cue'),
    onPhase: (phase) => { if (phase && isGrooveRunning()) accent('crash', 0.5); },
  });
  initManifesto(libs, { section: $('#manifesto'), text: $('#manifestoText'), bg: $('.manifesto__bg') });
  initSnareScene(libs, { section: $('#snare'), onAccent: snareAccent });
  initScrollFilm(libs, { section: $('#film'), canvas: $('#filmCanvas'), film: config.film });
  initGuitarScene(libs, { section: $('#guitar'), onAccent: guitarAccent });
  initStudioStack(libs, { section: $('#studio'), scene: $('.stack__scene'), layers: $$('.layer'), features: $$('.feature'), price: $('.studio__price'), steps: $$('.studio__steps i') });
  initReveals(libs, { finaleChars: splitChars($('#finaleBig')), finaleImg: $('.finale__media img'), finale: $('#finale') });
  bindSceneMixer(ScrollTrigger);
  return hero;
}

async function boot() {
  forgetDeviceRsvps();
  const root = document.documentElement;
  root.classList.toggle('motion', canAnimate);
  let animated = canAnimate;
  initViewport({ onChange: () => { if (animated) libs.ScrollTrigger.refresh(); } });
  initConfetti($('#fxCanvas'));
  initCursor($('.cursor'));

  renderAll();
  renderCredits($('#creditsList'));
  bindEventPanel(getConfig);
  bindJams();
  initPassTilt($('#passCard'));

  // An animation failure must never take the RSVP form / admin / lineup down with it.
  let hero = null;
  if (animated) {
    try {
      hero = initMotion();
    } catch (error) {
      console.error('[jamusica] motion init failed, using static layout', error);
      animated = false;
      root.classList.remove('motion');
      libs.ScrollTrigger?.getAll().forEach((st) => st.kill(true));
    }
  }
  if (!hero) {
    buildStaticHero($('#shatter')); // scene inits are idempotent, so a half-built motion scene isn't duplicated
    try { // no scroll animation: show both instruments in their exploded state
      initSnareScene({ gsap: null }, { section: $('#snare') });
      initGuitarScene({ gsap: null }, { section: $('#guitar') });
    } catch (error) {
      console.warn('[jamusica] static exploded views unavailable', error);
    }
  }
  const lenis = animated ? initSmoothScroll(libs) : null;
  lenis?.stop();

  // The band and the setlist arrive from the sheet after the page is laid out: measure again,
  // so reveals and the scenes below them line up with where things really are.
  onLineupRendered(requestRefresh);

  initNav({ nav: $('#nav'), progress: $('#navProgress') });
  const rsvp = initRsvpForm({
    getConfig,
    getRows,
    onSubmitted: (value) => {
      addSessionSignup(config, value, libs.gsap);
      celebrateRole(value?.role);
      window.setTimeout(() => refreshLineup(config, libs.gsap), 4000);
    },
  });
  rsvp.refresh();
  initAdmin({
    logo: $('#brandLogo'),
    getConfig,
    defaults: JAMUSICA_CONFIG,
    onChange: (next) => {
      config = next;
      renderAll();
      rsvp.refresh();
      refreshLineup(config, libs.gsap);
      requestRefresh();
    },
    onSingleTap: () => scrollToTop(lenis),
    lockScroll: (locked) => (locked ? lenis?.stop() : lenis?.start()),
  });
  const lineupReady = refreshLineup(config, libs.gsap);
  startBeatVisuals();

  await runLoader({
    root: $('#loader'),
    bar: $('#loaderBar'),
    pct: $('#loaderPct'),
    actions: $('#loaderActions'),
    images: [...HERO_IMAGES, 'assets/img/manifesto.jpg', 'assets/img/event.jpg', 'assets/parts/snare/shell.webp', 'assets/parts/guitar/body.webp'],
  });
  setSound(false);
  if (hasLocalConfig()) setTimeout(() => toast('מוצגת תצוגה מקומית מפאנל הניהול (רק בדפדפן הזה) — לאיפוס: פאנל ניהול ← איפוס', 6000), 2600);

  window.scrollTo(0, 0);
  await Promise.race([lineupReady, wait(2500)]);
  const leaving = exitLoader($('#loader'), animated ? libs.gsap : null);
  try {
    await runEntrance({
      root: $('#entrance'),
      summary: getLineupSummary(config),
      own: null,
      config,
      gsap: animated ? libs.gsap : null,
    });
  } catch (error) {
    console.error('[jamusica] entrance failed', error);
    closeEntrance();
  }
  await leaving;
  window.scrollTo(0, 0);
  lenis?.start();
  if (animated) libs.ScrollTrigger.refresh();
}

function closeEntrance() {
  document.documentElement.classList.remove('is-entrance');
  const entrance = $('#entrance');
  if (entrance) entrance.hidden = true;
  ['nav', 'main', 'finale'].forEach((id) => document.getElementById(id)?.removeAttribute('inert'));
}

boot().catch((error) => {
  console.error('[jamusica] boot failed', error);
  document.documentElement.classList.remove('motion', 'is-loading');
  closeEntrance();
  $('#loader')?.remove();
  document.documentElement.classList.remove('lenis-stopped');
  document.body.style.overflow = '';
});

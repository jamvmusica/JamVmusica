import { JAMUSICA_CONFIG } from './config.js';
import { loadConfig, hasLocalConfig, loadOwnRsvp } from './core/storage.js';
import { toast } from './ui/toast.js';
import { setSound, isSoundOn } from './audio/engine.js';
import { accent, isGrooveRunning } from './audio/groove.js';
import { initConfetti } from './fx/confetti.js';
import { initCursor } from './fx/cursor.js';
import { $, $$, prefersReducedMotion, splitChars } from './ui/dom.js';
import { runLoader, exitLoader } from './ui/loader.js';
import { initNav, syncSoundButton } from './ui/nav.js';
import { renderEventPanel, bindEventPanel } from './ui/event-panel.js';
import { renderInstruments } from './ui/instruments.js';
import { refreshLineup, getLineupSummary } from './ui/lineup.js';
import { initRsvpForm } from './ui/rsvp-form.js';
import { initPassTilt } from './ui/pass.js';
import { renderJams, bindJams } from './ui/jams.js';
import { initAdmin } from './ui/admin.js';
import { renderCredits } from './ui/credits.js';
import { runEntrance } from './ui/entrance.js';
import { bindSceneMixer, startBeatVisuals, toggleSoundtrack, startSoundtrack, snareAccent, guitarAccent, celebrateRole } from './ui/soundtrack.js';
import { initSmoothScroll, bindAnchors, scrollToTarget } from './motion/smooth.js';
import { initHeroShatter, buildStaticHero, HERO_IMAGES } from './motion/hero-shatter.js';
import { initManifesto, initEventZoom, initStudioStack, initInstrumentRail, initReveals } from './motion/scenes.js';
import { initScrollFilm } from './motion/scroll-film.js';
import { initSnareScene } from './motion/snare-scene.js';
import { initGuitarScene } from './motion/guitar-scene.js';

let config = loadConfig(JAMUSICA_CONFIG);
const getConfig = () => config;

const libs = { gsap: window.gsap, ScrollTrigger: window.ScrollTrigger, Lenis: window.Lenis };
const canAnimate = Boolean(libs.gsap && libs.ScrollTrigger) && !prefersReducedMotion();
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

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
  ScrollTrigger.config({ ignoreMobileResize: true });

  const hero = initHeroShatter(libs, {
    section: $('#hero'),
    stage: $('#shatter'),
    title: $('#heroTitle'),
    captions: $$('.cap'),
    cue: $('.hero__cue'),
    onPhase: (phase) => { if (phase && isGrooveRunning()) accent('crash', 0.5); },
  });
  initManifesto(libs, { section: $('#manifesto'), text: $('#manifestoText'), bg: $('.manifesto__bg') });
  initSnareScene(libs, { section: $('#snare'), onAccent: snareAccent });
  initEventZoom(libs, {
    section: $('#eventZoom'),
    mask: $('.event__mask'),
    getFocus: () => document.getElementById('eventMaskDot'),
    img: $('.event__zoom-img'),
    eyebrow: $('.event__zoom-eyebrow'),
  });
  initScrollFilm(libs, { section: $('#film'), canvas: $('#filmCanvas'), film: config.film });
  initGuitarScene(libs, { section: $('#guitar'), onAccent: guitarAccent });
  initStudioStack(libs, { section: $('#studio'), scene: $('.stack__scene'), layers: $$('.layer'), features: $$('.feature'), price: $('.studio__price') });
  initInstrumentRail(libs, { section: $('#instruments'), viewport: $('.rail__viewport'), track: $('#railTrack'), progress: $('#railProgress') });
  initReveals(libs, { finaleChars: splitChars($('#finaleBig')), finaleImg: $('.finale__media img'), finale: $('#finale') });
  bindSceneMixer(ScrollTrigger);
  return hero;
}

async function boot() {
  const root = document.documentElement;
  root.classList.toggle('motion', canAnimate);
  initConfetti($('#fxCanvas'));
  initCursor($('.cursor'));

  renderAll();
  renderInstruments($('#railTrack'));
  renderCredits($('#creditsList'));
  bindEventPanel(getConfig);
  bindJams();
  initPassTilt($('#passCard'));

  // An animation failure must never take the RSVP form / admin / lineup down with it.
  let hero = null;
  let animated = canAnimate;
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
  const scrollTo = (target) => scrollToTarget(lenis, target);
  bindAnchors(lenis);
  lenis?.stop();

  const soundBtn = $('#soundToggle');
  initNav({ nav: $('#nav'), progress: $('#navProgress'), soundBtn, links: $$('.nav__links a'), ScrollTrigger: animated ? libs.ScrollTrigger : null, onToggleSound: toggleSoundtrack });
  const rsvp = initRsvpForm({
    getConfig,
    scrollTo,
    onSubmitted: (value) => {
      refreshLineup(config, libs.gsap);
      celebrateRole(value?.role);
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
      if (animated) libs.ScrollTrigger.refresh();
    },
    onSingleTap: () => scrollTo(0),
    lockScroll: (locked) => (locked ? lenis?.stop() : lenis?.start()),
  });
  const lineupReady = refreshLineup(config, libs.gsap);
  startBeatVisuals();

  const { sound } = await runLoader({
    root: $('#loader'),
    bar: $('#loaderBar'),
    pct: $('#loaderPct'),
    actions: $('#loaderActions'),
    images: [...HERO_IMAGES, 'assets/img/manifesto.jpg', 'assets/img/event.jpg', 'assets/parts/snare/shell.webp', 'assets/parts/guitar/body.webp'],
  });
  setSound(sound);
  syncSoundButton(soundBtn);
  // audio must never be able to block the visit: a failed start just means a silent site
  const grooveStarting = startSoundtrack('silent').catch((error) => {
    console.warn('[jamusica] soundtrack unavailable', error);
    return false;
  });
  if (hasLocalConfig()) setTimeout(() => toast('מוצגת תצוגה מקומית מפאנל הניהול (רק בדפדפן הזה) — לאיפוס: פאנל ניהול ← איפוס', 6000), 2600);

  window.scrollTo(0, 0);
  await Promise.race([lineupReady, wait(2500)]);
  await grooveStarting;
  const leaving = exitLoader($('#loader'), animated ? libs.gsap : null);
  try {
    await runEntrance({
      root: $('#entrance'),
      summary: getLineupSummary(config),
      own: loadOwnRsvp(config.featuredEvent.isoDate),
      config,
      gsap: animated ? libs.gsap : null,
    });
  } catch (error) {
    console.error('[jamusica] entrance failed', error);
    closeEntrance();
  }
  await leaving;
  try { if (hero) await hero.intro(); } catch (error) { console.error('[jamusica] hero intro failed', error); }
  lenis?.start();
  if (animated) libs.ScrollTrigger.refresh();
  if (!isSoundOn()) syncSoundButton(soundBtn);
  const hash = window.location.hash.slice(1);
  const target = hash ? document.getElementById(hash) : null;
  if (target) scrollTo(target);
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

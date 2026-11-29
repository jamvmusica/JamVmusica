import { JAMUSICA_CONFIG } from './config.js';
import { loadConfig, hasLocalConfig } from './core/storage.js';
import { toast } from './ui/toast.js';
import { setSound } from './audio/engine.js';
import { strum, drumFill, saxLick } from './audio/instruments.js';
import { initConfetti } from './fx/confetti.js';
import { initCursor } from './fx/cursor.js';
import { $, $$, prefersReducedMotion, splitChars } from './ui/dom.js';
import { runLoader, exitLoader } from './ui/loader.js';
import { initNav, syncSoundButton } from './ui/nav.js';
import { renderEventPanel, bindEventPanel } from './ui/event-panel.js';
import { renderInstruments } from './ui/instruments.js';
import { refreshLineup } from './ui/lineup.js';
import { initRsvpForm } from './ui/rsvp-form.js';
import { initPassTilt } from './ui/pass.js';
import { renderJams, bindJams } from './ui/jams.js';
import { initAdmin } from './ui/admin.js';
import { renderCredits } from './ui/credits.js';
import { initSmoothScroll, bindAnchors, scrollToTarget } from './motion/smooth.js';
import { initHeroShatter, buildStaticHero, HERO_IMAGES } from './motion/hero-shatter.js';
import { initManifesto, initEventZoom, initStudioStack, initInstrumentRail, initReveals } from './motion/scenes.js';
import { initScrollFilm } from './motion/scroll-film.js';

let config = loadConfig(JAMUSICA_CONFIG);
const getConfig = () => config;

const libs = { gsap: window.gsap, ScrollTrigger: window.ScrollTrigger, Lenis: window.Lenis };
const canAnimate = Boolean(libs.gsap && libs.ScrollTrigger) && !prefersReducedMotion();

function renderAll() {
  renderEventPanel(config);
  renderJams(config);
  $('#filmEyebrow').textContent = config.film.eyebrow;
  $('#filmTitle').textContent = config.film.title;
  $('#filmSub').textContent = config.film.subtitle;
}

function initMotion(onPhase) {
  const { gsap, ScrollTrigger } = libs;
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  const hero = initHeroShatter(libs, {
    section: $('#hero'),
    stage: $('#shatter'),
    title: $('#heroTitle'),
    captions: $$('.cap'),
    cue: $('.hero__cue'),
    onPhase
  });
  initManifesto(libs, { section: $('#manifesto'), text: $('#manifestoText'), bg: $('.manifesto__bg') });
  initEventZoom(libs, {
    section: $('#eventZoom'),
    mask: $('.event__mask'),
    getFocus: () => document.getElementById('eventMaskDot'),
    img: $('.event__zoom-img'),
    eyebrow: $('.event__zoom-eyebrow')
  });
  initScrollFilm(libs, { section: $('#film'), canvas: $('#filmCanvas'), film: config.film });
  initStudioStack(libs, {
    section: $('#studio'),
    scene: $('.stack__scene'),
    layers: $$('.layer'),
    features: $$('.feature'),
    price: $('.studio__price')
  });
  initInstrumentRail(libs, { section: $('#instruments'), viewport: $('.rail__viewport'), track: $('#railTrack'), progress: $('#railProgress') });
  initReveals(libs, { finaleChars: splitChars($('#finaleBig')), finaleImg: $('.finale__media img'), finale: $('#finale') });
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

  const soundBtn = $('#soundToggle');
  let lastPhaseSound = 0;
  const onPhase = (phase) => {
    const now = Date.now();
    if (now - lastPhaseSound < 700) return;
    lastPhaseSound = now;
    [() => strum(), drumFill, saxLick][phase]?.();
  };

  // An animation failure must never take the RSVP form / admin / lineup down with it.
  let hero = null;
  let animated = canAnimate;
  if (animated) {
    try {
      hero = initMotion(onPhase);
    } catch (error) {
      console.error('[jamusica] motion init failed, using static layout', error);
      animated = false;
      root.classList.remove('motion');
      libs.ScrollTrigger?.getAll().forEach((st) => st.kill(true));
    }
  }
  if (!hero) buildStaticHero($('#shatter'));
  const lenis = animated ? initSmoothScroll(libs) : null;
  const scrollTo = (target) => scrollToTarget(lenis, target);
  bindAnchors(lenis);
  lenis?.stop();

  initNav({ nav: $('#nav'), progress: $('#navProgress'), soundBtn, links: $$('.nav__links a'), ScrollTrigger: animated ? libs.ScrollTrigger : null });
  const rsvp = initRsvpForm({ getConfig, scrollTo, onSubmitted: () => refreshLineup(config, libs.gsap) });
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
    lockScroll: (locked) => (locked ? lenis?.stop() : lenis?.start())
  });
  refreshLineup(config, libs.gsap);

  const { sound } = await runLoader({
    root: $('#loader'),
    bar: $('#loaderBar'),
    pct: $('#loaderPct'),
    actions: $('#loaderActions'),
    images: [...HERO_IMAGES, 'assets/img/manifesto.jpg', 'assets/img/event.jpg']
  });
  setSound(sound);
  syncSoundButton(soundBtn);
  if (sound) strum();
  if (hasLocalConfig()) setTimeout(() => toast('מוצגת תצוגה מקומית מפאנל הניהול (רק בדפדפן הזה) — לאיפוס: פאנל ניהול ← איפוס', 6000), 2600);

  window.scrollTo(0, 0);
  const leaving = exitLoader($('#loader'), animated ? libs.gsap : null);
  if (hero) await hero.intro();
  await leaving;
  lenis?.start();
  if (animated) libs.ScrollTrigger.refresh();
  const hash = window.location.hash.slice(1);
  const target = hash ? document.getElementById(hash) : null;
  if (target) scrollTo(target);
}

boot().catch((error) => {
  console.error('[jamusica] boot failed', error);
  document.documentElement.classList.remove('motion', 'is-loading');
  $('#loader')?.remove();
});

import { JAMUSICA_CONFIG } from './config.js';
import { loadConfig, hasLocalConfig } from './core/storage.js';
import { toast } from './ui/toast.js';
import { initConfetti } from './fx/confetti.js';
import { $, $$, prefersReducedMotion, splitChars } from './ui/dom.js';
import { initNav } from './ui/nav.js';
import { renderEventPanel, bindEventPanel } from './ui/event-panel.js';
import { initStage } from './ui/stage.js';
import { initRsvpForm } from './ui/rsvp-form.js';
import { initPassTilt } from './ui/pass.js';
import { renderJams, bindJams } from './ui/jams.js';
import { initAdmin } from './ui/admin.js';
import { renderCredits } from './ui/credits.js';
import { bindSceneMixer, startLevelMeter, toggleSoundtrack, celebrateRole } from './ui/soundtrack.js';
import { initSmoothScroll, bindAnchors, scrollToTarget } from './motion/smooth.js';
import { initHeroDrift, initManifesto, initStudioStack, initReveals } from './motion/scenes.js';
import { initScrollFilm } from './motion/scroll-film.js';

let config = loadConfig(JAMUSICA_CONFIG);
const getConfig = () => config;

// The animation libraries come from a CDN. Without them (or with reduced motion) the page is
// simply static: every section is plain, readable HTML and CSS.
const libs = { gsap: window.gsap, ScrollTrigger: window.ScrollTrigger, Lenis: window.Lenis };
const canAnimate = Boolean(libs.gsap && libs.ScrollTrigger) && !prefersReducedMotion();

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

  initHeroDrift(libs, { section: $('#hero'), photo: $('.hero__photo img'), date: $('#heroDate'), event: $('#event') });
  initScrollFilm(libs, { section: $('#film'), canvas: $('#filmCanvas'), film: config.film });
  initManifesto(libs, { section: $('#manifesto'), text: $('#manifestoText') });
  initStudioStack(libs, { section: $('#studio'), scene: $('.stack__scene'), layers: $$('.layer'), features: $$('.feature'), price: $('.studio__price') });
  initReveals(libs, { finaleChars: splitChars($('#finaleBig')), finaleImg: $('.finale__media img'), finale: $('#finale') });
  bindSceneMixer(ScrollTrigger);
}

function boot() {
  const root = document.documentElement;
  root.classList.toggle('motion', canAnimate);
  initConfetti($('#fxCanvas'));

  renderAll();
  renderCredits($('#creditsList'));
  bindEventPanel(getConfig);
  bindJams();
  initPassTilt($('#passCard'));

  // An animation failure must never take the stage / RSVP form / admin down with it.
  let animated = canAnimate;
  if (animated) {
    try {
      initMotion();
    } catch (error) {
      console.error('[jamusica] motion init failed, using static layout', error);
      animated = false;
      root.classList.remove('motion');
      libs.ScrollTrigger?.getAll().forEach((st) => st.kill(true));
    }
  }
  const lenis = animated ? initSmoothScroll(libs) : null;
  const scrollTo = (target) => scrollToTarget(lenis, target);
  bindAnchors(lenis);

  initNav({
    nav: $('#nav'),
    progress: $('#navProgress'),
    links: $$('.nav__links a'),
    eventSection: $('#event'),
    ScrollTrigger: animated ? libs.ScrollTrigger : null,
    onToggleSound: toggleSoundtrack,
  });
  startLevelMeter();

  // the stage listens for the form's selection, so it is set up first
  const stage = initStage({ getConfig });
  const rsvp = initRsvpForm({
    getConfig,
    onSubmitted: (value) => {
      stage.celebrateOwn();
      stage.refresh();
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
      stage.refresh();
      if (animated) libs.ScrollTrigger.refresh();
    },
    onSingleTap: () => scrollTo(0),
    lockScroll: (locked) => (locked ? lenis?.stop() : lenis?.start()),
  });
  stage.refresh();

  if (hasLocalConfig()) setTimeout(() => toast('מוצגת תצוגה מקומית מפאנל הניהול (רק בדפדפן הזה). לאיפוס: פאנל ניהול ← איפוס', 6000), 1200);

  if (animated) libs.ScrollTrigger.refresh();
  const hash = window.location.hash.slice(1);
  const target = hash ? document.getElementById(hash) : null;
  if (target) scrollTo(target);
}

try {
  boot();
} catch (error) {
  console.error('[jamusica] boot failed', error);
  document.documentElement.classList.remove('motion');
}

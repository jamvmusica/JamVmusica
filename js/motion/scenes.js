import { splitWords } from '../ui/dom.js';

/*
 * Scroll scenes. Motion here is slow and sparse: things are revealed by light
 * (opacity) with a small, soft drift — nothing flies in.
 */
const pinned = (trigger, scrub = 0.8) => ({ trigger, start: 'top top', end: 'bottom bottom', scrub, invalidateOnRefresh: true });

/**
 * Hero: the room drifts slightly slower than the page as it scrolls away.
 * @param {{ gsap: any }} libs
 * The date grows as the hero scrolls away, and the event opens out of it.
 * @param {{ section: HTMLElement, photo: HTMLElement | null, date: HTMLElement | null, event: HTMLElement | null }} parts
 */
export function initHeroDrift({ gsap }, { section, photo, date, event }) {
  if (photo) {
    gsap.fromTo(photo, { yPercent: -4, scale: 1.1 }, {
      yPercent: 5, scale: 1.1, ease: 'none',
      scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: true },
    });
  }
  if (date) {
    gsap.fromTo(date, { scale: 1 }, {
      scale: 1.18, ease: 'none', transformOrigin: '50% 80%',
      scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub: true },
    });
  }
  const eventBody = event?.querySelector('.event__info');
  if (eventBody) {
    gsap.fromTo(eventBody, { autoAlpha: 0.15, y: 36 }, {
      autoAlpha: 1, y: 0, ease: 'none',
      scrollTrigger: { trigger: event, start: 'top 92%', end: 'top 42%', scrub: true },
    });
  }
}

/**
 * Manifesto: the words come out of the dark as the paragraph crosses the screen (no pinning).
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, text: HTMLElement }} parts
 */
export function initManifesto({ gsap }, { section, text }) {
  const words = splitWords(text);
  gsap.fromTo(words, { opacity: 0.16 }, {
    opacity: 1, ease: 'none', stagger: 0.5,
    scrollTrigger: { trigger: section, start: 'top 72%', end: 'center 42%', scrub: 0.6 },
  });
}

/**
 * Studio: four real photos stack like an exploded hardware diagram; each layer lifts out in
 * turn with its feature, then everything snaps back together.
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, scene: HTMLElement, layers: HTMLElement[], features: HTMLElement[], price: HTMLElement }} parts
 */
export function initStudioStack({ gsap }, { section, scene, layers, features, price }) {
  const gap = () => Math.min(150, window.innerHeight * 0.15, window.innerWidth * 0.2);
  const tilted = () => (window.innerWidth < 700 ? 0.64 : 0.78);
  const count = layers.length;
  const restZ = (i) => (count - 1 - i) * gap();
  const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: pinned(section, 0.8) });
  const fixed = { immediateRender: false };

  tl.fromTo(scene, { rotationX: 0, rotationZ: 0, scale: 0.92 }, { rotationX: 56, rotationZ: 32, scale: tilted, duration: 1, ...fixed }, 0)
    .fromTo(layers, { z: (i) => (count - 1 - i) * 2 }, { z: restZ, duration: 1, ...fixed }, 0);

  const STEP = 1.3;
  layers.forEach((layer, i) => {
    const at = 1.2 + i * STEP;
    const others = layers.filter((_, j) => j !== i);
    // Function values so invalidateOnRefresh recomputes them after resize / rotation.
    const rest = () => restZ(i);
    const lifted = () => restZ(i) + gap() * 0.9;
    tl.fromTo(layer, { z: rest, filter: 'brightness(1)' }, { z: lifted, filter: 'brightness(1.15)', duration: 0.5, ...fixed }, at)
      .fromTo(others, { opacity: 1 }, { opacity: 0.28, duration: 0.4, ...fixed }, at)
      .fromTo(features[i], { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.4, ...fixed }, at + 0.1)
      .fromTo(layer, { z: lifted, filter: 'brightness(1.15)' }, { z: rest, filter: 'brightness(1)', duration: 0.5, ...fixed }, at + 0.75)
      .fromTo(others, { opacity: 0.28 }, { opacity: 1, duration: 0.4, ...fixed }, at + 0.8)
      .fromTo(features[i], { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -30, duration: 0.3, ...fixed }, at + 0.85);
  });

  const end = 1.2 + count * STEP + 0.1;
  tl.fromTo(layers, { z: restZ }, { z: (i) => (count - 1 - i) * 2, duration: 0.9, ...fixed }, end)
    .fromTo(scene, { rotationX: 56, rotationZ: 32, scale: tilted }, { rotationX: 0, rotationZ: 0, scale: 0.9, duration: 0.9, ...fixed }, end)
    .fromTo(price, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ...fixed }, end + 0.6)
    .to({}, { duration: 0.4 }, end + 1.1);
}

/**
 * Generic reveals: [data-reveal] comes up out of the dark once; finale headline rises char by char.
 * @param {{ gsap: any, ScrollTrigger: any }} libs
 * @param {{ finaleChars: HTMLElement[], finaleImg: HTMLElement | null, finale: HTMLElement | null }} parts
 */
export function initReveals({ gsap, ScrollTrigger }, { finaleChars, finaleImg, finale }) {
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 88%',
    once: true,
    onEnter: (batch) => gsap.fromTo(batch, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 1.6, ease: 'power2.out', stagger: 0.14 })
  });
  if (finale && finaleChars.length) {
    gsap.fromTo(finaleChars, { yPercent: 110, rotate: 8, autoAlpha: 0 }, {
      yPercent: 0, rotate: 0, autoAlpha: 1, ease: 'expo.out', duration: 1.2, stagger: 0.04,
      scrollTrigger: { trigger: finale, start: 'top 55%', once: true }
    });
  }
  if (finale && finaleImg) {
    gsap.fromTo(finaleImg, { yPercent: -12, scale: 1.2 }, { yPercent: 8, scale: 1, ease: 'none', scrollTrigger: { trigger: finale, start: 'top bottom', end: 'bottom bottom', scrub: true } });
  }
}

import { splitWords } from '../ui/dom.js';

/*
 * Scroll scenes. Motion here is slow and sparse: things are revealed by light
 * (opacity) with a small, soft drift — nothing flies in.
 */
const pinned = (trigger, scrub = 0.8) => ({ trigger, start: 'top top', end: 'bottom bottom', scrub, invalidateOnRefresh: true });

/**
 * The opening is only the date. Scrolling grows it until it passes the edges of the
 * frame, and the party — title, when, where — is what remains in the middle.
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, date: HTMLElement | null, party: HTMLElement | null, photo: HTMLElement | null, bloom: HTMLElement | null, event: HTMLElement | null }} parts
 */
export function initDateReveal({ gsap }, { section, date, party, photo, bloom, event }) {
  if (!section || !date) return;
  gsap.set(date, { scale: 1, autoAlpha: 1, transformOrigin: '50% 50%' });
  if (party) gsap.set(party, { autoAlpha: 0, y: 28 });
  if (photo) gsap.set(photo, { autoAlpha: 0.08, scale: 1.14 });
  if (bloom) gsap.set(bloom, { scale: 0.4, autoAlpha: 0.25, transformOrigin: '50% 50%' });

  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: 0.65 }
  });
  tl.to(date, { scale: 2.7, duration: 0.56 }, 0);
  if (bloom) tl.to(bloom, { scale: 6.5, autoAlpha: 0.85, duration: 0.56 }, 0);
  if (photo) tl.to(photo, { autoAlpha: 0.78, scale: 1, duration: 0.64 }, 0.06);
  tl.to(date, { autoAlpha: 0, scale: 3.2, duration: 0.14, ease: 'power1.in' }, 0.52);
  if (party) tl.to(party, { autoAlpha: 1, y: 0, duration: 0.18, ease: 'power2.out' }, 0.72);

  const eventBody = event?.querySelector('.event__info');
  if (eventBody) {
    gsap.fromTo(eventBody, { autoAlpha: 0.15 }, {
      autoAlpha: 1, ease: 'none',
      scrollTrigger: { trigger: event, start: 'top 92%', end: 'top 58%', scrub: true }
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

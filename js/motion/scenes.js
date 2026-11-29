import { splitWords } from '../ui/dom.js';

const pinned = (trigger, scrub = 0.8) => ({ trigger, start: 'top top', end: 'bottom bottom', scrub, invalidateOnRefresh: true });

/**
 * Manifesto: words light up one by one as you scroll, over a slowly settling crowd photo.
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, text: HTMLElement, bg: HTMLElement }} parts
 */
export function initManifesto({ gsap }, { section, text, bg }) {
  const words = splitWords(text);
  const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: pinned(section, 0.6) });
  tl.fromTo(bg, { scale: 1.3, autoAlpha: 0 }, { scale: 1, autoAlpha: 0.5, duration: 1 }, 0)
    .fromTo(words, { opacity: 0.12, y: 14 }, { opacity: 1, y: 0, duration: 0.12, stagger: 0.7 / words.length }, 0.1)
    .fromTo(text, { scale: 1 }, { scale: 0.92, autoAlpha: 0, duration: 0.15, immediateRender: false }, 0.88);
}

/**
 * Event intro: fly *through* the date. A black layer with white text is multiplied over the
 * photo (white = window), then scaled around the centre of the "." glyph until the photo fills
 * the screen.
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, mask: HTMLElement, getFocus: () => HTMLElement | null, img: HTMLElement, eyebrow: HTMLElement }} parts
 */
/**
 * Opening: the date is a window. Scroll scales it around the decimal until the
 * glyphs leave the frame and the party, which was inside the numbers, is the room.
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, mask: HTMLElement, getFocus: () => HTMLElement | null, stage: HTMLElement, party: HTMLElement, veil: HTMLElement, hint: HTMLElement, mark: HTMLElement, bloom: HTMLElement }} parts
 */
export function initDatePortal({ gsap }, { section, mask, getFocus, stage, party, veil, hint, mark, bloom }) {
  const origin = () => {
    const focus = getFocus();
    if (!focus || focus.offsetParent !== mask) return '50% 46%';
    const x = focus.offsetLeft + focus.offsetWidth / 2;
    const y = focus.offsetTop + focus.offsetHeight * 0.62;
    return `${x}px ${y}px`;
  };
  const placeBloom = () => {
    const focus = getFocus();
    const pin = section.querySelector('.portal__pin');
    if (!bloom || !focus || !pin) return;
    const d = focus.getBoundingClientRect();
    const p = pin.getBoundingClientRect();
    bloom.style.left = `${d.left - p.left + d.width / 2}px`;
    bloom.style.top = `${d.top - p.top + d.height * 0.62}px`;
  };
  gsap.set(bloom, { xPercent: -50, yPercent: -50 });
  const still = { immediateRender: false };
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { ...pinned(section, 0.45), onRefresh: placeBloom },
    onUpdate() {
      party.style.pointerEvents = this.progress() > 0.82 ? 'auto' : 'none';
    }
  });
  tl.fromTo(mark, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.12, ...still }, 0.02)
    .fromTo(hint, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.1, ...still }, 0.03)
    .fromTo(stage, { scale: 1.18, filter: 'brightness(0.62) saturate(0.9)' }, { scale: 1, filter: 'brightness(1.08) saturate(1.12)', duration: 0.86, ...still }, 0)
    .fromTo(mask, { scale: 1, transformOrigin: origin }, { scale: 42, transformOrigin: origin, duration: 0.72, ease: 'power2.in', ...still }, 0.02)
    .fromTo(bloom, { autoAlpha: 0.9, scale: 1, xPercent: -50, yPercent: -50 }, { autoAlpha: 0, scale: 2.2, xPercent: -50, yPercent: -50, duration: 0.18, ...still }, 0.62)
    .fromTo(mask, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.14, ...still }, 0.7)
    .fromTo(veil, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.16, ...still }, 0.72)
    .fromTo(party, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 0.18, ...still }, 0.74)
    .to({}, { duration: 0.32 }, 0.9);
  placeBloom();
  document.fonts?.ready.then(() => {
    placeBloom();
    tl.scrollTrigger?.refresh();
  });
}

export function initEventZoom({ gsap }, { section, mask, getFocus, img, eyebrow }) {
  // Layout offsets ignore transforms, so this stays correct even while the mask is scaled.
  const origin = () => {
    const focus = getFocus();
    if (!focus || focus.offsetParent !== mask) return '50% 50%';
    const x = focus.offsetLeft + focus.offsetWidth / 2;
    const y = focus.offsetTop + focus.offsetHeight * 0.74;
    return `${x}px ${y}px`;
  };
  const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: pinned(section, 0.6) });
  tl.fromTo(eyebrow, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -30, duration: 0.15, immediateRender: false }, 0.05)
    .fromTo(mask, { scale: 1, transformOrigin: origin }, { scale: 60, transformOrigin: origin, duration: 0.75, ease: 'power3.in', immediateRender: false }, 0.1)
    .fromTo(mask, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.1, immediateRender: false }, 0.78)
    .fromTo(img, { scale: 1.35 }, { scale: 1, duration: 1 }, 0);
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
 * Horizontal instrument rail (RTL: cards overflow to the left, so the track moves right).
 * Each photo gets an inner parallax and a subtle depth scale based on distance from centre.
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, viewport: HTMLElement, track: HTMLElement, progress: HTMLElement | null }} parts
 */
export function initInstrumentRail({ gsap }, { section, viewport, track, progress }) {
  const distance = () => Math.max(0, track.scrollWidth - viewport.clientWidth);
  const cards = Array.from(track.children);
  const imgs = cards.map((card) => card.querySelector('img'));
  const depth = () => {
    const vw = window.innerWidth;
    cards.forEach((card, i) => {
      const r = card.getBoundingClientRect();
      const p = Math.max(-1.2, Math.min(1.2, (r.left + r.width / 2 - vw / 2) / vw));
      gsap.set(imgs[i], { xPercent: p * -14 });
      gsap.set(card, { scale: 1 - Math.abs(p) * 0.06, rotationY: p * -6 });
    });
  };
  const tween = gsap.fromTo(track, { x: 0 }, {
    x: distance,
    ease: 'none',
    immediateRender: false,
    scrollTrigger: {
      ...pinned(section, 0.7),
      onUpdate: (self) => {
        if (progress) progress.style.transform = `scaleX(${self.progress})`;
        depth();
      },
      onRefresh: depth
    }
  });
  depth();

  // Keyboard: tabbing to an off-screen card must move the *page* (the scrub), not the clipped container.
  track.addEventListener('focusin', (e) => {
    const card = e.target instanceof Element ? e.target.closest('.icard') : null;
    const st = tween.scrollTrigger;
    if (!card || !st) return;
    viewport.scrollLeft = 0;
    section.firstElementChild.scrollLeft = 0;
    const fromRight = track.offsetWidth - (card.offsetLeft + card.offsetWidth);
    const x = Math.min(distance(), Math.max(0, fromRight - (viewport.clientWidth - card.offsetWidth) / 2));
    const ratio = distance() ? x / distance() : 0;
    window.scrollTo(0, st.start + (st.end - st.start) * ratio);
  });
}

/**
 * Generic reveals: [data-reveal] fade up once; finale headline rises char by char.
 * @param {{ gsap: any, ScrollTrigger: any }} libs
 * @param {{ finaleChars: HTMLElement[], finaleImg: HTMLElement | null, finale: HTMLElement | null }} parts
 */
export function initReveals({ gsap, ScrollTrigger }, { finaleChars, finaleImg, finale }) {
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 88%',
    once: true,
    onEnter: (batch) => gsap.fromTo(batch, { autoAlpha: 0, y: 50 }, { autoAlpha: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08 })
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

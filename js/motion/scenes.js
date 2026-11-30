import { splitWords } from '../ui/dom.js';
import { screenHeight } from './viewport.js';

const pinned = (trigger) => ({ trigger, start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true });

/**
 * Manifesto: words light up one by one as you scroll, over a slowly settling crowd photo.
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, text: HTMLElement, bg: HTMLElement }} parts
 */
export function initManifesto({ gsap }, { section, text, bg }) {
  const words = splitWords(text);
  const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: pinned(section) });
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
/**
 * Centre of the *ink* of the "." glyph, in the mask's layout space. Layout boxes include side
 * bearings and line metrics; at 40× zoom a few pixels of error turns into a black wall, so we
 * measure the real glyph with the canvas text API.
 */
let inkCanvas = null;
export function dotInkCenter(focus, mask) {
  if (!focus || focus.offsetParent !== mask) return null;
  const cs = getComputedStyle(focus);
  inkCanvas ??= document.createElement('canvas').getContext('2d');
  inkCanvas.direction = 'ltr';
  inkCanvas.textAlign = 'left';
  inkCanvas.textBaseline = 'alphabetic';
  inkCanvas.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const m = inkCanvas.measureText('.');
  if (!(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > 0)) return null;
  const ascent = m.fontBoundingBoxAscent ?? parseFloat(cs.fontSize) * 0.8;
  const baseline = focus.offsetTop + ascent;
  return {
    x: focus.offsetLeft + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2,
    y: baseline + (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2,
  };
}

export function initDatePortal({ gsap }, { section, mask, getFocus, stage, party, veil, hint, mark, bloom }) {
  const origin = () => {
    const ink = dotInkCenter(getFocus(), mask);
    return ink ? `${ink.x.toFixed(1)}px ${ink.y.toFixed(1)}px` : '50% 46%';
  };
  const placeBloom = () => {
    const ink = dotInkCenter(getFocus(), mask);
    if (!bloom || !ink) return;
    // the mask fills the pin, so mask space == pin space
    bloom.style.left = `${ink.x}px`;
    bloom.style.top = `${ink.y}px`;
  };
  gsap.set(bloom, { xPercent: -50, yPercent: -50 });
  const still = { immediateRender: false };
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { ...pinned(section), onRefresh: placeBloom },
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
  const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: pinned(section) });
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
export function initStudioStack({ gsap }, { section, scene, layers, features, price, steps = [] }) {
  const count = layers.length;
  // Timeline units. Each photo gets a long stretch of scroll where it is lifted and its caption
  // just sits there to be read; a quick flick can't skip past it unseen.
  const OPEN = 1.1; // the stack fans out
  const STEP = 2; // one photo + its caption
  const RISE = 0.45;
  const at = (i) => OPEN + i * STEP;
  const END = at(count); // the last caption has gone
  const TOTAL = END + 1.3; // the stack closes, then a beat to breathe
  const ease = gsap.parseEase('power2.inOut');
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const span = (t, from, dur) => ease(clamp01((t - from) / dur)); // 0 → 1 over [from, from + dur]
  const pulse = (t, from, rise, hold, fall) => span(t, from, rise) * (1 - span(t, from + hold, fall));
  const lerp = (a, b, k) => a + (b - a) * k;

  // Every frame is computed from the scroll position alone, so scrolling back up shows exactly
  // what scrolling down showed (stacked from/to tweens on one element can leave stale states).
  const render = (t) => {
    const narrow = window.innerWidth < 700;
    // phones: a steeper, straighter fan so the lifted photo rises up the screen, not off its side
    const gap = Math.min(150, screenHeight() * 0.15, window.innerWidth * (narrow ? 0.2 : 0.2));
    const tilted = narrow ? 0.82 : 0.78;
    const rx = narrow ? 52 : 56;
    const rz = narrow ? 18 : 32;
    const open = span(t, 0, 1);
    const close = span(t, END, 0.9);
    const spread = open * (1 - close);
    const scale = close > 0 ? lerp(tilted, 0.92, close) : lerp(0.94, tilted, open);
    // the fan grows upwards from the bottom photo: slide it down by half its height to keep it centred
    const fan = (count - 1) * gap * Math.sin((rx * Math.PI) / 180) * scale * spread;
    gsap.set(scene, {
      rotationX: rx * spread,
      rotationZ: rz * spread,
      scale,
      y: fan * 0.55,
      x: -fan * 0.5 * Math.tan((rz * Math.PI) / 180),
    });
    const lifts = layers.map((_, i) => pulse(t, at(i), RISE, STEP - RISE, RISE));
    layers.forEach((layer, i) => {
      const flat = (count - 1 - i) * 2;
      const rest = (count - 1 - i) * gap;
      const dim = Math.max(0, ...lifts.filter((_, j) => j !== i));
      gsap.set(layer, {
        z: lerp(flat, rest, spread) + lifts[i] * gap * (narrow ? 0.8 : 1),
        opacity: 1 - 0.75 * dim,
        filter: `brightness(${(1 + 0.18 * lifts[i]).toFixed(3)})`,
      });
    });
    features.forEach((feature, i) => {
      const shown = span(t, at(i) + 0.15, 0.35);
      const gone = span(t, at(i) + STEP - 0.5, 0.35);
      gsap.set(feature, { autoAlpha: shown * (1 - gone), y: 26 * (1 - shown) - 26 * gone });
    });
    steps.forEach((step, i) => {
      step.style.setProperty('--fill', clamp01((t - at(i)) / STEP).toFixed(3));
      step.classList.toggle('is-on', lifts[i] > 0.5);
    });
    const p = span(t, END + 0.5, 0.5);
    gsap.set(price, { autoAlpha: p, y: 40 * (1 - p) });
  };

  let tl = null; // ScrollTrigger may call onRefresh while the timeline is still being created
  const redraw = () => render(tl ? tl.time() : 0);
  // a little scrub smoothing: a fast flick still plays the motion instead of teleporting through it
  tl = gsap.timeline({ scrollTrigger: { ...pinned(section), scrub: 0.6, onRefresh: redraw }, onUpdate: redraw });
  tl.to({}, { duration: TOTAL, ease: 'none' });
  redraw();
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
    onEnter: (batch) => gsap.fromTo(batch, { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 1, ease: 'expo.out', stagger: 0.08 })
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

/**
 * Lenis smooth scrolling wired into GSAP's ticker so ScrollTrigger stays in sync.
 * @param {{ gsap: any, ScrollTrigger: any, Lenis?: any }} libs
 * @returns {any | null} lenis instance
 */
export function initSmoothScroll({ gsap, ScrollTrigger, Lenis }) {
  if (!Lenis) return null;
  try {
    // wheel/trackpad get the silky interpolation; touch keeps native momentum (smoothest on phones)
    // Registered before Lenis, so a focused field wins and the page does not keep gliding.
    window.addEventListener('wheel', (e) => {
      const active = document.activeElement;
      if (!(active instanceof Element) || !active.matches(FIELD)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, { capture: true, passive: false });
    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true, syncTouch: false, wheelMultiplier: 0.85 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    holdFields(lenis);
    return lenis;
  } catch (error) {
    console.warn('[smooth] Lenis failed, using native scroll', error);
    return null;
  }
}

const FIELD = 'input, textarea, select';

/** Stop the glide the moment a text field is touched, and don't scroll the page while typing. */
function holdFields(lenis) {
  const isField = (node) => node instanceof Element && node.matches(FIELD);
  const freeze = () => {
    if (typeof lenis.scroll !== 'number') return;
    lenis.scrollTo(lenis.scroll, { immediate: true, force: true });
  };
  document.addEventListener('pointerdown', (e) => {
    const node = e.target instanceof Element ? e.target : null;
    const label = node?.closest('label');
    const fromLabel = label && (label.control || (label.htmlFor && document.getElementById(label.htmlFor)));
    if ((node && node.closest(FIELD)) || (fromLabel && fromLabel.matches(FIELD))) freeze();
  }, true);
  document.addEventListener('focusin', (e) => { if (isField(e.target)) freeze(); });
}

/**
 * Scroll to an element or y-position, smoothly when possible.
 * @param {any | null} lenis
 * @param {HTMLElement | number} target
 */
export function scrollToTarget(lenis, target) {
  if (lenis) {
    lenis.scrollTo(target, { duration: 1.6, easing: (t) => 1 - (1 - t) ** 4 });
    return;
  }
  if (typeof target === 'number') window.scrollTo({ top: target, behavior: 'smooth' });
  else target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Route in-page anchor links through scrollToTarget.
 * @param {any | null} lenis
 */
export function bindAnchors(lenis) {
  document.addEventListener('click', (e) => {
    const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
    if (!link) return;
    const id = link.getAttribute('href').slice(1);
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
    scrollToTarget(lenis, target);
    window.history.replaceState(null, '', `#${id}`);
    // Move keyboard focus too (skip link / screen readers), without a second jump.
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
}

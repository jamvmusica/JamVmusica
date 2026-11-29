/**
 * Lenis smooth scrolling wired into GSAP's ticker so ScrollTrigger stays in sync.
 * @param {{ gsap: any, ScrollTrigger: any, Lenis?: any }} libs
 * @returns {any | null} lenis instance
 */
export function initSmoothScroll({ gsap, ScrollTrigger, Lenis }) {
  if (!Lenis) return null;
  try {
    // wheel/trackpad get the silky interpolation; touch keeps native momentum (smoothest on phones)
    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true, syncTouch: false, wheelMultiplier: 0.85 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    return lenis;
  } catch (error) {
    console.warn('[smooth] Lenis failed, using native scroll', error);
    return null;
  }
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

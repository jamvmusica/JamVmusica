/**
 * Lenis smooth scrolling for wheel / trackpad, wired into GSAP's ticker so ScrollTrigger stays in sync.
 * Touch keeps the phone's native momentum (smoothest, and it never fights the keyboard or form fields).
 * Nothing here ever moves the page on its own — only the visitor scrolls.
 * @param {{ gsap: any, ScrollTrigger: any, Lenis?: any }} libs
 * @returns {any | null} lenis instance
 */
export function initSmoothScroll({ gsap, ScrollTrigger, Lenis }) {
  if (!Lenis) return null;
  try {
    const lenis = new Lenis({ lerp: 0.12, smoothWheel: true, syncTouch: false, wheelMultiplier: 1 });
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
 * Scroll to the top (the logo). Used only when the visitor asks for it.
 * @param {any | null} lenis
 */
export function scrollToTop(lenis) {
  if (lenis) lenis.scrollTo(0, { duration: Math.min(2.2, Math.max(0.8, window.scrollY / 4000)), easing: (t) => 1 - (1 - t) ** 3 });
  else window.scrollTo({ top: 0, behavior: 'smooth' });
}

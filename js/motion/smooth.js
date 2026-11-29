/**
 * Lenis smooth scrolling wired into GSAP's ticker so ScrollTrigger stays in sync.
 * The page eases while it is moving, and stops the moment a person grabs a control.
 * @param {{ gsap: any, ScrollTrigger: any, Lenis?: any }} libs
 * @returns {any | null} lenis instance
 */
export function initSmoothScroll({ gsap, ScrollTrigger, Lenis }) {
  if (!Lenis) return null;
  try {
    const lenis = new Lenis({ lerp: 0.14, smoothWheel: true, syncTouch: false, wheelMultiplier: 1 });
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

const TYPING = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number']);

const isField = (node) => {
  if (!(node instanceof Element)) return false;
  if (node.matches('textarea')) return true;
  if (!node.matches('input')) return false;
  return TYPING.has((node.getAttribute('type') || 'text').toLowerCase());
};

/** The control a click is aiming at, including the input behind a label. */
function aimedField(node) {
  if (!(node instanceof Element)) return null;
  if (isField(node)) return node;
  const label = node.closest('label');
  if (!label) return null;
  const field = label.control || (label.htmlFor && document.getElementById(label.htmlFor));
  return field instanceof Element && isField(field) ? field : null;
}

const inView = (el) => {
  const box = el.getBoundingClientRect();
  return box.top >= 72 && box.bottom <= window.innerHeight - 16;
};

/** Stop the glide the moment a text field is touched, and keep the page still while typing. */
function holdFields(lenis) {
  let typing = false;
  const halt = () => {
    lenis.scrollTo(window.scrollY, { immediate: true, force: true });
  };
  const park = (field) => {
    typing = true;
    if (inView(field)) {
      halt();
      lenis.stop();
      return;
    }
    lenis.scrollTo(field, {
      offset: -96,
      duration: 0.45,
      force: true,
      lock: true,
      onComplete: () => { if (typing) lenis.stop(); }
    });
  };

  // Tiny trackpad movement must not scroll while someone is typing.
  // A real flick leaves the field and the page moves again.
  window.addEventListener('wheel', (e) => {
    const active = document.activeElement;
    if (!isField(active)) return;
    if (e.target instanceof Element && e.target.closest('dialog')) return;
    if (Math.abs(e.deltaY) < 28 && Math.abs(e.deltaX) < 28) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    active.blur();
  }, { capture: true, passive: false });

  document.addEventListener('pointerdown', (e) => {
    const node = e.target instanceof Element ? e.target : null;
    if (!node || node.closest('#songReel')) return;
    const field = aimedField(node);
    const interactive = field || node.closest('a, button, input, textarea, select, label, .chip, .icard');
    if (!interactive) return;
    halt();
    if (!field || e.pointerType !== 'mouse' || e.button !== 0) return;
    e.preventDefault();
    field.focus({ preventScroll: true });
    const range = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    if (range && field.selectionStart != null) {
      try { field.setSelectionRange(range.startOffset, range.startOffset); } catch { /* number/date inputs */ }
    }
    park(field);
  }, true);

  document.addEventListener('focusin', (e) => {
    if (isField(e.target)) park(e.target);
  });
  document.addEventListener('focusout', (e) => {
    if (!isField(e.target)) return;
    typing = false;
    halt();
    lenis.start();
  });
}

/**
 * Scroll to an element or y-position, smoothly when possible.
 * @param {any | null} lenis
 * @param {HTMLElement | number} target
 */
export function scrollToTarget(lenis, target) {
  if (lenis) {
    const distance = typeof target === 'number'
      ? Math.abs(target - window.scrollY)
      : Math.abs(target.getBoundingClientRect().top - 76);
    const duration = Math.min(1.8, Math.max(0.55, distance / 1400));
    lenis.scrollTo(target, { offset: typeof target === 'number' ? 0 : -76, duration, force: true, easing: (t) => 1 - (1 - t) ** 3 });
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
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
}

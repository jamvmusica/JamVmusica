const MAX_WAIT_MS = 9000;

function preload(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => (img.decode ? img.decode().catch(() => {}).then(resolve) : resolve());
    img.onerror = () => { console.warn('[loader] failed to preload', src); resolve(); };
    img.src = src;
  });
}

/**
 * Preload the hero photos with a live percentage, then ask "with sound / without".
 * The click doubles as the user gesture that unlocks Web Audio.
 * @param {{ root: HTMLElement, bar: HTMLElement, pct: HTMLElement, actions: HTMLElement, images: string[] }} parts
 * @returns {Promise<{ sound: boolean }>}
 */
export function runLoader({ root, bar, pct, actions, images }) {
  let done = 0;
  const setProgress = (value) => {
    const p = Math.round(value * 100);
    bar.style.transform = `scaleX(${value})`;
    pct.textContent = `${p}%`;
  };
  setProgress(0);

  const all = Promise.all(images.map((src) => preload(src).then(() => {
    done += 1;
    setProgress(done / images.length);
  })));
  const fonts = document.fonts?.ready ?? Promise.resolve();
  const timeout = new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS));

  return Promise.race([Promise.all([all, fonts]), timeout]).then(() => {
    setProgress(1);
    root.classList.add('is-loaded');
    actions.hidden = false;
    const first = actions.querySelector('button');
    first?.focus({ preventScroll: true });
    return new Promise((resolve) => {
      actions.addEventListener('click', (e) => {
        const btn = e.target instanceof Element ? e.target.closest('[data-enter]') : null;
        if (!btn) return;
        resolve({ sound: btn.getAttribute('data-enter') === 'sound' });
      });
    });
  });
}

/**
 * @param {HTMLElement} root
 * @param {any} gsap optional
 * @returns {Promise<void>}
 */
export function exitLoader(root, gsap) {
  document.documentElement.classList.remove('is-loading');
  if (!gsap) {
    root.remove();
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    gsap.to(root.querySelector('.loader__inner'), { autoAlpha: 0, y: -40, duration: 0.5, ease: 'power2.in' });
    gsap.to(root, {
      clipPath: 'inset(0% 0% 100% 0%)',
      duration: 1.1,
      ease: 'expo.inOut',
      delay: 0.25,
      onComplete: () => { root.remove(); resolve(); }
    });
  });
}

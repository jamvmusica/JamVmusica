import { isSoundOn } from '../audio/engine.js';

/** @param {HTMLElement} btn */
export function syncSoundButton(btn) {
  const on = isSoundOn();
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', on ? 'השתקת סאונד' : 'הפעלת סאונד');
  btn.classList.toggle('is-on', on);
}

/**
 * Glass nav: no links (the story is read top to bottom) — just the progress line and the
 * name of the chapter you're in, which changes as you scroll.
 * @param {{ nav: HTMLElement, progress: HTMLElement }} parts
 */
export function initNav({ nav, progress }) {
  const chapters = [...document.querySelectorAll('[data-chapter]')];
  const label = document.getElementById('navChapter');
  const num = document.getElementById('navChapterNum');
  const name = document.getElementById('navChapterName');
  let current = -1;
  let swapTimer = 0;
  let queued = false;

  const show = (i) => {
    if (i === current || !label) return;
    current = i;
    clearTimeout(swapTimer);
    label.classList.add('is-swap');
    swapTimer = window.setTimeout(() => {
      const text = i >= 0 ? chapters[i].dataset.chapter : '';
      num.textContent = i >= 0 ? String(i + 1).padStart(2, '0') : '';
      name.textContent = text;
      label.classList.toggle('is-swap', !text);
    }, 180);
  };

  const update = () => {
    queued = false;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = `scaleX(${Math.min(1, window.scrollY / max)})`;
    nav.classList.toggle('is-scrolled', window.scrollY > 30);
    const line = window.innerHeight * 0.45;
    let at = -1;
    chapters.forEach((section, i) => {
      if (!section.hidden && section.getBoundingClientRect().top <= line) at = i;
    });
    show(at);
  };
  const onScroll = () => {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();
}

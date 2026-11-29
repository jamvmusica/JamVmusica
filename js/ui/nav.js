import { isSoundOn, setSound } from '../audio/engine.js';
import { strum } from '../audio/instruments.js';

/** @param {HTMLElement} btn */
export function syncSoundButton(btn) {
  const on = isSoundOn();
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', on ? 'השתקת סאונד' : 'הפעלת סאונד');
  btn.classList.toggle('is-on', on);
}

/**
 * Glass nav: scrolled state, progress line, active section link and the sound toggle.
 * @param {{ nav: HTMLElement, progress: HTMLElement, soundBtn: HTMLElement, links: HTMLAnchorElement[], ScrollTrigger?: any }} parts
 */
export function initNav({ nav, progress, soundBtn, links, ScrollTrigger }) {
  const onScroll = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = `scaleX(${Math.min(1, window.scrollY / max)})`;
    nav.classList.toggle('is-scrolled', window.scrollY > 30);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  soundBtn.addEventListener('click', () => {
    setSound(!isSoundOn());
    syncSoundButton(soundBtn);
    if (isSoundOn()) strum([164.81, 246.94, 329.63, 415.3], 0.04, 0.22);
  });
  syncSoundButton(soundBtn);

  if (!ScrollTrigger) return;
  links.forEach((link) => {
    const section = document.getElementById(link.getAttribute('href').slice(1));
    if (!section) return;
    ScrollTrigger.create({
      trigger: section,
      start: 'top 50%',
      end: 'bottom 50%',
      onToggle: (self) => link.classList.toggle('is-active', self.isActive)
    });
  });
}

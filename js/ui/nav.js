import { isSoundOn } from '../audio/engine.js';

/** @param {HTMLElement} btn */
export function syncSoundButton(btn) {
  const on = isSoundOn();
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', on ? 'השתקת סאונד' : 'הפעלת סאונד');
  btn.classList.toggle('is-on', on);
}

/**
 * Glass nav: scrolled state, progress line, active section link and the sound toggle.
 * @param {{ nav: HTMLElement, progress: HTMLElement, soundBtn: HTMLElement, links: HTMLAnchorElement[], ScrollTrigger?: any, onToggleSound: (on: boolean) => Promise<unknown> }} parts
 */
export function initNav({ nav, progress, soundBtn, links, ScrollTrigger, onToggleSound }) {
  const onScroll = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = `scaleX(${Math.min(1, window.scrollY / max)})`;
    nav.classList.toggle('is-scrolled', window.scrollY > 30);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (soundBtn) {
    soundBtn.addEventListener('click', async () => {
      await onToggleSound(!isSoundOn());
      syncSoundButton(soundBtn);
    });
    syncSoundButton(soundBtn);
  }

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

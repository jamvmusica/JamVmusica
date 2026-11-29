import { isSoundOn } from '../audio/engine.js';

/** Fired on `document` whenever sound is turned on or off. `detail: { on: boolean }` */
export const SOUND_EVENT = 'jam:sound';

/**
 * Every sound control on the page ([data-sound-toggle]) shows the same state.
 * Sound is off until the visitor turns it on from one of them.
 */
export function syncSoundButtons() {
  const on = isSoundOn();
  document.documentElement.classList.toggle('sound-on', on);
  document.querySelectorAll('[data-sound-toggle]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('is-on', on);
    const label = btn.querySelector('[data-sound-label]');
    if (label) label.textContent = on ? 'הסאונד פועל · השתקה' : 'הפעלת סאונד';
    else btn.setAttribute('aria-label', on ? 'השתקת סאונד' : 'הפעלת סאונד');
  });
  document.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: { on } }));
}

/**
 * Nav: scrolled state, progress line, active section link, sound controls, and the
 * date-and-countdown chip that appears once the event section has scrolled away.
 * @param {{ nav: HTMLElement, progress: HTMLElement, links: HTMLAnchorElement[], eventSection?: HTMLElement | null, ScrollTrigger?: any, onToggleSound: (on: boolean) => Promise<unknown> }} parts
 */
export function initNav({ nav, progress, links, eventSection, ScrollTrigger, onToggleSound }) {
  const onScroll = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = `scaleX(${Math.min(1, window.scrollY / max)})`;
    nav.classList.toggle('is-scrolled', window.scrollY > 30);
    const upcoming = !document.documentElement.classList.contains('is-past');
    if (eventSection) nav.classList.toggle('has-when', upcoming && eventSection.getBoundingClientRect().bottom < nav.offsetHeight);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  onScroll();

  let busy = false;
  document.addEventListener('click', async (event) => {
    const btn = event.target instanceof Element ? event.target.closest('[data-sound-toggle]') : null;
    if (!btn || busy) return;
    busy = true;
    try {
      const starting = onToggleSound(!isSoundOn());
      syncSoundButtons(); // the control answers at once; the band may take a moment to load
      await starting;
    } catch (error) {
      console.warn('[jamusica] soundtrack unavailable', error); // a failed start just means a silent site
    } finally {
      busy = false;
      syncSoundButtons();
    }
  });
  syncSoundButtons();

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

/**
 * Nav: scrolled state, progress line, active section link, and the
 * date-and-countdown chip that appears once the event section has scrolled away.
 * @param {{ nav: HTMLElement, progress: HTMLElement, links: HTMLAnchorElement[], eventSection?: HTMLElement | null, ScrollTrigger?: any }} parts
 */
export function initNav({ nav, progress, links, eventSection, ScrollTrigger }) {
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

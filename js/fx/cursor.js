import { isFinePointer, prefersReducedMotion } from '../ui/dom.js';

/**
 * Desktop-only blend-mode cursor that grows over interactive elements.
 * @param {HTMLElement | null} root  .cursor element
 */
export function initCursor(root) {
  if (!root || !isFinePointer() || prefersReducedMotion()) return;
  const dot = root.querySelector('.cursor__dot');
  const ring = root.querySelector('.cursor__ring');
  const label = root.querySelector('.cursor__label');
  document.documentElement.classList.add('has-cursor');

  const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const ringPos = { ...target };
  let visible = false;

  window.addEventListener('pointermove', (e) => {
    target.x = e.clientX;
    target.y = e.clientY;
    dot.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
    if (!visible) { visible = true; root.classList.add('is-visible'); }
    const hit = e.target instanceof Element ? e.target.closest('a, button, [data-cursor], input, select, textarea, [role="button"]') : null;
    root.classList.toggle('is-hover', Boolean(hit));
    const text = hit?.getAttribute('data-cursor') ?? '';
    label.textContent = text;
    root.classList.toggle('has-label', Boolean(text));
  }, { passive: true });

  document.addEventListener('pointerleave', () => { visible = false; root.classList.remove('is-visible'); });
  window.addEventListener('pointerdown', () => root.classList.add('is-down'), { passive: true });
  window.addEventListener('pointerup', () => root.classList.remove('is-down'), { passive: true });

  const loop = () => {
    ringPos.x += (target.x - ringPos.x) * 0.18;
    ringPos.y += (target.y - ringPos.y) * 0.18;
    ring.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`;
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
}

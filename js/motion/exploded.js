import { el } from '../ui/dom.js';

/*
 * Shared engine for the exploded-view scenes (snare, guitar).
 * A scene is a pure function of scroll progress p ∈ [0,1]: every frame we compute each part's
 * "explode amount" e ∈ [0,1] (out, hold, and back together in reverse order) and write transforms.
 */

export const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Explode amount for a part: leaves during [start,end], returns in reverse order after the hold. */
export function amount(p, part, holdEnd = 0.62) {
  const out = easeInOut(clamp01((p - part.start) / (part.end - part.start)));
  const s2 = holdEnd + (0.5 - part.end) * 0.8;
  const e2 = s2 + (part.end - part.start) * 0.8;
  const back = easeInOut(clamp01((p - s2) / Math.max(0.001, e2 - s2)));
  return out * (1 - back);
}

/**
 * Transform for a part at explode amount e. Offsets are in units of the group's height (unit px).
 * @param {{ x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number, s?: number }} to
 */
export function partTransform(to, e, unit) {
  const x = (to.x ?? 0) * unit * e;
  const y = (to.y ?? 0) * unit * e;
  const z = (to.z ?? 0) * unit * e;
  const s = 1 + ((to.s ?? 1) - 1) * e;
  return `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateX(${((to.rx ?? 0) * e).toFixed(2)}deg) rotateY(${((to.ry ?? 0) * e).toFixed(2)}deg) rotateZ(${((to.rz ?? 0) * e).toFixed(2)}deg) scale(${s.toFixed(4)})`;
}

/** Absolutely positioned image part (x/y/w/h are fractions of the group). */
export function createPart(group, { id, src, x, y, w, h }, className = '') {
  const node = el('div', { class: `xp__part ${className}`.trim(), 'data-part': id }, [
    el('img', { src, alt: '', decoding: 'async', draggable: 'false' }),
  ]);
  Object.assign(node.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
  group.append(node);
  return node;
}

/** Tiny invisible anchor inside a part, used to place a label's leader line. */
export function addAnchor(part, u, v) {
  const a = el('i', { class: 'xp__anchor' });
  Object.assign(a.style, { left: `${u * 100}%`, top: `${v * 100}%` });
  part.append(a);
  return a;
}

/**
 * Callout labels with leader lines (2D overlay, outside the 3D group).
 * @param {HTMLElement} pin   sticky container (coordinate space)
 * @param {Array<{ text: string, sub?: string, side: 'start'|'end', slot: number, anchor: HTMLElement }>} defs
 */
export function createLabels(pin, defs) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'xp__lines');
  svg.setAttribute('aria-hidden', 'true');
  const list = el('ul', { class: 'xp__labels', 'aria-hidden': 'true' });
  const items = defs.map((def, i) => {
    const li = el('li', { class: `xp__label xp__label--${def.side}` }, [
      el('span', { class: 'xp__label-num', dir: 'ltr', text: String(i + 1).padStart(2, '0') }),
      el('span', { class: 'xp__label-text', text: def.text }),
      def.sub ? el('span', { class: 'xp__label-sub', text: def.sub }) : null,
    ]);
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('r', '3.5');
    svg.append(path, dot);
    list.append(li);
    return { def, li, path, dot };
  });
  pin.append(svg, list);
  const slots = Math.max(...defs.map((d) => d.slot)) + 1;
  let sizes = null; // label boxes, measured once (and again after resize) — never inside the write loop
  window.addEventListener('resize', () => { sizes = null; }, { passive: true });
  document.fonts?.ready.then(() => { sizes = null; });

  return {
    /** @param {number[]} visibility 0..1 per label */
    update(visibility) {
      // reads first …
      const box = pin.getBoundingClientRect();
      const anchors = items.map((it) => it.def.anchor.getBoundingClientRect());
      sizes ??= items.map((it) => [it.li.offsetWidth, it.li.offsetHeight]);
      const narrow = box.width < 760;
      // … then writes
      items.forEach((it, i) => {
        const v = clamp01(visibility[i]);
        it.li.style.opacity = v.toFixed(3);
        it.path.style.opacity = v.toFixed(3);
        it.dot.style.opacity = v.toFixed(3);
        if (v <= 0.001) return;
        const top = narrow ? 0.16 + (it.def.slot / slots) * 0.68 : 0.18 + (it.def.slot / Math.max(1, slots - 1)) * 0.62;
        const y = box.height * top;
        const onLeft = (it.def.side === 'end') !== (document.dir === 'ltr');
        const [lw, lh] = sizes[i];
        const lx = onLeft ? box.width * (narrow ? 0.03 : 0.05) : box.width * (narrow ? 0.97 : 0.95) - lw;
        it.li.style.transform = `translate3d(${lx.toFixed(1)}px, ${(y - lh / 2).toFixed(1)}px, 0)`;
        const ax = anchors[i].left + anchors[i].width / 2 - box.left;
        const ay = anchors[i].top + anchors[i].height / 2 - box.top;
        const sx = onLeft ? lx + lw + 8 : lx - 8;
        const elbow = sx + (onLeft ? 1 : -1) * Math.min(60, Math.abs(ax - sx) * 0.35);
        it.path.setAttribute('d', `M${sx.toFixed(1)},${y.toFixed(1)} L${elbow.toFixed(1)},${y.toFixed(1)} L${ax.toFixed(1)},${ay.toFixed(1)}`);
        it.path.style.strokeDasharray = '1000';
        it.path.style.strokeDashoffset = String(1000 * (1 - v));
        it.dot.setAttribute('cx', ax.toFixed(1));
        it.dot.setAttribute('cy', ay.toFixed(1));
      });
    },
  };
}

/**
 * Drive render(p) from scroll with GSAP's scrub smoothing; also re-renders on resize.
 * @returns {{ render: (p: number) => void }}
 */
export function driveScene({ gsap }, { section, render, onEnter, onLeave }) {
  if (!gsap) { // reduced motion: show the exploded state, frozen (re-measured once layout settles)
    const draw = () => requestAnimationFrame(() => render(0.5));
    window.addEventListener('resize', draw, { passive: true });
    window.addEventListener('load', draw, { once: true });
    document.fonts?.ready.then(draw);
    new ResizeObserver(draw).observe(section);
    draw();
    return { render: (p) => render(p ?? 0.5) };
  }
  const state = { p: 0 };
  gsap.to(state, {
    p: 1,
    ease: 'none',
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onEnter: () => onEnter?.(),
      onEnterBack: () => onEnter?.(),
      onLeave: () => onLeave?.(),
      onLeaveBack: () => onLeave?.(),
      onRefresh: () => render(state.p),
    },
    onUpdate: () => render(state.p),
  });
  render(0);
  return { render: (p) => render(p ?? state.p) };
}

/** Write the glow strength only when it changes (scoped to the glow layer, not the whole section). */
export function glowWriter(section) {
  const glow = section.querySelector('.xp__glow');
  let last = -1;
  return (value) => {
    const v = Math.round(value * 50) / 50;
    if (v === last || !glow) return;
    last = v;
    glow.style.opacity = String(v);
  };
}

/** Mark a container as built; returns false if it already was (scene setup is idempotent). */
export function claim(node) {
  if (node.dataset.xpReady) return false;
  node.dataset.xpReady = '1';
  return true;
}

/** Headline is visible while the instrument is whole; it steps aside while the parts are apart. */
export const headOpacity = (p) => clamp01(1 - (p - 0.05) / 0.07) + clamp01((p - 0.9) / 0.07);

/** Fire a callback once each time a value crosses a threshold upward (for sound cues). */
export function crossing(threshold, fn) {
  let prev = 0;
  return (v) => {
    if (prev < threshold && v >= threshold) fn();
    prev = v;
  };
}

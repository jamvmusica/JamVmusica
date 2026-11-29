import { el, seeded } from '../ui/dom.js';

/*
 * The hero: a real photo cut into a 3D grid of tiles. Scrolling explodes the tiles into
 * space and flips each one, so they re-assemble as the next instrument
 * (guitar → drums → saxophone). Every tween is a fromTo with explicit values, so the
 * scrubbed timeline is fully reversible and survives refresh/resize.
 */
export const HERO_IMAGES = Object.freeze([
  'assets/img/morph-guitar.jpg',
  'assets/img/morph-drums.jpg',
  'assets/img/morph-sax.jpg'
]);

const GLOWS = Object.freeze([
  'rgba(255, 77, 109, 0.55)',
  'rgba(76, 120, 255, 0.55)',
  'rgba(255, 181, 71, 0.5)'
]);

const T = Object.freeze({
  explodeA: 1.2, assembleA: 2.7, assembledA: 4.0, swap: 4.5,
  explodeB: 4.9, assembleB: 6.3, assembledB: 7.6, outro: 8.5, end: 10
});

// Absolute URL: a url() inside a custom property resolves against the stylesheet that uses it.
const urlVar = (src) => `url("${new URL(src, document.baseURI).href}")`;

/**
 * @param {HTMLElement} stage
 * @param {number} cols
 * @param {number} rows
 * @returns {HTMLElement[]}
 */
export function buildTiles(stage, cols, rows) {
  stage.style.setProperty('--cols', String(cols));
  stage.style.setProperty('--rows', String(rows));
  stage.style.setProperty('--img-front', urlVar(HERO_IMAGES[0]));
  stage.style.setProperty('--img-back', urlVar(HERO_IMAGES[1]));
  const tiles = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const tile = el('div', { class: 'tile' }, [
        el('div', { class: 'tile__face tile__face--front' }),
        el('div', { class: 'tile__face tile__face--back' })
      ]);
      tile.style.setProperty('--c', String(c));
      tile.style.setProperty('--r', String(r));
      tiles.push(tile);
    }
  }
  stage.replaceChildren(...tiles);
  return tiles;
}

function syncStageSize(stage) {
  const rect = stage.getBoundingClientRect();
  stage.style.setProperty('--sw', `${rect.width}px`);
  stage.style.setProperty('--sh', `${rect.height}px`);
  return rect;
}

function scatterSet(cols, rows, seed) {
  const rand = seeded(seed);
  return Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const spread = 1.5 + rand() * 1.7;
    return {
      nx: ((c + 0.5) / cols - 0.5) * spread + (rand() - 0.5) * 0.25,
      ny: ((r + 0.5) / rows - 0.5) * spread + (rand() - 0.5) * 0.25,
      z: -500 + rand() * 1300,
      rx: (rand() - 0.5) * 140,
      ry: (rand() - 0.5) * 40,
      rz: (rand() - 0.5) * 80,
      s: 0.55 + rand() * 0.6,
      out: 900 + rand() * 1600
    };
  });
}

/**
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, stage: HTMLElement, title: HTMLElement, captions: HTMLElement[], cue: HTMLElement | null, onPhase?: (phase: number) => void }} parts
 * @returns {{ intro: () => Promise<void> }}
 */
export function initHeroShatter({ gsap }, { section, stage, title, captions, cue, onPhase }) {
  const compact = window.innerWidth < 720;
  const cols = compact ? 6 : 9;
  const rows = compact ? 8 : 11;
  const tiles = buildTiles(stage, cols, rows);
  let rect = syncStageSize(stage);
  new ResizeObserver(() => { rect = syncStageSize(stage); }).observe(stage);

  const A = scatterSet(cols, rows, 2026);
  const B = scatterSet(cols, rows, 612);
  const W = () => rect.width;
  const H = () => rect.height;
  const home = (ry) => ({ x: 0, y: 0, z: 0, rotationX: 0, rotationY: ry, rotationZ: 0, scale: 1 });
  const scattered = (set, ryBase) => ({
    x: (i) => set[i].nx * W(),
    y: (i) => set[i].ny * H(),
    z: (i) => set[i].z,
    rotationX: (i) => set[i].rx,
    rotationY: (i) => ryBase + set[i].ry,
    rotationZ: (i) => set[i].rz,
    scale: (i) => set[i].s
  });
  const move = (from, to, duration, ease, from_ = 'center') => [
    tiles,
    { ...from },
    { ...to, duration, ease, immediateRender: false, stagger: { amount: 0.4, from: from_ } }
  ];

  gsap.set(tiles, { ...home(0), opacity: 1, transformPerspective: 0 });
  const [cap0, cap1, cap2, cap3] = captions;
  gsap.set([cap1, cap2, cap3], { autoAlpha: 0, y: 40 });

  let swapped = false;
  let lastZone = 0;
  const zoneAt = (t) => {
    if (t < T.explodeA) return 0;
    if (t >= T.assembledA && t < T.explodeB) return 1;
    if (t >= T.assembledB && t < T.outro) return 2;
    return -1;
  };

  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 1,
      invalidateOnRefresh: true
    },
    onUpdate: () => {
      const t = tl.time();
      const wantSwap = t >= T.swap;
      if (wantSwap !== swapped) {
        swapped = wantSwap;
        stage.style.setProperty('--img-front', urlVar(HERO_IMAGES[swapped ? 2 : 0]));
      }
      const zone = zoneAt(t);
      if (zone !== -1 && zone !== lastZone) {
        lastZone = zone;
        onPhase?.(zone);
      }
    }
  });

  const fixed = { immediateRender: false };
  tl.fromTo(title, { scale: 1, autoAlpha: 1, filter: 'blur(0px)' }, { scale: 0.7, autoAlpha: 0, filter: 'blur(14px)', duration: 0.9, ...fixed }, 0)
    .fromTo(cap0, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -40, duration: 0.6, ...fixed }, 0)
    .fromTo(cue, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.3, ...fixed }, 0)
    .fromTo(cap1, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ...fixed }, 0.6)
    .fromTo(...move(home(0), scattered(A, 90), 1.1, 'power2.inOut'), T.explodeA)
    .fromTo(section, { '--glow': GLOWS[0] }, { '--glow': GLOWS[1], duration: 1.6, ...fixed }, 2.0)
    .fromTo(cap1, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -40, duration: 0.4, ...fixed }, 2.3)
    .fromTo(...move(scattered(A, 90), home(180), 1.0, 'power3.out', 'edges'), T.assembleA)
    .fromTo(cap2, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ...fixed }, 3.6)
    .fromTo(...move(home(180), scattered(B, 270), 1.0, 'power2.inOut', 'random'), T.explodeB)
    .fromTo(section, { '--glow': GLOWS[1] }, { '--glow': GLOWS[2], duration: 1.6, ...fixed }, 5.4)
    .fromTo(cap2, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -40, duration: 0.4, ...fixed }, 6.0)
    .fromTo(...move(scattered(B, 270), home(360), 1.0, 'power3.out', 'end'), T.assembleB)
    .fromTo(cap3, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ...fixed }, 7.2)
    .fromTo(tiles,
      { z: 0, opacity: 1 },
      { z: (i) => B[i].out, opacity: 0, duration: 1.2, ease: 'power2.in', ...fixed, stagger: { amount: 0.3, from: 'random' } },
      T.outro)
    .fromTo(cap3, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -40, duration: 0.4, ...fixed }, 9.2)
    .to({}, { duration: 0.01 }, T.end);

  const intro = () => new Promise((resolve) => {
    const C = scatterSet(cols, rows, 77);
    gsap.fromTo(tiles, {
      x: (i) => C[i].nx * W() * 1.4,
      y: (i) => C[i].ny * H() * 1.4,
      z: (i) => C[i].z - 700,
      rotationX: (i) => C[i].rx * 2,
      rotationY: (i) => C[i].ry * 4,
      rotationZ: (i) => C[i].rz * 2,
      opacity: 0
    }, {
      ...home(0),
      opacity: 1,
      duration: 2.1,
      ease: 'expo.out',
      stagger: { amount: 0.55, from: 'random' },
      onComplete: resolve
    });
    gsap.fromTo(title, { autoAlpha: 0, scale: 1.12, filter: 'blur(20px)' }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 1.8, ease: 'expo.out', delay: 0.2 });
    gsap.fromTo([cap0, cue], { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 1.2, ease: 'expo.out', delay: 1.1, stagger: 0.15 });
  });

  return { intro };
}

/**
 * Static fallback (reduced motion / no GSAP): just the assembled guitar.
 * @param {HTMLElement} stage
 */
export function buildStaticHero(stage) {
  buildTiles(stage, 1, 1);
  syncStageSize(stage);
  new ResizeObserver(() => syncStageSize(stage)).observe(stage);
}

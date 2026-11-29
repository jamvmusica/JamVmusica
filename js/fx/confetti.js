/**
 * Lightweight confetti/spark canvas. The animation loop only runs while particles are alive.
 */
const COLORS = ['#ffb547', '#ff4d6d', '#8b5cf6', '#4cc9f0', '#f5f5f7', '#2ee6a6'];

let canvas = null;
let ctx = null;
let particles = [];
let running = false;
let dpr = 1;

function resize() {
  if (!canvas) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function step() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  particles = particles
    .map((p) => ({ ...p, x: p.x + p.vx, y: p.y + p.vy, vx: p.vx * 0.985, vy: p.vy + p.g, rot: p.rot + p.vr, life: p.life - p.decay }))
    .filter((p) => p.life > 0 && p.y < window.innerHeight + 40);
  particles.forEach((p) => {
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    else { ctx.beginPath(); ctx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  });
  if (particles.length) window.requestAnimationFrame(step);
  else { running = false; ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
}

function ensureLoop() {
  if (running || !ctx) return;
  running = true;
  window.requestAnimationFrame(step);
}

/** @param {HTMLCanvasElement} node */
export function initConfetti(node) {
  canvas = node;
  ctx = canvas?.getContext('2d') ?? null;
  if (!ctx) return;
  resize();
  window.addEventListener('resize', resize, { passive: true });
}

/**
 * Radial burst.
 * @param {number} x
 * @param {number} y
 * @param {{ count?: number, power?: number }} [opts]
 */
export function burst(x, y, { count = 90, power = 9 } = {}) {
  if (!ctx) return;
  const n = window.innerWidth < 600 ? Math.round(count * 0.6) : count;
  const fresh = Array.from({ length: n }, (_, i) => {
    const angle = Math.random() * Math.PI * 2;
    const speed = power * (0.35 + Math.random() * 0.75);
    return {
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - power * 0.35,
      g: 0.22,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      size: 6 + Math.random() * 7,
      color: COLORS[i % COLORS.length],
      shape: i % 3 === 0 ? 'dot' : 'rect',
      life: 1.4 + Math.random() * 0.6,
      decay: 0.012 + Math.random() * 0.01
    };
  });
  particles = [...particles, ...fresh];
  ensureLoop();
}

/** Confetti rain from the top of the viewport. */
export function rain(count = 140) {
  if (!ctx) return;
  const n = window.innerWidth < 600 ? Math.round(count * 0.6) : count;
  const fresh = Array.from({ length: n }, (_, i) => ({
    x: Math.random() * window.innerWidth,
    y: -20 - Math.random() * window.innerHeight * 0.5,
    vx: (Math.random() - 0.5) * 2,
    vy: 2 + Math.random() * 3,
    g: 0.04,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.2,
    size: 7 + Math.random() * 6,
    color: COLORS[i % COLORS.length],
    shape: 'rect',
    life: 3,
    decay: 0.006
  }));
  particles = [...particles, ...fresh];
  ensureLoop();
}

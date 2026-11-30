/*
 * Scroll-scrubbed film (the "AI video that comes apart as you scroll" technique):
 * frames are drawn on a canvas and indexed by scroll progress, with lerp smoothing.
 * Source is either an image sequence (best quality/precision) or an MP4 from which
 * up to MAX_FRAMES ImageBitmaps are extracted in the browser.
 */
const MAX_FRAMES = 90;
const MAX_WIDTH = 1280;
const LERP = 0.12;
const MAX_SEQUENCE = 300;
const CONCURRENCY = 6;
const VIDEO_TIMEOUT_MS = 8000;

/**
 * "assets/film/####.webp" + 7 → "assets/film/0007.webp"
 * @param {string} pattern
 * @param {number} index  1-based
 * @returns {string}
 */
export function framePath(pattern, index) {
  return pattern.replace(/#+/, (hashes) => String(index).padStart(hashes.length, '0'));
}

const once = (target, event) => new Promise((resolve, reject) => {
  const ok = () => { cleanup(); resolve(); };
  const fail = () => { cleanup(); reject(new Error(`${event} failed`)); };
  const cleanup = () => { target.removeEventListener(event, ok); target.removeEventListener('error', fail); };
  target.addEventListener(event, ok, { once: true });
  target.addEventListener('error', fail, { once: true });
});

/** Load frames with limited concurrency (coarse pass first, then fill in) to protect mobile memory/network. */
function loadSequence(pattern, count, frames, onFrame) {
  const total = Math.min(count, MAX_SEQUENCE);
  const coarse = [];
  const fine = [];
  for (let i = 0; i < total; i += 1) (i % 8 === 0 ? coarse : fine).push(i);
  const queue = [...coarse, ...fine];
  const next = () => {
    const i = queue.shift();
    if (i === undefined) return;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { frames[i] = img; onFrame(); next(); };
    img.onerror = () => { console.warn('[film] missing frame', framePath(pattern, i + 1)); next(); };
    img.src = framePath(pattern, i + 1);
  };
  for (let k = 0; k < CONCURRENCY; k += 1) next();
  return total;
}

const withTimeout = (promise, ms) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
]);

async function extractVideoFrames(src, frames, onFrame) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = src;
  video.load();
  await withTimeout(once(video, 'loadeddata'), VIDEO_TIMEOUT_MS);
  const duration = Math.max(0.1, video.duration || 0);
  const total = Math.min(MAX_FRAMES, Math.max(24, Math.round(duration * 12)));
  const scale = Math.min(1, MAX_WIDTH / (video.videoWidth || MAX_WIDTH));
  const size = { resizeWidth: Math.round(video.videoWidth * scale), resizeHeight: Math.round(video.videoHeight * scale), resizeQuality: 'high' };
  for (let i = 0; i < total; i += 1) {
    video.currentTime = (i / (total - 1)) * (duration - 0.05);
    // eslint-disable-next-line no-await-in-loop
    await withTimeout(once(video, 'seeked'), VIDEO_TIMEOUT_MS);
    // eslint-disable-next-line no-await-in-loop
    frames[i] = await createImageBitmap(video, size);
    onFrame();
  }
  return total;
}

/**
 * @param {{ ScrollTrigger: any }} libs
 * @param {{ section: HTMLElement, canvas: HTMLCanvasElement, film: { src: string, framesPattern: string, frameCount: number } }} parts
 * @returns {boolean} false when no film is configured
 */
export function initScrollFilm({ ScrollTrigger }, { section, canvas, film }) {
  const hasSequence = Boolean(film.framesPattern && film.frameCount > 0);
  if (!hasSequence && !film.src) return false;

  const ctx = canvas.getContext('2d');
  const frames = [];
  let total = hasSequence ? film.frameCount : MAX_FRAMES;
  let target = 0;
  let smooth = 0;
  let active = false;
  let lastDrawn = -1;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    lastDrawn = -1;
  };

  const nearestFrame = (idx) => {
    for (let d = 0; d < total; d += 1) {
      if (frames[idx - d]) return frames[idx - d];
      if (frames[idx + d]) return frames[idx + d];
    }
    return null;
  };

  const draw = () => {
    const idx = Math.min(total - 1, Math.max(0, Math.round(smooth * (total - 1))));
    if (idx === lastDrawn) return;
    const frame = nearestFrame(idx);
    if (!frame) return;
    const fw = frame.naturalWidth || frame.width;
    const fh = frame.naturalHeight || frame.height;
    const cover = Math.max(canvas.width / fw, canvas.height / fh);
    const w = fw * cover;
    const h = fh * cover;
    ctx.drawImage(frame, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    if (frames[idx]) lastDrawn = idx;
    section.classList.add('is-ready');
  };

  let running = false;
  const loop = () => {
    smooth += (target - smooth) * LERP;
    draw();
    if (active || Math.abs(target - smooth) > 0.0005) window.requestAnimationFrame(loop);
    else running = false;
  };
  const startLoop = () => {
    if (running) return;
    running = true;
    window.requestAnimationFrame(loop);
  };

  const onFrame = () => { lastDrawn = -1; if (!active) draw(); };
  section.hidden = false;
  resize();
  window.addEventListener('screenchange', resize); // not on every keyboard resize: that would blank the canvas

  if (hasSequence) {
    total = loadSequence(film.framesPattern, film.frameCount, frames, onFrame);
  } else {
    extractVideoFrames(film.src, frames, onFrame)
      .then((n) => { total = n; })
      .catch((error) => {
        console.warn('[film] video could not be loaded', error);
        section.hidden = true;
        ScrollTrigger.refresh();
      });
  }

  ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => { target = self.progress; },
    onToggle: (self) => {
      active = self.isActive;
      if (active) startLoop();
    }
  });
  return true;
}

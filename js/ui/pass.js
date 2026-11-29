import { el, setText, downloadBlob, isFinePointer } from './dom.js';
import { toast } from './toast.js';

/**
 * @typedef {Object} PassData
 * @property {string} name
 * @property {string} roleLabel
 * @property {number} guests
 * @property {number} total
 * @property {string} eventTitle
 * @property {string} dateLabel
 * @property {string} venue
 * @property {string} serial
 */

/** Decorative barcode derived from the serial. */
function barcodeBars(serial) {
  return Array.from(serial.repeat(4)).map((ch, i) => {
    const w = 1 + ((ch.charCodeAt(0) * (i + 3)) % 4);
    return el('i', { style: { width: `${w}px`, opacity: String(0.55 + ((i * 7) % 5) / 10) } });
  });
}

/** @param {PassData} data */
export function updatePass(data) {
  setText('passName', data.name || 'השם שלך כאן');
  setText('passRole', data.roleLabel || 'בחרו כלי');
  setText('passGuests', `${data.guests} ${data.guests === 1 ? 'PASS' : 'PASSES'}${data.total > 0 ? ` · ₪${data.total}` : ''}`);
  setText('passEvent', data.eventTitle);
  setText('passDate', data.dateLabel);
  setText('passSerial', data.serial);
  document.getElementById('passBarcode')?.replaceChildren(...barcodeBars(data.serial));
}

/** Pointer-driven 3D tilt + moving glare/holo highlight. */
export function initPassTilt(card) {
  if (!card) return;
  const set = (x, y) => {
    card.style.setProperty('--rx', `${(0.5 - y) * 14}deg`);
    card.style.setProperty('--ry', `${(x - 0.5) * 18}deg`);
    card.style.setProperty('--gx', `${x * 100}%`);
    card.style.setProperty('--gy', `${y * 100}%`);
  };
  card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    set((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  });
  card.addEventListener('pointerleave', () => set(0.5, 0.5));
  if (!isFinePointer() && window.DeviceOrientationEvent) {
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null || e.beta == null) return;
      set(0.5 + Math.max(-0.5, Math.min(0.5, e.gamma / 60)), 0.5 + Math.max(-0.5, Math.min(0.5, (e.beta - 45) / 60)));
    }, { passive: true });
  }
  set(0.5, 0.5);
}

/** Play the "issued" animation. */
export function issuePass(card) {
  if (!card) return;
  card.classList.remove('is-issued');
  void card.offsetWidth;
  card.classList.add('is-issued');
}

const loadImage = (src) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

/**
 * Render the pass to a 1080×1350 PNG (Instagram portrait) and download it.
 * @param {PassData} data
 */
export async function downloadPassPng(data) {
  try {
    // Canvas text doesn't trigger webfont loads by itself — request the exact faces first.
    await Promise.all([
      document.fonts?.load('900 64px Heebo', 'אב'),
      document.fonts?.load('500 30px Heebo', 'אב'),
      document.fonts?.load('700 30px "JetBrains Mono"', 'JM')
    ].filter(Boolean)).catch(() => {});
    const W = 1080;
    const H = 1350;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#07070a';
    ctx.fillRect(0, 0, W, H);

    const bg = await loadImage('assets/img/event.jpg');
    if (bg) {
      const s = Math.max(W / bg.width, H / bg.height);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(bg, (W - bg.width * s) / 2, (H - bg.height * s) / 2, bg.width * s, bg.height * s);
      ctx.globalAlpha = 1;
    }
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(7,7,10,0.2)');
    shade.addColorStop(0.55, 'rgba(7,7,10,0.75)');
    shade.addColorStop(1, 'rgba(7,7,10,0.97)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);

    const holo = ctx.createLinearGradient(0, 0, W, 0);
    holo.addColorStop(0, '#8b5cf6');
    holo.addColorStop(0.5, '#ff4d6d');
    holo.addColorStop(1, '#ffb547');
    ctx.fillStyle = holo;
    ctx.fillRect(0, 0, W, 14);

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    const R = W - 80;
    const text = (str, y, font, color) => { ctx.font = font; ctx.fillStyle = color; ctx.fillText(str, R, y, W - 160); };
    text('ג׳אםוזיקה', 140, '900 64px Heebo, sans-serif', '#f5f5f7');
    text(data.eventTitle, 230, '800 46px Heebo, sans-serif', '#ffb547');
    text(`${data.dateLabel} · ${data.venue}`, 290, '500 30px Heebo, sans-serif', 'rgba(245,245,247,0.75)');
    text('אורח/ת', 760, '500 30px Heebo, sans-serif', 'rgba(245,245,247,0.6)');
    text(data.name, 860, '900 110px Heebo, sans-serif', '#f5f5f7');
    text(`${data.roleLabel} · ${data.guests > 1 ? `${data.guests} כרטיסים` : 'כרטיס אחד'}${data.total > 0 ? ` · ₪${data.total}` : ''}`, 940, '700 38px Heebo, sans-serif', '#ff4d6d');

    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.font = '700 30px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(245,245,247,0.8)';
    ctx.fillText(data.serial, 80, H - 90);
    let x = W - 80 - 420;
    Array.from(data.serial.repeat(6)).forEach((ch, i) => {
      const w = 2 + ((ch.charCodeAt(0) * (i + 3)) % 5);
      ctx.fillStyle = `rgba(245,245,247,${0.55 + ((i * 7) % 5) / 10})`;
      ctx.fillRect(x, H - 150, w, 80);
      x += w + 4;
    });

    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('toBlob returned null');
    downloadBlob(blob, `jamusica-pass-${data.serial}.png`);
    toast('הכרטיס ירד למכשיר 🎟️');
  } catch (error) {
    console.warn('[pass] PNG export failed', error);
    toast('לא הצלחנו ליצור תמונה — נסו שוב מדפדפן אחר');
  }
}

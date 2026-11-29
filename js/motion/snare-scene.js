import { SNARE_DATA } from './data/snare-data.js';
import { createPart, addAnchor, createLabels, driveScene, amount, partTransform, clamp01, easeInOut, lerp, crossing, headOpacity, glowWriter, claim } from './exploded.js';
import { el } from '../ui/dom.js';

/*
 * A real Pearl snare comes apart in front of you: hoops and tension rods lift away vertically,
 * the lugs fly out, the REMO head rises and turns to face you, the snare wires drop beneath.
 * Offsets are in units of the group's height.
 */
const MOTION = {
  hoopTop: { to: { y: -0.29, z: 0.08 }, start: 0.1, end: 0.38 },
  rodsUpper: { to: { y: -0.4, z: 0.14 }, start: 0.13, end: 0.42 },
  hoopBottom: { to: { y: 0.29, z: 0.08 }, start: 0.12, end: 0.4 },
  rodsLower: { to: { y: 0.4, z: 0.14 }, start: 0.15, end: 0.44 },
  badge: { to: { z: 0.34, y: -0.02, s: 1.08 }, start: 0.2, end: 0.44 },
  lugFL: { to: { x: -0.12, z: 0.26, ry: -28 }, start: 0.22, end: 0.47 },
  lugFR: { to: { x: 0.12, z: 0.26, ry: 28 }, start: 0.22, end: 0.47 },
  lugL: { to: { x: -0.34, z: 0.05, ry: -40 }, start: 0.24, end: 0.49 },
  lugR: { to: { x: 0.34, z: 0.05, ry: 40 }, start: 0.24, end: 0.49 },
  strainer: { to: { x: 0.46, z: 0.06, ry: 32 }, start: 0.26, end: 0.5 },
  butt: { to: { x: -0.42, z: 0.04 }, start: 0.26, end: 0.5 },
  shell: { to: { z: -0.04 }, start: 0.1, end: 0.48 },
};
const HEAD = { start: 0.16, end: 0.44 };
const WIRES = { start: 0.2, end: 0.47 };
const SOUNDS = { hoopTop: 'crash', rodsUpper: 'rim', hoopBottom: 'kick', badge: 'clap', lugFL: 'snare', lugFR: 'snare', strainer: 'hatOpen' };

const LABELS = [
  { part: 'hoopTop', at: [0.5, 0.35], text: 'חישוק SuperHoop', sub: 'עליון · יציקת פלדה', side: 'start', slot: 0 },
  { part: 'head', at: [0.5, 0.5], text: 'עור REMO', sub: 'מחוספס · 14 אינץ׳', side: 'end', slot: 0 },
  { part: 'rodsUpper', at: [0.38, 0.1], text: 'מוטות מתיחה', sub: 'כיוון עדין לכל מכה', side: 'end', slot: 1 },
  { part: 'badge', at: [0.5, 0.5], text: 'תג Signature', sub: 'Joey Jordison', side: 'start', slot: 1 },
  { part: 'lugFR', at: [0.5, 0.4], text: 'תפסי טיוב', sub: 'מחזיקים את הכל במתח', side: 'start', slot: 2 },
  { part: 'wires', at: [0.5, 0.5], text: 'מיתרי סנר', sub: 'הזמזום שעושה סנר לסנר', side: 'end', slot: 2 },
  { part: 'strainer', at: [0.5, 0.35], text: 'מנגנון שחרור', sub: 'מיתרים פנימה / החוצה', side: 'start', slot: 3 },
  { part: 'hoopBottom', at: [0.5, 0.6], text: 'חישוק תחתון', side: 'end', slot: 3 },
];

/**
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, onAccent?: (sound: string) => void, onEnter?: () => void }} opts
 */
export function initSnareScene(libs, { section, onAccent, onEnter }) {
  const pin = section.querySelector('.xp__pin');
  const header = section.querySelector('.xp__head');
  const group = section.querySelector('.xp__group');
  if (!claim(group)) return null;
  const setGlow = glowWriter(section);
  group.style.aspectRatio = String(SNARE_DATA.aspect);
  const parts = Object.fromEntries(SNARE_DATA.parts.map((def) => [def.id, createPart(group, def, `xp__part--${def.id}`)]));

  // The batter head is a flat disc laid on top of the shell; it starts edge-on (invisible).
  const { shell } = SNARE_DATA;
  const headW = shell.w * 0.97;
  const head = el('div', { class: 'xp__part xp__disc', 'data-part': 'head' }, [el('img', { src: SNARE_DATA.head.src, alt: '', decoding: 'async' })]);
  const A = SNARE_DATA.aspect; // group width / height
  // centre the disc on the shell's top edge (edge-on it is just a line along the bearing edge)
  Object.assign(head.style, { left: `${(shell.x + (shell.w - headW) / 2) * 100}%`, top: `${(shell.top - (headW * A) / 2) * 100}%`, width: `${headW * 100}%` });
  group.insertBefore(head, parts.hoopTop);
  const wiresW = shell.w * 0.66;
  const wires = el('div', { class: 'xp__part xp__strip', 'data-part': 'wires' }, [el('img', { src: SNARE_DATA.wires.src, alt: '', decoding: 'async' })]);
  const stripH = (wiresW * A) / SNARE_DATA.wires.aspect;
  Object.assign(wires.style, { left: `${(shell.x + (shell.w - wiresW) / 2) * 100}%`, top: `${(shell.bottom - stripH / 2) * 100}%`, width: `${wiresW * 100}%` });
  group.insertBefore(wires, parts.hoopBottom);
  const all = { ...parts, head, wires };

  const labels = createLabels(pin, LABELS.map((d) => ({ ...d, anchor: addAnchor(all[d.part], d.at[0], d.at[1]) })));
  const cues = Object.fromEntries(Object.entries(SOUNDS).map(([id, sound]) => [id, crossing(0.35, () => onAccent?.(sound))]));

  const render = (p) => {
    const unit = group.offsetHeight || 1;
    const amounts = {};
    Object.entries(MOTION).forEach(([id, m]) => {
      const node = parts[id];
      if (!node) return;
      const e = amount(p, m);
      amounts[id] = e;
      node.style.transform = partTransform(m.to, e, unit);
      cues[id]?.(e);
    });
    const he = amount(p, HEAD);
    amounts.head = he;
    head.style.opacity = clamp01(he * 6).toFixed(3);
    head.style.transform = `translate3d(0, ${(-0.17 * unit * he).toFixed(1)}px, ${(0.08 * unit * he).toFixed(1)}px) rotateX(${lerp(89.5, 60, he).toFixed(2)}deg)`;
    const we = amount(p, WIRES);
    amounts.wires = we;
    wires.style.opacity = clamp01(we * 6).toFixed(3);
    wires.style.transform = `translate3d(0, ${(0.17 * unit * we).toFixed(1)}px, ${(0.06 * unit * we).toFixed(1)}px) rotateX(${lerp(-89.5, -60, we).toFixed(2)}deg)`;

    // the whole drum drifts and turns while it comes apart
    const drift = easeInOut(clamp01((p - 0.08) / 0.84));
    group.style.transform = `translateY(${lerp(4, -2, drift).toFixed(2)}%) rotateX(${lerp(4, 10, Math.sin(drift * Math.PI)).toFixed(2)}deg) rotateY(${lerp(-14, 14, drift).toFixed(2)}deg) scale(${lerp(0.94, 1, Math.sin(drift * Math.PI)).toFixed(4)})`;
    setGlow(Math.max(...Object.values(amounts)) * 0.9 + 0.1);
    header.style.opacity = headOpacity(p).toFixed(3);
    labels.update(LABELS.map((d) => (amounts[d.part] - 0.55) / 0.25));
  };

  return driveScene(libs, { section, render, onEnter });
}

import { GUITAR_DATA } from './data/guitar-data.js';
import { createPart, addAnchor, createLabels, driveScene, amount, partTransform, clamp01, easeInOut, lerp, crossing, headOpacity, glowWriter, claim } from './exploded.js';
import { el } from '../ui/dom.js';
import { screenHeight } from './viewport.js';

/*
 * The flat-lay Les Paul lies down in space and lifts apart: knobs spin off, the hardware levitates,
 * pickups leave their routed cavities, the neck slides out of its pocket — and the six strings stay
 * attached, stretching between the moving parts (3D line segments in the same transform space).
 * Offsets are in units of the group's height (the guitar's length).
 */
const MOTION = {
  body: { to: { z: -0.02 }, start: 0.1, end: 0.5 },
  neck: { to: { y: -0.2, z: 0.08 }, start: 0.14, end: 0.46 },
  pickupNeck: { to: { x: -0.15, y: -0.02, z: 0.08, rz: -10 }, start: 0.18, end: 0.46 },
  pickupBridge: { to: { x: 0.15, y: 0.02, z: 0.09, rz: 9 }, start: 0.2, end: 0.48 },
  bridge: { to: { x: -0.05, y: 0.04, z: 0.12 }, start: 0.22, end: 0.5 },
  tailpiece: { to: { x: 0.04, y: 0.08, z: 0.15 }, start: 0.24, end: 0.5 },
  knob1: { to: { x: 0.13, y: -0.04, z: 0.17, rz: 280 }, start: 0.12, end: 0.4 },
  knob2: { to: { x: 0.1, y: 0.0, z: 0.2, rz: -320 }, start: 0.13, end: 0.41 },
  knob3: { to: { x: 0.16, y: 0.03, z: 0.16, rz: 300 }, start: 0.14, end: 0.42 },
  knob4: { to: { x: 0.11, y: 0.07, z: 0.19, rz: -260 }, start: 0.15, end: 0.43 },
};
const SOUNDS = { neck: 'strum', pickupNeck: 'pluckLow', pickupBridge: 'pluckHigh', bridge: 'pluckMid', tailpiece: 'pluckLow', knob1: 'tick', knob3: 'tick' };

const LABELS = [
  { part: 'neck', at: [0.5, 0.62], text: 'צוואר ולוח אצבעות', sub: 'שיבוצי פנינה · 22 סריגים', side: 'end', slot: 0 },
  { part: 'pickupNeck', at: [0.5, 0.5], text: 'פיקאפ צוואר', sub: 'האמבקר חם ועגול', side: 'start', slot: 0 },
  { part: 'pickupBridge', at: [0.5, 0.5], text: 'פיקאפ גשר', sub: 'האמבקר שנושך', side: 'end', slot: 1 },
  { part: 'bridge', at: [0.5, 0.5], text: 'גשר Tune‑o‑matic', sub: 'אינטונציה לכל מיתר', side: 'start', slot: 1 },
  { part: 'tailpiece', at: [0.5, 0.5], text: 'Stopbar', sub: 'כאן המיתרים נאחזים', side: 'end', slot: 2 },
  { part: 'knob2', at: [0.5, 0.5], text: '2 ווליום · 2 טון', sub: 'הסאונד בקצות האצבעות', side: 'start', slot: 2 },
  { part: 'body', at: [0.32, 0.66], text: 'גוף מהגוני', sub: 'טופ מייפל להבה', side: 'end', slot: 3 },
];

function buildStrings(group) {
  return GUITAR_DATA.strings.map((s) => {
    const seg = (cls) => {
      const node = el('div', { class: `xp__string ${cls}` }, [el('i')]);
      node.style.setProperty('--gauge', `${s.gauge}px`);
      if (s.wound) node.classList.add('is-wound');
      group.append(node);
      return node;
    };
    return { def: s, low: seg('xp__string--low'), high: seg('xp__string--high') };
  });
}

function placeSegment(node, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const lp = Math.hypot(dx, dy);
  const len = Math.hypot(lp, dz);
  const theta = (Math.atan2(dy, dx) * 180) / Math.PI;
  const beta = (-Math.atan2(dz, lp) * 180) / Math.PI;
  // fixed 100px box stretched by scaleX: a compositor-only change, no layout every frame
  node.style.transform = `translate3d(${a[0].toFixed(2)}px, ${a[1].toFixed(2)}px, ${a[2].toFixed(2)}px) rotateZ(${theta.toFixed(3)}deg) rotateY(${beta.toFixed(3)}deg) scaleX(${(len / 100).toFixed(4)})`;
}

function sizeGroup(group) {
  const vh = screenHeight(); // not innerHeight: the keyboard must not resize the guitar
  const landscape = window.innerWidth > vh * 1.05;
  const h = landscape
    ? Math.min(window.innerWidth * 0.8, vh * 1.42)
    : Math.min(vh * 0.7, window.innerWidth * 1.75);
  group.style.height = `${Math.round(h)}px`;
  group.style.width = `${Math.round(h * GUITAR_DATA.aspect)}px`;
  return landscape;
}

/**
 * @param {{ gsap: any }} libs
 * @param {{ section: HTMLElement, onAccent?: (sound: string) => void, onEnter?: () => void }} opts
 */
export function initGuitarScene(libs, { section, onAccent, onEnter }) {
  const pin = section.querySelector('.xp__pin');
  const header = section.querySelector('.xp__head');
  const group = section.querySelector('.xp__group');
  if (!claim(group)) return null;
  const setGlow = glowWriter(section);
  const parts = Object.fromEntries(GUITAR_DATA.parts.map((def) => [def.id, createPart(group, def, `xp__part--${def.id}`)]));
  const strings = buildStrings(group);
  let landscape = sizeGroup(group);
  window.addEventListener('screenchange', () => { landscape = sizeGroup(group); });

  const labels = createLabels(pin, LABELS.map((d) => ({ ...d, anchor: addAnchor(parts[d.part], d.at[0], d.at[1]) })));
  const cues = Object.fromEntries(Object.entries(SOUNDS).map(([id, sound]) => [id, crossing(0.3, () => {
    onAccent?.(sound);
    pluck();
  })]));
  let plucked = 0;
  const pluck = () => {
    plucked = performance.now();
    strings.forEach(({ low, high }) => { low.classList.add('is-plucked'); high.classList.add('is-plucked'); });
  };
  let wasApart = false;

  const render = (p) => {
    const H = group.offsetHeight || 1;
    const W = group.offsetWidth || 1;
    const offsets = {};
    Object.entries(MOTION).forEach(([id, m]) => {
      const e = amount(p, m);
      offsets[id] = { e, x: (m.to.x ?? 0) * H * e, y: (m.to.y ?? 0) * H * e, z: (m.to.z ?? 0) * H * e };
      parts[id].style.transform = partTransform(m.to, e, H);
      cues[id]?.(e);
    });

    // strings: tail → saddle → nut, anchored to the parts they ride on
    const pt = (anchor) => {
      const o = offsets[anchor.part];
      return [anchor.pt[0] * W + o.x, anchor.pt[1] * H + o.y, o.z + 1.5];
    };
    strings.forEach(({ def, low, high }) => {
      const tail = pt(def.tail);
      const saddle = pt(def.saddle);
      const nut = pt(def.nut);
      placeSegment(low, tail, saddle);
      placeSegment(high, saddle, nut);
    });
    // the strings "snap" back into tune when the neck seats again
    const apart = offsets.neck.e > 0.05;
    if (wasApart && !apart) pluck();
    wasApart = apart;
    if (plucked && performance.now() - plucked > 1300) {
      plucked = 0;
      strings.forEach(({ low, high }) => { low.classList.remove('is-plucked'); high.classList.remove('is-plucked'); });
    }

    // the guitar lies down, turns slowly while apart, then lifts back up
    const lay = easeInOut(clamp01(p / 0.12));
    const rise = easeInOut(clamp01((p - 0.9) / 0.1));
    const drift = clamp01((p - 0.1) / 0.8);
    const rz0 = landscape ? -90 : -6;
    const rz1 = landscape ? -62 : -16;
    const rx = lerp(lerp(0, 50, lay), 26, rise) + Math.sin(drift * Math.PI) * 4;
    const rz = lerp(lerp(rz0, rz1, lay), rz0 + 4, rise) - Math.sin(drift * Math.PI) * 8;
    const s = lerp(0.9, 1, lay) * (landscape ? 1 : lerp(1, 0.92, Math.sin(drift * Math.PI)));
    group.style.transform = `translate(-50%, -50%) rotateX(${rx.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${s.toFixed(4)})`;
    const maxE = Math.max(...Object.values(offsets).map((o) => o.e));
    setGlow(maxE * 0.9 + 0.1);
    header.style.opacity = headOpacity(p).toFixed(3);
    labels.update(LABELS.map((d) => ((d.part === 'body' ? offsets.neck.e : offsets[d.part].e) - 0.55) / 0.25));
  };

  return driveScene(libs, { section, render, onEnter });
}

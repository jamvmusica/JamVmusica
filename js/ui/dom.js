/**
 * @param {string} sel
 * @param {ParentNode} [root]
 * @returns {HTMLElement | null}
 */
export const $ = (sel, root = document) => root.querySelector(sel);

/**
 * @param {string} sel
 * @param {ParentNode} [root]
 * @returns {HTMLElement[]}
 */
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/**
 * Safe element factory (never uses innerHTML, so user text cannot inject markup).
 * @param {string} tag
 * @param {Record<string, unknown>} [props]
 * @param {Array<Node | string | null | undefined> | Node | string} [children]
 * @returns {HTMLElement}
 */
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (value === false || value == null) return;
    if (key === 'class') node.className = String(value);
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key === 'dataset' && typeof value === 'object') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : String(value));
  });
  [].concat(children).forEach((child) => {
    if (child == null) return;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  });
  return node;
}

/**
 * @param {string} id
 * @param {string} text
 */
export function setText(id, text) {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
}

/** @returns {boolean} */
export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** @returns {boolean} */
export const isFinePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * Deterministic PRNG (mulberry32) so scroll animations look identical every visit.
 * @param {number} seed
 * @returns {() => number}
 */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {Blob} blob
 * @param {string} filename
 */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Split an element's text into word spans (keeps inline elements like <em> as one word group).
 * @param {HTMLElement} root
 * @returns {HTMLElement[]}
 */
export function splitWords(root) {
  const words = [];
  const nodes = Array.from(root.childNodes);
  const frag = document.createDocumentFragment();
  nodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(document.createTextNode(' ')); return; }
        const span = el('span', { class: 'word', text: part });
        words.push(span);
        frag.append(span);
      });
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const span = el('span', { class: 'word word--accent' }, [node.cloneNode(true)]);
      words.push(span);
      frag.append(span);
    }
  });
  root.replaceChildren(frag);
  return words;
}

/**
 * Split text into character spans (Hebrew has no joining, so this is safe).
 * @param {HTMLElement} root
 * @returns {HTMLElement[]}
 */
export function splitChars(root) {
  const text = (root.textContent ?? '').trim();
  const chars = [];
  const words = text.split(/\s+/).map((word) => {
    const spans = Array.from(word).map((ch) => el('span', { class: 'char', text: ch }));
    chars.push(...spans);
    return el('span', { class: 'char-word', 'aria-hidden': 'true' }, spans);
  });
  // Visual chars are aria-hidden; screen readers get the intact sentence from a visually-hidden copy.
  root.replaceChildren(el('span', { class: 'sr-only', text }), ...words.flatMap((w, i) => (i ? [' ', w] : [w])));
  return chars;
}

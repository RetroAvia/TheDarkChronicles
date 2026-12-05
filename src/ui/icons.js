// Pixel icons for the interface (see art/icons.js for the drawings).
//
// Emoji used to carry every icon in the UI: they look different on Android,
// iOS and Windows, cannot follow the game's palette and clash with pixel
// art. Every emoji the interface or the texts contain is turned into the
// matching pixel icon here — el() in ui/dom.js does it for all text it
// creates, so a string like "🎁 I tuoi codici" renders as [gift] I tuoi codici.

import { ICONS, EMOJI_ICON } from '../art/icons.js';

const MARKUP = new Map();

/** SVG markup of one icon: one path per colour, rows merged into runs. */
export function svgMarkup(name) {
  let m = MARKUP.get(name);
  if (m) return m;
  const icon = ICONS[name] || ICONS.question;
  let main = '', hi = '';
  icon.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.') { x++; continue; }
      let len = 1;
      while (row[x + len] === ch) len++;
      const run = `M${x} ${y}h${len}v1h-${len}z`;
      if (ch === '+') hi += run; else main += run;
      x += len;
    }
  });
  m = '<svg class="ra-icon-svg" viewBox="0 0 9 9" aria-hidden="true" focusable="false" shape-rendering="crispEdges">'
    + `<path fill="currentColor" d="${main}"/>`
    + (hi ? `<path fill="#fff" fill-opacity=".85" d="${hi}"/>` : '')
    + '</svg>';
  MARKUP.set(name, m);
  return m;
}

/** An inline icon element. */
export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.className = `ra-icon${cls ? ` ${cls}` : ''}`;
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = svgMarkup(name);
  return span;
}

// Every mapped emoji, longest first (so "⚔️" wins over a bare "⚔"), plus
// the invisible variation selector some emoji carry.
const KEYS = Object.keys(EMOJI_ICON).sort((a, b) => b.length - a.length);
const ESC = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EMOJI_RE = new RegExp(`(${KEYS.map(ESC).join('|')})\\uFE0F?`, 'gu');
// any other pictographic emoji left over (never shown as a raw emoji)
const OTHER_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]️?/gu;

export function hasEmoji(text) {
  EMOJI_RE.lastIndex = 0;
  OTHER_EMOJI_RE.lastIndex = 0;
  return EMOJI_RE.test(text) || OTHER_EMOJI_RE.test(text);
}

/** "💎 3/8" → [icon(crystal), " 3/8"]. Strings without emoji come back as
 * a one-element array, untouched. */
export function withIcons(text) {
  const str = String(text);
  if (!hasEmoji(str)) return [str];
  const out = [];
  let last = 0;
  EMOJI_RE.lastIndex = 0;
  for (const m of str.matchAll(EMOJI_RE)) {
    if (m.index > last) out.push(str.slice(last, m.index).replace(OTHER_EMOJI_RE, ''));
    out.push(icon(EMOJI_ICON[m[1]] || EMOJI_ICON[m[1].replace(/️/g, '')] || 'question'));
    last = m.index + m[0].length;
  }
  if (last < str.length) out.push(str.slice(last).replace(OTHER_EMOJI_RE, ''));
  return out.filter((p) => p !== '');
}

/** Text without any emoji — for aria-labels, titles and the screen-reader
 * announcer, where an icon means nothing and "rocket" would be read aloud. */
export function stripEmoji(text) {
  EMOJI_RE.lastIndex = 0;
  return String(text).replace(EMOJI_RE, '').replace(OTHER_EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();
}

/** Replaces a node's content with text + icons (instead of textContent). */
export function setText(node, text) {
  node.textContent = '';
  for (const part of withIcons(text)) node.appendChild(typeof part === 'string' ? document.createTextNode(part) : part);
}

// Pixel-font text on the art buffer. Each distinct (text, colours) string is
// baked once into a small canvas and reused, so a sign or a "+100" costs a
// single drawImage per frame. The cache is bounded: floating scores produce
// a handful of distinct strings, signs a few dozen.

import { Bitmap, rgba } from './Bitmap.js';
import { Sprite } from './SpriteSheet.js';
import { forEachInk, measureText, wrapText, FONT_METRICS } from '../art/font.js';

const CACHE = new Map();
const MAX = 160;

/**
 * @param {string} text   one line
 * @param {object} o      color (hex), outline (hex|null), shadow (hex|null)
 * @returns {Sprite} anchored at its top-left; w/h include the outline
 */
export function textSprite(text, { color = '#fff8ec', outline = null, shadow = null } = {}) {
  const key = `${text}\u0000${color}\u0000${outline}\u0000${shadow}`;
  let s = CACHE.get(key);
  if (s) {
    CACHE.delete(key);           // refresh LRU position
    CACHE.set(key, s);
    return s;
  }
  const pad = outline ? 1 : 0;
  const w = measureText(text) + pad * 2 + (shadow ? 1 : 0);
  const h = FONT_METRICS.accent + FONT_METRICS.cap + FONT_METRICS.descent + pad * 2 + (shadow ? 1 : 0);
  const b = new Bitmap(Math.max(1, w), h);
  const main = rgba(color);
  if (shadow) {
    const c = rgba(shadow);
    forEachInk(text, (x, y) => b.set(pad + x + 1, pad + y + 1, c));
  }
  if (outline) {
    const c = rgba(outline);
    forEachInk(text, (x, y) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) b.set(pad + x + dx, pad + y + dy, c);
    });
  }
  forEachInk(text, (x, y) => b.set(pad + x, pad + y, main));
  s = new Sprite(b);
  s.pad = pad;
  CACHE.set(key, s);
  if (CACHE.size > MAX) CACHE.delete(CACHE.keys().next().value);
  return s;
}

/**
 * Draws one line. (x, y): y is the top of the line box (accent zone); align
 * is 'left' | 'center' | 'right' relative to x.
 */
export function drawText(ctx, text, x, y, opts = {}) {
  if (!text) return 0;
  const s = textSprite(text, opts);
  const align = opts.align || 'left';
  const left = align === 'center' ? x - Math.floor(s.w / 2) : align === 'right' ? x - s.w : x;
  ctx.drawImage(s.canvas, Math.round(left - s.pad), Math.round(y - s.pad));
  return s.w;
}

export { measureText, wrapText, FONT_METRICS };

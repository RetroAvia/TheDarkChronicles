// Pictures for Instagram, drawn with the game's own art on a plain Bitmap:
// no canvas, no DOM, so the same code runs in the browser (RetroAvia's
// leaderboard page, #admin) and in Node (tools/make-social.mjs, the launch
// kit).
//
// Everything is composed at art resolution and scaled x3 at the end:
//   post  360 x 450  → 1080 x 1350 (4:5, the tallest feed format)
//   story 360 x 640  → 1080 x 1920 (9:16)
// Keep the important things in the middle: the profile grid crops posts to
// 3:4, and stories hide ~85 art px at the top and ~100 at the bottom under
// the app's own buttons.

import { Bitmap, rgba, mix, dither } from '../gfx/Bitmap.js';
import { WORLDS, BASE } from '../art/palette.js';
import { ICONS } from '../art/icons.js';
import { buildHero } from '../art/hero.js';
import { buildEnemies } from '../art/enemies.js';
import { buildSlab } from '../art/terrain.js';
import { buildCrystal, buildPortal, buildGlow, buildToken } from '../art/props.js';
import { buildBackdrop, buildSky, STRIP_W, FAR_H, MID_H } from '../art/backdrop.js';
import { buildBoss } from '../art/boss.js';
import { forEachInk, measureText, wrapText } from '../art/font.js';

export const POST = { w: 360, h: 450 };
export const STORY = { w: 360, h: 640 };
export const SCALE = 3;

export const INK = rgba('#07050f');
export const WHITE = rgba('#fff8ec');
export const DIM = rgba('#a9acd0');
export const GOLD = rgba('#ffd23f');
export const GREEN = rgba('#7dffb0');
export const PINK = rgba('#ff7cc0');
export const RED = rgba('#ff5c6c');

export function world(key) {
  return WORLDS[key] || WORLDS.alpha;
}

/** A dimension's landscape filling w x h: banded sky, stars, its landmark
 * (planet, sun, moon), far and near silhouettes. `ground` = 0..1, where the
 * horizon sits. */
export function scene(key, w, h, { horizon = 0.72, shift = 0 } = {}) {
  const wd = world(key);
  const b = buildSky(wd, w, h, horizon);
  const bd = buildBackdrop(wd);
  for (let x = 0; x < w; x += 256) for (let y = 0; y < h * horizon; y += 256) b.blit(bd.stars, x, y);
  if (bd.feature) b.blit(bd.feature, Math.round(w * bd.featureAt[0] - bd.feature.w / 2), Math.round(h * horizon * bd.featureAt[1] * 1.2 - bd.feature.h / 2));
  const hy = Math.round(h * horizon);
  for (let x = -((shift * 0.4) % STRIP_W) - 80; x < w; x += STRIP_W) b.blit(bd.far[0], Math.round(x), hy - FAR_H + 30);
  b.rect(0, hy + 30, w, h, wd.far[0]);
  for (let x = -((shift * 0.8) % STRIP_W) - 160; x < w; x += STRIP_W) b.blit(bd.mid[0], Math.round(x), hy - MID_H + 60);
  b.rect(0, hy + 60, w, h, wd.mid[0]);
  return b;
}

/** Darkens a band (dithered, like the game's own screens). */
export function shade(b, x, y, w, h, strength = 0.6, color = INK) {
  for (let yy = Math.max(0, y); yy < Math.min(b.h, y + h); yy++) {
    for (let xx = Math.max(0, x); xx < Math.min(b.w, x + w); xx++) {
      const c = b.get(xx, yy);
      b.set(xx, yy, mix(c || color, color, strength + (dither(xx, yy, 0.5) ? 0.04 : 0)));
    }
  }
}

/** Pixel-font text. align: 'left' | 'center' | 'right'. Returns the width. */
export function text(b, str, x, y, color = WHITE, { scale = 1, shadow = INK, align = 'left', outline = false } = {}) {
  const w = measureText(str) * scale;
  const x0 = align === 'center' ? Math.round(x - w / 2) : align === 'right' ? Math.round(x - w) : Math.round(x);
  const put = (dx, dy, c) => forEachInk(str, (gx, gy) => b.rect(x0 + gx * scale + dx, y + gy * scale + dy, scale, scale, c));
  if (outline) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) put(dx * Math.max(1, scale >> 1), dy * Math.max(1, scale >> 1), INK);
  if (shadow) put(Math.max(1, scale >> 1), Math.max(1, scale >> 1), shadow);
  put(0, 0, color);
  return w;
}

/** The biggest scale (up to max) at which str fits in maxW. */
export function fit(str, maxW, max = 4) {
  let s = max;
  while (s > 1 && measureText(str) * s > maxW) s--;
  return s;
}

/** Wrapped paragraph; returns the y below it. */
export function para(b, str, x, y, maxW, color = WHITE, { scale = 1, align = 'center', lh = 12 } = {}) {
  for (const line of wrapText(str, Math.floor(maxW / scale))) {
    text(b, line, x, y, color, { scale, align });
    y += lh * scale;
  }
  return y;
}

/** A 9x9 interface icon at a scale, with an ink outline. */
export function icon(b, name, x, y, color, scale = 2) {
  const ic = ICONS[name] || ICONS.question;
  const c = typeof color === 'number' ? color : rgba(color);
  const hi = rgba('#ffffff');
  ic.rows.forEach((row, yy) => {
    for (let xx = 0; xx < 9; xx++) {
      if (row[xx] === '.') continue;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if ((ic.rows[yy + dy]?.[xx + dx] ?? '.') === '.') b.rect(x + (xx + dx) * scale, y + (yy + dy) * scale, scale, scale, INK);
      }
    }
  });
  ic.rows.forEach((row, yy) => {
    for (let xx = 0; xx < 9; xx++) if (row[xx] !== '.') b.rect(x + xx * scale, y + yy * scale, scale, scale, row[xx] === '+' ? hi : c);
  });
}

export function glow(b, cx, cy, color, r, strength = 1) {
  const g = buildGlow(color, r, strength);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const c = g.get(x, y);
    if (!c) continue;
    const a = (c >>> 24) / 255;
    const bx = cx - r + x, by = cy - r + y;
    const under = b.get(bx, by);
    if (under) b.set(bx, by, mix(under, c | 0xff000000, a * 0.6));
  }
}

/** Sprite at an integer zoom, anchored at its feet (x centre, y bottom). */
export function sprite(b, bmp, x, y, zoom = 1, { flip = false } = {}) {
  const src = flip ? bmp.flipped() : bmp;
  const s = zoom > 1 ? src.scaled(zoom) : src;
  b.blit(s, Math.round(x - s.w / 2), Math.round(y - s.h));
}

export function hero(b, key, x, y, { zoom = 2, pose = 'idle', frame = 0, skin = null, flip = false } = {}) {
  const h = buildHero(world(key).accent, skin);
  const f = (h[pose] || h.idle)[frame % (h[pose] || h.idle).length];
  sprite(b, f, x, y, zoom, { flip });
}

export function slab(b, key, x, y, w, { zoom = 1, kind = 'solid', seed = 3 } = {}) {
  const s = buildSlab(world(key), w, 10, { kind, seed }).bmp;
  b.blit(zoom > 1 ? s.scaled(zoom) : s, Math.round(x - (s.w * zoom) / 2), y);
}

export function crystal(b, key, x, y, { zoom = 1, frame = 0 } = {}) {
  const c = buildCrystal(world(key));
  glow(b, x, y - 4 * zoom, world(key).hex.crystal, 8 * zoom, 0.9);
  sprite(b, c[frame % c.length], x, y, zoom);
}

export function portal(b, key, x, y, { zoom = 1 } = {}) {
  glow(b, x, y - 20 * zoom, world(key).hex.accent, 22 * zoom, 0.8);
  sprite(b, buildPortal(world(key)).open[0], x, y, zoom);
}

export function token(b, x, y, zoom = 2) {
  const t = buildToken();
  glow(b, x, y - 5 * zoom, '#ffd23f', 9 * zoom, 0.9);
  sprite(b, t[0], x, y, zoom);
}

export function enemy(b, key, type, x, y, { zoom = 1, flip = true, frame = 0 } = {}) {
  const e = buildEnemies(world(key).enemy)[type];
  const anim = e.walk || e.idle || e.fly || Object.values(e)[0];
  sprite(b, anim[frame % anim.length], x, y, zoom, { flip });
}

export function boss(b, kind, x, y, { zoom = 1, phase = 1, state = 'idle' } = {}) {
  const frames = buildBoss(kind, phase);
  const f = (frames[state] || frames.idle)[0];
  sprite(b, f, x, y, zoom);
}

/** A pixel button: coloured plate with an ink frame and a lit top edge. */
export function button(b, label, cx, y, color, { scale = 2, textColor = INK, padX = 10 } = {}) {
  const tw = measureText(label) * scale;
  const w = tw + padX * 2, h = 12 * scale + 6;
  const x = Math.round(cx - w / 2);
  const c = typeof color === 'number' ? color : rgba(color);
  b.rect(x - 1, y - 1, w + 2, h + 2, INK);
  b.rect(x, y, w, h, c);
  b.rect(x, y, w, 2, mix(c, WHITE, 0.45));
  b.rect(x, y + h - 3, w, 3, mix(c, INK, 0.35));
  text(b, label, cx, y + 4, typeof textColor === 'number' ? textColor : rgba(textColor), { scale, align: 'center', shadow: null });
  return h;
}

/** Thin frame in a colour, one art pixel in from the edge. */
export function frame(b, color) {
  const c = typeof color === 'number' ? color : rgba(color);
  b.rect(0, 0, b.w, 2, c); b.rect(0, b.h - 2, b.w, 2, c);
  b.rect(0, 0, 2, b.h, c); b.rect(b.w - 2, 0, 2, b.h, c);
}

export function finish(b) {
  return b.scaled(SCALE);
}

export { BASE, rgba, mix, Bitmap, measureText };

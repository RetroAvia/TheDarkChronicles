// Uploads baked Bitmaps to a canvas and draws them.
//
// A SpriteSheet packs a set of named animations (each an array of equal-size
// frames) into ONE canvas, one row per animation, plus a mirrored copy of
// every frame for facing left — mirroring once at bake time instead of with
// a negative scale on every draw keeps the per-frame cost to a plain
// drawImage, and keeps pixels on the grid.

import { Bitmap } from './Bitmap.js';

/** A canvas that works in the browser and in the Node test harness. */
export function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && document.createElement) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  return { width: w, height: h, getContext: () => null };
}

/** Copies a Bitmap into a new canvas (one putImageData). */
export function bitmapToCanvas(bmp) {
  const canvas = makeCanvas(bmp.w, bmp.h);
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return canvas;
  const bytes = new Uint8ClampedArray(bmp.px.buffer, bmp.px.byteOffset, bmp.w * bmp.h * 4);
  let img = null;
  if (typeof ImageData === 'function') {
    try { img = new ImageData(new Uint8ClampedArray(bytes), bmp.w, bmp.h); } catch { img = null; }
  }
  if (!img && ctx.createImageData) {
    img = ctx.createImageData(bmp.w, bmp.h);
    if (img && img.data && img.data.length === bytes.length) img.data.set(bytes);
  }
  if (img && ctx.putImageData) ctx.putImageData(img, 0, 0);
  return canvas;
}

export class SpriteSheet {
  /**
   * @param {Record<string, Bitmap[]>} anims  frames per animation, facing right
   * @param {{x:number,y:number}} anchor       pixel of each frame placed at the draw point
   * @param {{mirror?: boolean}} opts
   */
  constructor(anims, anchor = { x: 0, y: 0 }, { mirror = true, flash = false } = {}) {
    this.anchor = anchor;
    this.rows = new Map();
    const names = Object.keys(anims);
    let fw = 0, fh = 0, maxFrames = 0;
    for (const n of names) {
      for (const f of anims[n]) { fw = Math.max(fw, f.w); fh = Math.max(fh, f.h); }
      maxFrames = Math.max(maxFrames, anims[n].length);
    }
    this.fw = fw; this.fh = fh;
    const cols = maxFrames * (mirror ? 2 : 1);
    const sheet = new Bitmap(cols * fw, names.length * fh);
    names.forEach((n, row) => {
      const frames = anims[n];
      this.rows.set(n, { row, count: frames.length });
      frames.forEach((f, i) => {
        sheet.blit(f, i * fw, row * fh);
        if (mirror) sheet.blit(f.flipped(), (maxFrames + i) * fw + (fw - f.w), row * fh);
      });
    });
    this.maxFrames = maxFrames;
    this.mirror = mirror;
    this.bitmap = sheet;
    this.canvas = bitmapToCanvas(sheet);
    // Same layout, every pixel white: the one-frame "hit" flash.
    this.flashCanvas = flash ? bitmapToCanvas(sheet.silhouette(0xffffffff)) : null;
  }

  has(anim) {
    return this.rows.has(anim);
  }

  count(anim) {
    return this.rows.get(anim)?.count || 0;
  }

  /**
   * Draws frame `i` (wrapped) of `anim` with its anchor at (x, y), in art
   * pixels. `flip` = facing left. Coordinates are rounded here, once, so
   * every sprite sits on the pixel grid.
   */
  draw(ctx, anim, i, x, y, flip = false, white = false) {
    const r = this.rows.get(anim);
    if (!r) return;
    const idx = ((i % r.count) + r.count) % r.count;
    const col = flip && this.mirror ? this.maxFrames + idx : idx;
    const ax = flip ? this.fw - this.anchor.x : this.anchor.x;
    ctx.drawImage(
      white && this.flashCanvas ? this.flashCanvas : this.canvas,
      col * this.fw, r.row * this.fh, this.fw, this.fh,
      Math.round(x - ax), Math.round(y - this.anchor.y), this.fw, this.fh
    );
  }
}

/** A single baked image (tiles, panels, backgrounds) with an anchor. */
export class Sprite {
  constructor(bmp, anchor = { x: 0, y: 0 }) {
    this.w = bmp.w; this.h = bmp.h;
    this.anchor = anchor;
    this.bitmap = bmp;
    this.canvas = bitmapToCanvas(bmp);
  }

  draw(ctx, x, y) {
    ctx.drawImage(this.canvas, Math.round(x - this.anchor.x), Math.round(y - this.anchor.y));
  }
}

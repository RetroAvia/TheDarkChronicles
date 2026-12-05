// Pure-JS pixel buffer: every sprite, tile, glyph and background layer of the
// game is painted here first, pixel by pixel, and only then uploaded to a
// canvas (see gfx/atlas.js). Keeping this layer free of any DOM dependency is
// what lets the whole art set be generated and checked in Node (tests,
// tools/export-art.mjs) exactly as the browser will draw it.
//
// Colours are packed 32-bit values in ImageData byte order (R,G,B,A in
// memory, i.e. 0xAABBGGRR on the little-endian platforms every browser runs
// on). 0 is fully transparent.

const HEX_CACHE = new Map();

/** '#rgb', '#rrggbb' or '#rrggbbaa' → packed colour. */
export function rgba(hex, alpha = 255) {
  const key = alpha === 255 ? hex : `${hex}/${alpha}`;
  let v = HEX_CACHE.get(key);
  if (v !== undefined) return v;
  const fn = /^rgba?\(([^)]+)\)$/i.exec(hex.trim());
  if (fn) {
    // CSS rgb()/rgba() — accepted so a CSS colour can be passed anywhere
    const [r, g, b, a = 1] = fn[1].split(',').map((v) => parseFloat(v));
    v = pack(r, g, b, Math.round((alpha / 255) * a * 255));
    HEX_CACHE.set(key, v);
    return v;
  }
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) : alpha;
  v = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
  HEX_CACHE.set(key, v);
  return v;
}

export const CLEAR = 0;

export function unpack(c) {
  return [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, (c >>> 24) & 255];
}

export function pack(r, g, b, a = 255) {
  return (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
}

/** Linear mix of two packed colours (t = 0 → a, 1 → b). */
export function mix(a, b, t) {
  const A = unpack(a), B = unpack(b);
  return pack(
    Math.round(A[0] + (B[0] - A[0]) * t),
    Math.round(A[1] + (B[1] - A[1]) * t),
    Math.round(A[2] + (B[2] - A[2]) * t),
    Math.round(A[3] + (B[3] - A[3]) * t)
  );
}

export function withAlpha(c, a) {
  return ((c & 0x00ffffff) | ((a & 255) << 24)) >>> 0;
}

export function toCss(c) {
  const [r, g, b, a] = unpack(c);
  return a === 255 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;
}

/** 4x4 ordered-dither threshold (0..15): the classic Bayer matrix. Used for
 * every two-colour blend in the game (sky bands, glows, shading) so blends
 * read as deliberate pixel texture rather than muddy in-between colours. */
export const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5
];

/** True when the pixel at (x,y) should take the "next" colour of a dithered
 * blend whose coverage is t (0..1). */
export function dither(x, y, t) {
  return t * 16 > BAYER4[((y & 3) << 2) | (x & 3)] + 0.5;
}

export class Bitmap {
  constructor(w, h) {
    this.w = Math.max(1, w | 0);
    this.h = Math.max(1, h | 0);
    this.px = new Uint32Array(this.w * this.h);
  }

  clone() {
    const b = new Bitmap(this.w, this.h);
    b.px.set(this.px);
    return b;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x, y) {
    return this.inBounds(x, y) ? this.px[y * this.w + x] : 0;
  }

  set(x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }

  /** Paints only where the bitmap is already opaque (shading passes). */
  over(x, y, c) {
    if (this.get(x, y) !== 0) this.set(x, y, c);
  }

  isSet(x, y) {
    return this.get(x, y) !== 0;
  }

  fill(c) {
    this.px.fill(c);
    return this;
  }

  rect(x, y, w, h, c) {
    const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0);
    const x1 = Math.min(this.w, (x + w) | 0), y1 = Math.min(this.h, (y + h) | 0);
    for (let yy = y0; yy < y1; yy++) this.px.fill(c, yy * this.w + x0, yy * this.w + x1);
    return this;
  }

  hline(x0, x1, y, c) {
    if (x1 < x0) [x0, x1] = [x1, x0];
    return this.rect(x0, y, x1 - x0 + 1, 1, c);
  }

  vline(x, y0, y1, c) {
    if (y1 < y0) [y0, y1] = [y1, y0];
    return this.rect(x, y0, 1, y1 - y0 + 1, c);
  }

  /** Bresenham line — pixel-perfect, no anti-aliasing. */
  line(x0, y0, x1, y1, c) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return this;
  }

  /** Filled ellipse centred on (cx,cy) — centres may sit on half pixels
   * (e.g. 7.5) so even-sized discs stay symmetric. */
  ellipse(cx, cy, rx, ry, c) {
    const y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
    for (let y = y0; y <= y1; y++) {
      const dy = (y + 0.5 - cy) / ry;
      if (Math.abs(dy) > 1) continue;
      const half = rx * Math.sqrt(1 - dy * dy);
      const xa = Math.round(cx - half), xb = Math.round(cx + half) - 1;
      if (xb >= xa) this.hline(xa, xb, y, c);
    }
    return this;
  }

  /** 1px-thick ellipse outline (rings, halos, portal loops). */
  ring(cx, cy, rx, ry, c, thickness = 1) {
    const inner = new Bitmap(this.w, this.h);
    inner.ellipse(cx, cy, rx, ry, 1);
    const hole = new Bitmap(this.w, this.h);
    if (rx > thickness && ry > thickness) hole.ellipse(cx, cy, rx - thickness, ry - thickness, 1);
    for (let i = 0; i < this.px.length; i++) if (inner.px[i] && !hole.px[i]) this.px[i] = c;
    return this;
  }

  /** Filled convex/concave polygon, even-odd rule, sampled at pixel centres. */
  polygon(points, c) {
    let minY = Infinity, maxY = -Infinity;
    for (const [, y] of points) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      const sy = y + 0.5;
      const xs = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) {
          xs.push(ax + ((sy - ay) / (by - ay)) * (bx - ax));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const xa = Math.round(xs[i]), xb = Math.round(xs[i + 1]) - 1;
        if (xb >= xa) this.hline(xa, xb, y, c);
      }
    }
    return this;
  }

  /**
   * Stamps hand-drawn pixel art: `rows` is an array of equal-length strings,
   * `pal` maps each character to a packed colour. '.' and ' ' are
   * transparent. This is how every character part is authored — small
   * readable grids instead of shape maths, which is what keeps the sprites
   * looking drawn rather than generated.
   */
  grid(x, y, rows, pal, { flipX = false } = {}) {
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '.' || ch === ' ') continue;
        const c = pal[ch];
        if (c === undefined) throw new Error(`grid: no colour for '${ch}'`);
        const px = flipX ? x + row.length - 1 - i : x + i;
        this.set(px, y + r, c);
      }
    }
    return this;
  }

  /** Copies `src` onto this bitmap; transparent source pixels are skipped. */
  blit(src, x, y, { flipX = false, flipY = false, only = null } = {}) {
    for (let sy = 0; sy < src.h; sy++) {
      const ty = y + (flipY ? src.h - 1 - sy : sy);
      if (ty < 0 || ty >= this.h) continue;
      for (let sx = 0; sx < src.w; sx++) {
        const c = src.px[sy * src.w + sx];
        if (!c) continue;
        const tx = x + (flipX ? src.w - 1 - sx : sx);
        if (tx < 0 || tx >= this.w) continue;
        this.px[ty * this.w + tx] = only === null ? c : only;
      }
    }
    return this;
  }

  /** Mirrored copy (every sprite is baked facing right, then flipped once). */
  flipped() {
    const b = new Bitmap(this.w, this.h);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) b.px[y * this.w + (this.w - 1 - x)] = this.px[y * this.w + x];
    }
    return b;
  }

  /** Every opaque pixel replaced by one colour (hit flash, shadows). */
  silhouette(c) {
    const b = new Bitmap(this.w, this.h);
    for (let i = 0; i < this.px.length; i++) if (this.px[i]) b.px[i] = c;
    return b;
  }

  /** Recolours through a Map/obj of packed → packed (palette swaps). */
  remap(map) {
    const b = new Bitmap(this.w, this.h);
    const get = map instanceof Map ? (c) => map.get(c) : (c) => map[c];
    for (let i = 0; i < this.px.length; i++) {
      const c = this.px[i];
      if (!c) continue;
      const to = get(c);
      b.px[i] = to === undefined ? c : to;
    }
    return b;
  }

  /**
   * Adds a 1px outline around every opaque shape. `color` is either a packed
   * colour or a function (neighbourColour) → colour, which gives the
   * "selective outline" look: each outline pixel is a darker version of the
   * material it wraps instead of one flat black line.
   */
  outlined(color, { corners = false } = {}) {
    const out = this.clone();
    const pick = typeof color === 'function' ? color : () => color;
    const n4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const n8 = corners ? [...n4, [1, 1], [-1, 1], [1, -1], [-1, -1]] : n4;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.px[y * this.w + x]) continue;
        for (const [dx, dy] of n8) {
          const c = this.get(x + dx, y + dy);
          if (c) { out.px[y * this.w + x] = pick(c, dx, dy); break; }
        }
      }
    }
    return out;
  }

  /** Pads the canvas (outlines need a free pixel on every side). */
  padded(n = 1) {
    const b = new Bitmap(this.w + n * 2, this.h + n * 2);
    b.blit(this, n, n);
    return b;
  }

  /** Smallest box that contains every opaque pixel, or null. */
  bounds() {
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!this.px[y * this.w + x]) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  crop(x, y, w, h) {
    const b = new Bitmap(w, h);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) b.px[yy * w + xx] = this.get(x + xx, y + yy);
    }
    return b;
  }

  /** Nearest-neighbour integer upscale (review exports, big icons). */
  scaled(k) {
    const b = new Bitmap(this.w * k, this.h * k);
    for (let y = 0; y < b.h; y++) {
      for (let x = 0; x < b.w; x++) b.px[y * b.w + x] = this.px[((y / k) | 0) * this.w + ((x / k) | 0)];
    }
    return b;
  }

  countOpaque() {
    let n = 0;
    for (let i = 0; i < this.px.length; i++) if (this.px[i]) n++;
    return n;
  }
}

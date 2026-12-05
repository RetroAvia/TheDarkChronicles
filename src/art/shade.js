// Shading helpers for the larger procedural sprites (bosses): a shape is
// given as a mask and painted with a ramp, lit from the top-left — pixels
// whose top-left neighbours fall outside the shape get the light shades,
// pixels whose bottom-right neighbours do get the dark ones, with ordered
// dither between steps. Reads as a hand-shaded bevel at any size.

import { Bitmap, dither } from '../gfx/Bitmap.js';

/** mask: Bitmap whose opaque pixels define the shape. ramp: [dk, md, lt, hi?] */
export function paintShaded(target, mask, ramp, { ox = 0, oy = 0, depth = 3 } = {}) {
  const [dk, md, lt, hi] = ramp;
  const inside = (x, y) => mask.isSet(x, y);
  for (let y = 0; y < mask.h; y++) {
    for (let x = 0; x < mask.w; x++) {
      if (!inside(x, y)) continue;
      let lit = 0;
      for (let k = 1; k <= depth; k++) if (!inside(x - k, y - k) || !inside(x, y - k)) { lit = depth + 1 - k; break; }
      let shad = 0;
      for (let k = 1; k <= depth; k++) if (!inside(x + k, y + k) || !inside(x, y + k)) { shad = depth + 1 - k; break; }
      let c = md;
      if (lit >= depth) c = hi && lit === depth && !inside(x - 1, y - 1) && !inside(x, y - 1) ? hi : lt;
      else if (lit === depth - 1) c = dither(x, y, 0.5) ? lt : md;
      if (shad >= depth) c = dk;
      else if (shad === depth - 1 && c === md) c = dither(x, y, 0.5) ? dk : md;
      target.set(x + ox, y + oy, c);
    }
  }
  return target;
}

/** A mask bitmap from a painter callback (uses colour 1). */
export function mask(w, h, paint) {
  const m = new Bitmap(w, h);
  paint(m, 1);
  return m;
}

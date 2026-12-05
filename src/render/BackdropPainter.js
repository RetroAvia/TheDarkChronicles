// Draws a dimension's parallax backdrop on the art buffer (see
// art/backdrop.js for the layers). Everything heavy is baked once — per
// dimension for the strips, per screen size for the sky, grid floor and
// vignette — so a frame is a dozen drawImage calls plus the live particles.

import { bitmapToCanvas } from '../gfx/SpriteSheet.js';
import { toCss, mix } from '../gfx/Bitmap.js';
import {
  buildBackdrop, buildSky, buildGridFloor, buildBolts, buildVignette,
  STRIP_W, FAR_H, MID_H
} from '../art/backdrop.js';
import { getWorld } from '../art/palette.js';
import { rng } from '../art/terrain.js';
import { GFX } from '../core/quality.js';

const HORIZON = 0.74;
const PX = 2;

// Near-layer particles per theme: what drifts in front of the action.
const NEAR = {
  observatory: { kind: 'motes', n: 22 },
  islands: { kind: 'motes', n: 26 },
  volcanic: { kind: 'embers', n: 34 },
  grid: { kind: 'motes', n: 18 },
  waterfall: { kind: 'rain', n: 60 },
  neural: { kind: 'motes', n: 28 },
  ruins: { kind: 'ash', n: 30 },
  storm: { kind: 'rain', n: 70 },
  cathedral: { kind: 'embers', n: 26 }
};

const wrap = (v, span) => ((v % span) + span) % span;

function mixMist(world) {
  return mix(world.accent[1], world.far[0], 0.6);
}

export class BackdropPainter {
  constructor() {
    this._sets = new Map();
    this._sized = new Map();
    this._flash = 0;
    this._bolt = null;
  }

  _set(key) {
    let s = this._sets.get(key);
    if (s) return s;
    const world = getWorld(key);
    const bd = buildBackdrop(world);
    const rand = rng(key.length * 131 + 7);
    const near = NEAR[world.theme] || NEAR.observatory;
    s = {
      world,
      far: bd.far.map(bitmapToCanvas),
      mid: bd.mid.map(bitmapToCanvas),
      stars: bitmapToCanvas(bd.stars),
      feature: bd.feature ? bitmapToCanvas(bd.feature) : null,
      featureW: bd.feature?.w || 0,
      featureH: bd.feature?.h || 0,
      featureAt: bd.featureAt,
      aurora: bd.aurora ? bitmapToCanvas(bd.aurora) : null,
      clouds: bd.clouds ? bitmapToCanvas(bd.clouds) : null,
      bolts: bd.storm ? buildBolts(world).map(bitmapToCanvas) : null,
      nodes: bd.nodes,
      falls: bd.falls || null,
      fallTex: bd.fallTex ? bitmapToCanvas(bd.fallTex) : null,
      mist: toCss(mixMist(world)),
      gridFloor: !!bd.gridFloor,
      farBase: toCss(world.far[0]),
      midBase: toCss(world.mid[0]),
      nearKind: near.kind,
      nearColor: toCss(world.accent[1]),
      nearSoft: toCss(world.stars[0]),
      // near particles: fixed seeds, positions derived from time + camera
      specks: Array.from({ length: near.n }, () => ({
        x: rand() * 640, y: rand(), s: rand(), ph: rand() * 6.283
      }))
    };
    this._sets.set(key, s);
    return s;
  }

  _sizedFor(key, w, h) {
    const id = `${key}:${w}x${h}`;
    let z = this._sized.get(id);
    if (z) return z;
    const world = getWorld(key);
    z = {
      sky: bitmapToCanvas(buildSky(world, w, h, HORIZON)),
      vignette: bitmapToCanvas(buildVignette(w, h, world.sky[0], 0.5)),
      grid: this._set(key).gridFloor ? buildGridFloor(world, w, h).map(bitmapToCanvas) : null
    };
    // keep the cache small: sizes change only on resize/rotation
    if (this._sized.size > 12) this._sized.clear();
    this._sized.set(id, z);
    return z;
  }

  /** Draws everything behind the playfield. camX/camY in world units. */
  drawBack(ctx, key, W, H, camX, camY, time) {
    const s = this._set(key);
    const z = this._sizedFor(key, W, H);
    const ax = camX / PX, ay = camY / PX;

    ctx.drawImage(z.sky, 0, 0);

    // stars (and constellations), with a slow global shimmer
    ctx.globalAlpha = GFX.reduceMotion ? 0.85 : 0.78 + Math.sin(time * 0.8) * 0.12;
    const sx = wrap(ax * 0.04, 256), sy = wrap(ay * 0.02, 256);
    for (let x = -sx; x < W; x += 256) for (let y = -sy; y < H * HORIZON; y += 256) ctx.drawImage(s.stars, Math.round(x), Math.round(y));
    ctx.globalAlpha = 1;

    if (s.aurora) {
      ctx.globalAlpha = 0.75 + Math.sin(time * 0.4) * 0.2;
      const x0 = wrap(ax * 0.05 + time * 3, STRIP_W);
      for (let x = -x0; x < W; x += STRIP_W) ctx.drawImage(s.aurora, Math.round(x), Math.round(4 - ay * 0.02));
      ctx.globalAlpha = 1;
    }

    if (s.feature) {
      const fx = Math.round(W * s.featureAt[0] - s.featureW / 2 - ax * 0.02);
      const fy = Math.round(H * s.featureAt[1] - s.featureH / 2 - ay * 0.03);
      ctx.drawImage(s.feature, fx, fy);
    }

    if (s.clouds) {
      const x0 = wrap(ax * 0.06 + time * 4, STRIP_W);
      for (let x = -x0; x < W; x += STRIP_W) ctx.drawImage(s.clouds, Math.round(x), Math.round(-4 - ay * 0.02));
    }

    // storm: lightning behind the far layer, plus a sky flash
    if (s.bolts && !GFX.reduceMotion) {
      this._flash *= 0.86;
      if (this._flash < 0.02 && Math.random() < 0.006) {
        this._flash = 1;
        this._bolt = { i: Math.floor(Math.random() * s.bolts.length), x: Math.random() * (W - 40), t: 0.18 };
      }
      if (this._bolt && this._bolt.t > 0) {
        this._bolt.t -= 1 / 60;
        ctx.drawImage(s.bolts[this._bolt.i], Math.round(this._bolt.x), 6);
      }
      if (this._flash > 0.05 && !GFX.reduceFlashes) {
        ctx.fillStyle = `rgba(255,120,130,${(this._flash * 0.12).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    const hy = Math.round(H * HORIZON - ay * 0.1);

    // far
    const frame = s.far.length > 1 ? Math.floor(time * 8) % s.far.length : 0;
    const farTop = hy - FAR_H + 30;
    const fx0 = wrap(ax * 0.12, STRIP_W);
    if (s.falls) {
      // data waterfalls pouring from above, behind the cliffs
      const scroll = GFX.reduceMotion ? 0 : Math.floor(time * 70) % 64;
      const bottom = farTop + FAR_H - 30;
      for (const [fxs, fw] of s.falls) {
        for (let x = wrap(fxs - fx0, STRIP_W); x < W + fw; x += STRIP_W) {
          const px = Math.round(x);
          for (let y = scroll - 64; y < bottom; y += 64) ctx.drawImage(s.fallTex, 0, 0, fw, 64, px, y, fw, 64);
          ctx.fillStyle = s.mist;
          ctx.globalAlpha = 0.5;
          ctx.fillRect(px - 4, bottom - 14, fw + 8, 14);
          ctx.globalAlpha = 1;
        }
      }
    }
    for (let x = -fx0; x < W; x += STRIP_W) ctx.drawImage(s.far[frame], Math.round(x), farTop);
    if (z.grid) {
      const gf = GFX.reduceMotion ? 0 : Math.floor(time * 6) % z.grid.length;
      ctx.drawImage(z.grid[gf], 0, farTop + FAR_H - 30);
    } else {
      ctx.fillStyle = s.farBase;
      ctx.fillRect(0, farTop + FAR_H, W, H);
    }

    // neural web: a few nodes pulse with light
    if (s.nodes) {
      ctx.fillStyle = s.nearColor;
      for (let i = 0; i < s.nodes.length; i += 3) {
        const [nx, ny] = s.nodes[i];
        const on = Math.sin(time * 2 + i) > 0.55;
        if (!on) continue;
        const px = Math.round(wrap(nx - fx0, STRIP_W));
        for (let x = px; x < W; x += STRIP_W) ctx.fillRect(x - 1, farTop + ny - 1, 2, 2);
      }
    }

    // mid
    const midTop = Math.round(hy - MID_H + 60 - ay * 0.08);
    const mx0 = wrap(ax * 0.28, STRIP_W);
    for (let x = -mx0; x < W; x += STRIP_W) ctx.drawImage(s.mid[0], Math.round(x), midTop);
    ctx.fillStyle = s.midBase;
    ctx.fillRect(0, midTop + MID_H, W, H);
  }

  /** Drawn after the playfield: particles crossing in front, and the
   * vignette that pulls the eye back to the middle of the screen. */
  drawFront(ctx, key, W, H, camX, camY, time) {
    const s = this._set(key);
    const z = this._sizedFor(key, W, H);
    const ax = camX / PX, ay = camY / PX;
    const count = Math.round(s.specks.length * GFX.particles);
    for (let i = 0; i < count; i++) {
      const p = s.specks[i];
      const speed = 1.1 + p.s * 0.5;
      let x = wrap(p.x - ax * speed, 640);
      if (x > W + 4) continue;
      let y;
      if (s.nearKind === 'rain') {
        y = wrap(p.y * H + time * (180 + p.s * 90), H + 20) - 10;
        x = wrap(x - time * 30, 640);
        ctx.fillStyle = s.nearSoft;
        ctx.globalAlpha = 0.25 + p.s * 0.2;
        ctx.fillRect(Math.round(x), Math.round(y), 1, 3 + Math.round(p.s * 3));
        continue;
      }
      if (s.nearKind === 'embers' || s.nearKind === 'ash') {
        const rise = s.nearKind === 'embers' ? -1 : 1;
        y = wrap(p.y * H + rise * time * (12 + p.s * 10) - ay * 0.4, H + 20) - 10;
        x += Math.round(Math.sin(time * 0.8 + p.ph) * 5);
        ctx.fillStyle = s.nearKind === 'embers' ? s.nearColor : s.nearSoft;
        ctx.globalAlpha = s.nearKind === 'embers' ? 0.5 + 0.4 * Math.sin(time * 3 + p.ph) : 0.25;
      } else {
        y = wrap(p.y * H + Math.sin(time * 0.5 + p.ph) * 12 - ay * 0.9, H + 20) - 10;
        ctx.fillStyle = s.nearColor;
        ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(time * 1.3 + p.ph));
      }
      const size = p.s > 0.8 ? 2 : 1;
      ctx.fillRect(Math.round(x), Math.round(y), size, size);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(z.vignette, 0, 0);
  }
}

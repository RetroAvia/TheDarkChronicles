// Parallax backdrops, one set per dimension.
//
// Layers (back to front):
//   sky      dithered colour bands, zenith → horizon (baked per screen size)
//   feature  the dimension's set-piece in the sky: ringed planet, aurora,
//            red sun, synth sun, blood moon... (screen-anchored, barely moves)
//   far      hazy silhouettes, scroll at 0.12x the camera
//   mid      darker, more detailed silhouettes, 0.28x
//   near     particles in front of the action (rain, embers, motes), drawn
//            live by render/backdrop.js
//
// far/mid strips are STRIP_W wide and tile seamlessly: every shape is
// generated from periodic functions or from segment lists that add up to
// exactly STRIP_W. Backgrounds only use the dark half of each ramp — bright,
// saturated colour is kept for things the player must read.

import { Bitmap, mix, dither, withAlpha } from '../gfx/Bitmap.js';
import { rng } from './terrain.js';

export const STRIP_W = 512;
export const FAR_H = 150;
export const MID_H = 120;

// ---------------------------------------------------------------- helpers

/** Periodic 1D noise in [-1, 1] over STRIP_W (sum of integer harmonics). */
function periodic(rand, harmonics = [[2, 1], [5, 0.5], [11, 0.25], [23, 0.12]]) {
  const terms = harmonics.map(([k, a]) => [k, a, rand() * Math.PI * 2]);
  const norm = terms.reduce((s, [, a]) => s + a, 0);
  return (x) => terms.reduce((s, [k, a, ph]) => s + a * Math.sin((2 * Math.PI * k * x) / STRIP_W + ph), 0) / norm;
}

/** Fills everything below y = f(x) (per column) with `c`; returns the crest. */
function fillBelow(b, f, c) {
  const crest = new Int16Array(b.w);
  for (let x = 0; x < b.w; x++) {
    const y = Math.max(0, Math.round(f(x)));
    crest[x] = y;
    b.vline(x, y, b.h - 1, c);
  }
  return crest;
}

/** Thin rim light along a crest (the silhouette reads as a shape, not a hole). */
function rim(b, crest, c, every = 1) {
  for (let x = 0; x < b.w; x += every) {
    const y = crest[x];
    if (y < b.h) b.set(x, y, c);
  }
}

/** Segments whose widths add up to exactly STRIP_W (seamless towers). */
function segments(rand, min, max) {
  const out = [];
  let x = 0;
  while (x < STRIP_W) {
    let w = Math.round(min + rand() * (max - min));
    if (STRIP_W - (x + w) < min) w = STRIP_W - x;
    out.push([x, w]);
    x += w;
  }
  return out;
}

/** Wrap-safe set for shapes that may cross the strip's right edge. */
function setW(b, x, y, c) {
  b.set(((x % b.w) + b.w) % b.w, y, c);
}

function discW(b, cx, cy, r, c) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) setW(b, x, y, c);
    }
  }
}

// ------------------------------------------------------------- sky + stars

/** Baked sky for a given buffer size. horizon: fraction of the height. */
export function buildSky(world, w, h, horizon = 0.74) {
  const b = new Bitmap(w, h);
  const stops = world.sky;
  const hy = Math.max(1, Math.round(h * horizon));
  for (let y = 0; y < h; y++) {
    const t = Math.min(1, y / hy) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(t));
    const f = t - i;
    for (let x = 0; x < w; x++) b.set(x, y, dither(x, y, f) ? stops[i + 1] : stops[i]);
  }
  return b;
}

/** A 256x256 tile of stars (and constellation lines on Alpha). */
export function buildStars(world, density = 1, seed = 7) {
  const S = 256;
  const b = new Bitmap(S, S);
  const rand = rng(seed);
  const [c1, c2] = world.stars;
  const n = Math.round(90 * density);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rand() * S), y = Math.floor(rand() * S);
    const big = rand() < 0.08;
    const c = rand() < 0.2 ? c2 : c1;
    const dim = withAlpha(c, 70 + Math.floor(rand() * 120));
    b.set(x, y, big ? c : dim);
    if (big) {
      b.set(x - 1, y, withAlpha(c, 90)); b.set(x + 1, y, withAlpha(c, 90));
      b.set(x, y - 1, withAlpha(c, 90)); b.set(x, y + 1, withAlpha(c, 90));
      pts.push([x, y]);
    }
  }
  if (world.theme === 'observatory') {
    // "constellations of data": dotted links between bright stars
    const link = withAlpha(c2, 60);
    for (let i = 0; i + 1 < pts.length; i += 2) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      if (Math.hypot(x1 - x0, y1 - y0) > 70) continue;
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let s = 0; s <= steps; s += 2) {
        b.set(Math.round(x0 + ((x1 - x0) * s) / steps), Math.round(y0 + ((y1 - y0) * s) / steps), link);
      }
    }
  }
  return b;
}

// --------------------------------------------------------- sky features

function planet(world) {
  // Alpha: a ringed gas giant, the Observatory's landmark.
  const b = new Bitmap(96, 64);
  const [dk, md] = world.far;
  const body = mix(world.sky[4], world.accent[0], 0.35);
  const lit = mix(body, world.accent[1], 0.25);
  const cx = 48, cy = 32, r = 22;
  b.ellipse(cx, cy, r, r, body);
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      if (!b.isSet(x, y)) continue;
      const d = Math.hypot(x - (cx - 8), y - (cy - 8)) / (r * 1.4);
      if (d < 0.5 && dither(x, y, 1 - d * 1.6)) b.set(x, y, lit);
      if (Math.hypot(x - (cx + 9), y - (cy + 9)) > r * 1.05 && dither(x, y, 0.6)) b.set(x, y, dk);
      if ((y - cy + 40) % 7 === 0) b.set(x, y, mix(b.get(x, y), md, 0.4));
    }
  }
  // ring: an ellipse drawn in front of the lower half only
  const ring = withAlpha(mix(world.accent[1], world.sky[4], 0.5), 220);
  for (let a = 0; a < Math.PI * 2; a += 0.004) {
    const x = Math.round(cx + Math.cos(a) * 44), y = Math.round(cy + Math.sin(a) * 9 - Math.cos(a) * 3);
    const front = Math.sin(a) > -0.15;
    if (front || !b.isSet(x, y)) b.set(x, y, ring);
  }
  return b;
}

function aurora(world) {
  // Beta: slow curtains of light over the archipelago — faint vertical
  // streaks under a wavy hem, never brighter than the sky's horizon glow.
  const b = new Bitmap(STRIP_W, 80);
  const rand = rng(21);
  const f = periodic(rand, [[3, 1], [7, 0.4], [13, 0.2]]);
  const g = periodic(rand, [[2, 1], [9, 0.3]]);
  const hem = withAlpha(mix(world.accent[0], world.sky[4], 0.35), 150);
  const body = withAlpha(mix(world.accent[0], world.sky[2], 0.55), 110);
  for (let x = 0; x < STRIP_W; x++) {
    const top = 14 + f(x) * 12;
    const len = 26 + g(x) * 14;
    const streak = (x * 7 + Math.round(f(x) * 20)) % 5 < 2;
    for (let y = Math.round(top); y < top + len; y++) {
      const t = (y - top) / len;
      if (t < 0.12) { b.set(x, y, hem); continue; }
      if (streak && dither(x, y, (1 - t) * 0.8)) b.set(x, y, body);
    }
  }
  return b;
}

function bigSun(world, { r = 30, bands = false } = {}) {
  // Gamma (a dim red sun), Delta (a banded synth sun), Eta (a dusk sun).
  const s = r * 2 + 8;
  const b = new Bitmap(s, s);
  const c = s / 2;
  const inner = mix(world.accent[1], world.sky[4], 0.35);
  const outer = mix(world.accent[0], world.sky[3], 0.4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / r;
      if (d > 1) {
        if (d < 1.25 && dither(x, y, (1.25 - d) * 1.6)) b.set(x, y, withAlpha(outer, 110));
        continue;
      }
      if (bands) {
        // horizontal cuts that widen toward the bottom (the synth-sun look)
        const yy = (y - (c - r)) / (2 * r);
        const period = 7;
        const gap = Math.max(0, Math.floor((yy - 0.45) * 8));
        if (yy > 0.45 && (y % period) < gap) continue;
      }
      const t = (y - (c - r)) / (2 * r);
      b.set(x, y, dither(x, y, t) ? outer : inner);
    }
  }
  return b;
}

function bloodMoon(world) {
  const b = new Bitmap(76, 76);
  const c = 38, r = 24;
  const [dk, md, lt] = world.accent;
  for (let y = 0; y < 76; y++) {
    for (let x = 0; x < 76; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / r;
      if (d > 1) {
        if (d < 1.5 && dither(x, y, (1.5 - d) * 1.2)) b.set(x, y, withAlpha(md, 70));
        continue;
      }
      const shade = Math.hypot(x - (c - 7), y - (c - 7)) / (r * 1.5);
      b.set(x, y, shade < 0.35 ? lt : dither(x, y, shade) ? dk : md);
    }
  }
  // the slit of the eye in the moon — Xerath is watching
  b.ellipse(c, c, 2.5, 15, world.ground[0]);
  return b;
}

// --------------------------------------------------------------- far/mid

function mountains(world, rand, { amp = 50, base = 110, sharp = false, color, rimC }) {
  const b = new Bitmap(STRIP_W, FAR_H);
  const f = periodic(rand, sharp ? [[3, 1], [7, 0.7], [17, 0.45], [31, 0.25]] : undefined);
  const crest = fillBelow(b, (x) => base - (sharp ? Math.abs(f(x)) * 1.4 - 0.3 : f(x) * 0.5 + 0.5) * amp, color);
  if (rimC) rim(b, crest, rimC, 1);
  return { b, crest };
}

function farLayer(world, rand) {
  const [far0, far1] = world.far;
  const rimFar = withAlpha(mix(world.accent[0], far0, 0.4), 255);
  switch (world.theme) {
    case 'observatory': {
      const { b, crest } = mountains(world, rand, { amp: 46, base: 112, color: far0, rimC: rimFar });
      // observatory domes on a few summits
      for (let i = 0; i < 3; i++) {
        let x = Math.floor(rand() * STRIP_W);
        let best = x;
        for (let dx = -30; dx <= 30; dx++) {
          const xx = ((x + dx) % STRIP_W + STRIP_W) % STRIP_W;
          if (crest[xx] < crest[best]) best = xx;
        }
        x = best;
        const y = crest[x];
        for (let dy = -5; dy <= 0; dy++) for (let dx = -6; dx <= 6; dx++) {
          if (Math.hypot(dx, dy * 1.2) <= 6) setW(b, x + dx, y + dy, far1);
        }
        for (let dy = -5; dy <= -1; dy++) setW(b, x + 1, y + dy, world.accent[0]);
        setW(b, x - 2, y - 3, world.accent[1]);
      }
      return b;
    }
    case 'islands': {
      const b = new Bitmap(STRIP_W, FAR_H);
      for (const [x, w] of segments(rand, 50, 110)) {
        if (rand() < 0.3) continue;
        const iw = w * (0.5 + rand() * 0.4);
        const cx = x + w / 2;
        const top = 30 + rand() * 70;
        const depth = 10 + iw * 0.35;
        for (let dx = -iw / 2; dx <= iw / 2; dx++) {
          const t = Math.abs(dx) / (iw / 2);
          const dome = Math.round((1 - t * t) * 4);
          const keel = Math.round((1 - t) * depth * (0.7 + 0.3 * Math.sin(dx * 0.7)));
          for (let y = -dome; y <= keel; y++) setW(b, Math.round(cx + dx), Math.round(top + y), y <= -dome + 1 ? rimFar : far0);
        }
        // a thread of falling light from some islands
        if (rand() < 0.5) {
          const fx = Math.round(cx + (rand() - 0.5) * iw * 0.4);
          for (let y = Math.round(top + depth * 0.6); y < FAR_H; y++) if (y % 3) setW(b, fx, y, withAlpha(world.accent[0], 150));
        }
      }
      return b;
    }
    case 'volcanic': {
      const { b } = mountains(world, rand, { amp: 40, base: 120, sharp: true, color: far0 });
      // one great volcano
      const vx = Math.floor(rand() * STRIP_W);
      for (let y = 40; y < FAR_H; y++) {
        const half = 6 + (y - 40) * 0.9;
        for (let dx = -half; dx <= half; dx++) setW(b, Math.round(vx + dx), y, far0);
      }
      for (let dx = -6; dx <= 6; dx++) setW(b, vx + dx, 40, world.accent[1]);
      for (let dx = -4; dx <= 4; dx++) setW(b, vx + dx, 39, world.accent[0]);
      // lava rivers down the flank
      let lx = vx - 3;
      for (let y = 41; y < FAR_H; y++) {
        setW(b, lx, y, world.accent[0]);
        if (rand() < 0.35) lx += rand() < 0.6 ? -1 : 1;
      }
      lx = vx + 4;
      for (let y = 41; y < FAR_H - 20; y++) {
        setW(b, lx, y, world.accent[0]);
        if (rand() < 0.35) lx += rand() < 0.6 ? 1 : -1;
      }
      return b;
    }
    case 'grid': {
      // blocky megastructures with lit windows
      const b = new Bitmap(STRIP_W, FAR_H);
      for (const [x, w] of segments(rand, 14, 40)) {
        const h = 20 + rand() * 70;
        const top = FAR_H - 30 - h;
        b.rect(x, Math.round(top), w - 2, FAR_H, far0);
        b.hline(x, x + w - 3, Math.round(top), rimFar);
        for (let wy = Math.round(top) + 4; wy < FAR_H - 30; wy += 5) {
          for (let wx = x + 2; wx < x + w - 4; wx += 4) {
            if (rand() < 0.25) b.set(wx, wy, withAlpha(world.accent[0], 200));
          }
        }
      }
      return b;
    }
    case 'waterfall': {
      const { b } = mountains(world, rand, { amp: 70, base: 118, sharp: true, color: far0, rimC: rimFar });
      // positions of the data waterfalls (drawn live, behind this layer)
      b.falls = Array.from({ length: 5 }, (_, i) => [Math.floor(((i + 0.2 + rand() * 0.6) / 5) * STRIP_W), 4 + Math.floor(rand() * 6)]);
      return b;
    }
    case 'neural': {
      // a web of neurons spread across the sky
      const b = new Bitmap(STRIP_W, FAR_H);
      const nodes = [];
      for (let i = 0; i < 26; i++) nodes.push([Math.floor(rand() * STRIP_W), 10 + Math.floor(rand() * (FAR_H - 40))]);
      const link = withAlpha(far0, 255);
      for (let i = 0; i < nodes.length; i++) {
        const [x0, y0] = nodes[i];
        // link to the two nearest (wrap-aware)
        const near = nodes
          .map(([x, y], j) => {
            let dx = x - x0;
            if (dx > STRIP_W / 2) dx -= STRIP_W;
            if (dx < -STRIP_W / 2) dx += STRIP_W;
            return [Math.hypot(dx, y - y0), dx, y - y0, j];
          })
          .filter((n) => n[3] !== i)
          .sort((a, c) => a[0] - c[0])
          .slice(0, 2);
        for (const [, dx, dy] of near) {
          const steps = Math.max(Math.abs(dx), Math.abs(dy));
          for (let s = 0; s <= steps; s++) {
            const bend = Math.sin((s / steps) * Math.PI) * 4;
            setW(b, Math.round(x0 + (dx * s) / steps), Math.round(y0 + (dy * s) / steps + bend), link);
          }
        }
      }
      for (const [x, y] of nodes) discW(b, x, y, 2.2, far1);
      b.nodes = nodes;
      // organic floor
      const f = periodic(rand);
      fillBelow(b, (x) => FAR_H - 26 - f(x) * 8, far0);
      return b;
    }
    case 'ruins': {
      const { b } = mountains(world, rand, { amp: 22, base: 128, color: far0 });
      // the Threshold: a colossal gate — two piers and a round arch
      const ax = Math.floor(rand() * STRIP_W);
      const R = 34, thick = 9, spring = FAR_H - 22 - 70, foot = FAR_H - 22;
      for (let y = spring - R; y < foot; y++) {
        for (let dx = -R; dx <= R; dx++) {
          const d = Math.hypot(dx, Math.min(0, y - spring));
          const inArch = y < spring ? d <= R && d >= R - thick : Math.abs(dx) >= R - thick;
          if (inArch) setW(b, ax + dx, y, far0);
        }
      }
      // keystone and a glint of gold on the intrados
      for (let dx = -2; dx <= 2; dx++) setW(b, ax + dx, spring - R - 2, far0);
      for (let a = 0.2; a < Math.PI - 0.2; a += 0.05) {
        setW(b, Math.round(ax - Math.cos(a) * (R - thick)), Math.round(spring - Math.sin(a) * (R - thick)), withAlpha(world.accent[0], 200));
      }
      for (const [x, w] of segments(rand, 20, 46)) {
        if (Math.abs(x - ax) < 60 || rand() < 0.4) continue;
        const h = 18 + rand() * 40;
        b.rect(x + 4, Math.round(FAR_H - 22 - h), 5, Math.round(h), far0);
        b.rect(x + 2, Math.round(FAR_H - 22 - h), 9, 2, far0);
        void w;
      }
      return b;
    }
    case 'storm': {
      // corrupted spires, glitch-shifted
      const b = new Bitmap(STRIP_W, FAR_H);
      for (const [x, w] of segments(rand, 10, 26)) {
        const h = 30 + rand() * 90;
        const top = FAR_H - 16 - h;
        for (let y = Math.round(top); y < FAR_H; y++) {
          const t = (y - top) / h;
          const half = Math.max(1, (w / 2 - 1) * Math.min(1, t * 1.4));
          const glitch = rand() < 0.04 ? Math.round((rand() - 0.5) * 6) : 0;
          for (let dx = -half; dx <= half; dx++) setW(b, Math.round(x + w / 2 + dx + glitch), y, far0);
        }
        setW(b, Math.round(x + w / 2), Math.round(top), rimFar);
      }
      return b;
    }
    case 'cathedral':
    default: {
      // gothic skyline: spires, buttresses, a glowing rose window
      const b = new Bitmap(STRIP_W, FAR_H);
      for (const [x, w] of segments(rand, 30, 64)) {
        const h = 30 + rand() * 60;
        const top = FAR_H - 12 - h;
        b.rect(x + 3, Math.round(top + 10), w - 6, FAR_H, far0);
        // spire
        const cx = x + w / 2;
        for (let y = 0; y < 26; y++) {
          const half = (y / 26) * (w / 4);
          b.hline(Math.round(cx - half), Math.round(cx + half), Math.round(top - 16 + y), far0);
        }
        // lancet windows
        for (let wx = x + 7; wx < x + w - 8; wx += 6) {
          b.rect(wx, Math.round(top + 18), 2, 8, withAlpha(world.accent[0], 180));
        }
        if (rand() < 0.35) discW(b, cx, top + 30, 4, withAlpha(world.accent[0], 220));
      }
      return b;
    }
  }
}

function midLayer(world, rand) {
  const [mid0, mid1] = world.mid;
  const b = new Bitmap(STRIP_W, MID_H);
  const rimMid = mix(mid1, world.accent[0], 0.35);
  switch (world.theme) {
    case 'observatory': {
      // crystal spires
      for (const [x, w] of segments(rand, 8, 22)) {
        const h = 16 + rand() * 50;
        const cx = x + w / 2;
        for (let y = 0; y < h; y++) {
          const half = (y / h) * (w / 2);
          b.hline(Math.round(cx - half), Math.round(cx + half), Math.round(MID_H - h + y), y < 2 ? rimMid : mid0);
        }
        b.set(Math.round(cx - 1), Math.round(MID_H - h + 4), world.accent[0]);
      }
      return b;
    }
    case 'islands': {
      const f = periodic(rand, [[4, 1], [9, 0.5], [19, 0.25]]);
      const crest = fillBelow(b, (x) => MID_H - 34 - f(x) * 16, mid0);
      rim(b, crest, mix(world.ground[4], mid0, 0.55));
      // hanging vines
      for (let x = 0; x < STRIP_W; x += 5 + Math.floor(rand() * 7)) {
        const len = 3 + Math.floor(rand() * 8);
        for (let y = crest[x] + 1; y < crest[x] + len; y++) b.over(x, y, mid1);
      }
      return b;
    }
    case 'volcanic': {
      const f = periodic(rand, [[3, 1], [8, 0.6], [21, 0.3]]);
      const crest = fillBelow(b, (x) => MID_H - 24 - Math.abs(f(x)) * 50, mid0);
      rim(b, crest, mix(world.accent[0], mid0, 0.4));
      // lava glow at the foot
      for (let y = MID_H - 8; y < MID_H; y++) {
        for (let x = 0; x < STRIP_W; x++) if (dither(x, y, (y - (MID_H - 8)) / 10)) b.set(x, y, mix(world.accent[0], mid0, 0.5));
      }
      return b;
    }
    case 'grid': {
      // monoliths
      for (const [x, w] of segments(rand, 20, 60)) {
        if (rand() < 0.35) continue;
        const mw = Math.max(6, Math.round(w * 0.4));
        const h = 20 + rand() * 60;
        b.rect(x, Math.round(MID_H - h), mw, Math.round(h), mid0);
        b.vline(x, Math.round(MID_H - h), MID_H - 1, rimMid);
        b.hline(x, x + mw - 1, Math.round(MID_H - h), rimMid);
      }
      return b;
    }
    case 'waterfall': {
      const f = periodic(rand, [[5, 1], [12, 0.4]]);
      const crest = fillBelow(b, (x) => MID_H - 30 - Math.abs(f(x)) * 40, mid0);
      rim(b, crest, rimMid, 2);
      return b;
    }
    case 'neural': {
      // folds and tendrils rising
      for (const [x, w] of segments(rand, 12, 30)) {
        const h = 14 + rand() * 50;
        const cx = x + w / 2;
        for (let y = 0; y < h; y++) {
          const wob = Math.sin(y * 0.25 + x) * 2;
          const half = 2 + (y / h) * (w / 3);
          b.hline(Math.round(cx - half + wob), Math.round(cx + half + wob), Math.round(MID_H - h + y), mid0);
        }
        discW(b, cx, MID_H - h, 2.5, rimMid);
      }
      return b;
    }
    case 'ruins': {
      // broken pillars and fallen blocks
      const f = periodic(rand, [[3, 1], [7, 0.3]]);
      fillBelow(b, (x) => MID_H - 14 - f(x) * 5, mid0);
      for (const [x, w] of segments(rand, 24, 60)) {
        if (rand() < 0.3) continue;
        const h = 20 + rand() * 50;
        const top = Math.round(MID_H - 14 - h);
        b.rect(x + 3, top, 8, Math.round(h), mid0);
        b.rect(x + 1, top, 12, 3, mid0);
        b.vline(x + 3, top + 3, MID_H - 15, rimMid);
        // broken top
        b.set(x + 9, top, 0); b.set(x + 10, top, 0); b.set(x + 11, top + 1, 0);
        void w;
      }
      return b;
    }
    case 'storm': {
      const f = periodic(rand, [[4, 1], [11, 0.5], [27, 0.3]]);
      const crest = fillBelow(b, (x) => MID_H - 20 - Math.abs(f(x)) * 44, mid0);
      rim(b, crest, mix(world.accent[0], mid0, 0.5), 3);
      return b;
    }
    case 'cathedral':
    default: {
      // arcade of pointed arches
      fillBelow(b, () => MID_H - 16, mid0);
      for (let x = 0; x < STRIP_W; x += 32) {
        b.rect(x, 20, 6, MID_H, mid0);
        for (let dx = 0; dx < 26; dx++) {
          const t = Math.abs(dx - 13) / 13;
          const y = Math.round(20 + t * t * 18);
          b.vline(x + 6 + dx, 16, y, mid0);
        }
        b.vline(x + 1, 20, MID_H - 1, rimMid);
      }
      return b;
    }
  }
}

/** Epsilon: one tileable, vertically scrolling texture of falling data,
 * drawn behind the far cliffs in columns (see render/BackdropPainter). */
function fallTexture(world) {
  const W = 12, H = 64;
  const b = new Bitmap(W, H);
  const rand = rng(5);
  const [dk, md, lt] = world.accent;
  const base = world.far[0];
  const c0 = mix(dk, base, 0.55), c1 = mix(md, base, 0.68), c2 = mix(lt, base, 0.6);
  for (let x = 0; x < W; x++) {
    const period = 9 + Math.floor(rand() * 8);
    const off = Math.floor(rand() * period);
    for (let y = 0; y < H; y++) {
      const k = (y + off) % period;
      const c = k === 0 ? c2 : k < 3 ? c1 : c0;
      // keep the edges darker so each fall reads as a column of water
      b.set(x, y, x === 0 || x === W - 1 ? mix(c, base, 0.5) : c);
    }
  }
  // "data" glyph specks
  for (let i = 0; i < 10; i++) b.set(1 + Math.floor(rand() * (W - 2)), Math.floor(rand() * H), mix(lt, base, 0.35));
  return b;
}

/** Delta: the infinite grid floor, `frames` phases of lines rushing toward
 * the viewer. Baked per screen width; drawn from the horizon down. */
export function buildGridFloor(world, w, h, frames = 4) {
  const [dk, md] = world.accent;
  const line = mix(md, world.far[0], 0.55);
  const faint = mix(dk, world.far[0], 0.5);
  const vx = w / 2, vy = -18; // vanishing point above the horizon
  const out = [];
  for (let f = 0; f < frames; f++) {
    const b = new Bitmap(w, h);
    b.fill(world.far[1]);
    // horizontal lines: perspective spacing, shifted by the phase
    for (let k = 0; k < 40; k++) {
      const z = 1 + k - f / frames;
      if (z <= 0.2) continue;
      const y = Math.round(260 / z) - 10;
      if (y < 0 || y >= h) continue;
      b.hline(0, w - 1, y, z < 3 ? line : faint);
    }
    // converging verticals
    for (let i = -24; i <= 24; i++) {
      const bx = vx + i * 34;
      for (let y = 0; y < h; y++) {
        const t = (y - vy) / (h - vy);
        const x = Math.round(vx + (bx - vx) * t);
        if (x >= 0 && x < w) b.set(x, y, y < 12 ? faint : line);
      }
    }
    // the horizon glow line
    b.hline(0, w - 1, 0, mix(md, world.sky[4], 0.4));
    out.push(b);
  }
  return out;
}

/** Omega: a ceiling of storm clouds (hangs from the top of the screen). */
function stormClouds(world, rand) {
  const b = new Bitmap(STRIP_W, 70);
  const c1 = mix(world.far[0], world.sky[0], 0.3), c2 = mix(world.far[1], world.accent[0], 0.12);
  const f = periodic(rand, [[3, 1], [7, 0.6], [15, 0.35], [29, 0.2]]);
  for (let x = 0; x < STRIP_W; x++) {
    const bottom = Math.round(34 + f(x) * 20);
    for (let y = 0; y < bottom; y++) b.set(x, y, y > bottom - 3 ? c2 : dither(x, y, y / bottom) ? c2 : c1);
  }
  return b;
}

/** A few pre-drawn lightning bolts (zig-zag, with forks). */
export function buildBolts(world, count = 3) {
  const rand = rng(99);
  const hot = mix(world.accent[2], 0xffffffff, 0.5), glow = withAlpha(world.accent[1], 160);
  return Array.from({ length: count }, () => {
    const b = new Bitmap(40, 120);
    let x = 20;
    for (let y = 0; y < 120; y++) {
      b.set(x - 1, y, glow); b.set(x + 1, y, glow);
      b.set(x, y, hot);
      if (rand() < 0.35) x += rand() < 0.5 ? -1 : 1;
      if (rand() < 0.03 && y < 80) {
        let fx = x;
        for (let fy = y; fy < y + 20; fy++) { b.set(fx, fy, glow); if (rand() < 0.6) fx += rand() < 0.7 ? 1 : 0; }
      }
      x = Math.max(3, Math.min(36, x));
    }
    return b;
  });
}

/** Screen vignette: corners darkened in a few stepped alpha levels (baked
 * per size). Stepped, not dithered: a dither pattern over the playfield
 * reads as noise on top of the sprites. */
export function buildVignette(w, h, color, strength = 0.55) {
  const b = new Bitmap(w, h);
  const LEVELS = 10;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2);
      const d = Math.hypot(dx * 0.85, dy);
      const t = Math.min(1, Math.max(0, (d - 0.62) / 0.7)) ** 1.5 * strength;
      const q = Math.round(t * LEVELS) / LEVELS;
      if (q > 0) b.set(x, y, withAlpha(color, Math.round(q * 255)));
    }
  }
  return b;
}

/** Everything a dimension's backdrop needs, baked once per dimension. */
export function buildBackdrop(world, seed = 1) {
  const rand = rng(seed * 977 + world.theme.length * 31);
  const far = farLayer(world, rand);
  const mid = midLayer(world, rand);
  const out = {
    far: [far], mid: [mid],
    stars: buildStars(world, { observatory: 1.2, islands: 0.6, volcanic: 0.2, grid: 0.35, waterfall: 0.7, neural: 0.9, ruins: 0.3, storm: 0.25, cathedral: 0.15 }[world.theme] ?? 0.5),
    feature: null,
    featureAt: [0.72, 0.2],
    nodes: far.nodes || null
  };
  switch (world.theme) {
    case 'observatory': out.feature = planet(world); out.featureAt = [0.74, 0.22]; break;
    case 'islands': out.aurora = aurora(world); break;
    case 'volcanic': out.feature = bigSun(world, { r: 34 }); out.featureAt = [0.3, 0.52]; break;
    case 'grid': out.feature = bigSun(world, { r: 30, bands: true }); out.featureAt = [0.5, 0.44]; out.gridFloor = true; break;
    case 'waterfall': out.falls = far.falls; out.fallTex = fallTexture(world); break;
    case 'ruins': out.feature = bigSun(world, { r: 40 }); out.featureAt = [0.62, 0.62]; break;
    case 'storm': out.storm = true; out.clouds = stormClouds(world, rand); break;
    case 'cathedral': out.feature = bloodMoon(world); out.featureAt = [0.78, 0.22]; break;
    default: break;
  }
  return out;
}

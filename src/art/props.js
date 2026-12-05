// Level props and effects: crystals, checkpoints, the exit portal, hazards,
// spring pads, projectiles, the plasma-blade arc and the light "glows".
// All sizes are in art pixels (1 art px = 2 world units).

import { Bitmap, mix, withAlpha, dither, rgba } from '../gfx/Bitmap.js';
import { BASE, HERO } from './palette.js';

// ---------------------------------------------------------------- crystal
// Collectible hitbox: 20x20 world = 10x10 art. A faceted gem that turns
// (6 frames) — the turn is faked by narrowing the gem and sliding the
// facet highlight across it.
export function buildCrystal(world) {
  const [dk, md, lt, hi] = world.crystal;
  const widths = [9, 7, 4, 2, 4, 7];
  return widths.map((wd, i) => {
    const b = new Bitmap(14, 16);
    const cx = 7, top = 2, mid = 6, bot = 14;
    const half = wd / 2;
    // upper pyramid + lower point
    b.polygon([[cx, top], [cx + half, mid], [cx, bot], [cx - half, mid]], md);
    // shaded right half (light comes from the top-left)
    for (let y = top; y <= bot; y++) {
      for (let x = cx; x < cx + half + 1; x++) b.over(x, y, dk);
    }
    // crown facet
    b.polygon([[cx, top], [cx + half * 0.6, mid], [cx - half * 0.6, mid]], lt);
    // travelling highlight
    const hx = Math.round(cx - half + ((i + 1) / widths.length) * wd * 0.9);
    b.over(hx, mid - 1, hi);
    b.over(hx, mid, hi);
    b.over(cx - 1, top + 2, hi);
    return b.outlined(withAlpha(mix(dk, BASE.ink, 0.6), 255));
  });
}

// ------------------------------------------------------------- checkpoint
// Checkpoint box: 20x40 world. A beacon pole with a pennant: grey and
// limp until reached, then lit in the dimension's accent and waving.
export function buildCheckpoint(world) {
  const [adk, amd, alt] = world.accent;
  const metal = HERO.metal;
  const H = 32;
  const pole = (b) => {
    b.vline(4, 3, H - 4, metal[2]);
    b.vline(5, 3, H - 4, metal[1]);
    b.rect(2, H - 4, 6, 3, metal[1]);
    b.hline(2, 7, H - 4, metal[2]);
    b.rect(3, 1, 4, 2, metal[3]);
  };
  const FLAGS = [
    ['aab....', 'abbbc..', 'abbbbcc', 'abbbc..', 'aac....'],
    ['aabb...', 'abbbbc.', 'abbbbbc', 'abbbc..', 'aa.....'],
    ['aab....', 'abbbc..', 'abbbbc.', 'abbbbcc', 'aac....']
  ];
  const off = new Bitmap(16, H);
  pole(off);
  off.grid(6, 8, ['aa..', 'abb.', 'abbb', 'abb.', 'aa..'], { a: metal[1], b: metal[0] });
  const on = FLAGS.map((rows) => {
    const b = new Bitmap(16, H);
    pole(b);
    b.grid(6, 3, rows, { a: adk, b: amd, c: alt });
    b.rect(4, 1, 2, 2, alt);
    return b.outlined(BASE.ink);
  });
  return { off: [off.outlined(BASE.ink)], on };
}

// ------------------------------------------------------------ exit portal
// Goal box: 40x70 world = 20x35 art. A standing gate of two pillars with a
// swirling energy field between them; locked, the field is dark and still.
export function buildPortal(world) {
  const [dk, md, lt] = world.accent;
  const g = world.ground;
  const W = 28, H = 40;
  const frame = (b) => {
    // pillars and lintel
    b.rect(2, 6, 4, H - 7, g[2]);
    b.rect(W - 6, 6, 4, H - 7, g[2]);
    b.vline(2, 6, H - 2, g[3]);
    b.vline(W - 6, 6, H - 2, g[3]);
    b.rect(1, 3, W - 2, 4, g[3]);
    b.hline(1, W - 2, 3, g[4]);
    b.rect(0, H - 2, W, 2, g[1]);
    b.hline(0, W - 1, H - 2, g[3]);
  };
  const field = (b, t, active) => {
    const cx = W / 2, cy = 7 + (H - 9) / 2;
    const rx = (W - 12) / 2, ry = (H - 9) / 2;
    for (let y = 7; y < H - 2; y++) {
      for (let x = 6; x < W - 6; x++) {
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const r = Math.hypot(nx, ny);
        if (r > 1.05) continue;
        if (!active) { b.set(x, y, dither(x, y, 0.5) ? g[1] : g[0]); continue; }
        const ang = Math.atan2(ny, nx);
        const swirl = Math.sin(ang * 3 + r * 7 - t * Math.PI * 2);
        const v = (1 - r) * 0.8 + swirl * 0.25;
        b.set(x, y, v > 0.55 ? lt : v > 0.25 ? md : dither(x, y, v + 0.3) ? md : dk);
      }
    }
  };
  const locked = new Bitmap(W, H);
  frame(locked);
  field(locked, 0, false);
  // a padlock glyph on the lintel
  locked.grid(W / 2 - 2, 0, ['.##.', '#..#', '####', '#.##', '####'], { '#': g[4] });
  const open = [0, 1, 2, 3, 4, 5].map((i) => {
    const b = new Bitmap(W, H);
    field(b, i / 6, true);
    frame(b);
    b.set(4, 6 + ((i * 5) % (H - 10)), lt);
    b.set(W - 5, 6 + ((i * 5 + 13) % (H - 10)), lt);
    return b;
  });
  return { locked: [locked.outlined(g[0])], open: open.map((b) => b.outlined(g[0])) };
}

// ----------------------------------------------------------------- spikes
/** One tooth, 6x10 art (spikes are 20 world tall = 10 art). Lit from the
 * left, with a bright tip so the point reads even on dark ground. */
const TOOTH = [
  '..l...',
  '..ld..',
  '..md..',
  '.lmd..',
  '.lmdd.',
  '.mmdd.',
  'lmmddd',
  'lmmddd',
  'mmmddd',
  'oooooo'
];
export function buildSpikeTooth(world) {
  const [o, d, m, l] = world.enemy;
  const b = new Bitmap(6, 10);
  b.grid(0, 0, TOOTH, { o, d, m, l });
  return b;
}

// ------------------------------------------------------------ laser gate
/** Emitter caps for the laser gate (drawn at both ends of the beam). */
export function buildLaser() {
  const metal = HERO.metal;
  const cap = new Bitmap(4, 10);
  cap.rect(0, 0, 4, 10, metal[1]);
  cap.vline(0, 0, 9, metal[2]);
  cap.rect(1, 3, 2, 4, BASE.danger);
  cap.set(1, 3, BASE.dangerLight);
  return { cap: cap.outlined(BASE.ink) };
}

// ------------------------------------------------------------ spring pad
// Spring platform: 50x16 world = 25x8 art. Three frames: rest, squashed,
// stretched (the bounce reads as compress → release).
export function buildSpring(world, w = 25, h = 8) {
  const gold = [rgba('#6a4a00'), rgba('#c98f00'), BASE.gold, rgba('#fff0a0')];
  const g = world.ground;
  const mk = (padY, coilH) => {
    const b = new Bitmap(w + 2, h + 6);
    const baseY = h + 3;
    b.rect(1, baseY - 2, w, 3, g[2]);
    b.hline(1, w, baseY - 2, g[3]);
    // coil
    for (let y = baseY - 2 - coilH; y < baseY - 2; y++) {
      const zig = ((y + padY) >> 1) % 2 === 0;
      b.hline(4, w - 3, y, zig ? gold[1] : gold[0]);
    }
    // pad
    b.rect(1, padY, w, 3, gold[2]);
    b.hline(1, w, padY, gold[3]);
    b.hline(1, w, padY + 2, gold[1]);
    // chevron
    const cx = Math.floor(w / 2) + 1;
    b.set(cx - 1, padY + 1, gold[0]); b.set(cx, padY + 1, gold[0]); b.set(cx + 1, padY + 1, gold[0]);
    return b.outlined(BASE.ink);
  };
  return { rest: mk(4, 4), squash: mk(6, 2), stretch: mk(1, 7) };
}

// ------------------------------------------------------------ projectiles
/** Energy bolt, 2 flicker frames. size in art px (6 for 12-world shots). */
export function buildBolt(core, glow, size = 6) {
  const s = size + 4;
  return [0, 1].map((f) => {
    const b = new Bitmap(s, s);
    const c = s / 2;
    b.ellipse(c, c, size / 2 + 1, size / 2 + 1, withAlpha(glow, 90));
    b.ellipse(c, c, size / 2, size / 2, glow);
    b.ellipse(c, c, size / 2 - 1 - f * 0.5, size / 2 - 1 - f * 0.5, core);
    b.set(Math.floor(c) - 1, Math.floor(c) - 1, BASE.flash);
    return b;
  });
}

// ------------------------------------------------------------- blade arc
// MELEE_REACH is 42 world = 21 art. Three frames of a crescent sweeping
// from above to level; the outer edge never passes the hit range.
export function buildSlash(reach = 21) {
  const colors = [rgba('#ffffff'), rgba('#bfefff'), rgba('#5ecfff'), withAlpha(rgba('#2a7ad8'), 200)];
  const size = reach * 2 + 2;
  const frames = [
    { from: -1.25, to: -0.35, inner: 0.72 },
    { from: -0.95, to: 0.35, inner: 0.62 },
    { from: -0.2, to: 0.9, inner: 0.7 }
  ];
  return frames.map(({ from, to, inner }, fi) => {
    const b = new Bitmap(size, size);
    const c = size / 2;
    for (let y = 0; y < size; y++) {
      for (let x = Math.floor(c); x < size; x++) {
        const dx = x + 0.5 - c, dy = y + 0.5 - c;
        const r = Math.hypot(dx, dy) / reach;
        const a = Math.atan2(dy, dx);
        if (r > 1 || r < inner || a < from || a > to) continue;
        const band = (r - inner) / (1 - inner);                  // 0 inner → 1 outer
        const along = (a - from) / (to - from);                  // 0 tail → 1 head
        const k = band > 0.75 ? 0 : band > 0.45 ? 1 : band > 0.2 ? 2 : 3;
        if (along < 0.25 && !dither(x, y, along * 4)) continue;  // frayed tail
        b.set(x, y, colors[Math.min(3, k + (fi === 2 ? 1 : 0))]);
      }
    }
    return b;
  });
}

// ------------------------------------------------------------------ glows
// Pre-drawn light: a stepped, dithered disc used with additive blending
// ('lighter') instead of canvas shadowBlur — the look of a glow at the cost
// of one drawImage. Radius in art px.
const GLOW_CACHE = new Map();
export function buildGlow(color, radius, strength = 1) {
  const key = `${color}/${radius}/${strength}`;
  if (GLOW_CACHE.has(key)) return GLOW_CACHE.get(key);
  const s = radius * 2 + 1;
  const b = new Bitmap(s, s);
  const base = rgba(color);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const d = Math.hypot(x - radius, y - radius) / radius;
      if (d >= 1) continue;
      const v = (1 - d) * (1 - d) * strength;
      // quantise to 4 steps, dithering between them
      const q = v * 4;
      const lo = Math.floor(q);
      const step = (dither(x, y, q - lo) ? lo + 1 : lo) / 4;
      if (step <= 0) continue;
      b.set(x, y, withAlpha(base, Math.min(255, Math.round(step * 150))));
    }
  }
  GLOW_CACHE.set(key, b);
  return b;
}

// ------------------------------------------------------------------ token
// RetroAvia token: 22x22 world = 11x11 art. A gold coin with the brand's
// "R", turning (6 frames, faked by narrowing like the crystal).
const TOKEN_R = ['###.', '#..#', '###.', '#.#.', '#..#'];
export function buildToken() {
  const gold = ['#6a4508', '#b07a10', '#f0b92c', '#ffe27a', '#fffbe0'].map((h) => rgba(h));
  const widths = [11, 9, 5, 2, 5, 9];
  return widths.map((wd, i) => {
    const b = new Bitmap(15, 15);
    const cx = 7, cy = 7, rx = wd / 2, ry = 5.5;
    for (let y = 0; y < 15; y++) {
      for (let x = 0; x < 15; x++) {
        const d = ((x - cx) / Math.max(0.6, rx)) ** 2 + ((y - cy) / ry) ** 2;
        if (d > 1) continue;
        const rim = d > 0.62;
        const lit = x - cx + (y - cy) < -1;
        b.set(x, y, rim ? (lit ? gold[3] : gold[1]) : (lit ? gold[2] : mix(gold[2], gold[1], 0.4)));
      }
    }
    if (wd >= 9) {
      TOKEN_R.forEach((row, y) => {
        for (let x = 0; x < 4; x++) if (row[x] === '#') b.set(cx - 2 + x, cy - 2 + y, gold[0]);
      });
    } else if (wd >= 5) {
      b.vline(cx, cy - 2, cy + 2, gold[0]);
    }
    b.over(Math.round(cx - rx * 0.4 + i * 0.3), cy - 3, gold[4]);
    return b.outlined(rgba('#3a2204'));
  });
}

// ------------------------------------------------------------ teleport gate
// Zeta's synapse gate: an oval ring of neurons around a rippling core.
// w/h in art px (the gate's rectangle), 4 frames of ripple.
export function buildGate(world, w = 20, h = 40) {
  const [adk, amd, alt] = world.accent;
  const frames = [];
  for (let f = 0; f < 4; f++) {
    const b = new Bitmap(w + 4, h + 4);
    const cx = (w + 4) / 2 - 0.5, cy = (h + 4) / 2 - 0.5;
    const rx = w / 2 + 1, ry = h / 2 + 1;
    for (let y = 0; y < h + 4; y++) {
      for (let x = 0; x < w + 4; x++) {
        const d = Math.hypot((x - cx) / rx, (y - cy) / ry);
        if (d > 1) continue;
        if (d > 0.82) { b.set(x, y, d > 0.92 ? adk : amd); continue; }
        // inner ripples, moving outward with the frame
        const ring = Math.floor(d * 6 - f * 0.5) % 2 === 0;
        if (ring && dither(x, y, 0.45)) b.set(x, y, withAlpha(alt, 150));
      }
    }
    // neuron nodes on the ring
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + f * 0.26;
      const x = Math.round(cx + Math.cos(a) * rx * 0.92), y = Math.round(cy + Math.sin(a) * ry * 0.92);
      b.set(x, y, BASE.white);
      b.set(x + 1, y, alt);
    }
    frames.push(b);
  }
  return frames;
}

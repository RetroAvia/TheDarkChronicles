// Platforms ("slabs"), one look per dimension.
//
// Platforms are solid on every side — the player bumps their head on the
// underside — so a slab is painted exactly inside its collision box: no
// hanging rock under it that would lie about where the head stops. Depth
// comes from shading, surface detail and a 1px outline instead.
//
// Every slab is generated for its real size from a seed (its position), so
// no two platforms repeat the same pattern, and baked once per level.
//
// Kinds: 'solid' · 'moving' (lit rim + hover thrusters) · 'crumble' (cracked
// from the start: the player can see it will not hold) · spring pads are
// separate sprites (art/props.js).

import { Bitmap, mix, dither, rgba } from '../gfx/Bitmap.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ theme bodies
// Each painter fills a w x h bitmap (no outline) with the slab's face.
// g = ground ramp [out, dk, md, lt, top], a = accent [dk, md, lt].

function observatory(b, g, a, rand) {
  const [, dk, md, lt, top] = g;
  const { w, h } = b;
  b.rect(0, 0, w, h, md);
  // two courses of stone blocks with staggered joints
  const mid = Math.floor(h / 2);
  b.hline(0, w - 1, mid, dk);
  const step = 11 + Math.floor(rand() * 3);
  for (let course = 0; course < 2; course++) {
    const y0 = course === 0 ? 2 : mid + 1;
    const y1 = course === 0 ? mid - 1 : h - 2;
    const off = course === 0 ? 3 : 3 + Math.floor(step / 2);
    for (let x = off; x < w - 2; x += step) b.vline(x, y0, y1, dk);
    // block bevel: light top row on every block, dark bottom row
    for (let x = 0; x < w; x++) {
      if (b.get(x, y0) === dk) continue;
      b.set(x, y0, mix(md, lt, 0.5));
    }
  }
  b.hline(0, w - 1, 0, top);
  b.hline(0, w - 1, 1, lt);
  b.hline(0, w - 1, h - 1, dk);
  // glowing circuit along the lower course, with nodes
  const cy = h - 3;
  for (let x = 2; x < w - 2; x++) {
    if (b.get(x, cy) !== dk) b.set(x, cy, a[0]);
  }
  for (let x = 4 + Math.floor(rand() * 6); x < w - 3; x += 9 + Math.floor(rand() * 8)) {
    b.set(x, cy, a[2]);
    b.set(x, cy - 1, a[1]);
  }
  // tiny lights set into the rim
  for (let x = 3 + Math.floor(rand() * 5); x < w - 2; x += 8 + Math.floor(rand() * 6)) b.set(x, 0, a[2]);
}

function islands(b, g, a, rand) {
  const [, dk, md, lt, top] = g;
  const { w, h } = b;
  // earth with dithered darkening toward the bottom
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) b.set(x, y, dither(x, y, y / h) ? dk : md);
  }
  // pebbles
  for (let i = 0; i < w / 7; i++) {
    const x = Math.floor(rand() * (w - 2)) + 1;
    const y = 4 + Math.floor(rand() * (h - 6));
    b.set(x, y, lt);
    b.set(x + 1, y, mix(lt, md, 0.5));
    b.set(x, y + 1, dk);
  }
  // grass: two solid rows plus blades hanging into the earth
  const grass = top, grassLight = mix(top, a[2], 0.45), grassDark = mix(top, dk, 0.45);
  b.hline(0, w - 1, 0, grassLight);
  b.hline(0, w - 1, 1, grass);
  for (let x = 0; x < w; x++) {
    const len = Math.floor(rand() * 3);
    for (let y = 2; y < 2 + len; y++) b.set(x, y, grassDark);
  }
  // glowing seeds in the grass
  for (let x = 2 + Math.floor(rand() * 6); x < w - 2; x += 10 + Math.floor(rand() * 9)) b.set(x, 1, a[2]);
}

function volcanic(b, g, a, rand) {
  const [, dk, md, lt, top] = g;
  const { w, h } = b;
  b.rect(0, 0, w, h, md);
  // basalt columns
  let x = 0;
  while (x < w) {
    const cw = 4 + Math.floor(rand() * 4);
    b.vline(x, 2, h - 1, dk);
    b.vline(x + 1, 2, h - 1, mix(md, lt, 0.4));
    x += cw;
  }
  // glowing lava cracks
  const cracks = Math.max(1, Math.floor(w / 26));
  for (let i = 0; i < cracks; i++) {
    let cx = 3 + Math.floor(rand() * (w - 6));
    for (let y = 2; y < h - 1; y++) {
      b.set(cx, y, y < h - 3 ? a[1] : a[0]);
      if (rand() < 0.4) cx += rand() < 0.5 ? -1 : 1;
      cx = Math.max(1, Math.min(w - 2, cx));
    }
  }
  b.hline(0, w - 1, 0, top);
  b.hline(0, w - 1, 1, mix(top, dk, 0.35));
  b.hline(0, w - 1, h - 1, dk);
  // embers in the crust
  for (let xx = 2 + Math.floor(rand() * 5); xx < w - 2; xx += 7 + Math.floor(rand() * 7)) b.set(xx, 0, a[2]);
}

function grid(b, g, a, rand) {
  const [out, dk, md, lt] = g;
  const { w, h } = b;
  b.rect(0, 0, w, h, md);
  // hazard stripe on the rim
  for (let x = 0; x < w; x++) {
    b.set(x, 0, (x >> 1) % 2 === 0 ? a[1] : out);
    b.set(x, 1, (x >> 1) % 2 === 0 ? a[0] : dk);
  }
  b.hline(0, w - 1, 2, lt);
  // panels with seams and rivets
  for (let x = 12 + Math.floor(rand() * 4); x < w - 3; x += 16) {
    b.vline(x, 3, h - 2, dk);
    b.vline(x + 1, 3, h - 2, mix(md, lt, 0.5));
    b.set(x - 2, 4, lt); b.set(x - 2, 5, dk);
    b.set(x + 3, 4, lt); b.set(x + 3, 5, dk);
  }
  // grid glow line near the bottom
  b.hline(1, w - 2, h - 3, a[0]);
  for (let x = 3; x < w - 3; x += 6) b.set(x, h - 3, a[1]);
  b.hline(0, w - 1, h - 1, dk);
}

function waterfall(b, g, a, rand) {
  const [, dk, md, lt, top] = g;
  const { w, h } = b;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) b.set(x, y, dither(x, y, y / (h * 1.3)) ? dk : md);
  }
  // water film on top
  b.hline(0, w - 1, 0, a[2]);
  b.hline(0, w - 1, 1, a[1]);
  b.hline(0, w - 1, 2, top);
  // glassy diagonal glints
  for (let i = 0; i < w / 12; i++) {
    const x = Math.floor(rand() * (w - 4));
    const y = 3 + Math.floor(rand() * (h - 6));
    b.set(x, y + 1, lt); b.set(x + 1, y, lt);
  }
  // streams running down the face
  for (let x = 4 + Math.floor(rand() * 8); x < w - 2; x += 11 + Math.floor(rand() * 10)) {
    const len = 3 + Math.floor(rand() * (h - 4));
    for (let y = 3; y < Math.min(h - 1, 3 + len); y++) b.set(x, y, y % 3 === 0 ? a[1] : a[0]);
  }
  b.hline(0, w - 1, h - 1, dk);
}

function neural(b, g, a, rand) {
  const [, dk, md, lt, top] = g;
  const { w, h } = b;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) b.set(x, y, dither(x + 1, y, 0.35 + y / (h * 2.2)) ? dk : md);
  }
  // veins
  let y = 3 + Math.floor(rand() * 3);
  for (let x = 0; x < w; x++) {
    b.set(x, y, a[0]);
    if (rand() < 0.3) y = Math.max(3, Math.min(h - 3, y + (rand() < 0.5 ? -1 : 1)));
  }
  // synapse nodes
  for (let x = 3 + Math.floor(rand() * 6); x < w - 3; x += 9 + Math.floor(rand() * 9)) {
    const ny = 3 + Math.floor(rand() * (h - 6));
    b.set(x, ny, a[2]); b.set(x + 1, ny, a[1]); b.set(x, ny + 1, a[1]);
  }
  // organic, bumpy top
  b.hline(0, w - 1, 0, top);
  b.hline(0, w - 1, 1, lt);
  for (let x = 0; x < w; x += 2 + Math.floor(rand() * 3)) b.set(x, 1, top);
  b.hline(0, w - 1, h - 1, dk);
}

function ruins(b, g, a, rand) {
  const [, dk, md, lt, top] = g;
  const { w, h } = b;
  b.rect(0, 0, w, h, md);
  // gold trim + cornice
  b.hline(0, w - 1, 0, top);
  b.hline(0, w - 1, 1, a[1]);
  b.hline(0, w - 1, 2, dk);
  // brick courses
  const rows = [[3, 5], [6, h - 2]];
  rows.forEach(([y0, y1], i) => {
    const len = 8 + Math.floor(rand() * 3);
    for (let x = (i ? len >> 1 : 1); x < w - 1; x += len) b.vline(x, y0, y1, dk);
    b.hline(0, w - 1, y0, mix(md, lt, 0.5));
  });
  // carved glyphs on a few bricks
  for (let x = 5 + Math.floor(rand() * 8); x < w - 4; x += 18 + Math.floor(rand() * 10)) {
    b.set(x, 7, dk); b.set(x + 1, 7, dk); b.set(x, 8, dk);
    b.set(x + 2, 8, a[0]);
  }
  b.hline(0, w - 1, h - 1, dk);
}

function storm(b, g, a, rand) {
  const [out, dk, md, lt, top] = g;
  const { w, h } = b;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = rand();
      b.set(x, y, n < 0.12 ? dk : n > 0.93 ? lt : md);
    }
  }
  // glitch veins: horizontal red scan segments
  for (let i = 0; i < w / 16; i++) {
    const y = 3 + Math.floor(rand() * (h - 5));
    const x = Math.floor(rand() * (w - 8));
    const len = 3 + Math.floor(rand() * 8);
    b.hline(x, x + len, y, a[0]);
    b.set(x + Math.floor(len / 2), y, a[1]);
  }
  b.hline(0, w - 1, 0, top);
  b.hline(0, w - 1, 1, mix(top, md, 0.5));
  // corruption ooze on the bottom edge
  b.hline(0, w - 1, h - 1, out);
  for (let x = 1; x < w - 1; x += 3 + Math.floor(rand() * 5)) b.set(x, h - 2, out);
}

function cathedral(b, g, a, rand) {
  const [, dk, md, lt, top] = g;
  const { w, h } = b;
  b.rect(0, 0, w, h, md);
  b.hline(0, w - 1, 0, top);
  b.hline(0, w - 1, 1, lt);
  b.hline(0, w - 1, 2, dk);
  // a frieze of small pointed arches
  for (let x = 1; x < w - 5; x += 6) {
    b.vline(x, 4, h - 2, dk);
    b.vline(x + 4, 4, h - 2, dk);
    b.hline(x + 1, x + 3, 4, dk);
    b.set(x + 2, 3, dk);
    b.set(x + 2, 6, a[0]);
  }
  b.hline(0, w - 1, h - 1, dk);
  void rand;
}

const THEMES = { observatory, islands, volcanic, grid, waterfall, neural, ruins, cathedral, storm };

// ------------------------------------------------------------------ slabs

/** A ground ramp pushed toward its outline colour: the deeper rock of a mass. */
function deeper(g, k) {
  return g.map((c, i) => (i === 0 ? c : mix(c, g[0], k)));
}

/** Paints a face `h` px tall: a normal slab when thin, otherwise a mass — a
 * lit cap on top and courses of darker, deeper rock below it (the same
 * theme texture, stepping toward the outline colour), so a 300 px cliff
 * reads as solid ground and not as a stack of floating platforms. */
function paintFace(world, w, h, rand) {
  const theme = THEMES[world.theme] || observatory;
  const g = world.ground, a = world.accent;
  const face = new Bitmap(w, h);
  const CAP = 10;
  if (h <= CAP + 4) {
    theme(face, g, a, rand);
    return face;
  }
  const cap = new Bitmap(w, CAP);
  theme(cap, g, a, rand);
  face.blit(cap, 0, 0);
  let y = CAP;
  let course = 0;
  while (y < h) {
    const ch = Math.min(12, h - y);
    const layer = new Bitmap(w, ch);
    // deeper rock gets darker quickly, and its lights go almost dark: the
    // eye should read the lit cap as "the ground", the rest as mass
    const depth = Math.min(0.8, 0.46 + course * 0.07);
    const dim = deeper(g, depth);
    const glow = course < 2 ? 0.7 : 0.9;
    theme(layer, dim, a.map((c) => mix(c, dim[1], glow)), rand);
    for (let x = 0; x < w; x++) {
      layer.set(x, 0, dim[1]);
      if (ch > 1) layer.set(x, 1, mix(dim[1], dim[2], 0.35));
    }
    face.blit(layer, 0, y);
    y += ch;
    course++;
  }
  // a few embedded lights and stones, so a big mass is not a flat pattern
  const specks = Math.floor((w * (h - CAP)) / 420);
  for (let i = 0; i < specks; i++) {
    const x = 1 + Math.floor(rand() * (w - 2));
    const yy = CAP + 2 + Math.floor(rand() * Math.max(1, h - CAP - 3));
    const depthK = Math.min(0.85, 0.4 + ((yy - CAP) / Math.max(1, h)) * 0.6);
    if (rand() < 0.25) face.set(x, yy, mix(a[1], g[1], depthK));
    else { face.set(x, yy, mix(g[3], g[0], depthK)); face.set(x + 1, yy, mix(g[2], g[0], depthK)); }
  }
  // light from the top-left: a lit left edge, a shaded right edge
  for (let yy = CAP; yy < h; yy++) {
    face.set(0, yy, mix(face.get(0, yy) || g[2], g[3], 0.35));
    face.set(w - 1, yy, mix(face.get(w - 1, yy) || g[1], g[0], 0.4));
  }
  return face;
}

/**
 * @param {object} world   WORLDS[key] (art/palette.js)
 * @param {number} w,h     size in art pixels (collision box)
 * @param {object} o       kind: 'solid'|'moving'|'crumble'|'breakable'|'oneway'|
 *                         'toggleA'|'toggleB'|'conveyor'|'crusher', seed
 * @returns {{bmp: Bitmap, ax: number, ay: number}} ax/ay: where the
 *          collision box's top-left corner sits inside bmp
 */
export function buildSlab(world, w, h, { kind = 'solid', seed = 1 } = {}) {
  w = Math.max(3, Math.round(w));
  h = Math.max(3, Math.round(h));
  const rand = rng(seed);
  const g = world.ground, a = world.accent;

  if (kind === 'oneway') return buildLedge(world, w, h, rand);
  if (kind === 'toggleA' || kind === 'toggleB') return buildToggle(world, w, h, kind === 'toggleB');
  if (kind === 'crusher') return buildCrusher(world, w, h, rand);

  const face = paintFace(world, w, h, rand);

  if (kind === 'crumble' || kind === 'breakable') {
    // visible fractures from the very start, and a slightly dead colour
    const n = kind === 'breakable' ? Math.max(3, w / 10) : Math.max(2, w / 18);
    for (let i = 0; i < n; i++) {
      let x = 2 + Math.floor(rand() * (w - 4));
      for (let y = 0; y < h; y++) {
        face.set(x, y, g[0]);
        if (rand() < 0.5) x += rand() < 0.5 ? -1 : 1;
        x = Math.max(1, Math.min(w - 2, x));
      }
    }
    for (let i = 0; i < face.px.length; i++) if (face.px[i]) face.px[i] = mix(face.px[i], g[1], 0.25);
    if (kind === 'breakable') {
      // a hairline of the accent in the widest crack: "hit me here"
      const cx = Math.floor(w / 2);
      for (let y = 1; y < h - 1; y += 2) face.set(cx + ((y >> 1) % 2), y, a[1]);
      face.hline(0, w - 1, 0, mix(g[4], BASE_GOLD, 0.35));
    }
  }
  if (kind === 'moving') {
    // lit rim so moving platforms read apart from fixed ones at a glance
    face.hline(0, w - 1, 0, a[2]);
    face.hline(0, w - 1, h - 1, a[0]);
  }
  if (kind === 'conveyor') {
    // a belt along the top: rollers at both ends, the chevrons are animated
    // at draw time (ScenePainter.platform)
    face.hline(0, w - 1, 0, g[0]);
    face.hline(0, w - 1, 1, a[0]);
    face.hline(0, w - 1, 2, a[0]);
    face.hline(0, w - 1, 3, g[0]);
    for (const x of [1, w - 3]) { face.rect(x, 0, 2, 4, g[3]); face.set(x, 1, a[2]); }
  }

  // 1px outline, plus room for thrusters under moving platforms
  const under = kind === 'moving' ? 2 : 0;
  const bmp = new Bitmap(w + 2, h + 2 + under);
  bmp.rect(0, 0, w + 2, h + 2, g[0]);
  bmp.blit(face, 1, 1);
  if (kind === 'moving') {
    for (const tx of [3, w - 4]) {
      if (tx < 1 || tx > w - 1) continue;
      bmp.rect(tx, h + 1, 3, 1, g[0]);
      bmp.set(tx + 1, h + 2, a[2]);
      bmp.set(tx + 1, h + 3, a[1]);
    }
  }
  return { bmp, ax: 1, ay: 1 };
}

const BASE_GOLD = rgba('#ffd23f');
const TOGGLE_B = ['#7a1ecc', '#d65cff', '#ffc4ff'].map((h) => rgba(h));
const IRON = ['#101016', '#2c2c3a', '#4a4a60', '#727290', '#b0b0cc'].map((h) => rgba(h));

/** One-way ledge: a lit plank with a dotted underside you can see through. */
function buildLedge(world, w, h, rand) {
  const g = world.ground, a = world.accent;
  const bmp = new Bitmap(w + 2, h + 2);
  bmp.rect(0, 0, w + 2, 4, g[0]);
  bmp.hline(1, w, 1, g[4]);
  bmp.hline(1, w, 2, g[2]);
  // brackets every so often, and dots hanging below
  for (let x = 3 + Math.floor(rand() * 4); x < w - 1; x += 14) {
    bmp.vline(x, 3, Math.min(h, 6), g[0]);
    bmp.set(x + 1, 3, g[1]);
  }
  for (let x = 2; x < w; x += 4) bmp.set(x, 4, a[0]);
  return { bmp, ax: 1, ay: 1 };
}

/** Rhythm block: a frame with a glowing core (A cyan-ish accent, B magenta).
 * The "off" version is only the dotted frame (ScenePainter picks). */
function buildToggle(world, w, h, isB) {
  const g = world.ground;
  const c = isB ? TOGGLE_B : world.accent;
  const bmp = new Bitmap(w + 2, h + 2);
  bmp.rect(0, 0, w + 2, h + 2, g[0]);
  bmp.rect(1, 1, w, h, c[0]);
  bmp.rect(2, 2, w - 2, h - 2, mix(c[0], c[1], 0.35));
  bmp.hline(1, w, 1, c[2]);
  bmp.vline(1, 1, h, c[1]);
  // a letter-like mark in the middle: two bars for A, three for B
  const bars = isB ? 3 : 2;
  const cx = Math.floor((w + 2) / 2), cy = Math.floor((h + 2) / 2);
  for (let i = 0; i < bars; i++) bmp.vline(cx - bars + i * 2, cy - 2, cy + 2, c[2]);
  return { bmp, ax: 1, ay: 1 };
}

/** Crusher: riveted iron block with teeth along its underside. */
function buildCrusher(world, w, h, rand) {
  const m = IRON;
  const a = world.accent;
  const bmp = new Bitmap(w + 2, h + 2 + 3);
  bmp.rect(0, 0, w + 2, h + 2, m[0]);
  bmp.rect(1, 1, w, h, m[2]);
  bmp.hline(1, w, 1, m[3]);
  bmp.vline(1, 1, h, m[3]);
  bmp.hline(1, w, h, m[1]);
  bmp.vline(w, 1, h, m[1]);
  // rivets and a warning stripe
  for (let x = 4; x < w - 2; x += 8) { bmp.set(x, 3, m[4]); bmp.set(x, h - 2, m[4]); }
  for (let x = 2; x < w; x++) bmp.set(x, Math.floor(h / 2), ((x >> 2) % 2) ? a[1] : m[1]);
  // teeth
  for (let x = 1; x < w; x += 4) {
    bmp.set(x + 1, h + 2, m[3]); bmp.set(x + 2, h + 2, m[2]);
    bmp.set(x + 1, h + 3, m[2]);
  }
  void rand;
  return { bmp, ax: 1, ay: 1 };
}

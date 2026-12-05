// Generates the app icons and the social preview (og-image) from the game's
// own pixel art, so the link shared on Instagram/WhatsApp looks like the game.
//   node tools/make-images.mjs public
import fs from 'node:fs';
import path from 'node:path';
import { Bitmap, rgba, mix, dither } from '../src/gfx/Bitmap.js';
import { encodePng } from './png.mjs';
import { WORLDS, BASE } from '../src/art/palette.js';
import { ICONS } from '../src/art/icons.js';
import { buildHero } from '../src/art/hero.js';
import { buildEnemies } from '../src/art/enemies.js';
import { buildSlab } from '../src/art/terrain.js';
import { buildCrystal, buildPortal, buildGlow } from '../src/art/props.js';
import { buildBackdrop, buildSky, STRIP_W, FAR_H, MID_H } from '../src/art/backdrop.js';
import { forEachInk, measureText } from '../src/art/font.js';

const out = process.argv[2] || 'public';
const alpha = WORLDS.alpha;

function text(b, str, x, y, color, { scale = 1, shadow = null, align = 'left' } = {}) {
  const w = measureText(str) * scale;
  const x0 = align === 'center' ? Math.round(x - w / 2) : x;
  const put = (dx, dy, c) => forEachInk(str, (gx, gy) => b.rect(x0 + gx * scale + dx, y + gy * scale + dy, scale, scale, c));
  if (shadow) put(scale, scale, shadow);
  put(0, 0, color);
}

function glowOver(b, cx, cy, color, r, strength = 1) {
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

// ------------------------------------------------------------- app icon
function appIcon(size, { maskable = false } = {}) {
  const S = 64;                       // art resolution
  const b = new Bitmap(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    b.set(x, y, dither(x, y, y / S) ? alpha.sky[2] : alpha.sky[1]);
  }
  // stars
  for (const [x, y] of [[8, 10], [52, 8], [56, 30], [10, 44], [22, 6], [44, 54], [6, 26]]) b.set(x, y, alpha.stars[0]);
  glowOver(b, 32, 32, alpha.hex.accent, 26, 1);
  // the crystal, 9x9 icon at 4x, with the brand's cyan frame and violet core
  const icon = ICONS.crystal;
  const k = maskable ? 4 : 5;
  const ox = Math.round(32 - (9 * k) / 2), oy = Math.round(32 - (9 * k) / 2) + (maskable ? 1 : 2);
  const cyan = rgba('#00d4ff'), violet = rgba('#8b5cf6'), white = rgba('#e8fdff');
  icon.rows.forEach((row, y) => {
    for (let x = 0; x < 9; x++) {
      if (row[x] === '.') continue;
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (icon.rows[y + dy]?.[x + dx] ?? '.') === '.');
      b.rect(ox + x * k, oy + y * k, k, k, row[x] === '+' ? white : edge ? cyan : violet);
    }
  });
  if (!maskable) {
    // pixel frame
    b.rect(0, 0, S, 2, alpha.ground[3]); b.rect(0, S - 2, S, 2, alpha.ground[3]);
    b.rect(0, 0, 2, S, alpha.ground[3]); b.rect(S - 2, 0, 2, S, alpha.ground[3]);
  }
  return b.scaled(Math.ceil(size / S)).crop(0, 0, size, size);
}

// ------------------------------------------------------------- og-image
function ogImage() {
  const W = 400, H = 210;
  const b = buildSky(alpha, W, H, 0.78);
  const bd = buildBackdrop(alpha);
  for (let x = 0; x < W; x += 256) for (let y = 0; y < H; y += 256) b.blit(bd.stars, x, y);
  b.blit(bd.feature, 300, 20);
  const hy = Math.round(H * 0.8);
  for (let x = -60; x < W; x += STRIP_W) b.blit(bd.far[0], x, hy - FAR_H + 30);
  b.rect(0, hy + 30, W, H, alpha.far[0]);
  for (let x = -140; x < W; x += STRIP_W) b.blit(bd.mid[0], x, hy - MID_H + 60);
  b.rect(0, hy + 60, W, H, alpha.mid[0]);

  // title block on the left
  text(b, 'RETROAVIA PRESENTA', 20, 28, alpha.accent[1]);
  text(b, 'THE DARK', 18, 44, BASE.white, { scale: 3, shadow: alpha.accent[0] });
  text(b, 'CHRONICLES', 18, 80, BASE.white, { scale: 3, shadow: alpha.accent[0] });
  text(b, '8 dimensioni da salvare.', 20, 120, rgba('#c9d4ff'));
  text(b, 'Sconti veri da sbloccare.', 20, 132, rgba('#9dffcf'));
  // "Gioca ora" button
  const bw = measureText('GIOCA ORA') + 16;
  b.rect(20, 150, bw, 18, BASE.ink);
  b.rect(21, 151, bw - 2, 16, alpha.accent[1]);
  b.rect(21, 151, bw - 2, 1, alpha.accent[2]);
  b.rect(21, 165, bw - 2, 2, alpha.accent[0]);
  text(b, 'GIOCA ORA', 28, 153, BASE.ink);

  // the scene on the right: a ledge, the hero jumping, crystals, an enemy, the portal
  const s1 = buildSlab(alpha, 70, 10, { seed: 4 }).bmp;
  const s2 = buildSlab(alpha, 54, 10, { seed: 9, kind: 'moving' }).bmp;
  b.blit(s1, 196, 170);
  b.blit(s2, 300, 138);
  const hero = buildHero(alpha.accent);
  glowOver(b, 232, 140, '#ff9a3c', 10, 0.8);
  b.blit(hero.jump[1], 216, 118);
  const cr = buildCrystal(alpha);
  glowOver(b, 262, 118, alpha.hex.crystal, 8, 0.9);
  b.blit(cr[0], 255, 110);
  glowOver(b, 285, 96, alpha.hex.crystal, 8, 0.9);
  b.blit(cr[1], 278, 88);
  b.blit(buildEnemies(alpha.enemy).crawler.walk[0], 215, 147);
  const portal = buildPortal(alpha).open[0];
  glowOver(b, 328, 118, alpha.hex.accent, 20, 0.8);
  b.blit(portal, 314, 98);
  return b.scaled(3);
}

fs.mkdirSync(out, { recursive: true });
const write = (name, bmp) => fs.writeFileSync(path.join(out, name), encodePng(bmp));
write('icon-192.png', appIcon(192));
write('icon-512.png', appIcon(512));
write('icon-maskable-512.png', appIcon(512, { maskable: true }));
write('apple-touch-icon.png', appIcon(180));
write('og-image.png', ogImage());
console.log('icons and og-image written to', out);

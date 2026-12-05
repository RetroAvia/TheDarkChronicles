// Art review export: renders every generated sprite set to PNG contact
// sheets (nearest-neighbour upscaled) so the art can be checked outside the
// game. Usage: node tools/export-art.mjs [outDir] [only]
import fs from 'node:fs';
import path from 'node:path';
import { Bitmap, rgba } from '../src/gfx/Bitmap.js';
import { encodePng } from './png.mjs';

const out = process.argv[2] || 'art-review';
const only = process.argv[3] || '';
fs.mkdirSync(out, { recursive: true });

/** Lays out named rows of bitmaps on a background colour. */
export function contactSheet(rows, { bg = rgba('#101018'), gap = 4, scale = 4, stripe = null } = {}) {
  let w = 0, h = gap;
  for (const [, frames] of rows) {
    const rw = frames.reduce((s, f) => s + f.w + gap, gap);
    w = Math.max(w, rw);
    h += Math.max(...frames.map((f) => f.h)) + gap;
  }
  const sheet = new Bitmap(w, h).fill(bg);
  let y = gap;
  for (const [, frames] of rows) {
    let x = gap;
    const rh = Math.max(...frames.map((f) => f.h));
    for (const f of frames) {
      if (stripe) sheet.rect(x, y + f.h - 1, f.w, 1, stripe);
      sheet.blit(f, x, y + rh - f.h);
      x += f.w + gap;
    }
    y += rh + gap;
  }
  return sheet.scaled(scale);
}

export function save(name, bmp) {
  const file = path.join(out, `${name}.png`);
  fs.writeFileSync(file, encodePng(bmp));
  return file;
}

function textBitmap(lines, color, bg, { pad = 4 } = {}) {
  return import('../src/art/font.js').then(({ forEachInk, measureText, FONT_METRICS }) => {
    const w = Math.max(...lines.map((l) => measureText(l))) + pad * 2;
    const h = lines.length * FONT_METRICS.lineHeight + pad * 2;
    const b = new Bitmap(w, h).fill(bg);
    lines.forEach((l, i) => forEachInk(l, (x, y) => b.set(pad + x, pad + i * FONT_METRICS.lineHeight + y, color)));
    return b;
  });
}

const jobs = {
  async font() {
    const { GLYPHS } = await import('../src/art/font.js');
    const all = [...GLYPHS.keys()].join('');
    const lines = [];
    for (let i = 0; i < all.length; i += 40) lines.push(all.slice(i, i + 40));
    lines.push('', 'THE DARK CHRONICLES — Dimensione Alpha', 'Salta di nuovo in aria! Punteggio: 12.450',
      'Perché? Più di così è già un record: città, virtù.', 'ÈCCO LÀ: PIÙ FORTE! «Ciao» 3% su 150€',
      'MUOVITI  ◄ ► oppure A / D   ⤒ ♥ ★ ◆ +100 ×2');
    save('font', (await textBitmap(lines, rgba('#fff8ec'), rgba('#141428'))).scaled(4));
  },
  async enemies() {
    const { buildEnemies } = await import('../src/art/enemies.js');
    const { WORLDS } = await import('../src/art/palette.js');
    for (const key of ['alpha', 'gamma', 'delta']) {
      const w = WORLDS[key];
      const e = buildEnemies(w.enemy);
      const rows = [];
      for (const [kind, anims] of Object.entries(e)) {
        for (const [anim, frames] of Object.entries(anims)) rows.push([`${kind}.${anim}`, frames]);
      }
      save(`enemies-${key}`, contactSheet(rows, { bg: w.sky[2], scale: 5, stripe: rgba('#ff00ff') }));
    }
  },
  async terrain() {
    const { buildSlab } = await import('../src/art/terrain.js');
    const { WORLDS } = await import('../src/art/palette.js');
    const { buildHero } = await import('../src/art/hero.js');
    const rows = [];
    for (const [key, w] of Object.entries(WORLDS)) {
      const hero = buildHero(w.accent).idle[0];
      const slabs = [
        buildSlab(w, 75, 10, { seed: 11 }).bmp,
        buildSlab(w, 55, 10, { kind: 'moving', seed: 7 }).bmp,
        buildSlab(w, 62, 10, { kind: 'crumble', seed: 3 }).bmp
      ];
      // hero standing on the first slab, on the world's sky
      const scene = new Bitmap(220, 44).fill(w.sky[2]);
      let x = 2;
      for (const s of slabs) { scene.blit(s, x, 32); x += s.w + 6; }
      scene.blit(hero, 20, 32 + 1 - 32);
      rows.push([key, [scene]]);
    }
    save('terrain', contactSheet(rows, { scale: 4, gap: 2 }));
  },
  async props() {
    const P = await import('../src/art/props.js');
    const { WORLDS, BASE } = await import('../src/art/palette.js');
    for (const key of ['alpha', 'gamma', 'zeta']) {
      const w = WORLDS[key];
      const cp = P.buildCheckpoint(w);
      const portal = P.buildPortal(w);
      const spring = P.buildSpring(w);
      const spikes = new Bitmap(24, 10);
      for (let i = 0; i < 4; i++) spikes.blit(P.buildSpikeTooth(w), i * 6, 0);
      const rows = [
        ['crystal', P.buildCrystal(w)],
        ['checkpoint', [...cp.off, ...cp.on]],
        ['portal', [...portal.locked, ...portal.open]],
        ['spring+spikes', [spring.rest, spring.squash, spring.stretch, spikes, P.buildLaser().cap]],
        ['bolts', [...P.buildBolt(BASE.white, w.enemy[2]), ...P.buildBolt(BASE.white, BASE.danger, 7)]],
        ['slash', P.buildSlash()],
        ['glow', [P.buildGlow(w.hex.accent, 12), P.buildGlow('#ff2d4a', 8)]]
      ];
      save(`props-${key}`, contactSheet(rows, { bg: w.sky[2], scale: 5, stripe: rgba('#ff00ff') }));
    }
  },
  async backdrops() {
    const { buildBackdrop, buildSky, STRIP_W, FAR_H, MID_H } = await import('../src/art/backdrop.js');
    const { buildSlab } = await import('../src/art/terrain.js');
    const { buildHero } = await import('../src/art/hero.js');
    const { buildEnemies } = await import('../src/art/enemies.js');
    const { buildCrystal } = await import('../src/art/props.js');
    const { WORLDS } = await import('../src/art/palette.js');
    const W = 490, H = 262, horizon = 0.74;
    for (const [key, world] of Object.entries(WORLDS)) {
      const bd = buildBackdrop(world);
      const scene = buildSky(world, W, H, horizon);
      const tile = (bmp, ox, oy) => { for (let x = -((ox % bmp.w) + bmp.w) % bmp.w; x < W; x += bmp.w) scene.blit(bmp, x, oy); };
      for (let y = 0; y < H; y += 256) tile(bd.stars, 30, y);
      if (bd.aurora) tile(bd.aurora, 40, 6);
      if (bd.feature) scene.blit(bd.feature, Math.round(W * bd.featureAt[0] - bd.feature.w / 2), Math.round(H * bd.featureAt[1] - bd.feature.h / 2));
      const hy = Math.round(H * horizon);
      const far = bd.far[0];
      tile(far, 60, hy - FAR_H + 30);
      scene.rect(0, hy + 30, W, H, world.far[0]);
      tile(bd.mid[0], 140, hy - MID_H + 60);
      scene.rect(0, hy + 60, W, H, world.mid[0]);
      // a few platforms, the hero, an enemy and crystals in front
      const slabs = [[20, 200, 90], [150, 170, 70], [260, 140, 80], [380, 190, 75]];
      slabs.forEach(([x, y, w], i) => { const s = buildSlab(world, w, 10, { seed: i + 3, kind: i === 2 ? 'moving' : 'solid' }); scene.blit(s.bmp, x - 1, y - 1); });
      scene.blit(buildHero(world.accent).idle[0], 40, 200 - 32);
      scene.blit(buildEnemies(world.enemy).crawler.walk[0], 395, 190 - 24);
      const cr = buildCrystal(world);
      scene.blit(cr[0], 180, 145); scene.blit(cr[2], 300, 112);
      save(`scene-${key}`, scene.scaled(2));
    }
  },
  async bosses() {
    const { buildBoss, buildBossShards } = await import('../src/art/boss.js');
    const { WORLDS } = await import('../src/art/palette.js');
    for (const [kind, bg] of [['entity', WORLDS.arena.sky[3]], ['keeper', WORLDS.delta.sky[3]]]) {
      const rows = [];
      for (const phase of [1, 4]) {
        const anims = buildBoss(kind, phase);
        for (const [state, frames] of Object.entries(anims)) rows.push([`${state}${phase}`, frames]);
      }
      rows.push(['shards', buildBossShards(kind)]);
      save(`boss-${kind}`, contactSheet(rows, { bg, scale: kind === 'entity' ? 3 : 4 }));
    }
  },
  async hero() {
    const { buildHero } = await import('../src/art/hero.js');
    const { WORLDS } = await import('../src/art/palette.js');
    const hero = buildHero(WORLDS.alpha.accent);
    const rows = Object.entries(hero);
    save('hero', contactSheet(rows, { bg: WORLDS.alpha.sky[2], scale: 6, stripe: rgba('#ff00ff') }));
    // mirrored + on every world's sky, 1:1 and 3x to judge readability
    const strip = [];
    for (const [key, w] of Object.entries(WORLDS)) {
      const h = buildHero(w.accent);
      strip.push([key, [h.idle[0], h.run[1], h.jump[1], h.dash[0], h.idle[0].flipped()]]);
    }
    save('hero-worlds', contactSheet(strip, { bg: WORLDS.omega.sky[1], scale: 3 }));
  }
};

for (const [name, job] of Object.entries(jobs)) {
  if (only && !only.split(',').includes(name)) continue;
  await job();
  console.log('exported', name);
}

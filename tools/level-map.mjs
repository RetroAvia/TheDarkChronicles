// Level overview: draws a whole level (terrain, pickups, enemies, hazards,
// zones) into one PNG, with the game's own pixel art — a map to check a
// level at a glance, outside the game.
//   node tools/level-map.mjs [outDir] [levelId]   →  art-review/livello-<id>.png
import fs from 'node:fs';
import path from 'node:path';
import { Bitmap, rgba, withAlpha, mix } from '../src/gfx/Bitmap.js';
import { encodePng } from './png.mjs';
import { LEVELS, TUTORIAL_LEVEL } from '../src/world/levels.js';
import { getWorld } from '../src/art/palette.js';
import { buildSlab } from '../src/art/terrain.js';
import { buildEnemies } from '../src/art/enemies.js';
import { buildCrystal, buildCheckpoint, buildPortal, buildSpring, buildToken } from '../src/art/props.js';

const PX = 2;

function stamp(dst, src, x, y) {
  dst.blit(src, Math.round(x), Math.round(y));
}

function box(b, x, y, w, h, c) {
  b.rect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), 1, c);
  b.rect(Math.round(x), Math.round(y + h - 1), Math.max(1, Math.round(w)), 1, c);
  b.rect(Math.round(x), Math.round(y), 1, Math.max(1, Math.round(h)), c);
  b.rect(Math.round(x + w - 1), Math.round(y), 1, Math.max(1, Math.round(h)), c);
}

export function drawLevel(level, { marks = [] } = {}) {
  const world = getWorld(level.key);
  const right = level.bossArena ? level.bossArena.room.right : level.room.right;
  const W = Math.ceil(right / PX), H = Math.ceil(level.height / PX);
  const b = new Bitmap(W, H).fill(world.sky[2]);
  // sky gradient bands
  for (let y = 0; y < H; y++) {
    const c = world.sky[Math.min(4, Math.floor((y / H) * 5))];
    b.rect(0, y, W, 1, c);
  }
  const enemies = buildEnemies(world.enemy);
  const crystal = buildCrystal(world)[0];
  const token = buildToken()[0];
  const cp = buildCheckpoint(world).off;
  const portal = buildPortal(world).open[0];

  const rooms = [{ ...level, isArena: false }];
  if (level.bossArena) rooms.push({ ...level.bossArena, isArena: true });
  for (const room of rooms) {
    for (const z of room.zones || []) {
      const c = z.type === 'teleport' ? rgba('#c15cff') : (z.fy || 0) < 0 ? rgba('#9dffcf') : rgba('#28c8ff');
      box(b, z.x / PX, z.y / PX, z.w / PX, z.h / PX, c);
      if (z.type === 'wind') for (let y = z.y / PX + 4; y < (z.y + z.h) / PX - 2; y += 8) b.rect(Math.round((z.x + z.w / 2) / PX), Math.round(y), 1, 4, c);
    }
    for (const p of room.platforms) {
      if (p.spring) {
        stamp(b, buildSpring(world, Math.round(p.w / PX), Math.round(p.h / PX)).rest, p.x / PX - 1, p.y / PX - 4);
        continue;
      }
      const kind = p.crumble ? 'crumble' : p.breakable ? 'breakable' : p.oneway ? 'oneway' : p.toggle ? (p.toggle === 'B' ? 'toggleB' : 'toggleA') : p.conveyor ? 'conveyor' : p.crusher ? 'crusher' : p.moving ? 'moving' : 'solid';
      const s = buildSlab(world, p.w / PX, p.h / PX, { kind, seed: (p.x * 73856093) ^ (p.y * 19349663) });
      stamp(b, s.bmp, p.x / PX - s.ax, p.y / PX - s.ay);
      if (p.moving) {
        const r = p.moving.range / PX;
        const c = withAlpha(world.accent[2], 160);
        if (p.moving.axis === 'x') b.rect(Math.round((p.x - p.moving.range) / PX), Math.round(p.y / PX) - 2, Math.round(p.w / PX + r * 2), 1, c);
        else b.rect(Math.round((p.x + p.w / 2) / PX), Math.round((p.y - p.moving.range) / PX), 1, Math.round(r * 2 + p.h / PX), c);
      }
      if (p.crusher) b.rect(Math.round(p.x / PX), Math.round((p.y + p.h + p.crusher.travel) / PX), Math.round(p.w / PX), 1, rgba('#ff2d4a'));
    }
    for (const h of room.hazards || []) {
      const c = { spikes: '#ff6b35', laser: '#ff2d7a', geyser: '#ff9a3c', lightning: '#fff4d0' }[h.type] || '#ff0000';
      b.rect(Math.round(h.x / PX), Math.round(h.y / PX), Math.max(1, Math.round(h.w / PX)), Math.max(1, Math.round(h.h / PX)), rgba(c, h.type === 'spikes' ? 255 : 110));
    }
    for (const c of room.collectibles || []) stamp(b, crystal, c.x / PX - 2, c.y / PX - 3);
    for (const t of room.tokens || []) stamp(b, token, t.x / PX - 2, t.y / PX - 2);
    for (const c of room.checkpoints || []) stamp(b, cp, c.x / PX + 7 - 5, (c.y + c.h) / PX - 32);
    if (room.goal && !room.goal.hidden) stamp(b, portal, room.goal.x / PX + 10 - 14, (room.goal.y + 70) / PX - 40);
    for (const e of room.enemies || []) {
      const kind = { patrol: 'crawler' }[e.type] || e.type;
      const sheet = enemies[kind];
      if (!sheet) continue;
      const f = Object.values(sheet)[0][0];
      stamp(b, f, (e.x + e.w / 2) / PX - 12, (e.y + e.h) / PX - 24);
    }
    if (room.boss) box(b, room.boss.x / PX, room.boss.y / PX, room.boss.w / PX, room.boss.h / PX, rgba('#ff0040'));
  }
  // spawn and trigger
  box(b, level.spawn.x / PX, level.spawn.y / PX, 15, 22, rgba('#ffffff'));
  if (level.bossArena) b.rect(Math.round(level.bossArena.triggerX / PX), 0, 1, H, rgba('#8b5cf6', 160));
  for (const m of marks) box(b, m.x / PX - 3, m.y / PX - 3, 16, 16, rgba(m.color || '#ff0000'));
  return b;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] || 'art-review';
  const only = process.argv[3];
  fs.mkdirSync(out, { recursive: true });
  for (const level of [TUTORIAL_LEVEL, ...LEVELS]) {
    if (only !== undefined && String(level.id) !== only) continue;
    const file = path.join(out, `livello-${level.id}.png`);
    fs.writeFileSync(file, encodePng(drawLevel(level)));
    console.log(file);
  }
}

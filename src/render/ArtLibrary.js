// Bakes the pixel art (src/art/*) into canvases on first use and caches it.
// Everything is keyed by dimension, so a level only pays for its own art;
// baking the heaviest set (a dimension's backdrop) takes a few milliseconds.

import { SpriteSheet, Sprite, bitmapToCanvas } from '../gfx/SpriteSheet.js';
import { getWorld, BASE } from '../art/palette.js';
import { buildHero, HERO_ANCHOR } from '../art/hero.js';
import { buildEnemies, buildBomb, ENEMY_FRAME } from '../art/enemies.js';
import { buildBoss, buildBossShards, BOSS_FRAMES } from '../art/boss.js';
import { buildSlab } from '../art/terrain.js';
import {
  buildCrystal, buildCheckpoint, buildPortal, buildSpikeTooth, buildLaser,
  buildSpring, buildBolt, buildSlash, buildGlow, buildToken, buildGate
} from '../art/props.js';
import { rgba, withAlpha, Bitmap } from '../gfx/Bitmap.js';

const PX = 2;

function slabKind(p) {
  if (p.crumble) return 'crumble';
  if (p.breakable) return 'breakable';
  if (p.oneway) return 'oneway';
  if (p.toggle) return p.toggle === 'B' ? 'toggleB' : 'toggleA';
  if (p.conveyor) return 'conveyor';
  if (p.crusher) return 'crusher';
  if (p.moving) return 'moving';
  return 'solid';
}

export class ArtLibrary {
  constructor() {
    this._worlds = new Map();
    this._slabs = new WeakMap();
    this._glows = new Map();
    this._bolts = new Map();
    this._bosses = new Map();
    this._shared = null;
  }

  /** Per-dimension sheets. */
  world(key) {
    let w = this._worlds.get(key);
    if (w) return w;
    const pal = getWorld(key);
    const enemies = buildEnemies(pal.enemy);
    const enemyAnchor = { x: ENEMY_FRAME / 2, y: ENEMY_FRAME - 1 };
    const cp = buildCheckpoint(pal);
    const portal = buildPortal(pal);
    const spring = buildSpring(pal);
    w = {
      key,
      pal,
      hero: new SpriteSheet(buildHero(pal.accent), HERO_ANCHOR),
      crawler: new SpriteSheet(enemies.crawler, enemyAnchor, { flash: true }),
      hunter: new SpriteSheet(enemies.hunter, enemyAnchor, { flash: true }),
      flyer: new SpriteSheet(enemies.flyer, { x: ENEMY_FRAME / 2, y: ENEMY_FRAME / 2 }, { flash: true }),
      turret: new SpriteSheet(enemies.turret, enemyAnchor, { flash: true }),
      armored: new SpriteSheet(enemies.armored, enemyAnchor, { flash: true }),
      hopper: new SpriteSheet(enemies.hopper, enemyAnchor, { flash: true }),
      bomber: new SpriteSheet(enemies.bomber, { x: ENEMY_FRAME / 2, y: ENEMY_FRAME / 2 }, { flash: true }),
      bomb: new SpriteSheet({ f: buildBomb(pal.enemy) }, { x: 4, y: 4 }, { mirror: false }),
      crystal: new SpriteSheet({ spin: buildCrystal(pal) }, { x: 7, y: 8 }, { mirror: false }),
      checkpoint: new SpriteSheet({ off: cp.off, on: cp.on }, { x: 5, y: 31 }, { mirror: false }),
      portal: new SpriteSheet({ locked: portal.locked, open: portal.open }, { x: 14, y: 40 }, { mirror: false }),
      spring: new SpriteSheet({ rest: [spring.rest], squash: [spring.squash], stretch: [spring.stretch] }, { x: 1, y: 4 }, { mirror: false }),
      tooth: new Sprite(buildSpikeTooth(pal), { x: 0, y: 0 }),
      enemyBolt: new SpriteSheet({ f: buildBolt(BASE.white, pal.enemy[2]) }, { x: 5, y: 5 }, { mirror: false }),
      glowAccent: this.glow(pal.hex.accent, 10),
      glowCrystal: this.glow(pal.hex.crystal, 7, 0.9)
    };
    this._worlds.set(key, w);
    return w;
  }

  /** The hero in a given skin (world/skins.js), for one dimension's lens
   * colour. The classic skin is the one baked with the world. */
  hero(key, skin) {
    if (!skin || skin.id === 'classic') return this.world(key).hero;
    const id = `hero/${key}/${skin.id}`;
    let s = this._bosses.get(id);
    if (!s) {
      s = new SpriteSheet(buildHero(getWorld(key).accent, skin), HERO_ANCHOR);
      this._bosses.set(id, s);
    }
    return s;
  }

  /** Art shared by every dimension. */
  shared() {
    if (this._shared) return this._shared;
    const laser = buildLaser();
    this._shared = {
      slash: new SpriteSheet({ swing: buildSlash() }, { x: 22, y: 22 }),
      laserCap: new Sprite(laser.cap, { x: 1, y: 1 }),
      playerBolt: new SpriteSheet({ f: buildBolt(BASE.white, rgba('#c58bff'), 6) }, { x: 5, y: 5 }, { mirror: false }),
      token: new SpriteSheet({ spin: buildToken() }, { x: 7, y: 7 }, { mirror: false }),
      bossBolt: new SpriteSheet({ f: buildBolt(BASE.white, BASE.danger, 7) }, { x: 5, y: 5 }, { mirror: false })
    };
    return this._shared;
  }

  /** Spring pad sprites sized to one platform. */
  spring(platform, worldKey) {
    const w = Math.round(platform.w / PX), h = Math.round(platform.h / PX);
    const key = `spring/${worldKey}/${w}x${h}`;
    let s = this._bosses.get(key);
    if (!s) {
      const sp = buildSpring(getWorld(worldKey), w, h);
      s = new SpriteSheet({ rest: [sp.rest], squash: [sp.squash], stretch: [sp.stretch] }, { x: 1, y: 4 }, { mirror: false });
      this._bosses.set(key, s);
    }
    return s;
  }

  /** Zeta's teleport gate, sized to its rectangle. */
  gate(zone, worldKey) {
    const w = Math.round(zone.w / PX), h = Math.round(zone.h / PX);
    const key = `gate/${worldKey}/${w}x${h}`;
    let s = this._bosses.get(key);
    if (!s) {
      s = new SpriteSheet({ f: buildGate(getWorld(worldKey), w, h) }, { x: 2, y: 2 }, { mirror: false });
      this._bosses.set(key, s);
    }
    return s;
  }

  /** A boss's sheet for one phase (baked the first time that phase is seen). */
  boss(kind, phase) {
    const key = `${kind}/${phase}`;
    let s = this._bosses.get(key);
    if (!s) {
      s = new SpriteSheet(buildBoss(kind, phase), BOSS_FRAMES[kind].anchor, { flash: true });
      this._bosses.set(key, s);
    }
    return s;
  }

  bossShards(kind) {
    const key = `${kind}/shards`;
    let s = this._bosses.get(key);
    if (!s) {
      s = new SpriteSheet({ shards: buildBossShards(kind) }, BOSS_FRAMES[kind].anchor);
      this._bosses.set(key, s);
    }
    return s;
  }

  /** Additive light sprite (see art/props.js buildGlow). */
  glow(color, radius, strength = 1) {
    const key = `${color}/${radius}/${strength}`;
    let g = this._glows.get(key);
    if (!g) {
      g = new Sprite(buildGlow(color, radius, strength), { x: radius, y: radius });
      this._glows.set(key, g);
    }
    return g;
  }

  /** Bolt sprite for any projectile colour (turrets, bosses, player). */
  bolt(color, size) {
    const key = `${color}/${size}`;
    let s = this._bolts.get(key);
    if (!s) {
      const pad = size + 4;
      s = new SpriteSheet({ f: buildBolt(BASE.white, rgba(color), size) }, { x: pad / 2, y: pad / 2 }, { mirror: false });
      this._bolts.set(key, s);
    }
    return s;
  }

  /** The baked slab for one platform, cached on the platform object. */
  slab(platform, worldKey) {
    let s = this._slabs.get(platform);
    if (s && s.worldKey === worldKey) return s;
    const kind = slabKind(platform);
    const seed = (Math.round(platform.baseX ?? platform.x) * 73856093) ^ (Math.round(platform.baseY ?? platform.y) * 19349663);
    const world = getWorld(worldKey);
    const { bmp, ax, ay } = buildSlab(world, platform.w / PX, platform.h / PX, { kind, seed });
    s = { canvas: bitmapToCanvas(bmp), ax, ay, w: bmp.w, h: bmp.h, worldKey };
    if (platform.toggle) {
      // the switched-off look: only a dotted frame
      const off = new Bitmap(bmp.w, bmp.h);
      const c = platform.toggle === 'B' ? rgba('#d65cff', 170) : withAlpha(world.accent[1], 170);
      for (let x = 0; x < bmp.w; x += 2) { off.set(x, 0, c); off.set(x, bmp.h - 1, c); }
      for (let y = 0; y < bmp.h; y += 2) { off.set(0, y, c); off.set(bmp.w - 1, y, c); }
      s.offCanvas = bitmapToCanvas(off);
    }
    this._slabs.set(platform, s);
    return s;
  }
}

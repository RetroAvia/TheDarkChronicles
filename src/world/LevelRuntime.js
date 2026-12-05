import { Platform } from '../entities/Platform.js';
import { Collectible, Token } from '../entities/Collectible.js';
import { Enemy } from '../entities/Enemy.js';
import { createBoss } from '../entities/bosses.js';
import { Goal } from '../entities/Goal.js';
import { Hazard } from '../entities/Hazard.js';
import { Checkpoint } from '../entities/Checkpoint.js';
import { getLevel } from './levels.js';

/** How far below a room's bottom edge the player has to fall before it
 * counts as a fall into the void. */
const VOID_DROP = 60;

// Delta's rhythm blocks: group A is solid for the first half of the cycle,
// group B for the second; both blink for the last WARN seconds before they
// switch, so a change is always seen coming.
export const TOGGLE_PERIOD = 2.8;
export const TOGGLE_WARN = 0.5;

/** The platform an entity with the given feet position stands on, if any. */
function supportOf(platforms, x, w, bottom) {
  let best = null;
  let bestDy = Infinity;
  const cx = x + w / 2;
  for (const p of platforms) {
    if (p.spring || p.toggle || p.crusher) continue;
    const dy = Math.abs(p.y - bottom);
    if (dy <= 6 && cx >= p.x && cx <= p.x + p.w && dy < bestDy) { best = p; bestDy = dy; }
  }
  return best;
}

function roomBounds(room) {
  return {
    left: room.left,
    worldW: room.right,
    top: room.top,
    bottom: room.bottom,
    voidY: room.bottom + VOID_DROP
  };
}

const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class LevelRuntime {
  /** @param {number|object} levelIndex  a level number, or level data itself
   *  (the route planner in test/lib/planner.mjs builds partial levels) */
  constructor(levelIndex) {
    this.data = typeof levelIndex === 'object' ? levelIndex : getLevel(levelIndex);
    const d = this.data;
    this._platforms = d.platforms.map((p) => new Platform(p));
    this.collectibles = d.collectibles.map((c) => new Collectible(c));
    this.tokens = (d.tokens || []).map((t) => new Token(t));
    this._hazards = (d.hazards || []).map((h) => new Hazard(h));
    this._zones = (d.zones || []).map((z) => ({ ...z, cooldown: 0, flash: 0 }));
    this.checkpoints = (d.checkpoints || []).map((c) => new Checkpoint(c));
    this.projectiles = [];
    this._goal = new Goal(d.goal);
    this.toggleTime = 0;
    this.toggleState = 'A';

    const regular = (d.enemies || []).filter((e) => e.type !== 'boss');
    this.enemies = regular.map((e) => new Enemy(e));
    this._bindToPlatforms(this.enemies, this._platforms);

    // An in-level boss only fights once the player steps onto its floor.
    const bossData = (d.enemies || []).find((e) => e.type === 'boss');
    this._boss = bossData ? createBoss(bossData, d.room) : null;
    this._bossZone = null;
    if (this._boss) {
      const floor = supportOf(this._platforms, this._boss.x, this._boss.w, this._boss.y + this._boss.h);
      if (floor) this._bossZone = { minX: floor.x, maxX: floor.x + floor.w, floorY: floor.y };
    }

    this._bounds = roomBounds(d.room);
    this._worldWidth = this._bounds.worldW;

    // The boss arena: a separate room reached through the black hole
    // (Game._startBossPortal); its objects are swapped in wholesale once
    // `inBossArena` flips.
    const arena = d.bossArena;
    if (arena) {
      this.arenaPlatforms = arena.platforms.map((p) => new Platform(p));
      this.arenaHazards = (arena.hazards || []).map((h) => new Hazard(h));
      this.arenaZones = (arena.zones || []).map((z) => ({ ...z, cooldown: 0, flash: 0 }));
      this.arenaGoal = new Goal(arena.goal);
      this.arenaBoss = createBoss(arena.boss, arena.room);
      this._arenaBounds = roomBounds(arena.room);
      this.arenaWorldWidth = this._arenaBounds.worldW;
      const arenaEnemies = (arena.enemies || []).map((e) => new Enemy(e));
      this._bindToPlatforms(arenaEnemies, this.arenaPlatforms);
      this.enemies.push(...arenaEnemies);
    } else {
      this.arenaPlatforms = null;
      this.arenaHazards = null;
      this.arenaZones = null;
      this.arenaGoal = null;
      this.arenaBoss = null;
      this.arenaWorldWidth = 0;
      this._arenaBounds = null;
    }
    this.inBossArena = false;
    this._crushers = [...this._platforms, ...(this.arenaPlatforms || [])].filter((p) => p.crusher);
  }

  get platforms() {
    return this.inBossArena && this.arenaPlatforms ? this.arenaPlatforms : this._platforms;
  }

  get hazards() {
    return this.inBossArena && this.arenaHazards ? this.arenaHazards : this._hazards;
  }

  get zones() {
    return this.inBossArena && this.arenaZones ? this.arenaZones : this._zones;
  }

  get goal() {
    return this.inBossArena && this.arenaGoal ? this.arenaGoal : this._goal;
  }

  get boss() {
    return this.inBossArena && this.arenaPlatforms ? this.arenaBoss : this._boss;
  }

  get worldWidth() {
    return this.inBossArena && this.arenaPlatforms ? this.arenaWorldWidth : this._worldWidth;
  }

  /** { left, worldW (right edge), top, bottom, voidY } for the current room. */
  get viewBounds() {
    return this.inBossArena && this._arenaBounds ? this._arenaBounds : this._bounds;
  }

  get voidY() {
    return this.viewBounds.voidY;
  }

  get crushers() {
    return this._crushers;
  }

  get totalCrystals() {
    return this.collectibles.length;
  }

  get collectedCrystals() {
    return this.collectibles.filter((c) => c.collected).length;
  }

  get allCollected() {
    return this.collectedCrystals === this.totalCrystals;
  }

  get bossCleared() {
    const boss = this.boss;
    return !boss || boss.defeated;
  }

  /** Ties every ground enemy to the platform under its feet, snapping it
   * exactly onto the surface. Flyers and bombers stay free. */
  _bindToPlatforms(enemies, platforms) {
    for (const e of enemies) {
      if (e.type === 'flyer' || e.type === 'bomber') continue;
      const p = supportOf(platforms, e.x, e.w, e.y + e.h);
      if (!p) continue;
      e.platform = p;
      e.y = p.y - e.h;
      e.originY = e.y;
      e._clampToPlatform(p);
      e.originX = e.x;
    }
  }

  /** Is the player close enough to the boss to start the fight? Always true
   * inside the boss arena (it's a sealed room). */
  bossEngaged(playerX, playerY, playerW = 30) {
    if (this.inBossArena) return true;
    const z = this._bossZone;
    if (!z) return true;
    const cx = playerX + playerW / 2;
    return cx >= z.minX - 10 && cx <= z.maxX + 10 && playerY <= z.floorY + 20;
  }

  addProjectile(projectile) {
    this.projectiles.push(projectile);
  }

  /** Restores every crumbling platform (and resets the crushers) whenever the
   * player respawns at a checkpoint, so a platform destroyed on an earlier
   * pass can never strand them. Shattered cracked blocks stay broken: they
   * only ever open a way, never close one. */
  resetCrumblingPlatforms() {
    for (const p of this._platforms) p.reset();
    if (this.arenaPlatforms) for (const p of this.arenaPlatforms) p.reset();
  }

  // -------------------------------------------------------------- forces

  /** Sets the push the level applies to the player this step (wind,
   * updrafts, waterfalls, conveyor belts). Called right before
   * Player.update. */
  applyForces(player) {
    let fx = 0, fy = 0, lift = 0;
    const b = player.bounds;
    for (const z of this.zones) {
      if (z.type !== 'wind' || !overlaps(b, z)) continue;
      fx += z.fx || 0;
      fy += z.fy || 0;
      if (z.lift < 0) lift = Math.min(lift, z.lift);
    }
    player.pushX = fx;
    player.pushY = fy;
    player.liftCap = lift;
    const g = player.onGround ? player.groundPlatform : null;
    player.carryX = g && g.conveyor && !g.gone ? g.conveyor : 0;
  }

  /** Teleport gates: the player's centre entering one moves them to its
   * partner, keeping their speed. The gate they arrive in stays asleep until
   * they have stepped out of it, so standing still in it never sends them
   * back. Returns { from, to } when a jump happens. */
  checkTeleport(player, dt) {
    const cx = player.x + player.w / 2, cy = player.y + player.h / 2;
    const inside = (z) => cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h;
    for (const z of this.zones) {
      if (z.type !== 'teleport') continue;
      if (z.flash > 0) z.flash = Math.max(0, z.flash - dt);
      if (z.asleep && !inside(z)) z.asleep = false;
    }
    for (const z of this.zones) {
      if (z.type !== 'teleport' || !z.exit || z.asleep || !inside(z)) continue;
      const from = { x: cx, y: cy };
      const e = z.exit;
      player.x = e.x + e.w / 2 - player.w / 2;
      player.y = e.y + e.h - player.h - 2;
      player._px = player.x; player._py = player.y;
      const partner = this.zones.find((q) => q.type === 'teleport' && q.id === z.to);
      z.flash = 0.35;
      if (partner) { partner.asleep = true; partner.flash = 0.35; }
      return { from, to: { x: player.x + player.w / 2, y: player.y + player.h / 2 } };
    }
    return null;
  }

  // ------------------------------------------------------- rhythm blocks

  _updateToggles(dt, player) {
    this.toggleTime += dt;
    const t = this.toggleTime % TOGGLE_PERIOD;
    const half = TOGGLE_PERIOD / 2;
    const state = t < half ? 'A' : 'B';
    const toSwitch = half - (t % half);
    const changed = state !== this.toggleState;
    this.toggleState = state;
    for (const p of this.platforms) {
      if (!p.toggle) continue;
      const wasSolid = p.solid;
      p.solid = p.toggle === state;
      p.warn = toSwitch <= TOGGLE_WARN;
      // A block switching on around the player lets them out instead of
      // trapping them: it ignores them until they have left it.
      if (!wasSolid && p.solid && player && overlaps(player.bounds, p)) p.ghost = player;
      if (p.ghost && (!player || !overlaps(player.bounds, p))) p.ghost = null;
    }
    return changed;
  }

  /** Projectiles die where they hit something solid (with their impact point
   * reported back so Game can spark it). Bombs explode there too. */
  _collideProjectiles() {
    const impacts = [];
    for (const p of this.projectiles) {
      if (p.dead) continue;
      const b = p.bounds;
      for (const pl of this.platforms) {
        if (pl.gone || pl.solid === false) continue;
        if (b.x < pl.x + pl.w && b.x + b.w > pl.x && b.y < pl.y + pl.h && b.y + b.h > pl.y) {
          if (pl.oneway && (p.vy <= 0 || p.y - p.vy / 60 > pl.y + 4)) continue;
          p.dead = true;
          impacts.push({ x: p.x, y: p.y, color: p.color, bomb: !!p.bomb });
          break;
        }
      }
    }
    return impacts;
  }

  /**
   * Advances everything but the player.
   * @param {number} dt
   * @param {object|number} player  the Player (or, for old callers, its x)
   * @param {number} [py]           its y, when the first argument is x
   * @returns {{impacts: object[], toggled: boolean}}
   */
  update(dt, player, py) {
    const px = typeof player === 'object' && player ? player.x : player;
    const pyy = typeof player === 'object' && player ? player.y : py;
    const pl = typeof player === 'object' ? player : null;
    const toggled = this._updateToggles(dt, pl);
    for (const p of this.platforms) p.update(dt);
    for (const c of this.collectibles) c.update(dt);
    for (const t of this.tokens) t.update(dt);
    for (const e of this.enemies) e.update(dt, px, pyy);
    for (const h of this.hazards) h.update(dt, pl);
    for (const cp of this.checkpoints) cp.update(dt);
    if (this.boss) this.boss.update(dt, px, this.bossEngaged(px, pyy), pyy);
    this.goal.update(dt);

    for (const p of this.projectiles) p.update(dt);
    const impacts = this._collideProjectiles();
    this.projectiles = this.projectiles.filter((p) => !p.dead);
    impacts.toggled = toggled;
    return impacts;
  }
}

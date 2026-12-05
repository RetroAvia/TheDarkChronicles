// Il Signore dei Venti — the boss of Dimension Beta.
//
// It hovers high above the arena, out of reach, following the player. Two
// attacks take turns:
//   volley  wings raised (the warning), then a fan of feathers aimed at the
//           player — 3, 5, 5, 7 of them as the phases go by;
//   swoop   it rises with a cry (the warning), then dives at where the
//           player stood, skims the floor and crashes into it.
// After the crash it lies sprawled on the floor, dazed: the only moment it
// can be hit (stomp, blade or shot). Then it rises back up.
// From phase 3 a gust blows across the arena while it hovers (Game pushes
// the player with `gust`); in phase 4 a swoop chains into a second one.
// State names match the other bosses (see ScenePainter.BOSS_STATE).

import { Boss } from './Boss.js';

const HOVER_ALT = 250;       // hover height above the floor, px
const TELL = 0.62;
const SWOOP_TELL = 0.6;
const SWOOP_SPEED = 560;
const DAZED = 2.1;
const RISE = 0.8;

const PHASES = {
  1: { hover: 2.2, feathers: 3, speed: 1, tell: 1, dazed: 1, gust: 0, combo: false },
  2: { hover: 1.7, feathers: 5, speed: 1.15, tell: 0.85, dazed: 0.85, gust: 0, combo: false },
  3: { hover: 1.4, feathers: 5, speed: 1.3, tell: 0.75, dazed: 0.75, gust: 700, combo: false },
  4: { hover: 1.1, feathers: 7, speed: 1.45, tell: 0.65, dazed: 0.65, gust: 900, combo: true }
};

export class WindBoss extends Boss {
  constructor(opts) {
    super(opts);
    this.kind = 'wind';
    this.room = opts.room;
    this.floorY = opts.y + opts.h;
    this.hoverY = Math.max((opts.room?.top ?? 0) + 40, this.floorY - this.h - HOVER_ALT);
    this.y = this.hoverY;
    this.originX = this.x;
    this.minX = (opts.room?.left ?? this.x - 300) + 40;
    this.maxX = (opts.room?.right ?? this.x + 300) - 40 - this.w;
    this.next = 'volley';
    this.gust = 0;
    this.side = 1;
    this.aim = null;
    this.justCrashed = null;
  }

  get vulnerable() {
    return this.state === 'vulnerable';
  }

  get isCharging() {
    return this.state === 'charge';
  }

  consumeCrashFlag() {
    const v = this.justCrashed;
    this.justCrashed = null;
    return v;
  }

  update(dt, playerX, engaged = true, playerY) {
    this.t += dt;
    this.wantsToFire = false;
    this.emit.length = 0;
    this.gust = 0;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    if (this.defeated) {
      this.deathTimer += dt;
      // falls to the floor as it breaks apart
      this.y = Math.min(this.floorY - this.h, this.y + 260 * dt);
      return;
    }
    if (!engaged) return;
    if (!this.awake) { this.awake = true; this.justWoke = true; }

    const P = PHASES[this.currentPhase];
    const px = playerX ?? this.x;
    this.stateTime += dt;

    switch (this.state) {
      case 'patrol': {
        // hover beside the player, never right on top of them
        const target = Math.max(this.minX, Math.min(this.maxX, px + this.side * 150 - this.w / 2));
        this.x += Math.max(-220, Math.min(220, (target - this.x) * 2.2)) * dt * P.speed;
        this.dir = px >= this.x + this.w / 2 ? 1 : -1;
        this.y = this.hoverY + Math.sin(this.t * 2.4) * 8;
        if (P.gust) this.gust = (this.t % 6 < 3 ? 1 : -1) * P.gust;
        if (this.stateTime > P.hover) {
          this.stateTime = 0;
          this.side = -this.side;
          if (this.next === 'volley') { this.state = 'telegraph'; this.next = 'swoop'; }
          else { this.state = 'chargeTelegraph'; this.next = 'volley'; this.chargedComboUsed = false; }
        }
        break;
      }
      case 'telegraph':
        this.y = this.hoverY - 6;
        if (this.stateTime > TELL * P.tell) { this.state = 'attack'; this.stateTime = 0; this._volley(px, playerY, P.feathers); }
        break;
      case 'attack':
        if (this.stateTime > 0.35) { this.state = 'patrol'; this.stateTime = 0; }
        break;
      case 'chargeTelegraph':
        // climbs a little with a cry, then locks on
        this.y = Math.max(this.hoverY - 50, this.y - 90 * dt);
        if (this.stateTime > SWOOP_TELL * P.tell) {
          this.state = 'charge';
          this.stateTime = 0;
          const tx = Math.max(this.minX, Math.min(this.maxX, px - this.w / 2));
          this.aim = { x: tx, y: this.floorY - this.h };
          this.chargeDir = tx >= this.x ? 1 : -1;
        }
        break;
      case 'charge': {
        const dx = this.aim.x - this.x, dy = this.aim.y - this.y;
        const d = Math.hypot(dx, dy);
        const step = SWOOP_SPEED * P.speed * dt;
        if (d <= step) {
          this.x = this.aim.x;
          this.y = this.aim.y;
          if (P.combo && !this.chargedComboUsed) {
            // phase 4: bounce up and swoop again at once
            this.chargedComboUsed = true;
            this.state = 'chargeTelegraph';
            this.stateTime = SWOOP_TELL * P.tell * 0.4;
          } else {
            this.state = 'vulnerable';
            this.stateTime = 0;
            this.justBecameVulnerable = true;
            this.justCrashed = { x: this.x + this.w / 2, y: this.floorY };
          }
        } else {
          this.x += (dx / d) * step;
          this.y += (dy / d) * step;
        }
        break;
      }
      case 'vulnerable':
        this.y = this.floorY - this.h;
        if (this.stateTime > DAZED * P.dazed) { this.state = 'recover'; this.stateTime = 0; }
        break;
      case 'recover':
        this.y += (this.hoverY - this.y) * Math.min(1, dt * 4);
        if (this.stateTime > RISE) { this.state = 'patrol'; this.stateTime = 0; }
        break;
      default:
        this.state = 'patrol';
    }
  }

  /** A fan of feathers aimed at the player. */
  _volley(px, py, count) {
    const cx = this.x + this.w / 2, cy = this.y + this.h * 0.6;
    const ty = (py ?? this.floorY) + 22;
    const base = Math.atan2(ty - cy, px + 15 - cx);
    const spread = count > 1 ? 0.62 : 0;
    for (let i = 0; i < count; i++) {
      const a = base + (count === 1 ? 0 : -spread / 2 + (spread / (count - 1)) * i);
      this.emit.push({ x: cx, y: cy, vx: Math.cos(a) * 250, vy: Math.sin(a) * 250, color: '#9dffcf', w: 12, h: 12, silent: i > 0 });
    }
  }

  _applyDamage() {
    const r = super._applyDamage();
    // knocked out of its daze: straight back up
    if (!this.defeated) { this.state = 'recover'; this.stateTime = 0; }
    return r;
  }
}

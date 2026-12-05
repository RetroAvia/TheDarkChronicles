// Il Tessitore — the boss of Dimension Zeta.
//
// It lives on the nodes of its web: it fades out, reappears on another node,
// takes aim (threads of light and a white eye: the warning), then fires a
// fast beam of bolts along that line. From phase 2 a ring of slower bolts
// follows the beam; from phase 3 it also calls a small drone to its side.
// After firing it overheats and drops to the floor, eye shut: the only
// moment it can be hit. Then it fades out again.

import { Boss } from './Boss.js';

const FADE = 0.45;
const APPEAR = 0.5;
const AIM = 0.8;
const BEAM_SHOTS = 6;
const BEAM_GAP = 0.06;
const OVERHEAT = 2.3;

const PHASES = {
  1: { tell: 1, ring: 0, dazed: 1, minions: false },
  2: { tell: 0.85, ring: 8, dazed: 0.85, minions: false },
  3: { tell: 0.75, ring: 8, dazed: 0.75, minions: true },
  4: { tell: 0.65, ring: 12, dazed: 0.65, minions: true }
};

export class WeaverBoss extends Boss {
  constructor(opts) {
    super(opts);
    this.kind = 'weaver';
    const room = opts.room || { left: this.x - 400, right: this.x + 400, top: this.y - 400 };
    this.floorY = opts.y + opts.h;
    const mid = (room.left + room.right) / 2 - this.w / 2;
    const hi = Math.max(room.top + 60, this.floorY - this.h - 300);
    this.nodes = [
      { x: room.left + 150, y: hi + 40 },
      { x: mid, y: hi },
      { x: room.right - 150 - this.w, y: hi + 40 },
      { x: mid, y: this.floorY - this.h - 190 }
    ];
    this.node = 1;
    this.x = this.nodes[1].x;
    this.y = this.nodes[1].y;
    this.state = 'appear';
    this.aimAngle = 0;
    this.shotsLeft = 0;
    this.shotTimer = 0;
    this.spawn = [];
    this.fallVy = 0;
  }

  get vulnerable() {
    return this.state === 'vulnerable';
  }

  /** Faded out: no contact, no hit. */
  get intangible() {
    return this.state === 'fade';
  }

  /** 0..1 how visible it is (fading out and back in). */
  get opacity() {
    if (this.state === 'fade') return Math.max(0, 1 - this.stateTime / FADE);
    if (this.state === 'appear') return Math.min(1, this.stateTime / (APPEAR * 0.7));
    return 1;
  }

  update(dt, playerX, engaged = true, playerY) {
    this.t += dt;
    this.wantsToFire = false;
    this.emit.length = 0;
    this.spawn.length = 0;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    if (this.defeated) { this.deathTimer += dt; return; }
    if (!engaged) return;
    if (!this.awake) { this.awake = true; this.justWoke = true; }

    const P = PHASES[this.currentPhase];
    const px = (playerX ?? this.x) + 15, py = (playerY ?? this.floorY) + 22;
    const cx = this.x + this.w / 2, cy = this.y + this.h / 2;
    this.dir = px >= cx ? 1 : -1;
    this.stateTime += dt;

    switch (this.state) {
      case 'fade':
        if (this.stateTime > FADE) {
          // reappear on another node, preferably away from the player
          const options = this.nodes.map((n, i) => i).filter((i) => i !== this.node);
          options.sort((a, b) => Math.abs(this.nodes[b].x - px) - Math.abs(this.nodes[a].x - px));
          this.node = options[Math.random() < 0.7 ? 0 : 1];
          this.x = this.nodes[this.node].x;
          this.y = this.nodes[this.node].y;
          this.state = 'appear';
          this.stateTime = 0;
          if (P.minions) this.spawn.push({ type: 'flyer', x: this.x + this.w / 2 - 13, y: this.y + this.h + 10, range: 110, speed: 70 });
        }
        break;
      case 'appear':
        if (this.stateTime > APPEAR) { this.state = 'telegraph'; this.stateTime = 0; }
        break;
      case 'telegraph':
        // tracks the player while aiming, locks at the end
        this.aimAngle = Math.atan2(py - cy, px - cx);
        if (this.stateTime > AIM * P.tell) {
          this.state = 'attack';
          this.stateTime = 0;
          this.shotsLeft = BEAM_SHOTS;
          this.shotTimer = 0;
        }
        break;
      case 'attack':
        this.shotTimer -= dt;
        if (this.shotsLeft > 0 && this.shotTimer <= 0) {
          this.shotTimer = BEAM_GAP;
          this.shotsLeft--;
          const a = this.aimAngle;
          this.emit.push({ x: cx, y: cy, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, color: '#d65cff', w: 12, h: 12, silent: this.shotsLeft !== BEAM_SHOTS - 1 });
          if (this.shotsLeft === 0 && P.ring) {
            for (let i = 0; i < P.ring; i++) {
              const r = (i / P.ring) * Math.PI * 2 + 0.2;
              this.emit.push({ x: cx, y: cy, vx: Math.cos(r) * 190, vy: Math.sin(r) * 190, color: '#ff86c6', w: 12, h: 12, silent: true });
            }
          }
        }
        if (this.shotsLeft <= 0 && this.stateTime > BEAM_SHOTS * BEAM_GAP + 0.25) {
          this.state = 'vulnerable';
          this.stateTime = 0;
          this.fallVy = 0;
          this.justBecameVulnerable = true;
        }
        break;
      case 'vulnerable':
        // drops to the floor, overheated
        if (this.y < this.floorY - this.h) {
          this.fallVy += 1800 * dt;
          this.y = Math.min(this.floorY - this.h, this.y + this.fallVy * dt);
        }
        if (this.stateTime > OVERHEAT * P.dazed) { this.state = 'fade'; this.stateTime = 0; }
        break;
      default:
        this.state = 'fade';
        this.stateTime = 0;
    }
  }

  _applyDamage() {
    const r = super._applyDamage();
    if (!this.defeated) { this.state = 'fade'; this.stateTime = 0; }
    return r;
  }
}

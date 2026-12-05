import { clamp, randRange } from '../utils/math.js';

// Types: 'patrol' (crawler) · 'hunter' · 'flyer' · 'turret' and, from the
// fourth phase, 'armored' (front shield) · 'hopper' (leaps at the player) ·
// 'bomber' (drops bombs from above).
const HOPPER_GRAVITY = 1900;
const HOPPER_JUMP_VY = -640;
const BOMB_ARM_TIME = 0.45;
const BOMB_RELOAD = 1.7;

export class Enemy {
  constructor({ x, y, w = 28, h = 28, vx = 1, range = 80, type = 'patrol', speed = 70, fireRate = 2.2 }) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.originX = x;
    this.originY = y;
    this.dir = vx >= 0 ? 1 : -1;
    this.range = range;
    this.type = type;
    this.speed = speed;
    this.alive = true;
    this.deathTimer = 0;
    this.t = Math.random() * Math.PI * 2;
    this.hurtFlash = 0;

    // turret-only
    this.fireRate = fireRate;
    this.fireTimer = fireRate * 0.5;
    this.wantsToFire = false;
    this.fireDir = 1;

    // hunter/flyer behavior state — see update() for the state machines.
    this.state = 'patrol';
    this.chaseTimer = 0;
    this.alertTimer = 0;
    this.diveCooldown = randRange(0, 0.8); // desync multiple flyers a bit
    this.diveTimer = 0;
    this.recoverTimer = 0;
    this.diveVX = 0;
    this.diveVY = 0;

    // Ground enemies (patrol / hunter / turret) are bound to the platform
    // they stand on — see LevelRuntime._bindToPlatforms. Without this they
    // walked up to 60px out over the void, and stood still in mid-air while
    // their moving platform slid out from under them.
    this.platform = null;
    this.dropping = false;
    this.dropVy = 0;

    // armored: flashes when its shield blocks a hit
    this.blockFlash = 0;
    // hopper
    this.hopTimer = randRange(0.6, 1.4);
    this.hopVx = 0;
    this.hopVy = 0;
    this.airborne = false;
    this.justLanded = false;
    this.justHopped = false;
    // bomber
    this.bombTimer = 0;
    this.hasBomb = true;
    this.wantsToDrop = false;
    if (type === 'armored' && speed === 70) this.speed = 42;
  }

  /** Does the armored crawler's shield stop a hit coming from `fromX`? Its
   * shield faces the way it walks. */
  shieldBlocks(fromX) {
    if (this.type !== 'armored' || !this.alive) return false;
    const cx = this.x + this.w / 2;
    return (fromX - cx) * this.dir > 0;
  }

  update(dt, playerX, playerY) {
    this.t += dt;
    if (!this.alive) {
      this.deathTimer += dt;
      if (this.dropping) {
        this.dropVy += 1800 * dt;
        this.y += this.dropVy * dt;
      }
      return;
    }

    const plat = this.platform;
    if (plat) {
      if (plat.gone) {
        // Its crumbling platform just gave way: it drops out of the level.
        // No points — the player didn't defeat it.
        this.alive = false;
        this.dropping = true;
        this.deathTimer = 0;
        return;
      }
      // Ride along with a moving platform.
      this.x += plat.deltaX;
      this.originX += plat.deltaX;
      this.y = plat.y - this.h;
    }
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.blockFlash > 0) this.blockFlash -= dt;
    this.wantsToFire = false;
    this.wantsToDrop = false;
    this.justLanded = false;
    this.justHopped = false;

    if (this.type === 'hopper') {
      this._updateHopper(dt, playerX);
      return;
    } else if (this.type === 'bomber') {
      this._updateBomber(dt, playerX, playerY);
      return;
    } else if (this.type === 'hunter' && playerX !== undefined) {
      this._updateHunter(dt, playerX);
    } else if (this.type === 'flyer') {
      this._updateFlyer(dt, playerX, playerY);
    } else if (this.type === 'turret') {
      this._updateTurret(dt, playerX);
    } else {
      this.x += this.dir * this.speed * dt;
      this._clampToRange('x');
    }

    if (plat) this._clampToPlatform(plat);
  }

  /** Keeps a ground enemy's feet on its own platform, turning it around at
   * the edge exactly like the patrol range does. */
  _clampToPlatform(plat) {
    const minX = plat.x;
    const maxX = plat.x + plat.w - this.w;
    if (this.x < minX) { this.x = minX; this.dir = 1; }
    else if (this.x > maxX) { this.x = maxX; this.dir = -1; }
  }

  /** Notices the player within a wide radius (with a short telegraphed
   * pause before lunging), keeps chasing for a bit after losing sight
   * rather than snapping back instantly, then gives up and resumes patrol. */
  _updateHunter(dt, playerX) {
    const dist = playerX - this.x;
    const seesPlayer = Math.abs(dist) < this.range * 1.6;
    this.chaseTimer = Math.max(0, this.chaseTimer - dt);
    this.alertTimer = Math.max(0, this.alertTimer - dt);

    if (seesPlayer && this.state === 'patrol' && this.chaseTimer <= 0) {
      this.state = 'alert';
      this.alertTimer = 0.18;
      this.hurtFlash = Math.max(this.hurtFlash, 0.18); // quick "spotted you" flash
    }
    if (seesPlayer) this.chaseTimer = 0.9; // keep chasing this long after last contact

    if (this.state === 'alert') {
      this.dir = dist >= 0 ? 1 : -1; // face the player while winding up
      if (this.alertTimer <= 0) this.state = 'chase';
    } else if (this.chaseTimer > 0) {
      this.state = 'chase';
      this.dir = dist >= 0 ? 1 : -1;
      this.x += this.dir * this.speed * 1.3 * dt;
    } else {
      this.state = 'patrol';
      this.x += this.dir * this.speed * 0.5 * dt;
    }
    this._clampToRange('x');
  }

  /** Patrols its usual sine-bob path until the player wanders close, then
   * telegraphs briefly and dive-bombs their last-seen position (locked at
   * dive-start, so it's dodgeable), recovers back to its path, and cools
   * down before it can dive again. */
  _updateFlyer(dt, playerX, playerY) {
    this.diveCooldown = Math.max(0, this.diveCooldown - dt);

    if (this.state === 'diving') {
      this.diveTimer -= dt;
      this.x += this.diveVX * dt;
      this.y += this.diveVY * dt;
      if (this.diveTimer <= 0) { this.state = 'recovering'; this.recoverTimer = 0.7; }
      return;
    }
    if (this.state === 'recovering') {
      this.recoverTimer -= dt;
      const pull = Math.min(1, dt * 3);
      this.x += (this.originX - this.x) * pull;
      this.y += (this.originY - this.y) * pull;
      if (this.recoverTimer <= 0) { this.state = 'patrol'; this.diveCooldown = 2.2; }
      return;
    }
    if (this.state === 'alert') {
      this.alertTimer -= dt;
      if (this.alertTimer <= 0) {
        this.state = 'diving';
        this.diveTimer = 0.55;
        const dx = this._diveTargetX - this.x;
        const dy = this._diveTargetY - this.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const diveSpeed = this.speed * 4.2;
        this.diveVX = (dx / dist) * diveSpeed;
        this.diveVY = (dy / dist) * diveSpeed;
      }
      return;
    }

    // patrol
    this.x += this.dir * this.speed * dt;
    this.y = this.originY + Math.sin(this.t * 2.1) * 26;
    this._clampToRange('x');
    if (playerX !== undefined && playerY !== undefined && this.diveCooldown <= 0) {
      const dist = Math.hypot(playerX - this.x, playerY - this.y);
      if (dist < this.range * 2.4) {
        this.state = 'alert';
        this.alertTimer = 0.3;
        this.hurtFlash = Math.max(this.hurtFlash, 0.3);
        this._diveTargetX = playerX;
        this._diveTargetY = playerY;
      }
    }
  }

  /** Stays dormant until the player is within range (so it never snipes you
   * from off-screen), then fires at its normal rate — speeding up when the
   * player is right on top of it for extra tension. */
  _updateTurret(dt, playerX) {
    if (playerX !== undefined) this.fireDir = playerX >= this.x ? 1 : -1;
    const dist = playerX !== undefined ? Math.abs(playerX - this.x) : Infinity;
    const detected = dist < 340;
    if (detected) {
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.fireTimer = dist < 140 ? this.fireRate * 0.65 : this.fireRate;
        this.wantsToFire = true;
      }
    } else {
      // Cools down slowly while the player is away, so it doesn't
      // instant-fire the moment they wander back within range.
      this.fireTimer = Math.min(this.fireTimer + dt * 0.4, this.fireRate * 0.5);
    }
  }

  /** Waits, crouches (the warning), then leaps toward the player — never
   * off its own platform. */
  _updateHopper(dt, playerX) {
    const plat = this.platform;
    const floorY = plat ? plat.y - this.h : this.originY;
    if (this.airborne) {
      this.hopVy += HOPPER_GRAVITY * dt;
      this.x += this.hopVx * dt;
      this.y += this.hopVy * dt;
      if (plat) this._clampToPlatform(plat);
      if (this.hopVy > 0 && this.y >= floorY) {
        this.y = floorY;
        this.airborne = false;
        this.justLanded = true;
        this.state = 'idle';
        this.hopTimer = randRange(0.9, 1.5);
      }
      return;
    }
    this.y = floorY;
    this.hopTimer -= dt;
    const near = playerX !== undefined && Math.abs(playerX - this.x) < 360;
    if (this.state === 'crouch') {
      if (this.hopTimer <= 0) {
        this.airborne = true;
        this.justHopped = true;
        this.state = 'jump';
        const target = near ? playerX - this.x : this.dir * 40;
        this.dir = target >= 0 ? 1 : -1;
        this.hopVx = clamp(target * 1.3, -170, 170);
        this.hopVy = near ? HOPPER_JUMP_VY : HOPPER_JUMP_VY * 0.6;
      }
    } else if (this.hopTimer <= 0) {
      this.state = 'crouch';
      this.hopTimer = 0.42;
      if (near) this.dir = playerX >= this.x ? 1 : -1;
    }
  }

  /** Cruises back and forth high up; with the player right below, arms its
   * bomb (the blinking warning) and drops it, then reloads. */
  _updateBomber(dt, playerX, playerY) {
    this.x += this.dir * this.speed * dt;
    this.y = this.originY + Math.sin(this.t * 2.4) * 6;
    this._clampToRange('x');
    if (this.state === 'arm') {
      this.bombTimer -= dt;
      if (this.bombTimer <= 0) {
        this.wantsToDrop = true;
        this.hasBomb = false;
        this.state = 'reload';
        this.bombTimer = BOMB_RELOAD;
      }
      return;
    }
    if (this.state === 'reload') {
      this.bombTimer -= dt;
      if (this.bombTimer <= 0) { this.hasBomb = true; this.state = 'patrol'; }
      return;
    }
    if (playerX !== undefined && playerY > this.y && Math.abs(playerX + 15 - (this.x + this.w / 2)) < 70 && playerY - this.y < 420) {
      this.state = 'arm';
      this.bombTimer = BOMB_ARM_TIME;
    }
  }

  _clampToRange(axis) {
    const origin = axis === 'x' ? this.originX : this.originY;
    const traveled = this[axis] - origin;
    if (traveled > this.range) { this[axis] = origin + this.range; this.dir = -1; }
    if (traveled < -this.range) { this[axis] = origin - this.range; this.dir = 1; }
  }

  kill() {
    this.alive = false;
    this.deathTimer = 0;
  }

  get squashT() {
    return clamp(this.deathTimer / 0.3, 0, 1);
  }

  get bounds() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  /** Slightly inset hit-test box used when checking damage against the
   * player. The drawn body is a spiky/rounded shape that doesn't fill its
   * square bounding box, especially at the corners — hitting the player with
   * the full square feels cheap. Stomp detection deliberately keeps using
   * the full `bounds` (see Game.js), since landing precision there should
   * stay generous in the player's favor either way. */
  get hurtBounds() {
    const insetX = this.w * 0.16;
    const insetY = this.h * 0.14;
    return { x: this.x + insetX, y: this.y + insetY, w: this.w - insetX * 2, h: this.h - insetY * 2 };
  }
}

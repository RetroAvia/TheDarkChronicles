import { clamp } from '../utils/math.js';

const GRAVITY = 2300;
const MAX_FALL = 1350;
const MOVE_SPEED = 270;
const GROUND_ACCEL = 2200;
const AIR_ACCEL = 1300;
const GROUND_FRICTION = 2400;
const JUMP_VELOCITY = -760;
const DOUBLE_JUMP_VELOCITY = -640;
const SPRING_VELOCITY = -980;
const JUMP_CUT_MULT = 0.42;
const COYOTE_TIME = 0.1;
const JUMP_BUFFER = 0.12;

const DASH_SPEED = 620;
const DASH_TIME = 0.16;
const DASH_COOLDOWN = 0.55;

// Wall slide and wall jump — a base move, like the blade: every level from
// Alpha on is built with walls to climb. Holding toward a wall while falling
// slows the fall to a slide; jumping off it kicks the player away and up and
// gives back the double jump and the air dash, so a shaft can always be
// climbed by bouncing between its two sides.
const WALL_SLIDE_SPEED = 170;
const WALL_JUMP_VX = 340;
const WALL_JUMP_VY = -720;
/** Just after a wall jump, pushing back toward the wall is ignored for a
 * moment: without it the kick-off is cancelled the very next frame. */
const WALL_JUMP_LOCK = 0.14;
/** A wall jump still works this long after sliding off the wall's edge. */
const WALL_COYOTE = 0.1;
/** How close (px) a wall has to be to count as touching it. */
const WALL_REACH = 2;

// Ground pound ("Schianto"): in the air, press DOWN. The hero stops for a
// beat, then drops straight down; landing breaks cracked blocks and sends
// out a shockwave (see Game._onPoundLanded).
const POUND_WINDUP = 0.11;
const POUND_SPEED = 1250;
const POUND_MAX_FALL = 1500;

// Melee weapon ("Lama al Plasma") — a short forward swing, see requestAttack/
// meleeBounds below. Short enough to demand real positioning (unlike the
// ranged shot), which is exactly why it's allowed to one-shot regular
// enemies and — like a stomp — damage a boss only during its vulnerable window.
const MELEE_DURATION = 0.16;
const MELEE_COOLDOWN = 0.5;
/** How far the blade reaches in front of the player's centre, in world px.
 * Shared with WorldRenderer.drawMeleeSlash so the drawn arc ends exactly
 * where the hit-test ends: the arc used to be drawn 39-53px out while the
 * blade only hit up to 28px, so it visibly passed through enemies it missed. */
export const MELEE_REACH = 42;

export class Player {
  constructor() {
    this.w = 30;
    this.h = 44;
    this.x = 0; this.y = 0;
    this.vx = 0; this.vy = 0;
    this.onGround = false;
    this.facing = 1;
    this.energy = 3;
    this.maxEnergy = 3;
    this.invulnerable = false;
    this.invulnTime = 0;
    this.isDying = false;
    this.dyingTime = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.animState = 'idle';
    this.animTime = 0;
    this.landedThisFrame = false;
    this.jumpedThisFrame = false;
    this.doubleJumpedThisFrame = false;
    this.springBouncedThisFrame = false;

    // Squash & stretch "juice": a single signed offset decayed toward 0 each
    // frame. Positive = stretched tall/thin (takeoff), negative = squashed
    // short/wide (landing/impact). Purely cosmetic — read only by drawPlayer.
    this.squash = 0;

    // abilities — unlocked progressively, set by Game from save data.
    // `ranged` is the odd one out: it's never persisted to the save file,
    // just granted for the boss-arena set-piece in the final level (see
    // Game._updatePortal) and reset like everything else on the next
    // loadLevel — a one-fight power-up, not a permanent unlock. `melee` is
    // similar (never persisted) but Game._applyClassBonuses re-grants it
    // unconditionally on every loadLevel — a base weapon everyone has from
    // the very first level, not an unlock at all.
    this.abilities = { doubleJump: false, dash: false, ranged: false, melee: false, wallJump: true, pound: false };
    this.usedAirJump = false;
    // One dash per airtime, refreshed on landing or on a spring: unlimited
    // chained air dashes let the player glide 600+px and skip the gaps that
    // were designed around a single dash.
    this.usedAirDash = false;

    this.shootRequested = false;
    this.shootCooldown = 0;
    this.justFired = false;

    this.isDashing = false;
    this.dashTime = 0;
    this.dashCooldown = 0;
    this.dashRequested = false;
    this.dashJustStarted = false;

    this.attackDuration = MELEE_DURATION;
    this.isAttacking = false;
    this.attackTime = 0;
    this.attackCooldown = 0;
    this.attackRequested = false;
    this.attackJustStarted = false;

    this.groundPlatform = null;
    this.springGrace = 0;

    // wall slide / wall jump
    this.wallDir = 0;          // -1 wall on the left, 1 on the right, 0 none
    this.wallCoyote = 0;
    this.lastWallDir = 0;
    this.wallJumpLock = 0;
    this.wallSliding = false;
    this.wallJumpedThisFrame = false;

    // ground pound
    this.poundState = null;    // null | 'windup' | 'fall'
    this.poundTime = 0;
    this.poundRequested = false;
    this.poundStartedThisFrame = false;
    this.poundLandedThisFrame = false;
    /** Platform the pound broke through this frame (Game sparks it). */
    this.poundBroke = [];

    /** External push from the level (wind, currents), px/s², set each step
     * by LevelRuntime before the player moves. */
    this.pushX = 0;
    this.pushY = 0;
    /** Upward speed limit while inside an updraft. */
    this.liftCap = 0;
    /** Horizontal speed added by a conveyor the player stands on. */
    this.carryX = 0;
  }

  get pounding() {
    return this.poundState !== null;
  }

  spawn(x, y) {
    this.resetPosition(x, y);
    this.isDying = false;
    this.dyingTime = 0;
    this.invulnerable = false;
    this.invulnTime = 0;
    this.energy = this.maxEnergy;
  }

  /** Repositions the player after a non-fatal life loss, WITHOUT refilling energy. */
  resetPosition(x, y) {
    this.x = x; this.y = y;
    this._px = x; this._py = y; // teleport: no interpolation streak (see Game.render)
    this.vx = 0; this.vy = 0;
    this.usedAirDash = false;
    this.onGround = false;
    this.groundPlatform = null;
    this.isDashing = false;
    this.dashTime = 0;
    this.poundState = null;
    this.poundRequested = false;
    this.wallDir = 0;
    this.wallCoyote = 0;
    this.wallJumpLock = 0;
    this.wallSliding = false;
  }

  requestJump() {
    this.jumpBufferTimer = JUMP_BUFFER;
  }

  requestDash() {
    if (this.abilities.dash) this.dashRequested = true;
  }

  requestShoot() {
    if (this.abilities.ranged) this.shootRequested = true;
  }

  requestAttack() {
    if (this.abilities.melee) this.attackRequested = true;
  }

  requestPound() {
    if (this.abilities.pound) this.poundRequested = true;
  }

  releaseJump() {
    // A spring bounce isn't triggered by pressing jump, so it would feel
    // broken/unfair for it to fizzle out just because the player wasn't
    // already holding the button when they landed on the pad — springs get
    // a short grace window immune to the jump-cut (see update()).
    if (this.springGrace > 0) return;
    if (this.vy < JUMP_VELOCITY * JUMP_CUT_MULT) {
      this.vy = JUMP_VELOCITY * JUMP_CUT_MULT;
    }
  }

  takeHit(knockbackDir = 0) {
    if (this.invulnerable || this.isDying || this.isDashing) return false;
    this.energy -= 1;
    this.invulnerable = true;
    this.invulnTime = 1.4;
    this.vy = -420;
    if (knockbackDir) this.vx = knockbackDir * 220;
    return true;
  }

  die() {
    this.isDying = true;
    this.dyingTime = 0;
    this.vx = 0;
    this.vy = -500;
  }

  update(dt, input, world) {
    this.landedThisFrame = false;
    this.jumpedThisFrame = false;
    this.doubleJumpedThisFrame = false;
    this.dashJustStarted = false;
    this.springBouncedThisFrame = false;
    this.justFired = false;
    this.attackJustStarted = false;
    this.wallJumpedThisFrame = false;
    this.poundStartedThisFrame = false;
    this.poundLandedThisFrame = false;
    this.poundBroke.length = 0;

    if (this.isDying) {
      this.dyingTime += dt;
      this.vy += GRAVITY * dt;
      this.y += this.vy * dt;
      this.animState = 'dying';
      return;
    }

    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.springGrace = Math.max(0, this.springGrace - dt);
    this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    // --- ranged shot trigger — only meaningful once abilities.ranged is on,
    // but harmless to leave wired up the rest of the time since
    // requestShoot() already gates on the ability itself. ---
    if (this.shootRequested) {
      this.shootRequested = false;
      if (this.abilities.ranged && this.shootCooldown <= 0) {
        this.justFired = true;
        this.shootCooldown = 0.42;
      }
    }

    // --- melee swing trigger ("Lama al Plasma") — a short, close-range
    // forward slash; see meleeBounds below for the actual hit-test box,
    // resolved in Game._resolveEnemies/_resolveBoss like the ranged shot. ---
    if (this.attackRequested) {
      this.attackRequested = false;
      if (this.abilities.melee && !this.isAttacking && this.attackCooldown <= 0) {
        this.isAttacking = true;
        this.attackJustStarted = true;
        this.attackTime = MELEE_DURATION;
        this.attackCooldown = MELEE_COOLDOWN;
        this.squash = 0.16;
      }
    }
    if (this.isAttacking) {
      this.attackTime -= dt;
      if (this.attackTime <= 0) this.isAttacking = false;
    }

    // --- ground pound trigger: airborne only, never mid-dash ---
    if (this.poundRequested) {
      this.poundRequested = false;
      if (this.abilities.pound && !this.onGround && !this.isDashing && !this.pounding) {
        this.poundState = 'windup';
        this.poundTime = POUND_WINDUP;
        this.poundStartedThisFrame = true;
        this.vx = 0;
        this.vy = 0;
        this.squash = 0.25;
        this.isAttacking = false;
      }
    }
    if (this.poundState === 'windup') {
      this.poundTime -= dt;
      if (this.poundTime <= 0) { this.poundState = 'fall'; this.vy = POUND_SPEED; }
    }

    this.wallJumpLock = Math.max(0, this.wallJumpLock - dt);
    this.wallCoyote = Math.max(0, this.wallCoyote - dt);

    // --- dash trigger (overrides normal horizontal control while active) ---
    if (this.dashRequested && this.pounding) this.dashRequested = false;
    if (this.dashRequested) {
      this.dashRequested = false;
      const canAirDash = this.onGround || !this.usedAirDash;
      if (this.abilities.dash && !this.isDashing && this.dashCooldown <= 0 && canAirDash) {
        if (!this.onGround) this.usedAirDash = true;
        this.isDashing = true;
        this.dashJustStarted = true;
        this.dashTime = DASH_TIME;
        this.dashCooldown = DASH_COOLDOWN;
        this.vx = this.facing * DASH_SPEED;
        this.vy = 0;
        this.invulnerable = true;
        this.invulnTime = Math.max(this.invulnTime, DASH_TIME + 0.05);
        this.squash = 0.2;
      }
    }

    if (this.isDashing) {
      this.dashTime -= dt;
      if (this.dashTime <= 0) {
        this.isDashing = false;
        this.vx *= 0.5;
      }
    }

    // --- horizontal ---
    let wantDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    // right after a wall jump, pushing back into the wall does nothing
    if (this.wallJumpLock > 0 && wantDir === this.lastWallDir) wantDir = 0;
    if (this.pounding) {
      this.vx = 0;
    } else if (!this.isDashing) {
      const accel = this.onGround ? GROUND_ACCEL : AIR_ACCEL;
      if (wantDir !== 0) {
        this.vx += wantDir * accel * dt;
        this.vx = clamp(this.vx, -MOVE_SPEED, MOVE_SPEED);
        this.facing = wantDir;
      } else if (this.wallJumpLock > 0) {
        // keep the kick-off momentum while the lock lasts
      } else if (this.onGround) {
        const decel = GROUND_FRICTION * dt;
        if (Math.abs(this.vx) <= decel) this.vx = 0;
        else this.vx -= Math.sign(this.vx) * decel;
      }
    } else if (wantDir !== 0) {
      this.facing = wantDir;
    }

    // --- jump buffering / coyote time / double jump ---
    this.coyoteTimer = this.onGround ? COYOTE_TIME : Math.max(0, this.coyoteTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    const nearWall = this.wallDir !== 0 || this.wallCoyote > 0;
    if (this.jumpBufferTimer > 0 && !this.isDashing && !this.pounding) {
      if (this.coyoteTimer > 0) {
        this.vy = JUMP_VELOCITY;
        this.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.jumpedThisFrame = true;
        this.usedAirJump = false;
        this.squash = 0.3;
      } else if (this.abilities.wallJump && nearWall) {
        const wall = this.wallDir || this.lastWallDir;
        this.vx = -wall * WALL_JUMP_VX;
        this.vy = WALL_JUMP_VY;
        this.facing = -wall;
        this.lastWallDir = wall;
        this.wallJumpLock = WALL_JUMP_LOCK;
        this.wallCoyote = 0;
        this.jumpBufferTimer = 0;
        this.usedAirJump = false;
        this.usedAirDash = false;
        this.wallJumpedThisFrame = true;
        // a wall jump always has its full height: a quick tap (the natural
        // touch-screen press) must not cut it short like a normal jump
        this.springGrace = Math.max(this.springGrace, 0.2);
        this.squash = 0.3;
      } else if (this.abilities.doubleJump && !this.usedAirJump) {
        this.vy = DOUBLE_JUMP_VELOCITY;
        this.jumpBufferTimer = 0;
        this.usedAirJump = true;
        this.doubleJumpedThisFrame = true;
        this.squash = 0.34;
      }
    }

    // --- vertical ---
    if (this.poundState === 'windup') {
      this.vy = 0;
    } else if (this.poundState === 'fall') {
      this.vy = Math.min(Math.max(this.vy, POUND_SPEED) + GRAVITY * dt, POUND_MAX_FALL);
    } else if (!this.isDashing) {
      this.vy += (GRAVITY + this.pushY) * dt;
      this.vy = Math.min(this.vy, MAX_FALL);
      // an updraft lifts, but only up to its own speed
      if (this.liftCap < 0 && this.vy < this.liftCap) this.vy = Math.min(this.vy + 2600 * dt, this.liftCap);
      if (this.pushX) this.vx = clamp(this.vx + this.pushX * dt, -MOVE_SPEED * 1.6, MOVE_SPEED * 1.6);
      // wall slide: holding toward the wall while falling
      this.wallSliding = false;
      if (this.abilities.wallJump && !this.onGround && this.wallDir !== 0 && wantDir === this.wallDir && this.vy > WALL_SLIDE_SPEED) {
        this.vy = WALL_SLIDE_SPEED;
        this.wallSliding = true;
      } else if (this.abilities.wallJump && !this.onGround && this.wallDir !== 0 && wantDir === this.wallDir && this.vy > 0) {
        this.wallSliding = true;
      }
    }

    const wasOnGround = this.onGround;
    const prevX = this.x;
    const prevY = this.y;

    // carry the player along with the platform they're standing on
    if (wasOnGround && this.groundPlatform && !this.groundPlatform.gone) {
      this.x += this.groundPlatform.deltaX || 0;
      this.y += this.groundPlatform.deltaY || 0;
    }

    const impactVy = this.vy; // fall speed at the moment of collision, before it's zeroed below

    const wasPounding = this.poundState === 'fall';
    this.x += (this.vx + this.carryX) * dt;
    this.y += this.vy * dt;
    this.onGround = false;
    this.groundPlatform = null;

    this._resolveCollisions(world, prevX, prevY);
    this._senseWalls(world);

    if (this.onGround) {
      this.usedAirJump = false;
      this.usedAirDash = false;
      if (wasPounding) {
        this.poundState = null;
        this.poundLandedThisFrame = true;
        this.squash = -0.55;
      }
      if (!wasOnGround) {
        this.landedThisFrame = true;
        // Harder landings squash more — a light hop barely registers, a long
        // fall reads as a real impact. Clamped so it never gets cartoonish.
        this.squash = -clamp(impactVy / 1500, 0.18, 0.5);
      }
    }

    // Squash & stretch decays back toward neutral every frame regardless of
    // what triggered it, independent of the branches above.
    this.squash *= Math.max(0, 1 - dt * 11);

    // --- invulnerability ---
    if (this.invulnerable && !this.isDashing) {
      this.invulnTime -= dt;
      if (this.invulnTime <= 0) this.invulnerable = false;
    }

    // --- animation state ---
    this.animTime += dt;
    if (this.isDashing) this.animState = 'dash';
    else if (this.pounding) this.animState = 'pound';
    else if (this.wallSliding) this.animState = 'wall';
    else if (!this.onGround) this.animState = this.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(this.vx) > 20) this.animState = 'run';
    else this.animState = 'idle';
  }

  _resolveCollisions(world, prevX, prevY) {
    const prevBottom = prevY + this.h;
    const EPS = 0.6;

    for (const platform of world.platforms) {
      if (platform.gone || platform.solid === false) continue;
      const px = platform.x, py = platform.y, pw = platform.w, ph = platform.h;

      const overlapX = Math.min(this.x + this.w, px + pw) - Math.max(this.x, px);
      const overlapY = Math.min(this.y + this.h, py + ph) - Math.max(this.y, py);
      if (overlapX <= 0 || overlapY <= 0) continue;

      // a block that just became solid around the player lets them out
      // instead of trapping them (see Platform.ghostFor)
      if (platform.ghost === this) continue;

      const cameFromAbove = prevBottom <= py + EPS + Math.max(0, platform.deltaY || 0) && this.vy >= 0;
      const cameFromBelow = prevY >= py + ph - EPS && this.vy <= 0;

      // one-way ledges only hold from above
      if (platform.oneway && !cameFromAbove) continue;

      // the pound goes straight through cracked blocks
      if (cameFromAbove && this.poundState === 'fall' && (platform.breakable || platform.crumble)) {
        platform.shatter?.();
        this.poundBroke.push(platform);
        continue;
      }

      if (cameFromAbove) {
        this.y = py - this.h;
        if (platform.spring) {
          const pounded = this.poundState === 'fall';
          this.poundState = null;
          this.vy = pounded ? SPRING_VELOCITY * 1.2 : SPRING_VELOCITY;
          this.onGround = false;
          this.usedAirJump = false; // a bounce refreshes the air-jump, same as touching solid ground
          this.usedAirDash = false;
          this.squash = 0.42;
          this.springBouncedThisFrame = true;
          this.springGrace = 0.3;
          platform.triggerBounce?.();
        } else {
          this.vy = 0;
          this.onGround = true;
          this.groundPlatform = platform;
          platform.triggerCrumble?.();
          platform.onStand?.(this);
        }
      } else if (cameFromBelow) {
        this.y = py + ph;
        if (this.vy < 0) this.vy = 0;
      } else if (platform.oneway) {
        continue;
      } else if (overlapX < overlapY) {
        this.x = prevX + this.w / 2 < px + pw / 2 ? px - this.w : px + pw;
        if (this.isDashing) { this.isDashing = false; this.dashTime = 0; }
        this.vx = 0;
      } else if (this.y < py) {
        this.y = py - this.h;
        this.vy = 0;
        this.onGround = true;
        this.groundPlatform = platform;
        platform.triggerCrumble?.();
      } else {
        this.y = py + ph;
        if (this.vy < 0) this.vy = 0;
      }
    }
  }

  /** Is there a wall right next to the player (and which side)? Only solid
   * blocks count: springs, one-way ledges and toggles that are switched off
   * are not something to cling to. */
  _senseWalls(world) {
    const prev = this.wallDir;
    this.wallDir = 0;
    if (this.onGround || !this.abilities.wallJump) { if (this.onGround) this.wallCoyote = 0; return; }
    const top = this.y + 8, bottom = this.y + this.h - 10;
    for (const p of world.platforms) {
      if (p.gone || p.solid === false || p.spring || p.oneway || p.ghost === this) continue;
      if (p.y >= bottom || p.y + p.h <= top) continue;
      if (Math.abs(p.x - (this.x + this.w)) <= WALL_REACH) { this.wallDir = 1; break; }
      if (Math.abs(p.x + p.w - this.x) <= WALL_REACH) { this.wallDir = -1; break; }
    }
    if (this.wallDir !== 0) this.lastWallDir = this.wallDir;
    else if (prev !== 0) this.wallCoyote = WALL_COYOTE;
  }

  get bounds() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  /** Slightly inset hit-test box used when checking incoming damage. Platform
   * collision, collectibles, checkpoints and the goal all keep using the
   * full `bounds` (precise footing, generous pickups) — only "does this hurt
   * me" gets a small margin, matching the same forgiveness given to enemies/
   * hazards/projectiles on their side of the same check. */
  get hurtBounds() {
    const insetX = this.w * 0.12;
    const insetY = this.h * 0.08;
    return { x: this.x + insetX, y: this.y + insetY, w: this.w - insetX * 2, h: this.h - insetY * 2 };
  }

  /** The plasma blade's active hit-test box: a wedge extending forward from
   * the player in whichever direction they're facing, only meaningful while
   * isAttacking is true. Reaches further than hurtBounds/bounds — the whole
   * point of a melee weapon is not having to stand directly on the enemy. */
  get meleeBounds() {
    const cx = this.x + this.w * 0.5;
    const x = this.facing > 0 ? cx : cx - MELEE_REACH;
    return { x, y: this.y + this.h * 0.08, w: MELEE_REACH, h: this.h * 0.86 };
  }
}

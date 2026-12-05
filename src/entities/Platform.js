// A block of terrain. Every kind is a rectangle the player collides with on
// all sides (except one-way ledges, which only hold from above):
//   solid       plain terrain
//   moving      slides on a sine along x or y (moving: {axis, range, speed, phase})
//   crumble     gives way 0.45 s after the player lands on it
//   spring      bounce pad
//   breakable   cracked block: the ground pound shatters it
//   oneway      thin ledge you can jump up through
//   toggle      rhythm block, group 'A' or 'B' (LevelRuntime switches `solid`)
//   conveyor    moves whoever stands on it (px/s, negative = left)
//   crusher     heavy block that waits, shakes, slams down `travel` px, rises back

const CRUSH_SHAKE = 0.55;
const CRUSH_FALL_SPEED = 950;
const CRUSH_RISE_SPEED = 110;
const CRUSH_REST = 0.9;

export class Platform {
  constructor({ x, y, w, h, moving = null, crumble = false, spring = false, breakable = false, oneway = false, toggle = null, conveyor = 0, crusher = null }) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.baseX = x; this.baseY = y;
    this.moving = moving; // { axis: 'x'|'y', range, speed, phase }
    this.crumble = crumble;
    this.crumbleTimer = null;
    this.gone = false;
    this._t = moving?.phase ?? 0;
    this.deltaX = 0;
    this.deltaY = 0;

    // Spring/bounce pad: launches the player back into the air instead of
    // letting them stand on it. bounceTime drives a brief squash-down visual.
    this.spring = spring;
    this.bounceTime = 0;

    this.breakable = breakable;
    this.broken = false;
    this.oneway = oneway;
    this.conveyor = conveyor || 0;

    // rhythm blocks: LevelRuntime flips `solid` and `warn`
    this.toggle = toggle;
    this.solid = toggle ? toggle === 'A' : true;
    this.warn = false;
    this.ghost = null;

    // crusher state machine: rest (at the top) → shake → fall → impact → rise
    this.crusher = crusher;
    if (crusher) {
      this.crushState = 'rest';
      this.crushTime = -(crusher.phase || 0);
      this.justSlammed = false;
    }
  }

  update(dt) {
    const prevX = this.x;
    const prevY = this.y;

    if (this.moving && !this.gone) {
      this._t += dt * this.moving.speed;
      const offset = Math.sin(this._t) * this.moving.range;
      if (this.moving.axis === 'x') this.x = this.baseX + offset;
      else this.y = this.baseY + offset;
    }
    if (this.crusher) this._updateCrusher(dt);
    if (this.crumbleTimer !== null) {
      this.crumbleTimer -= dt;
      if (this.crumbleTimer <= 0) this.gone = true;
    }
    if (this.bounceTime > 0) this.bounceTime -= dt;

    this.deltaX = this.x - prevX;
    this.deltaY = this.y - prevY;
  }

  _updateCrusher(dt) {
    const c = this.crusher;
    this.justSlammed = false;
    this.crushTime += dt;
    switch (this.crushState) {
      case 'rest':
        if (this.crushTime >= c.wait) { this.crushState = 'shake'; this.crushTime = 0; }
        break;
      case 'shake':
        if (this.crushTime >= CRUSH_SHAKE) { this.crushState = 'fall'; this.crushTime = 0; }
        break;
      case 'fall':
        this.y = Math.min(this.baseY + c.travel, this.y + CRUSH_FALL_SPEED * dt);
        if (this.y >= this.baseY + c.travel) { this.crushState = 'impact'; this.crushTime = 0; this.justSlammed = true; }
        break;
      case 'impact':
        if (this.crushTime >= CRUSH_REST) { this.crushState = 'rise'; this.crushTime = 0; }
        break;
      case 'rise':
        this.y = Math.max(this.baseY, this.y - CRUSH_RISE_SPEED * dt);
        if (this.y <= this.baseY) { this.crushState = 'rest'; this.crushTime = 0; }
        break;
      default:
        break;
    }
  }

  /** The strip under a falling crusher that hurts. */
  get crushZone() {
    if (!this.crusher || this.crushState !== 'fall') return null;
    return { x: this.x + 4, y: this.y + this.h - 6, w: this.w - 8, h: 14 };
  }

  get shaking() {
    return this.crusher ? this.crushState === 'shake' : false;
  }

  triggerCrumble() {
    if (this.crumble && this.crumbleTimer === null) this.crumbleTimer = 0.45;
  }

  /** The ground pound goes through: a cracked block breaks for good, a
   * crumbling one gives way at once. */
  shatter() {
    if (this.breakable) { this.gone = true; this.broken = true; }
    else if (this.crumble) { this.gone = true; this.crumbleTimer = null; }
  }

  triggerBounce() {
    this.bounceTime = 0.28;
  }

  /** 0..1 squash progress for the spring's compress-then-release visual. */
  get bounceSquash() {
    if (this.bounceTime <= 0) return 0;
    return this.bounceTime / 0.28;
  }

  /** Restores a crumbling platform to its pristine state (and a crusher to
   * its rest position). Used when the player respawns at a checkpoint without
   * the level fully reloading. Broken cracked blocks stay broken. */
  reset() {
    if (this.crumble) {
      this.gone = false;
      this.crumbleTimer = null;
    }
  }

  get shakeAmount() {
    if (this.crumbleTimer === null) return 0;
    return (1 - this.crumbleTimer / 0.45) * 3;
  }
}

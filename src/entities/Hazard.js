// Environmental hazards. Every timed one warns before it switches on, so a
// hit is always something the player could have seen coming:
//   spikes     always dangerous
//   laser      gate that toggles on a timer (blinks before switching on)
//   geyser     Gamma's fire vents: bubble, then erupt up the whole column
//   lightning  Omega's storm: a marker on the ground, then the strike. With
//              `track` the column is picked where the player stands when the
//              warning starts (inside the hazard's rectangle), then stays put.
// Timing: every `cycle` seconds the hazard is active for the first
// cycle x activeRatio seconds, and warns for the last WARN[type] seconds.

const WARN = { laser: 0.35, geyser: 0.8, lightning: 1.0 };
const STRIKE_W = 40;

export class Hazard {
  constructor({ x, y, w, h, type = 'spikes', cycle = 2.4, activeRatio = 0.55, phase = 0, track = false }) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    this.type = type;
    this.cycle = cycle;
    this.activeRatio = activeRatio;
    this.t = phase;
    this.track = track;
    this.strikeX = x + w / 2;
    this._wasWarning = false;
    this.justActivated = false;
  }

  update(dt, player = null) {
    if (this.type === 'spikes') return;
    const wasActive = this.active;
    this.t += dt;
    const warning = this.telegraph;
    if (warning && !this._wasWarning && this.track && player) {
      const cx = player.x + player.w / 2;
      this.strikeX = Math.max(this.x + STRIKE_W / 2, Math.min(this.x + this.w - STRIKE_W / 2, cx));
    }
    this._wasWarning = warning;
    this.justActivated = !wasActive && this.active;
  }

  get active() {
    if (this.type === 'spikes') return true;
    const local = this.t % this.cycle;
    return local < this.cycle * this.activeRatio;
  }

  get telegraph() {
    const warn = WARN[this.type];
    if (!warn) return false;
    const local = this.t % this.cycle;
    return local >= this.cycle - warn;
  }

  /** 0..1 through the warning (for the art). */
  get warnProgress() {
    const warn = WARN[this.type];
    if (!warn) return 0;
    const local = this.t % this.cycle;
    return Math.max(0, Math.min(1, (local - (this.cycle - warn)) / warn));
  }

  /** Seconds since this activation began (for the art). */
  get activeTime() {
    return this.t % this.cycle;
  }

  get bounds() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  /** The column the lightning hits. */
  get strikeBounds() {
    if (this.type !== 'lightning' || !this.track) return this.bounds;
    return { x: this.strikeX - STRIKE_W / 2, y: this.y, w: STRIKE_W, h: this.h };
  }

  /** Inset hit-test box used for damage. Spikes are drawn as a row of
   * triangular teeth with empty notches between them and a bare sliver at
   * each end — the full rectangle claims those empty corners too, which
   * reads as an unfair hit when the player only grazes the very edge. */
  get hurtBounds() {
    if (this.type === 'spikes') {
      const insetX = this.w * 0.12;
      const insetY = this.h * 0.3; // teeth taper to a point near the top
      return { x: this.x + insetX, y: this.y + insetY, w: this.w - insetX * 2, h: this.h - insetY };
    }
    if (this.type === 'lightning') {
      const b = this.strikeBounds;
      return { x: b.x + 8, y: b.y, w: b.w - 16, h: b.h };
    }
    if (this.type === 'geyser') return { x: this.x + 6, y: this.y, w: this.w - 12, h: this.h };
    return this.bounds;
  }
}

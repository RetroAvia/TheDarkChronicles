export class Goal {
  constructor({ x, y, hidden = false }) {
    this.x = x; this.y = y;
    /** A placeholder exit (levels that end in a boss arena): never drawn. */
    this.hidden = hidden;
    this.w = 40; this.h = 70;
    this.t = 0;
  }

  update(dt) {
    this.t += dt;
  }
}

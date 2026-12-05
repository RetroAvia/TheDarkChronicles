export class Collectible {
  constructor({ x, y }) {
    this.x = x; this.y = y;
    this.w = 20; this.h = 20;
    this.collected = false;
    this.bobPhase = Math.random() * Math.PI * 2;
    this.spin = 0;
  }

  update(dt) {
    this.bobPhase += dt * 2.4;
    this.spin += dt * 1.6;
  }

  get renderY() {
    return this.y + Math.sin(this.bobPhase) * 5;
  }
}

/** A hidden RetroAvia token: three per level, each collected once for good
 * (the save remembers which), spent on skins in the wardrobe. `id` is its
 * index in the level (0-2). */
export class Token extends Collectible {
  constructor({ x, y, id = 0 }) {
    super({ x, y });
    this.w = 22; this.h = 22;
    this.id = id;
    this.owned = false;   // already collected on an earlier run
  }

  get renderY() {
    return this.y + Math.sin(this.bobPhase * 0.8) * 3;
  }
}

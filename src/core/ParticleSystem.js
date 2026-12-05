import { randRange } from '../utils/math.js';
import { GFX } from './quality.js';
import { drawText } from '../gfx/PixelText.js';

const MAX_PARTICLES = 420;
// Dropping one particle per spawn with shift() re-indexes the whole array
// every single time the cap is hit — exactly when the system is already
// under load. Trimming a block at a time amortises that to ~1/32 as often.
const TRIM_BLOCK = 32;

export class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  /** Burst sizes scale with the quality tier (see core/quality.js), so the
   * low tier thins every effect instead of only killing the glow. */
  _count(n) {
    return Math.max(1, Math.round(n * GFX.particles));
  }

  _spawn(p) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.splice(0, TRIM_BLOCK);
    this.particles.push(p);
  }

  emit(preset, x, y, opts = {}) {
    switch (preset) {
      case 'dust':
        for (let i = 0; i < this._count(4); i++) {
          this._spawn({
            x: x + randRange(-4, 4), y: y + randRange(-2, 2),
            vx: randRange(-30, 30) * (opts.dir || 1), vy: randRange(-40, -10),
            life: 0, maxLife: randRange(0.25, 0.45), size: randRange(2, 4),
            color: 'rgba(255,255,255,0.5)', gravity: 260, shape: 'circle'
          });
        }
        break;
      case 'jump':
        for (let i = 0; i < this._count(8); i++) {
          this._spawn({
            x, y, vx: randRange(-60, 60), vy: randRange(10, 60),
            life: 0, maxLife: randRange(0.3, 0.5), size: randRange(2, 4),
            color: opts.color || 'rgba(0,212,255,0.7)', gravity: 200, shape: 'circle'
          });
        }
        break;
      case 'sparkle':
        for (let i = 0; i < this._count(14); i++) {
          const a = randRange(0, Math.PI * 2);
          const speed = randRange(60, 180);
          this._spawn({
            x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            life: 0, maxLife: randRange(0.35, 0.7), size: randRange(2, 5),
            color: opts.color || 'rgba(0,255,136,0.9)', gravity: 40, shape: 'star'
          });
        }
        break;
      case 'explosion':
        for (let i = 0; i < this._count(26); i++) {
          const a = randRange(0, Math.PI * 2);
          const speed = randRange(80, 320);
          this._spawn({
            x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            life: 0, maxLife: randRange(0.4, 0.9), size: randRange(2, 6),
            color: opts.color || 'rgba(255,59,59,0.85)', gravity: 160, shape: 'circle'
          });
        }
        break;
      case 'portal':
        for (let i = 0; i < this._count(3); i++) {
          const a = randRange(0, Math.PI * 2);
          const r = randRange(10, 34);
          this._spawn({
            x: x + Math.cos(a) * r, y: y + Math.sin(a) * r,
            vx: -Math.cos(a) * 30, vy: -Math.sin(a) * 30 - 20,
            life: 0, maxLife: randRange(0.5, 0.9), size: randRange(2, 4),
            color: opts.color || 'rgba(139,92,246,0.8)', gravity: -20, shape: 'circle'
          });
        }
        break;
      case 'vortexIn':
        // Sucked toward a fixed target point rather than flying free —
        // update() gives these an accelerating pull instead of gravity.
        this._spawn({
          x, y, vx: 0, vy: 0,
          targetX: opts.targetX, targetY: opts.targetY,
          life: 0, maxLife: randRange(0.5, 0.85), size: randRange(2, 5),
          color: opts.color || 'rgba(139,92,246,0.85)', gravity: 0, shape: opts.shape || 'circle',
          vortex: true
        });
        break;
      case 'ember':
        // Slow drifting embers for the boss-arena atmosphere — rises gently
        // and fades, unlike every other preset which falls.
        this._spawn({
          x, y, vx: randRange(-8, 8), vy: randRange(-30, -14),
          life: 0, maxLife: randRange(1.6, 2.6), size: randRange(1.5, 3),
          color: opts.color || 'rgba(255,110,70,0.5)', gravity: -6, shape: 'circle'
        });
        break;
      case 'hit':
        for (let i = 0; i < this._count(10); i++) {
          const a = randRange(0, Math.PI * 2);
          this._spawn({
            x, y, vx: Math.cos(a) * randRange(40, 140), vy: Math.sin(a) * randRange(40, 140),
            life: 0, maxLife: randRange(0.25, 0.4), size: randRange(2, 4),
            color: 'rgba(255,107,53,0.85)', gravity: 120, shape: 'circle'
          });
        }
        break;
      case 'slash':
        // Biased into a forward cone (opts.dir: ±1) instead of a full burst —
        // reads as a quick directional swing rather than an omnidirectional pop.
        for (let i = 0; i < this._count(10); i++) {
          const baseAngle = opts.dir > 0 ? 0 : Math.PI;
          const a = baseAngle + randRange(-0.5, 0.5);
          const speed = randRange(120, 260);
          this._spawn({
            x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 30,
            life: 0, maxLife: randRange(0.15, 0.3), size: randRange(2, 4),
            color: opts.color || 'rgba(120,220,255,0.9)', gravity: 200, shape: 'star'
          });
        }
        break;
      case 'shockwave':
        // The ground pound's ring: two flat fans of sparks skimming the floor.
        for (let i = 0; i < this._count(16); i++) {
          const dir = i % 2 ? 1 : -1;
          this._spawn({
            x: x + dir * randRange(4, 12), y: y - randRange(0, 6),
            vx: dir * randRange(160, 340), vy: randRange(-60, -10),
            life: 0, maxLife: randRange(0.22, 0.4), size: randRange(2, 4),
            color: opts.color || 'rgba(255,210,63,0.85)', gravity: 300, shape: i % 3 ? 'circle' : 'star'
          });
        }
        break;
      case 'wind':
        // A single streak drifting with an air current (see Game: zones).
        this._spawn({
          x, y, vx: opts.vx || 0, vy: opts.vy || -160,
          life: 0, maxLife: randRange(0.4, 0.8), size: randRange(2, 3),
          color: opts.color || 'rgba(200,255,230,0.5)', gravity: 0, shape: 'circle'
        });
        break;
      case 'text':
        // A short floating label ("+100", "+50") — never thinned by the
        // quality tier, since it carries information rather than decoration.
        this._spawn({
          x, y, vx: 0, vy: -46, text: String(opts.text ?? ''),
          life: 0, maxLife: 0.85, size: 0,
          color: opts.color || '#ffffff', gravity: 30, shape: 'text'
        });
        break;
      default:
        break;
    }
  }

  update(dt) {
    const list = this.particles;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        // Swap-remove: O(1) instead of splice()'s O(n) shuffle. Draw order
        // among particles is irrelevant, so nothing visible changes.
        list[i] = list[list.length - 1];
        list.pop();
        continue;
      }
      if (p.vortex) {
        // Accelerating pull toward a fixed point — the "sucked into the
        // black hole" motion, distinct from the free-flight gravity below.
        const dx = p.targetX - p.x, dy = p.targetY - p.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const t = p.life / p.maxLife;
        const speed = 160 + t * 520;
        p.x += (dx / dist) * speed * dt;
        p.y += (dy / dist) * speed * dt;
      } else {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }
  }

  /**
   * Draws on the art buffer (1 art px = 2 world units): every particle is a
   * crisp square that shrinks as it fades, sparkles are small plus signs,
   * and floating scores use the pixel font with a dark outline.
   */
  render(ctx, R) {
    for (const p of this.particles) {
      if (p.text) continue; // floating labels go on top, see below
      const t = p.life / p.maxLife;
      const size = Math.max(1, Math.round((p.size / 2) * (1 - t * 0.6)));
      const x = R.toArtX(p.x), y = R.toArtY(p.y);
      ctx.globalAlpha = Math.max(0, 1 - t * t);
      ctx.fillStyle = p.color;
      if (p.shape === 'star' && size >= 2) {
        ctx.fillRect(x - size, y, size * 2 + 1, 1);
        ctx.fillRect(x, y - size, 1, size * 2 + 1);
      } else {
        ctx.fillRect(x - (size >> 1), y - (size >> 1), size, size);
      }
    }
    // Floating score labels ("+100"), drawn last so they read over the burst.
    for (const p of this.particles) {
      if (!p.text) continue;
      const t = p.life / p.maxLife;
      ctx.globalAlpha = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
      drawText(ctx, p.text, R.toArtX(p.x), R.toArtY(p.y) - 9, { color: p.color, outline: '#0a0812', align: 'center' });
    }
    ctx.globalAlpha = 1;
  }

  clear() {
    this.particles.length = 0;
  }
}

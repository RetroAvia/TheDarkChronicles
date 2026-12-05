// The illustrated map of the eight dimensions (menu → Play).
//
// A strip of deep space with eight floating islands, one per dimension,
// each cut from that dimension's own terrain and carrying its crystal; a
// dotted route joins them. Boss dimensions fly a skull, reward dimensions a
// gift; locked ones are dark with a padlock. The hero stands on the
// dimension the player is up to, and a blinking frame marks the selection.
// Everything is drawn with the game's sprites at art resolution (1 art
// pixel = 1 canvas pixel, scaled up crisp by CSS).

import { getWorld } from '../art/palette.js';
import { toCss } from '../gfx/Bitmap.js';
import { drawText } from '../gfx/PixelText.js';

export const MAP_W = 288;
export const MAP_H = 118;

/** Island centres (top of the island surface), left to right. */
export const MAP_NODES = [
  [24, 72], [58, 42], [92, 74], [126, 40], [160, 72], [194, 40], [228, 74], [263, 44]
];
const ISLAND_W = 26;

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export class MapPainter {
  /** @param {import('./ScenePainter.js').ScenePainter} painter */
  constructor(painter) {
    this.painter = painter;
    this.art = painter.art;
    this._bg = null;
    this._islands = new Map();
  }

  _background() {
    if (this._bg) return this._bg;
    const c = document.createElement('canvas');
    c.width = MAP_W; c.height = MAP_H;
    const ctx = c.getContext('2d');
    // banded sky, dark at the top, a violet haze near the bottom
    const bands = ['#05061a', '#070922', '#0a0c2c', '#0d1036', '#12143f', '#181848', '#1f1a50'];
    const bh = Math.ceil(MAP_H / bands.length);
    bands.forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(0, i * bh, MAP_W, bh); });
    // ordered dither between the bands
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (let y = 0; y < MAP_H; y += 2) for (let x = (y / 2) % 2; x < MAP_W; x += 4) ctx.fillRect(x, y, 1, 1);
    // a nebula drifting across, in the colours of the eight worlds
    const r = rng(42);
    ['#00c2ef', '#00d98a', '#ff6b35', '#ffd23f', '#28c8ff', '#c15cff', '#ffb838', '#ff3b3b'].forEach((col, i) => {
      ctx.fillStyle = col;
      for (let k = 0; k < 70; k++) {
        const cx = MAP_NODES[i][0] + (r() - 0.5) * 40, cy = MAP_NODES[i][1] - 6 + (r() - 0.5) * 34;
        ctx.globalAlpha = 0.035 + r() * 0.04;
        const s = 2 + Math.floor(r() * 4);
        ctx.fillRect(Math.round(cx), Math.round(cy), s, s);
      }
    });
    ctx.globalAlpha = 1;
    // stars
    for (let k = 0; k < 90; k++) {
      ctx.fillStyle = r() < 0.2 ? '#8cf4ff' : '#cfd6ff';
      ctx.globalAlpha = 0.35 + r() * 0.6;
      ctx.fillRect(Math.floor(r() * MAP_W), Math.floor(r() * MAP_H), 1, 1);
    }
    ctx.globalAlpha = 1;
    this._bg = c;
    return c;
  }

  /** A floating island in a dimension's terrain: its slab and a rocky keel. */
  _island(key, dark) {
    const id = `${key}/${dark ? 1 : 0}`;
    let s = this._islands.get(id);
    if (s) return s;
    const world = getWorld(key);
    const slab = this.art.slab({ x: key.length * 131, y: 7, w: ISLAND_W * 2, h: 20 }, key);
    const c = document.createElement('canvas');
    c.width = ISLAND_W; c.height = 22;
    const ctx = c.getContext('2d');
    // keel: a tapering rock under the slab
    const g = world.ground.map(toCss);
    for (let y = 0; y < 12; y++) {
      const half = Math.max(1, Math.round((ISLAND_W / 2 - 2) * (1 - y / 12) ** 1.3));
      ctx.fillStyle = y < 3 ? g[2] : y < 7 ? g[1] : g[0];
      ctx.fillRect(ISLAND_W / 2 - half, 9 + y, half * 2, 1);
      if (y % 3 === 1 && half > 3) { ctx.fillStyle = g[3]; ctx.fillRect(ISLAND_W / 2 - half + 2, 9 + y, 1, 1); }
    }
    ctx.drawImage(slab.canvas, 0, 0);
    if (dark) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(6,6,18,0.72)';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalCompositeOperation = 'source-over';
    }
    s = { canvas: c, w: c.width, h: c.height };
    this._islands.set(id, s);
    return s;
  }

  /**
   * @param {CanvasRenderingContext2D} ctx  a MAP_W x MAP_H canvas
   * @param {object} st
   * @param {Array<{key:string, unlocked:boolean, done:boolean, stars:number, boss:boolean, reward:boolean}>} st.nodes
   * @param {number} st.current   index of the dimension the player is up to
   * @param {number} st.selected  index of the selected dimension
   * @param {object|null} st.skin the hero's skin
   * @param {number} st.time      seconds (0 and constant with reduced motion)
   */
  draw(ctx, { nodes, current, selected, skin = null, time = 0 }) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this._background(), 0, 0);
    const bob = (i) => Math.round(Math.sin(time * 1.3 + i * 1.7) * 1.4);

    // the route
    for (let i = 0; i < nodes.length - 1; i++) {
      const [x0, y0] = MAP_NODES[i], [x1, y1] = MAP_NODES[i + 1];
      const lit = nodes[i + 1].unlocked;
      const steps = Math.round(Math.hypot(x1 - x0, y1 - y0) / 4);
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        const x = x0 + (x1 - x0) * t, y = y0 + 6 + (y1 - y0) * t + Math.sin(t * Math.PI) * 5;
        const march = lit && (Math.floor(time * 6) + k) % 4 === 0;
        ctx.fillStyle = lit ? (march ? '#ffffff' : '#ffd23f') : '#343a70';
        ctx.fillRect(Math.round(x), Math.round(y), lit ? 2 : 1, lit ? 2 : 1);
      }
    }

    nodes.forEach((n, i) => {
      const [cx, cy] = MAP_NODES[i];
      const y = cy + bob(i);
      const w = this.art.world(n.key);
      const island = this._island(n.key, !n.unlocked);
      ctx.drawImage(island.canvas, Math.round(cx - island.w / 2), y);
      if (n.unlocked) {
        // the dimension's crystal floats over the island
        const glowA = 0.45 + 0.2 * Math.sin(time * 3 + i);
        this.painter._glow(ctx, w.glowCrystal, cx + 7, y - 9, glowA);
        w.crystal.draw(ctx, 'spin', Math.floor(time * 8 + i * 3), cx + 7, y - 7);
      } else {
        this.painter.icon('lock', '#5a6090').draw(ctx, cx - 5, y - 13);
      }
      // badges: a skull for the boss dimensions, a gift for the rewards
      let bx = cx - 12;
      if (n.boss) { this.painter.icon('skull', n.unlocked ? '#ff5c6c' : '#3b3f68').draw(ctx, bx, y - 26); bx += 11; }
      if (n.reward) this.painter.icon('gift', n.unlocked ? '#ffd23f' : '#3b3f68').draw(ctx, bx, y - 26);
      // number and the three stars under the island
      drawText(ctx, String(i + 1), cx, y + 22, { color: n.unlocked ? '#f4f1ff' : '#4a4f80', outline: '#05061a', align: 'center' });
      if (n.unlocked) {
        for (let k = 0; k < 3; k++) {
          ctx.fillStyle = k < n.stars ? '#ffd23f' : '#2c3162';
          const sx = cx - 7 + k * 5, sy = y + 34;
          ctx.fillRect(sx + 1, sy, 1, 3); ctx.fillRect(sx, sy + 1, 3, 1);
        }
      }
    });

    // the hero on the dimension the player is up to
    if (nodes[current]) {
      const [hx, hy] = MAP_NODES[current];
      const key = nodes[current].key;
      const sheet = this.art.hero(key, skin);
      sheet.draw(ctx, 'idle', Math.floor(time * 3), hx - 4, hy + bob(current) + 1, false);
    }

    // selection frame: four blinking corners
    if (nodes[selected] && (Math.floor(time * 2.5) % 2 === 0 || time === 0)) {
      const [sx, sy] = MAP_NODES[selected];
      const y = sy + bob(selected);
      const L = sx - 17, R = sx + 16, T = y - 30, B = y + 39;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(L, T, 4, 1); ctx.fillRect(L, T, 1, 4);
      ctx.fillRect(R - 3, T, 4, 1); ctx.fillRect(R, T, 1, 4);
      ctx.fillRect(L, B, 4, 1); ctx.fillRect(L, B - 3, 1, 4);
      ctx.fillRect(R - 3, B, 4, 1); ctx.fillRect(R, B - 3, 1, 4);
    }
  }
}

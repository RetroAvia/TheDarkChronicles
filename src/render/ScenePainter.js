// Paints the playfield on the art buffer: terrain, props, enemies, bosses,
// the hero, projectiles, particles and the full-screen effects. Reads game
// state, never changes it.
//
// Every world position goes through R.toArtX/toArtY (renderer), which snaps
// it to the art grid relative to the camera's whole-pixel position.

import { ArtLibrary } from './ArtLibrary.js';
import { BackdropPainter } from './BackdropPainter.js';
import { drawText, measureText, wrapText, FONT_METRICS } from '../gfx/PixelText.js';
import { lang } from '../i18n/index.js';
import { Bitmap, rgba } from '../gfx/Bitmap.js';
import { Sprite } from '../gfx/SpriteSheet.js';
import { ICONS, EMOJI_ICON } from '../art/icons.js';
import { getWorld, BASE } from '../art/palette.js';
import { GFX } from '../core/quality.js';

const PX = 2;
const VORTEX = rgba('#8b5cf6');

const BOSS_STATE = {
  patrol: 'idle', telegraph: 'telegraph', attack: 'attack',
  chargeTelegraph: 'chargeTell', charge: 'charge', vulnerable: 'vulnerable', defeated: 'idle',
  recover: 'idle', fade: 'chargeTell', appear: 'chargeTell'
};
/** Glow radius (art px) around each boss. */
const BOSS_GLOW_R = { entity: 38, keeper: 24, wind: 34, weaver: 30 };
const BOSS_GLOW = {
  idle: '#ff2d4a', telegraph: '#f4f4ff', attack: '#ff3b2e', chargeTell: '#f4f4ff', charge: '#ff3b2e', vulnerable: '#7dffb0'
};

export class ScenePainter {
  constructor() {
    this.art = new ArtLibrary();
    this.backdrop = new BackdropPainter();
    this._icons = new Map();
    this._rings = new Map();
    this._signs = new Map();
    /** The skin the hero wears (world/skins.js); null = classic. */
    this.skin = null;
  }

  /** Bakes a dimension's art ahead of time (called on level load). */
  prepare(key) {
    this.art.world(key);
    this.art.shared();
  }

  /** Bakes every block of a level (main room and arena) at load time, so a
   * big rock mass never costs a frame the first time it scrolls into view. */
  prebake(level, key, arenaKey = key) {
    for (const p of level._platforms || []) if (!p.spring) this.art.slab(p, key);
    for (const p of level.arenaPlatforms || []) if (!p.spring) this.art.slab(p, arenaKey);
  }

  // ------------------------------------------------------------- helpers

  _icon(name, color, outline = '#0a0812') {
    const key = `${name}/${color}/${outline}`;
    let s = this._icons.get(key);
    if (s) return s;
    const icon = ICONS[name] || ICONS.question;
    const b = new Bitmap(icon.w + 2, icon.h + 2);
    const main = rgba(color), hi = rgba('#ffffff');
    icon.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '#') b.set(x + 1, y + 1, main);
        else if (row[x] === '+') b.set(x + 1, y + 1, hi);
      }
    });
    s = new Sprite(outline ? b.outlined(rgba(outline)) : b);
    this._icons.set(key, s);
    return s;
  }

  /** A 9x9 interface icon as a canvas sprite (outlined), for other painters. */
  icon(name, color, outline = '#0a0812') {
    return this._icon(name, color, outline);
  }

  _glow(ctx, sprite, x, y, alpha = 1) {
    if (!GFX.glow || alpha <= 0) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, alpha);
    sprite.draw(ctx, x, y);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------ backdrop

  drawBackdrop(ctx, R, key, camX, camY, time) {
    this.backdrop.drawBack(ctx, key, R.artW, R.artH, camX, camY, time);
  }

  drawForeground(ctx, R, key, camX, camY, time) {
    this.backdrop.drawFront(ctx, key, R.artW, R.artH, camX, camY, time);
  }

  // ------------------------------------------------------------- terrain

  platform(ctx, R, p, key, time = 0) {
    if (p.gone) return;
    if (!R.visible(p.x, p.y, p.w, p.h, 30)) return;
    if (p.spring) {
      const w = this.art.world(key);
      const sq = p.bounceSquash;
      const anim = sq > 0.5 ? 'squash' : sq > 0 ? 'stretch' : 'rest';
      const sheet = this.art.spring(p, key) || w.spring;
      sheet.draw(ctx, anim, 0, R.toArtX(p.x), R.toArtY(p.y));
      return;
    }
    const s = this.art.slab(p, key);
    let dx = 0, dy = 0;
    const crumbling = p.crumbleTimer !== null;
    if (crumbling) {
      const amt = p.shakeAmount / PX;
      dx = Math.round((Math.random() - 0.5) * amt * 2);
      dy = Math.round((Math.random() - 0.5) * amt);
    }
    if (p.shaking && !GFX.reduceMotion) dx = Math.floor(time * 40) % 2 ? 1 : -1;
    const x = R.toArtX(p.x) - s.ax + dx;
    const y = R.toArtY(p.y) - s.ay + dy;
    if (p.toggle) {
      // switched off: a dotted frame; about to switch: blink
      const blink = p.warn && Math.floor(time * 12) % 2 === 0;
      if (p.solid) {
        if (blink) ctx.globalAlpha = 0.45;
        ctx.drawImage(s.canvas, x, y);
      } else {
        ctx.drawImage(s.offCanvas, x, y);
        if (blink) { ctx.globalAlpha = 0.3; ctx.drawImage(s.canvas, x, y); }
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (crumbling && Math.floor(p.crumbleTimer * 20) % 2 === 0) ctx.globalAlpha = 0.72;
    ctx.drawImage(s.canvas, x, y);
    ctx.globalAlpha = 1;
    if (p.conveyor) this._belt(ctx, x + s.ax, y + s.ay, Math.round(p.w / PX), p.conveyor, time, key);
    if (p.crusher && p.crushState !== 'rest' && p.crushState !== 'rise') {
      // a shadow on whatever is below, growing as it falls
      const w = this.art.world(key);
      ctx.fillStyle = w.pal.hex.accent;
      ctx.globalAlpha = p.crushState === 'shake' ? 0.5 : 0.8;
      ctx.fillRect(x + 2, y + s.h + 1, s.w - 4, 1);
      ctx.globalAlpha = 1;
    }
  }

  /** Conveyor chevrons scrolling along the belt, in the direction it runs. */
  _belt(ctx, x, y, w, speed, time, key) {
    const color = this.art.world(key).pal.hex.accentLight;
    const dir = speed > 0 ? 1 : -1;
    const off = Math.floor(((time * Math.abs(speed)) / PX) % 8);
    ctx.fillStyle = color;
    for (let i = -8; i < w + 8; i += 8) {
      const cx = x + i + (dir > 0 ? off : 8 - off);
      if (cx < x + 2 || cx > x + w - 4) continue;
      ctx.fillRect(cx, y + 1, 1, 1);
      ctx.fillRect(cx + dir, y + 2, 1, 1);
      ctx.fillRect(cx, y + 3 - 1, 1, 1);
    }
  }

  // --------------------------------------------------------------- zones

  /** Air currents and teleport gates. Drawn behind the terrain. */
  zone(ctx, R, z, key, time) {
    if (!R.visible(z.x, z.y, z.w, z.h, 20)) return;
    const w = this.art.world(key);
    if (z.type === 'teleport') {
      const sheet = this.art.gate(z, key);
      const x = R.toArtX(z.x) - 2, y = R.toArtY(z.y) - 2;
      this._glow(ctx, this.art.glow(w.pal.hex.accent, Math.round(z.w / 2 / PX) + 6, 0.7), x + Math.round(z.w / 4) + 2, y + Math.round(z.h / 4) + 2, 0.45 + (z.flash || 0));
      sheet.draw(ctx, 'f', Math.floor(time * 8), x, y);
      return;
    }
    // wind: faint streaks moving with the current (up, down or sideways)
    const x0 = R.toArtX(z.x), y0 = R.toArtY(z.y);
    const aw = Math.round(z.w / PX), ah = Math.round(z.h / PX);
    const up = (z.fy || 0) < 0, side = Math.abs(z.fx || 0) > Math.abs(z.fy || 0);
    ctx.fillStyle = up ? w.pal.hex.accentLight : w.pal.hex.accent;
    const seed = (z.x * 7 + z.y * 13) % 97;
    const n = Math.max(3, Math.round((aw * ah) / 260));
    for (let i = 0; i < n; i++) {
      const rx = ((i * 37 + seed * 11) % 101) / 101, ry = ((i * 53 + seed * 7) % 103) / 103;
      const speed = 40 + (i % 5) * 12;
      let px, py;
      if (side) {
        px = x0 + ((rx * aw + time * speed * Math.sign(z.fx)) % aw + aw) % aw;
        py = y0 + ry * ah;
      } else {
        px = x0 + rx * aw;
        py = y0 + ((ry * ah + time * speed * (up ? -1 : 1)) % ah + ah) % ah;
      }
      ctx.globalAlpha = 0.25 + (i % 3) * 0.12;
      if (side) ctx.fillRect(Math.round(px), Math.round(py), 3, 1);
      else ctx.fillRect(Math.round(px), Math.round(py), 1, 3);
    }
    ctx.globalAlpha = 1;
  }

  // --------------------------------------------------------------- props

  crystal(ctx, R, c, key, time) {
    if (c.collected || !R.visible(c.x, c.y, c.w, c.h)) return;
    const w = this.art.world(key);
    const x = R.toArtX(c.x + c.w / 2), y = R.toArtY(c.renderY + c.h / 2);
    this._glow(ctx, w.glowCrystal, x, y, 0.55 + 0.25 * Math.sin(time * 3 + c.x));
    w.crystal.draw(ctx, 'spin', Math.floor(time * 9 + c.x * 0.1), x, y);
  }

  token(ctx, R, t, key, time) {
    if (t.collected || !R.visible(t.x, t.y, t.w, t.h)) return;
    const x = R.toArtX(t.x + t.w / 2), y = R.toArtY(t.renderY + t.h / 2);
    const sheet = this.art.shared().token;
    if (t.owned) {
      // found on an earlier run: a pale ghost, still collectable for points
      ctx.globalAlpha = 0.35;
      sheet.draw(ctx, 'spin', Math.floor(time * 7 + t.x * 0.1), x, y);
      ctx.globalAlpha = 1;
      return;
    }
    this._glow(ctx, this.art.glow('#ffd23f', 9, 0.9), x, y, 0.55 + 0.25 * Math.sin(time * 4 + t.x));
    sheet.draw(ctx, 'spin', Math.floor(time * 9 + t.x * 0.1), x, y);
  }

  checkpoint(ctx, R, cp, key, time) {
    const w = this.art.world(key);
    const x = R.toArtX(cp.x + cp.w / 2), y = R.toArtY(cp.y + cp.h);
    if (cp.activated) {
      this._glow(ctx, w.glowAccent, x, y - 26, 0.4 + 0.2 * Math.sin(time * 3 + cp.t));
      if (cp.activeTime < 0.6) this._ring(ctx, x, y - 15, 4 + (cp.activeTime / 0.6) * 22, w.pal.accent[2], 1 - cp.activeTime / 0.6);
      w.checkpoint.draw(ctx, 'on', Math.floor(time * 6 + cp.t), x, y);
    } else {
      w.checkpoint.draw(ctx, 'off', 0, x, y);
    }
  }

  goal(ctx, R, goal, key, time, unlocked) {
    if (goal.hidden || !R.visible(goal.x, goal.y, goal.w, goal.h, 40)) return;
    const w = this.art.world(key);
    const x = R.toArtX(goal.x + goal.w / 2), y = R.toArtY(goal.y + goal.h);
    if (unlocked) {
      this._glow(ctx, this.art.glow(w.pal.hex.accent, 22, 0.8), x, y - 18, 0.55 + 0.2 * Math.sin(time * 2));
      w.portal.draw(ctx, 'open', Math.floor(time * 10), x, y);
    } else {
      w.portal.draw(ctx, 'locked', 0, x, y);
    }
  }

  hazard(ctx, R, h, key, time) {
    if (!R.visible(h.x, h.y, h.w, h.h, 30)) return;
    const x0 = R.toArtX(h.x), y0 = R.toArtY(h.y);
    const aw = Math.round(h.w / PX), ah = Math.round(h.h / PX);
    if (h.type === 'geyser') { this._geyser(ctx, h, x0, y0, aw, ah, time); return; }
    if (h.type === 'lightning') { this._lightning(ctx, R, h, y0, ah, time); return; }
    if (h.type === 'spikes') {
      const tooth = this.art.world(key).tooth;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0 - 1, aw, ah + 1);
      ctx.clip();
      const n = Math.max(1, Math.round(aw / 6));
      const step = aw / n;
      for (let i = 0; i < n; i++) tooth.draw(ctx, Math.round(x0 + i * step + (step - 6) / 2), y0 + ah - 10);
      ctx.restore();
      return;
    }
    // laser gate: emitters at both ends, the beam between them
    const cap = this.art.shared().laserCap;
    const active = h.active, tele = h.telegraph;
    const bx0 = x0 + 3, bx1 = x0 + aw - 3;
    const cy = y0 + Math.floor(ah / 2);
    if (active) {
      const glow = this.art.glow('#ff2d7a', Math.max(6, Math.round(aw / 2)), 0.9);
      this._glow(ctx, glow, x0 + aw / 2, cy, 0.8);
      const flick = Math.floor(time * 30) % 2;
      ctx.fillStyle = '#ff2d7a';
      ctx.fillRect(bx0, y0 + 1, bx1 - bx0, ah - 2);
      ctx.fillStyle = '#ff8fb8';
      ctx.fillRect(bx0, cy - 2 + flick, bx1 - bx0, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx0, cy - 1 + flick, bx1 - bx0, 1);
    } else if (tele) {
      if (Math.floor(time * 16) % 2 === 0) {
        ctx.fillStyle = '#ff8fb8';
        ctx.fillRect(bx0, cy, bx1 - bx0, 1);
      }
    } else {
      ctx.fillStyle = 'rgba(255,45,122,0.35)';
      for (let x = bx0; x < bx1; x += 3) ctx.fillRect(x, cy, 1, 1);
    }
    cap.draw(ctx, x0, y0);
    cap.draw(ctx, x0 + aw - 4, y0);
  }

  /** Gamma's fire vent: a glowing mouth; bubbles while it warns, then a
   * column of fire up the whole rectangle. */
  _geyser(ctx, h, x0, y0, aw, ah, time) {
    const bottom = y0 + ah;
    const cx = x0 + Math.floor(aw / 2);
    // the vent
    ctx.fillStyle = '#3a1208';
    ctx.fillRect(x0, bottom - 3, aw, 3);
    ctx.fillStyle = h.telegraph || h.active ? '#ffb347' : '#a8280f';
    ctx.fillRect(x0 + 2, bottom - 3, aw - 4, 1);
    if (h.telegraph) {
      const p = h.warnProgress;
      ctx.fillStyle = '#ff6b35';
      for (let i = 0; i < 4; i++) {
        const bx = x0 + 2 + ((i * 5 + Math.floor(time * 20)) % Math.max(1, aw - 4));
        const by = bottom - 4 - Math.floor(((time * 30 + i * 7) % 10) * p);
        ctx.fillRect(bx, by, 1, 1);
      }
      return;
    }
    if (!h.active) return;
    const t = h.activeTime;
    const rise = Math.min(1, t / 0.15);
    const top = bottom - Math.round(ah * rise);
    this._glow(ctx, this.art.glow('#ff6b35', Math.max(8, Math.round(aw * 0.8)), 0.8), cx, Math.round((top + bottom) / 2), 0.6);
    const flick = Math.floor(time * 24) % 2;
    ctx.fillStyle = '#d6301e';
    ctx.fillRect(x0 + 1, top, aw - 2, bottom - top);
    ctx.fillStyle = '#ff7a2e';
    ctx.fillRect(x0 + 2 + flick, top + 2, aw - 4 - flick, bottom - top - 2);
    ctx.fillStyle = '#ffc23d';
    ctx.fillRect(cx - 2 + flick, top + 4, 3, bottom - top - 4);
    ctx.fillStyle = '#fff1a8';
    ctx.fillRect(cx - 1, top + 6, 1, bottom - top - 8);
    // ragged crown
    ctx.fillStyle = '#ffc23d';
    for (let x = x0 + 1; x < x0 + aw - 1; x += 2) ctx.fillRect(x, top - ((x + flick) % 3), 1, 2);
  }

  /** Omega's lightning: a pulsing marker where it will strike, then a
   * jagged white bolt down the column. */
  _lightning(ctx, R, h, y0, ah, time) {
    const sb = h.strikeBounds;
    const x0 = R.toArtX(sb.x), aw = Math.round(sb.w / PX);
    const cx = x0 + Math.floor(aw / 2);
    const bottom = y0 + ah;
    if (h.telegraph) {
      const p = h.warnProgress;
      const on = Math.floor(time * (8 + p * 16)) % 2 === 0;
      ctx.fillStyle = on ? '#ffffff' : '#ff3b3b';
      ctx.globalAlpha = 0.5 + p * 0.5;
      ctx.fillRect(x0 + 2, bottom - 2, aw - 4, 1);
      ctx.fillRect(cx - 1, bottom - 4, 3, 1);
      // a faint column
      ctx.globalAlpha = 0.08 + p * 0.12;
      ctx.fillRect(x0 + 3, y0, aw - 6, ah);
      ctx.globalAlpha = 1;
      return;
    }
    if (!h.active) return;
    this._glow(ctx, this.art.glow('#fff4d0', 14, 1), cx, bottom - 4, 0.9);
    ctx.fillStyle = '#fff8ec';
    let x = cx;
    const seed = Math.floor(h.t / h.cycle) * 7 + Math.round(h.x);
    for (let y = y0; y < bottom; y += 4) {
      const n = ((seed * 31 + y * 17) % 7) - 3;
      const nx = cx + Math.max(-4, Math.min(4, n));
      ctx.fillRect(Math.min(x, nx), y, Math.abs(nx - x) + 1, 1);
      ctx.fillRect(nx, y, 1, 4);
      x = nx;
    }
    ctx.fillStyle = '#b4c8ff';
    ctx.fillRect(cx - 3, bottom - 1, 7, 1);
  }

  _ring(ctx, x, y, r, color, alpha) {
    if (alpha <= 0) return;
    const rr = Math.max(2, Math.round(r / 2) * 2);
    const key = `${rr}/${color}`;
    let s = this._rings.get(key);
    if (!s) {
      const b = new Bitmap(rr * 2 + 3, rr * 2 + 3);
      b.ring(rr + 1.5, rr + 1.5, rr, rr, color, 1);
      s = new Sprite(b, { x: rr + 1, y: rr + 1 });
      if (this._rings.size > 200) this._rings.clear();
      this._rings.set(key, s);
    }
    ctx.globalAlpha = Math.min(1, alpha);
    s.draw(ctx, x, y);
    ctx.globalAlpha = 1;
  }

  // -------------------------------------------------------------- signs

  sign(ctx, R, sign, key, time, touch) {
    const en = lang() === 'en';
    const raw = (touch && ((en && sign.touchLinesEn) || sign.touchLines)) || (en && sign.linesEn) || sign.lines;
    // "{jump}" and friends become the keys the player actually uses
    const lines = raw.map((l) => l.replace(/\{(\w+)\}/g, (m, a) => (this.keyText ? this.keyText(a) : m)));
    const w = getWorld(key);
    const id = `${key}/${touch ? 1 : 0}/${sign.x}/${lines.join('|')}`;
    let panel = this._signs.get(id);
    if (!panel) {
      panel = this._bakeSign(lines, sign.iconName || EMOJI_ICON[sign.icon] || 'question', w);
      this._signs.set(id, panel);
    }
    const bob = GFX.reduceMotion ? 0 : Math.round(Math.sin(time * 1.6 + sign.x * 0.01));
    const x = R.toArtX(sign.x) - Math.floor(panel.w / 2);
    const y = R.toArtY(sign.y) - panel.h + bob;
    ctx.drawImage(panel.canvas, x, y);
  }

  _bakeSign(lines, iconName, w) {
    const MAX = 104;
    const accent = w.hex.accentLight, body = '#e8f0ff';
    const wrapped = [];
    lines.forEach((l, i) => wrapText(l, MAX).forEach((t) => wrapped.push([t, i === 0])));
    const lh = FONT_METRICS.lineHeight - 1;
    const textW = Math.max(...wrapped.map(([t]) => measureText(t)));
    const pw = Math.max(textW + 12, 60);
    const ph = 18 + wrapped.length * lh + 4;
    const stem = 10;
    const b = new Bitmap(pw, ph + stem);
    const out = w.ground[0], fill = w.sky[1], rim = w.accent[1], dim = w.accent[0];
    // panel with notched (pixel-rounded) corners
    b.rect(1, 0, pw - 2, ph, out);
    b.rect(0, 1, pw, ph - 2, out);
    b.rect(2, 1, pw - 4, ph - 2, rim);
    b.rect(1, 2, pw - 2, ph - 4, rim);
    b.rect(2, 2, pw - 4, ph - 4, fill);
    b.hline(3, pw - 4, 2, dim);
    // stem to the ground
    b.rect(Math.floor(pw / 2) - 1, ph, 3, stem, out);
    b.vline(Math.floor(pw / 2), ph, ph + stem - 1, dim);
    // icon
    const icon = ICONS[iconName] || ICONS.question;
    const ix = Math.floor((pw - 9) / 2);
    icon.rows.forEach((row, y) => {
      for (let x = 0; x < 9; x++) if (row[x] !== '.') b.set(ix + x, 4 + y, row[x] === '+' ? BASE.white : w.accent[2]);
    });
    const sprite = new Sprite(b);
    // text is drawn with the font into the same canvas
    const ctx = sprite.canvas.getContext && sprite.canvas.getContext('2d');
    if (ctx) {
      wrapped.forEach(([t, title], i) => {
        drawText(ctx, t, Math.floor(pw / 2), 13 + i * lh - 1, { color: title ? accent : body, align: 'center' });
      });
    }
    return sprite;
  }

  // ------------------------------------------------------------- enemies

  enemy(ctx, R, e, key, time) {
    if (!R.visible(e.x, e.y, e.w, e.h, 40)) return;
    const w = this.art.world(key);
    const white = e.hurtFlash > 0;
    let sheet, anim, frame = 0, x = R.toArtX(e.x + e.w / 2), y = R.toArtY(e.y + e.h), flip = e.dir < 0;
    const alpha = e.alive ? 1 : Math.max(0, 1 - e.squashT * 1.4);
    if (alpha <= 0) return;
    switch (e.type) {
      case 'flyer':
        sheet = w.flyer;
        y = R.toArtY(e.y + e.h / 2);
        if (!e.alive) anim = 'dead';
        else if (e.state === 'diving') anim = 'dive';
        else if (e.state === 'alert') { anim = 'alert'; frame = Math.floor(time * 18); }
        else { anim = 'fly'; frame = Math.floor(time * 10 + e.t); }
        if (e.alive && (e.state === 'alert' || e.state === 'diving')) this._glow(ctx, this.art.glow('#ff2d4a', 6, 0.8), x, y, 0.6);
        break;
      case 'turret': {
        sheet = w.turret;
        flip = e.fireDir < 0;
        if (!e.alive) anim = 'dead';
        else if (e.fireTimer < 0.25) { anim = 'charge'; frame = Math.min(2, Math.floor((1 - e.fireTimer / 0.25) * 3)); }
        else if (e.fireTimer > e.fireRate - 0.08) anim = 'fire';
        else anim = 'idle';
        break;
      }
      case 'armored':
        sheet = w.armored;
        if (!e.alive) anim = 'dead';
        else if (e.blockFlash > 0) anim = 'block';
        else { anim = 'walk'; frame = Math.floor(time * 6 + e.t); }
        break;
      case 'hopper':
        sheet = w.hopper;
        if (!e.alive) anim = 'dead';
        else if (e.airborne) anim = 'jump';
        else if (e.state === 'crouch') anim = 'crouch';
        else { anim = 'idle'; frame = Math.floor(time * 3 + e.t); }
        break;
      case 'bomber':
        sheet = w.bomber;
        y = R.toArtY(e.y + e.h / 2);
        if (!e.alive) anim = 'dead';
        else if (e.state === 'arm') { anim = 'arm'; frame = Math.floor(time * 16); }
        else if (!e.hasBomb) { anim = 'empty'; frame = Math.floor(time * 16); }
        else { anim = 'fly'; frame = Math.floor(time * 16); }
        if (e.alive && e.state === 'arm') this._glow(ctx, this.art.glow('#ff2d4a', 6, 0.8), x, y + 4, 0.7);
        break;
      case 'hunter': {
        sheet = w.hunter;
        const hunting = e.state === 'alert' || e.state === 'chase';
        if (!e.alive) anim = 'dead';
        else if (hunting) { anim = 'run'; frame = Math.floor(time * 14 + e.t); }
        else { anim = 'walk'; frame = Math.floor(time * 7 + e.t); }
        break;
      }
      default:
        sheet = w.crawler;
        if (!e.alive) anim = 'dead';
        else { anim = 'walk'; frame = Math.floor(time * 8 + e.t); }
    }
    if (alpha < 1) ctx.globalAlpha = alpha;
    sheet.draw(ctx, anim, frame, x, y, flip, white);
    ctx.globalAlpha = 1;
  }

  boss(ctx, R, b, time) {
    const kind = b.kind || (b.w < 80 ? 'keeper' : 'entity');
    const cx = R.toArtX(b.x + b.w / 2), cy = R.toArtY(b.y + b.h / 2);
    const flip = b.dir < 0;
    const gr = BOSS_GLOW_R[kind] || 30;
    if (b.defeated) {
      const t = b.squashT;
      if (t >= 1) return;
      this._glow(ctx, this.art.glow('#ffd23f', gr + 2, 1), cx, cy, 1 - t);
      this.art.bossShards(kind).draw(ctx, 'shards', Math.min(5, Math.floor(t * 6)), cx, cy, flip);
      return;
    }
    const opacity = b.opacity ?? 1;
    if (opacity <= 0.02) return;
    if (opacity < 1) ctx.globalAlpha = opacity;
    // the Weaver's aim: a flickering line toward where it will fire
    if (kind === 'weaver' && b.state === 'telegraph' && Math.floor(time * 16) % 2 === 0) {
      ctx.fillStyle = '#f4f4ff';
      for (let d = 20; d < 260; d += 6) {
        ctx.fillRect(Math.round(cx + Math.cos(b.aimAngle) * d), Math.round(cy + Math.sin(b.aimAngle) * d), 1, 1);
      }
    }
    const state = BOSS_STATE[b.state] || 'idle';
    const phase = Math.max(1, Math.min(4, b.currentPhase || 1));
    const sheet = this.art.boss(kind, phase);
    const fps = state === 'idle' ? (b.awake === false ? 3 : 6) : 9;
    const frame = Math.floor(time * fps);
    const pulse = 0.35 + 0.15 * Math.sin(time * (state === 'vulnerable' ? 3 : 7)) + phase * 0.05;
    this._glow(ctx, this.art.glow(BOSS_GLOW[state], gr, 0.9), cx, cy + 2, pulse * opacity);
    if (b.isCharging) {
      for (let i = 3; i >= 1; i--) {
        ctx.globalAlpha = (0.28 - i * 0.07) * opacity;
        sheet.draw(ctx, state, frame, cx - (b.chargeDir || 1) * i * 7, cy, flip);
      }
      ctx.globalAlpha = opacity;
    }
    if (b.isChargeTelegraph && Math.floor(time * 20) % 2 === 0) {
      this._ring(ctx, cx, cy, gr - 4 + Math.floor(time * 20) % 3, BASE.white, 0.8 * opacity);
    }
    sheet.draw(ctx, state, frame, cx, cy, flip, b.hurtFlash > 0);
    ctx.globalAlpha = 1;
  }

  // -------------------------------------------------------------- shots

  projectile(ctx, R, p, time, key) {
    const x = R.toArtX(p.x), y = R.toArtY(p.y);
    if (p.bomb) {
      this.art.world(key).bomb.draw(ctx, 'f', Math.floor(time * 10), x, y);
      return;
    }
    const size = Math.max(4, Math.round(p.w / PX));
    const sheet = p.owner === 'player' ? this.art.shared().playerBolt : this.art.bolt(p.color, size);
    const glowColor = p.owner === 'player' ? '#c58bff' : p.color;
    this._glow(ctx, this.art.glow(glowColor, size + 3, 0.8), x, y, 0.7);
    sheet.draw(ctx, 'f', Math.floor(time * 20), x, y);
  }

  // --------------------------------------------------------------- hero

  hero(ctx, R, p, key, time) {
    const sheet = this.art.hero(key, this.skin);
    if (p.invulnerable && !p.isDashing && !p.isDying && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.4;
    let anim = 'idle', frame = 0;
    if (p.isDying) {
      anim = 'hurt';
      const t = Math.min(p.dyingTime / 0.6, 1);
      ctx.globalAlpha = Math.max(0, 1 - t);
    } else if (p.isAttacking) {
      anim = 'attack';
      frame = Math.min(2, Math.floor((1 - p.attackTime / p.attackDuration) * 3));
    } else if (p.animState === 'pound') {
      anim = p.poundState === 'windup' ? 'poundWindup' : 'pound'; frame = Math.floor(time * 16);
    } else if (p.animState === 'wall') {
      anim = 'wall'; frame = Math.floor(time * 6);
    } else if (p.animState === 'dash') {
      anim = 'dash'; frame = Math.floor(time * 20);
    } else if (p.animState === 'jump') {
      anim = 'jump'; frame = Math.floor(time * 14);
    } else if (p.animState === 'fall') {
      anim = 'fall'; frame = Math.floor(time * 12);
    } else if (p.onGround && p.squash < -0.12) {
      anim = 'land';
    } else if (p.shootCooldown > 0.3) {
      anim = 'shoot';
    } else if (p.animState === 'run') {
      anim = 'run'; frame = Math.floor(p.animTime * 13);
    } else {
      frame = Math.floor(p.animTime * 3);
    }
    const x = R.toArtX(p.x + p.w / 2);
    const y = R.toArtY(p.y + p.h) + (p.isDying ? -Math.round(Math.min(p.dyingTime / 0.6, 1) * 6) : 0);
    // thruster light while airborne
    if (anim === 'jump' || anim === 'dash') {
      const fx = x + (p.facing > 0 ? -6 : 6), fy = y - 8;
      this._glow(ctx, this.art.glow('#ff9a3c', 7, 0.8), fx, fy, 0.5);
    }
    if (anim === 'pound' && !GFX.reduceMotion) {
      // speed lines above the dropping hero
      const a0 = ctx.globalAlpha;
      ctx.fillStyle = '#fff8ec';
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = a0 * (0.5 - i * 0.14);
        ctx.fillRect(x - 5 + i * 5, y - 34 - ((i * 5 + Math.floor(time * 60)) % 8), 1, 6);
      }
      ctx.globalAlpha = a0;
    }
    // sliding on a wall: face away from it, the hand drags on it
    const flip = anim === 'wall' ? p.wallDir > 0 : p.facing < 0;
    sheet.draw(ctx, anim, frame, x, y, flip);
    ctx.globalAlpha = 1;
    if (p.isAttacking) {
      const t = 1 - p.attackTime / p.attackDuration;
      const slash = this.art.shared().slash;
      this._glow(ctx, this.art.glow('#7ad9ff', 12, 0.7), x + p.facing * 12, R.toArtY(p.y + p.h * 0.45), 0.5 * (1 - t));
      slash.draw(ctx, 'swing', Math.min(2, Math.floor(t * 3)), x, R.toArtY(p.y + p.h * 0.45), p.facing < 0);
    }
  }

  // ----------------------------------------------------------- title scene

  /** Behind the main menu: the hero on a ledge, a crystal and the open
   * portal — screen-anchored, so on wide screens they frame the menu panel. */
  menuScene(ctx, R, key, time, title = false, skin = null) {
    const w = this.art.world(key);
    const W = R.artW, H = R.artH;
    const groundY = Math.round(H * 0.8);
    if (!this._menuSlabs) this._menuSlabs = {};
    const slab = (id, pw) => {
      const k = `${key}/${id}`;
      if (!this._menuSlabs[k]) this._menuSlabs[k] = this.art.slab({ x: id * 97, y: 0, w: pw * 2, h: 20 }, key);
      return this._menuSlabs[k];
    };
    const left = slab(1, 70), right = slab(2, 60);
    const lx = Math.round(W * 0.06), rx = Math.round(W * 0.94) - right.w;
    ctx.drawImage(left.canvas, lx, groundY - 1);
    ctx.drawImage(right.canvas, rx, groundY - 25);
    // the hero, idle, looking toward the portal
    this.art.hero(key, skin).draw(ctx, 'idle', Math.floor(time * 3), lx + 30, groundY, false);
    // a crystal bobbing above the gap
    const cy = Math.round(groundY - 40 + Math.sin(time * 2.2) * 3);
    this._glow(ctx, w.glowCrystal, lx + 62, cy, 0.6);
    w.crystal.draw(ctx, 'spin', Math.floor(time * 9), lx + 62, cy);
    // the portal on the far ledge
    const px = rx + Math.round(right.w / 2), py = groundY - 24;
    this._glow(ctx, this.art.glow(w.pal.hex.accent, 22, 0.8), px, py - 18, 0.5 + 0.15 * Math.sin(time * 2));
    w.portal.draw(ctx, 'open', Math.floor(time * 10), px, py);
  }

  // ------------------------------------------------------------ overlays

  /** Boss arena: the room reacts to the fight — a red pulse on the ranged
   * wind-up, a white flicker before a charge. */
  arenaMood(ctx, R, boss, time) {
    if (!boss || boss.defeated) return;
    const phase = boss.currentPhase || 1;
    if (boss.state === 'attack' || boss.state === 'telegraph') {
      // with fewer flashes: a steady red tint instead of a fast pulse
      const pulse = GFX.reduceFlashes ? 0.4 : 0.5 + 0.5 * Math.sin(time * (boss.state === 'attack' ? 16 : 10));
      ctx.fillStyle = `rgba(255,40,40,${((0.04 + pulse * 0.06) * (0.7 + phase * 0.15)).toFixed(3)})`;
      ctx.fillRect(0, 0, R.artW, R.artH);
    } else if ((boss.isChargeTelegraph || boss.isCharging) && !GFX.reduceMotion && !GFX.reduceFlashes) {
      const flash = 0.5 + 0.5 * Math.sin(time * 26);
      ctx.fillStyle = `rgba(255,255,255,${(0.03 + flash * 0.05).toFixed(3)})`;
      ctx.fillRect(0, 0, R.artW, R.artH);
    }
  }

  /** The black-hole transition into the boss arena. cx/cy in art px. */
  vortex(ctx, R, cx, cy, progress, teleported) {
    const W = R.artW, H = R.artH;
    if (!teleported) {
      const pull = Math.min(1, progress / 0.55);
      ctx.fillStyle = `rgba(8,4,18,${(0.2 + pull * 0.55).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) {
        const t = Math.min(1, Math.max(0, pull * 1.3 - i * 0.18));
        if (t <= 0 || t >= 1) continue;
        this._ring(ctx, cx, cy, (1 - t) * Math.max(W, H) * 0.5 + 4, VORTEX, 1 - t);
      }
      const g = this.art.glow('#b478ff', Math.round(6 + pull * 14), 1);
      this._glow(ctx, g, cx, cy, 1);
      this._glow(ctx, this.art.glow('#ffffff', Math.round(3 + pull * 5), 1), cx, cy, 1);
    } else {
      const settle = Math.min(1, Math.max(0, (progress - 0.55) / 0.45));
      const flash = GFX.reduceFlashes ? 0 : Math.max(0, 1 - settle * 1.6);
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${(flash * 0.5).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
  }
}

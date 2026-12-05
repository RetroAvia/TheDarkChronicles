// The shareable picture of a result: the dimension's own backdrop, the hero
// in the skin they wear, the time, the stars and the address of the game.
// Drawn at art resolution with the game's sprites and pixel font, then
// scaled up x4 with hard edges: 1080x1920 for Instagram stories (key
// content kept out of the top and bottom strips the app covers), 1080x1080
// for the feed and chats.
import { getWorld } from '../art/palette.js';
import { textSprite, measureText } from '../gfx/PixelText.js';

export const SCALE = 4;
export const FORMATS = {
  story: { w: 270, h: 480 },
  square: { w: 270, h: 270 }
};

/** Pixel-font text at an integer zoom, centred on x when align = 'center'. */
function text(ctx, str, x, y, { zoom = 1, color = '#f4f1ff', outline = '#07050f', shadow = null, align = 'center' } = {}) {
  if (!str) return 0;
  const s = textSprite(str, { color, outline, shadow });
  const w = s.w * zoom, h = s.h * zoom;
  const left = align === 'center' ? Math.round(x - w / 2) : align === 'right' ? Math.round(x - w) : Math.round(x);
  ctx.drawImage(s.canvas, left, Math.round(y), w, h);
  return w;
}

/** Shrinks the zoom until the line fits the width. */
function fitZoom(str, maxW, zoom) {
  let z = zoom;
  while (z > 1 && measureText(str) * z > maxW) z--;
  return z;
}

function band(ctx, y, h, W, color, alpha) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(0, y, W, h);
  ctx.globalAlpha = 1;
}

function star(ctx, x, y, on, zoom) {
  const rows = ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '##...##'];
  ctx.fillStyle = '#07050f';
  rows.forEach((r, j) => { for (let i = 0; i < 7; i++) if (r[i] === '#') ctx.fillRect(x + (i - 0.5) * zoom, y + (j - 0.5) * zoom, zoom + zoom, zoom + zoom); });
  ctx.fillStyle = on ? '#ffd23f' : '#3a3552';
  rows.forEach((r, j) => { for (let i = 0; i < 7; i++) if (r[i] === '#') ctx.fillRect(x + i * zoom, y + j * zoom, zoom, zoom); });
}

/**
 * @param {object} o
 * @param {import('./ScenePainter.js').ScenePainter} o.painter
 * @param {'story'|'square'} o.format
 * @param {string} o.key         dimension key (backdrop, palette)
 * @param {object} o.skin
 * @param {object} o.lines       already translated texts: title, name, subtitle,
 *                               label, time, badge, rank, starsLabel, challenge, play, url, handle, hero
 * @param {boolean[]} o.stars
 * @returns {HTMLCanvasElement} the final picture (art size x SCALE)
 */
export function renderShareCard({ painter, format = 'story', key = 'alpha', skin = null, lines, stars = [false, false, false] }) {
  const { w: W, h: H } = FORMATS[format] || FORMATS.story;
  const art = document.createElement('canvas');
  art.width = W; art.height = H;
  const ctx = art.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const world = getWorld(key);
  const accent = world.hex.accentLight;

  // the dimension, as seen in the game
  painter.backdrop.drawBack(ctx, key, W, H, 180, format === 'story' ? -60 : 0, 1.2);
  band(ctx, 0, H, W, '#05050c', 0.28);

  const story = format === 'story';
  const top = story ? 66 : 12;
  text(ctx, lines.presents, W / 2, top, { color: accent });
  text(ctx, lines.title, W / 2, top + 13, { zoom: fitZoom(lines.title, W - 16, 2), color: '#ffffff', shadow: world.hex.accent });

  // the hero on a slab of the dimension, with its crystal
  const heroZoom = story ? 3 : 2;
  const groundY = story ? 238 : 150;
  const slab = painter.art.slab({ x: 11, y: 3, w: 60, h: 20 }, key);
  const hero = document.createElement('canvas');
  hero.width = 64; hero.height = 48;
  const hctx = hero.getContext('2d');
  hctx.drawImage(slab.canvas, 17, 38);
  painter.art.hero(key, skin).draw(hctx, 'idle', 0, 29, 39, false);
  const w = painter.art.world(key);
  w.crystal.draw(hctx, 'spin', 2, 50, 24);
  const heroX = story ? Math.round(W / 2 - 32 * heroZoom) : 8;
  ctx.drawImage(hero, heroX, groundY - 39 * heroZoom, 64 * heroZoom, 48 * heroZoom);

  if (story) {
    // name of the dimension over the scene
    band(ctx, 110, 28, W, '#05050c', 0.55);
    text(ctx, lines.name, W / 2, 113, { zoom: fitZoom(lines.name, W - 12, 2), color: accent });
    if (lines.subtitle) text(ctx, lines.subtitle, W / 2, 142, { color: '#f4f1ff' });
    // the result
    band(ctx, 258, 110, W, '#05050c', 0.62);
    text(ctx, lines.label, W / 2, 262, { color: '#a9acd0' });
    text(ctx, lines.time, W / 2, 274, { zoom: fitZoom(lines.time, W - 12, 4), color: '#ffffff', shadow: world.hex.accent });
    const sz = 3, gap = 8, total = 3 * 7 * sz + 2 * gap;
    stars.forEach((on, i) => star(ctx, Math.round(W / 2 - total / 2 + i * (7 * sz + gap)), 321, on, sz));
    let y = 345;
    if (lines.badge) { text(ctx, lines.badge, W / 2, y, { color: '#ffd23f' }); y += 11; }
    if (lines.rank) { text(ctx, lines.rank, W / 2, y, { color: '#7dffb0' }); y += 11; }
    // the call to play, ending above the strip the app covers at the bottom
    text(ctx, lines.challenge, W / 2, 372, { zoom: fitZoom(lines.challenge, W - 12, 2), color: '#ffffff' });
    text(ctx, lines.play, W / 2, 394, { color: '#a9acd0' });
    text(ctx, lines.url, W / 2, 405, { color: accent });
    text(ctx, lines.handle, W / 2, 417, { color: '#ff7cc0' });
  } else {
    // square: hero on the left, numbers on the right
    const cx = 196;
    band(ctx, 44, 186, W, '#05050c', 0.5);
    text(ctx, lines.name, cx, 52, { zoom: fitZoom(lines.name, 140, 2), color: accent });
    if (lines.subtitle) text(ctx, lines.subtitle, cx, 72, { color: '#f4f1ff' });
    text(ctx, lines.label, cx, 96, { color: '#a9acd0' });
    text(ctx, lines.time, cx, 108, { zoom: fitZoom(lines.time, 140, 3), color: '#ffffff', shadow: world.hex.accent });
    const sz = 2, gap = 6, total = 3 * 7 * sz + 2 * gap;
    stars.forEach((on, i) => star(ctx, Math.round(cx - total / 2 + i * (7 * sz + gap)), 142, on, sz));
    let y = 164;
    if (lines.badge) { text(ctx, lines.badge, cx, y, { color: '#ffd23f' }); y += 12; }
    if (lines.rank) { text(ctx, lines.rank, cx, y, { color: '#7dffb0' }); y += 12; }
    text(ctx, lines.hero, 70, 206, { color: '#f4f1ff' });
    text(ctx, lines.challenge, W / 2, 232, { zoom: fitZoom(lines.challenge, W - 12, 2), color: '#ffffff' });
    text(ctx, `${lines.url} · ${lines.handle}`, W / 2, 254, { color: accent });
  }

  // frame: one art pixel of the dimension's accent
  ctx.fillStyle = world.hex.accent;
  ctx.fillRect(0, 0, W, 1); ctx.fillRect(0, H - 1, W, 1); ctx.fillRect(0, 0, 1, H); ctx.fillRect(W - 1, 0, 1, H);

  const out = document.createElement('canvas');
  out.width = W * SCALE; out.height = H * SCALE;
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = false;
  octx.drawImage(art, 0, 0, out.width, out.height);
  return out;
}

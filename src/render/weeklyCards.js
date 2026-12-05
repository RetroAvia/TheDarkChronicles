// Instagram stories for the weekly leaderboard and its champions (first
// place of each dimension when the week closes), made from live data on the
// leaderboard page for RetroAvia (src/admin/AdminPanel.js). Champions win
// glory only: these pictures are the glory. Pure Bitmap drawing (see
// posterKit.js), texts passed in ready to print.
import {
  STORY, scene, shade, text, fit, para, icon, hero, slab, crystal, token, button, frame, finish,
  world, WHITE, DIM, GOLD, GREEN, PINK, rgba
} from './posterKit.js';
import { skinById } from '../world/skins.js';

function clock(ms) {
  const t = Math.max(0, ms) / 1000;
  const m = Math.floor(t / 60), s = Math.floor(t % 60), d = Math.floor((t % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

/**
 * @param {object} o
 * @param {string} o.key      dimension key (backdrop)
 * @param {string} o.title    e.g. "CLASSIFICA DELLA SETTIMANA"
 * @param {string} o.week     e.g. "settimana dal 21 set"
 * @param {string} o.level    e.g. "DIMENSIONE GAMMA"
 * @param {Array<{rank:number,name:string,time:number}>} o.entries  up to 10
 * @param {string} o.cta      e.g. "ENTRA NELLA TOP 10"
 * @param {string} o.url
 * @param {string} o.handle
 */
export function leaderboardStory({ key = 'alpha', title, week, level, entries, cta, url, handle }) {
  const { w: W, h: H } = STORY;
  const b = scene(key, W, H, { horizon: 0.8 });
  const accent = world(key).accent[2];
  shade(b, 0, 0, W, H, 0.35);
  text(b, 'THE DARK CHRONICLES', W / 2, 92, accent, { scale: 2, align: 'center' });
  icon(b, 'podium', W / 2 - 18, 118, '#ffd23f', 4);
  text(b, title, W / 2, 162, WHITE, { scale: fit(title, W - 24, 3), align: 'center' });
  text(b, week, W / 2, 194, DIM, { align: 'center' });
  text(b, level, W / 2, 210, accent, { scale: fit(level, W - 24, 2), align: 'center' });
  // the table
  const top = 238, rowH = 22;
  shade(b, 18, top - 6, W - 36, rowH * Math.max(entries.length, 1) + 12, 0.7);
  if (!entries.length) text(b, '—', W / 2, top + 4, DIM, { scale: 2, align: 'center' });
  entries.slice(0, 10).forEach((e, i) => {
    const y = top + i * rowH;
    const color = i === 0 ? GOLD : i < 3 ? GREEN : WHITE;
    text(b, `${e.rank}`, 42, y + 2, color, { scale: 2, align: 'right' });
    const name = String(e.name).toUpperCase().slice(0, 12);
    text(b, name, 54, y + 2, color, { scale: fit(name, 170, 2) });
    text(b, clock(e.time), W - 30, y + 2, color, { scale: 2, align: 'right' });
  });
  const y = top + rowH * Math.max(entries.length, 1) + 18;
  const by = Math.min(y, 478);
  button(b, cta, W / 2, by, '#00c2ef');
  text(b, url, W / 2, by + 36, accent, { align: 'center' });
  text(b, handle, W / 2, by + 50, PINK, { align: 'center' });
  frame(b, world(key).accent[1]);
  return finish(b);
}

/**
 * One champion: the hero in the champion's skin on a slab of the dimension.
 * @param {object} o
 * @param {string} o.key      dimension key (backdrop)
 * @param {string} o.title    "CAMPIONE DELLA SETTIMANA"
 * @param {string} o.level    "DIMENSIONE ALPHA"
 * @param {string} o.name     the champion's hero name
 * @param {number} o.time     ms
 * @param {string} o.detail   e.g. "Il miglior tempo della settimana dal 21 set."
 * @param {string} o.cta      e.g. "BATTI IL SUO TEMPO"
 * @param {string} o.url
 * @param {string} o.handle
 */
export function championStory({ key = 'alpha', title, level, name, time, detail, cta, url, handle }) {
  const { w: W, h: H } = STORY;
  const b = scene(key, W, H, { horizon: 0.74 });
  shade(b, 0, 0, W, H, 0.3);
  const accent = world(key).accent[2];
  text(b, 'THE DARK CHRONICLES', W / 2, 92, accent, { scale: 2, align: 'center' });
  icon(b, 'crown', W / 2 - 27, 118, '#ffd23f', 6);
  text(b, title, W / 2, 184, GOLD, { scale: fit(title, W - 24, 3), align: 'center' });
  text(b, level, W / 2, 216, accent, { scale: fit(level, W - 24, 2), align: 'center' });
  const nm = String(name).toUpperCase();
  text(b, nm, W / 2, 240, WHITE, { scale: fit(nm, W - 24, 5), align: 'center', outline: true });
  text(b, clock(time), W / 2, 286, GOLD, { scale: 3, align: 'center' });
  // the hero, in the champion's skin, well below the time
  slab(b, key, W / 2, 420, 70, { zoom: 2 });
  hero(b, key, W / 2 - 10, 421, { zoom: 3, pose: 'idle', skin: skinById('campione') });
  crystal(b, key, W / 2 + 56, 380, { zoom: 2 });
  token(b, W / 2 - 64, 390, 2);
  const y = para(b, detail, W / 2, 450, W - 40, DIM);
  const by = Math.max(y + 8, 476);
  button(b, cta, W / 2, by, '#00c2ef');
  text(b, url, W / 2, by + 36, accent, { align: 'center' });
  text(b, handle, W / 2, by + 50, PINK, { align: 'center' });
  frame(b, rgba('#ffd23f'));
  return finish(b);
}

/**
 * All the champions of a week, one row per dimension.
 * @param {object} o
 * @param {string} o.title    "CAMPIONI DELLA SETTIMANA"
 * @param {string} o.week     "settimana dal 21 set"
 * @param {Array<{key:string,level:string,name:string,time:number}>} o.rows  up to 8
 * @param {string} o.cta
 * @param {string} o.url
 * @param {string} o.handle
 */
export function championsStory({ key = 'omega', title, week, rows, cta, url, handle }) {
  const { w: W, h: H } = STORY;
  const b = scene(key, W, H, { horizon: 0.82 });
  shade(b, 0, 0, W, H, 0.4);
  text(b, 'THE DARK CHRONICLES', W / 2, 92, world(key).accent[2], { scale: 2, align: 'center' });
  icon(b, 'crown', W / 2 - 18, 116, '#ffd23f', 4);
  text(b, title, W / 2, 160, GOLD, { scale: fit(title, W - 24, 3), align: 'center' });
  text(b, week, W / 2, 192, DIM, { align: 'center' });
  const top = 218, rowH = 30;
  shade(b, 18, top - 6, W - 36, rowH * Math.max(rows.length, 1) + 8, 0.7);
  if (!rows.length) text(b, '—', W / 2, top + 6, DIM, { scale: 2, align: 'center' });
  rows.slice(0, 8).forEach((r, i) => {
    const y = top + i * rowH;
    const acc = world(r.key).accent[2];
    text(b, r.level, 30, y + 1, acc);
    const name = String(r.name).toUpperCase().slice(0, 12);
    text(b, name, 30, y + 11, WHITE, { scale: fit(name, 200, 2) });
    text(b, clock(r.time), W - 30, y + 11, GOLD, { scale: 2, align: 'right' });
  });
  const by = Math.min(top + rowH * Math.max(rows.length, 1) + 16, 478);
  button(b, cta, W / 2, by, '#00c2ef');
  text(b, url, W / 2, by + 36, world(key).accent[2], { align: 'center' });
  text(b, handle, W / 2, by + 50, PINK, { align: 'center' });
  frame(b, rgba('#ffd23f'));
  return finish(b);
}

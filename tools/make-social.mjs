// The launch kit for Instagram: posts (1080x1350) and stories (1080x1920)
// drawn with the game's own art, in Italian and English.
//   node tools/make-social.mjs lancio          → lancio/it/*.png, lancio/en/*.png
// Captions, hashtags and the posting calendar are in docs/LANCIO.md.
import fs from 'node:fs';
import path from 'node:path';
import { encodePng } from './png.mjs';
import {
  POST, STORY, Bitmap, scene, shade, text, fit, para, icon, glow, hero, slab, crystal, portal, token,
  enemy, boss, button, frame, finish, world, rgba, measureText, WHITE, DIM, GOLD, GREEN, PINK, RED, INK
} from '../src/render/posterKit.js';
import { LEVELS } from '../src/world/levels.js';
import { SITE_HOST } from '../src/site.js';

const OUT = process.argv[2] || 'lancio';
const HANDLE = '@retroavia_';

const DIMS = [
  { key: 'alpha', it: 'salto dal muro e molle', en: 'wall jumps and springs', foe: 'flyer' },
  { key: 'beta', it: "correnti d'aria e sganciatori", en: 'air currents and bombers', foe: 'bomber', boss: 'wind' },
  { key: 'gamma', it: 'geyser e blocchi che crollano', en: 'geysers and crumbling blocks', foe: 'hopper' },
  { key: 'delta', it: 'blocchi a ritmo e laser', en: 'rhythm blocks and lasers', foe: 'armored', boss: 'keeper', reward: '3%' },
  { key: 'epsilon', it: 'nastri trasportatori e cascate', en: 'conveyor belts and waterfalls', foe: 'hopper' },
  { key: 'zeta', it: 'teletrasporti e sporgenze', en: 'teleporters and ledges', foe: 'hunter', boss: 'weaver' },
  { key: 'eta', it: 'presse e pavimenti fragili', en: 'crushers and cracked floors', foe: 'armored' },
  { key: 'omega', it: 'fulmini e tutte le meccaniche', en: 'lightning and every mechanic', foe: 'flyer', boss: 'entity', reward: '5%' }
];

const T = {
  it: {
    presents: 'RETROAVIA PRESENTA',
    free: 'GIOCA GRATIS DAL BROWSER',
    linkBio: 'LINK IN BIO',
    badges: ['8 DIMENSIONI', '4 BOSS', 'SCONTI VERI'],
    dims: 'LE 8 DIMENSIONI',
    swipe: 'SCORRI',
    dimension: (n) => `DIMENSIONE ${n}`,
    mechanic: 'MECCANICA',
    boss: 'BOSS',
    reward: (d) => `PREMIO: SCONTO ${d}`,
    bosses: { wind: 'IL SIGNORE DEI VENTI', keeper: 'IL CUSTODE DEL NUCLEO', weaver: 'IL TESSITORE', entity: "L'ENTITÀ SUPREMA" },
    save: 'GIOCA E RISPARMIA',
    tier4: 'DIMENSIONE 4', tier8: 'DIMENSIONE 8',
    off3: 'SCONTO 3%', off5: 'SCONTO 5%',
    min3: 'sugli ordini sopra 150€', min5: 'sugli ordini sopra 180€',
    codeHow: 'Il codice è personale: mandacelo e lo applichiamo al tuo prossimo ordine RetroAvia.',
    bossTitle: '4 BOSS TI ASPETTANO',
    bossSub: 'uno ogni due dimensioni',
    boardTitle: 'CLASSIFICA SETTIMANALE',
    boardLines: ['Ogni lunedì si riparte da zero.', 'Il tuo nome da eroe, il tuo tempo, dimensione per dimensione.', 'Chi chiude la settimana al 1° posto diventa Campione: skin esclusiva e nome nelle nostre storie!'],
    teaser1: 'QUALCOSA SI STA', teaser2: 'RISVEGLIANDO...', soon: 'PRESTO',
    live: 'È ONLINE!', tapLink: 'TOCCA IL LINK',
    howTitle: 'COME SI GIOCA',
    how: [['keyboard', 'TASTIERA', 'frecce, SPAZIO, MAIUSC'], ['phone', 'TELEFONO', 'comandi touch, in orizzontale'], ['gamepad', 'CONTROLLER', 'qualsiasi pad Bluetooth o USB']],
    howMoves: 'Salto dal muro, doppio salto, scatto, schianto: si impara giocando.',
    shareTitle: 'BATTI IL NOSTRO TEMPO',
    shareLines: ['A fine livello premi CONDIVIDI:', 'esce la tua immagine da storia.', `Pubblicala e tagga ${HANDLE}!`],
    en: 'ANCHE IN INGLESE'
  },
  en: {
    presents: 'RETROAVIA PRESENTS',
    free: 'PLAY FREE IN YOUR BROWSER',
    linkBio: 'LINK IN BIO',
    badges: ['8 DIMENSIONS', '4 BOSSES', 'REAL DISCOUNTS'],
    dims: 'THE 8 DIMENSIONS',
    swipe: 'SWIPE',
    dimension: (n) => `DIMENSION ${n}`,
    mechanic: 'MECHANIC',
    boss: 'BOSS',
    reward: (d) => `REWARD: ${d} OFF`,
    bosses: { wind: 'THE LORD OF THE WINDS', keeper: 'THE CORE KEEPER', weaver: 'THE WEAVER', entity: 'THE SUPREME ENTITY' },
    save: 'PLAY AND SAVE',
    tier4: 'DIMENSION 4', tier8: 'DIMENSION 8',
    off3: '3% OFF', off5: '5% OFF',
    min3: 'on orders over 150€', min5: 'on orders over 180€',
    codeHow: 'The code is personal: send it to us and we apply it to your next RetroAvia order.',
    bossTitle: '4 BOSSES AWAIT',
    bossSub: 'one every two dimensions',
    boardTitle: 'WEEKLY LEADERBOARD',
    boardLines: ['It starts from zero every Monday.', 'Your hero name, your time, dimension by dimension.', 'Finish the week in 1st place to become Champion: an exclusive skin and your name in our stories!'],
    teaser1: 'SOMETHING IS', teaser2: 'AWAKENING...', soon: 'SOON',
    live: "IT'S LIVE!", tapLink: 'TAP THE LINK',
    howTitle: 'HOW TO PLAY',
    how: [['keyboard', 'KEYBOARD', 'arrows, SPACE, SHIFT'], ['phone', 'PHONE', 'touch controls, in landscape'], ['gamepad', 'CONTROLLER', 'any Bluetooth or USB pad']],
    howMoves: 'Wall jump, double jump, dash, ground pound: you learn them as you play.',
    shareTitle: 'BEAT OUR TIME',
    shareLines: ['At the end of a level press SHARE:', 'you get your own story picture.', `Post it and tag ${HANDLE}!`],
    en: 'ALSO IN ITALIAN'
  }
};

const names = (lang) => LEVELS.map((l) => ({ name: (lang === 'en' ? l.nameI18n.en : l.name).toUpperCase(), sub: lang === 'en' ? l.subtitleI18n.en : l.subtitle }));

function title(b, t, y, key = 'alpha', scale = 4) {
  const acc = world(key).accent;
  text(b, t.presents, b.w / 2, y, acc[1], { align: 'center' });
  text(b, 'THE DARK', b.w / 2, y + 14, WHITE, { scale: scale - 1, align: 'center', shadow: acc[0] });
  text(b, 'CHRONICLES', b.w / 2, y + 14 + 12 * (scale - 1), WHITE, { scale, align: 'center', shadow: acc[0] });
  return y + 14 + 12 * (scale - 1) + 12 * scale;
}

function footer(b, t, y, key) {
  const h = button(b, t.linkBio, b.w / 2, y, world(key).hex.accent);
  text(b, SITE_HOST, b.w / 2, y + h + 8, world(key).accent[2], { align: 'center' });
  text(b, HANDLE, b.w / 2, y + h + 21, PINK, { align: 'center' });
}

/** The action scene used on the launch pieces: hero mid-jump between two
 * ledges, crystals in the air, an enemy on the far ledge, the portal. */
function action(b, key, y, { zoom = 2 } = {}) {
  const cx = b.w / 2;
  slab(b, key, cx - 90, y, 44, { zoom });
  slab(b, key, cx + 92, y - 30, 40, { zoom, kind: 'moving', seed: 9 });
  hero(b, key, cx - 30, y - 18, { zoom, pose: 'jump', frame: 1 });
  crystal(b, key, cx + 6, y - 60, { zoom, frame: 1 });
  crystal(b, key, cx + 40, y - 84, { zoom, frame: 3 });
  enemy(b, key, 'crawler', cx + 70, y - 30, { zoom });
  portal(b, key, cx + 120, y - 30, { zoom });
}

// ------------------------------------------------------------------ posts
function postLaunch(t) {
  const { w: W, h: H } = POST;
  const b = scene('alpha', W, H, { horizon: 0.74 });
  shade(b, 0, 0, W, 150, 0.35);
  title(b, t, 22);
  action(b, 'alpha', 292);
  shade(b, 0, 314, W, 136, 0.55);
  const bw = (W - 40 - 12) / 3;
  t.badges.forEach((label, i) => {
    const bx = Math.round(20 + i * (bw + 6));
    b.rect(bx, 320, Math.round(bw), 22, INK);
    b.rect(bx + 1, 321, Math.round(bw) - 2, 20, rgba(['#0a5f80', '#8a0e22', '#8a6a00'][i]));
    text(b, label, bx + bw / 2, 326, WHITE, { align: 'center', scale: fit(label, bw - 6, 1) });
  });
  text(b, t.free, W / 2, 350, WHITE, { scale: fit(t.free, W - 20, 2), align: 'center' });
  footer(b, t, 374, 'alpha');
  frame(b, world('alpha').accent[1]);
  return finish(b);
}

function postDimsCover(t, lang) {
  const { w: W, h: H } = POST;
  const b = new Bitmap(W, H).fill(rgba('#070812'));
  title(b, t, 24, 'alpha', 3);
  text(b, t.dims, W / 2, 104, GOLD, { scale: 3, align: 'center' });
  const n = names(lang);
  const tw = 80, th = 64, gap = 8;
  DIMS.forEach((d, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = Math.round(W / 2 - (4 * tw + 3 * gap) / 2 + col * (tw + gap));
    const y = 150 + row * (th + 36);
    const s = scene(d.key, tw * 2, th * 2, { horizon: 0.7 });
    b.rect(x - 2, y - 2, tw + 4, th + 4, world(d.key).accent[1]);
    b.blit(s.crop(40, 20, tw, th), x, y);
    text(b, String(i + 1), x + 5, y + 4, WHITE, { scale: 2 });
    if (d.boss) icon(b, 'skull', x + tw - 20, y + 4, '#ff5c6c', 2);
    if (d.reward) icon(b, 'gift', x + tw - 20, y + th - 22, '#ffd23f', 2);
    const nm = n[i].name.replace(/^(DIMENSIONE|DIMENSION) /, '');
    text(b, nm, x + tw / 2, y + th + 6, world(d.key).accent[2], { align: 'center' });
  });
  text(b, `${t.swipe} →`, W / 2, 380, WHITE, { scale: 2, align: 'center' });
  text(b, HANDLE, W / 2, 412, PINK, { align: 'center' });
  frame(b, world('alpha').accent[1]);
  return finish(b);
}

function postDim(t, lang, i) {
  const d = DIMS[i];
  const n = names(lang)[i];
  const { w: W, h: H } = POST;
  const b = scene(d.key, W, H, { horizon: 0.7, shift: i * 90 });
  const acc = world(d.key).accent;
  shade(b, 0, 0, W, 130, 0.45);
  text(b, `${i + 1}/8`, W - 16, 16, DIM, { align: 'right' });
  text(b, t.dimension(i + 1), W / 2, 30, acc[1], { align: 'center', scale: 2 });
  const nm = n.name.replace(/^(DIMENSIONE|DIMENSION) /, '');
  text(b, nm, W / 2, 56, WHITE, { scale: fit(nm, W - 24, 5), align: 'center', shadow: acc[0] });
  text(b, n.sub, W / 2, 114, WHITE, { align: 'center' });
  // the scene
  const gy = 330;
  slab(b, d.key, W / 2 - 70, gy, 56, { zoom: 2 });
  hero(b, d.key, W / 2 - 84, gy + 1, { zoom: 2 });
  crystal(b, d.key, W / 2 - 30, gy - 30, { zoom: 2, frame: i });
  if (d.boss) {
    boss(b, d.boss, W / 2 + 80, gy + 10, { zoom: 2 });
  } else {
    slab(b, d.key, W / 2 + 90, gy - 20, 40, { zoom: 2, seed: 7 });
    enemy(b, d.key, d.foe, W / 2 + 90, gy - 20, { zoom: 2 });
  }
  shade(b, 0, 352, W, 98, 0.62);
  const mech = `${t.mechanic}: ${(lang === 'en' ? d.en : d.it).toUpperCase()}`;
  text(b, mech, W / 2, 362, WHITE, { align: 'center', scale: fit(mech, W - 20, 1) });
  let y = 378;
  if (d.boss) { text(b, `${t.boss}: ${t.bosses[d.boss]}`, W / 2, y, RED, { align: 'center' }); y += 14; }
  if (d.reward) { text(b, t.reward(d.reward), W / 2, y, GOLD, { align: 'center' }); y += 14; }
  text(b, `${t.linkBio} · ${HANDLE}`, W / 2, 420, acc[2], { align: 'center' });
  frame(b, acc[1]);
  return finish(b);
}

function postDiscounts(t) {
  const { w: W, h: H } = POST;
  const b = scene('delta', W, H, { horizon: 0.78 });
  shade(b, 0, 0, W, H, 0.45);
  icon(b, 'gift', W / 2 - 27, 22, '#ffd23f', 6);
  text(b, t.save, W / 2, 88, GOLD, { scale: fit(t.save, W - 20, 4), align: 'center' });
  const card = (y, tier, off, min, key) => {
    b.rect(28, y, W - 56, 86, INK);
    b.rect(30, y + 2, W - 60, 82, rgba('#0e1024'));
    b.rect(30, y + 2, W - 60, 3, world(key).accent[1]);
    text(b, tier, W / 2, y + 12, world(key).accent[2], { scale: 2, align: 'center' });
    text(b, off, W / 2, y + 36, WHITE, { scale: 3, align: 'center' });
    text(b, min, W / 2, y + 70, DIM, { align: 'center' });
  };
  card(140, t.tier4, t.off3, t.min3, 'delta');
  card(240, t.tier8, t.off5, t.min5, 'omega');
  para(b, t.codeHow, W / 2, 340, W - 50, WHITE);
  text(b, `${t.linkBio} · ${HANDLE}`, W / 2, 410, GOLD, { align: 'center' });
  frame(b, rgba('#ffd23f'));
  return finish(b);
}

function postBosses(t, lang) {
  const { w: W, h: H } = POST;
  const b = scene('omega', W, H, { horizon: 0.84 });
  shade(b, 0, 0, W, H, 0.3);
  text(b, t.bossTitle, W / 2, 30, RED, { scale: fit(t.bossTitle, W - 20, 4), align: 'center' });
  text(b, t.bossSub, W / 2, 80, DIM, { align: 'center' });
  const n = names(lang);
  const slots = [['wind', 1], ['keeper', 3], ['weaver', 5], ['entity', 7]];
  const at = (i) => ({ cx: Math.round(W / 4 + (i % 2) * W / 2), by: 200 + Math.floor(i / 2) * 192 });
  // bosses first, names after: the Entity is tall and must never cover a name
  slots.forEach(([kind, idx], i) => {
    const { cx, by } = at(i);
    glow(b, cx, by - 40, world(DIMS[idx].key).hex.accent, 40, 0.6);
    boss(b, kind, cx, by, { zoom: 2 });
  });
  slots.forEach(([kind, idx], i) => {
    const { cx, by } = at(i);
    text(b, t.bosses[kind], cx, by + 8, WHITE, { align: 'center', scale: fit(t.bosses[kind], W / 2 - 8, 1) });
    text(b, n[idx].name, cx, by + 21, world(DIMS[idx].key).accent[2], { align: 'center' });
  });
  text(b, `${t.linkBio} · ${HANDLE}`, W / 2, 432, PINK, { align: 'center' });
  frame(b, rgba('#ff3b3b'));
  return finish(b);
}

function postBoard(t) {
  const { w: W, h: H } = POST;
  const b = scene('gamma', W, H, { horizon: 0.8 });
  shade(b, 0, 0, W, H, 0.45);
  icon(b, 'podium', W / 2 - 27, 26, '#ffd23f', 6);
  text(b, t.boardTitle, W / 2, 92, WHITE, { scale: fit(t.boardTitle, W - 20, 3), align: 'center' });
  // a sample board
  const rows = [['1', 'LAMPO', '0:29.0'], ['2', 'NEBBIA', '0:30.7'], ['3', 'COMETA', '0:32.4'], ['4', '???', '?:??.?']];
  b.rect(40, 136, W - 80, rows.length * 24 + 12, INK);
  rows.forEach(([r, nm, tm], i) => {
    const y = 144 + i * 24, c = i === 0 ? GOLD : i < 3 ? GREEN : DIM;
    text(b, r, 60, y, c, { scale: 2 });
    text(b, nm, 84, y, c, { scale: 2 });
    if (i === 0) icon(b, 'crown', 84 + measureText(nm) * 2 + 6, y + 1, '#ffd23f', 2);   // the week's leader, as in the game
    text(b, tm, W - 56, y, c, { scale: 2, align: 'right' });
  });
  let y = 260;
  for (const line of t.boardLines) y = para(b, line, W / 2, y, W - 50, WHITE) + 6;
  token(b, 50, 420, 2);
  token(b, W - 50, 420, 2);
  text(b, `${t.linkBio} · ${HANDLE}`, W / 2, 410, GOLD, { align: 'center' });
  frame(b, world('gamma').accent[1]);
  return finish(b);
}

// ---------------------------------------------------------------- stories
function storyTeaser(t) {
  const { w: W, h: H } = STORY;
  const b = scene('omega', W, H, { horizon: 0.78 });
  shade(b, 0, 0, W, H, 0.5);
  text(b, t.teaser1, W / 2, 150, DIM, { scale: 2, align: 'center' });
  text(b, t.teaser2, W / 2, 176, WHITE, { scale: fit(t.teaser2, W - 20, 3), align: 'center' });
  glow(b, W / 2, 300, '#ff3b3b', 60, 0.8);
  boss(b, 'entity', W / 2, 350, { zoom: 2, phase: 4 });
  text(b, 'THE DARK CHRONICLES', W / 2, 390, world('omega').accent[2], { scale: 2, align: 'center' });
  text(b, t.soon, W / 2, 420, GOLD, { scale: 4, align: 'center' });
  // room left free for the countdown sticker
  frame(b, world('omega').accent[1]);
  return finish(b);
}

function storyLive(t) {
  const { w: W, h: H } = STORY;
  const b = scene('alpha', W, H, { horizon: 0.66 });
  shade(b, 0, 0, W, 90, 0.4);
  text(b, t.live, W / 2, 100, GOLD, { scale: fit(t.live, W - 20, 5), align: 'center' });
  title(b, t, 170, 'alpha', 3);
  action(b, 'alpha', 380);
  shade(b, 0, 398, W, 242, 0.55);
  text(b, t.free, W / 2, 410, WHITE, { scale: fit(t.free, W - 20, 2), align: 'center' });
  // arrow toward the link sticker the user places below
  text(b, `↓ ${t.tapLink} ↓`, W / 2, 438, GOLD, { scale: 2, align: 'center' });
  text(b, SITE_HOST, W / 2, 530, world('alpha').accent[2], { align: 'center' });
  frame(b, world('alpha').accent[1]);
  return finish(b);
}

function storyHow(t) {
  const { w: W, h: H } = STORY;
  const b = scene('zeta', W, H, { horizon: 0.84 });
  shade(b, 0, 0, W, H, 0.55);
  text(b, t.howTitle, W / 2, 100, WHITE, { scale: fit(t.howTitle, W - 20, 4), align: 'center' });
  t.how.forEach(([ic, head, line], i) => {
    const y = 170 + i * 92;
    b.rect(26, y, W - 52, 78, INK);
    b.rect(28, y + 2, W - 56, 74, rgba('#0e1024'));
    icon(b, ic, 40, y + 12, world('zeta').hex.accentLight, 5);
    text(b, head, 100, y + 16, WHITE, { scale: 2 });
    text(b, line, 100, y + 44, DIM);
  });
  para(b, t.howMoves, W / 2, 454, W - 50, WHITE);
  text(b, `${t.linkBio} · ${HANDLE}`, W / 2, 510, PINK, { align: 'center' });
  frame(b, world('zeta').accent[1]);
  return finish(b);
}

function storyDiscounts(t) {
  const { w: W, h: H } = STORY;
  const b = scene('delta', W, H, { horizon: 0.82 });
  shade(b, 0, 0, W, H, 0.5);
  icon(b, 'gift', W / 2 - 36, 100, '#ffd23f', 8);
  text(b, t.save, W / 2, 190, GOLD, { scale: fit(t.save, W - 20, 4), align: 'center' });
  const card = (y, tier, off, min, key) => {
    b.rect(28, y, W - 56, 92, INK);
    b.rect(30, y + 2, W - 60, 88, rgba('#0e1024'));
    b.rect(30, y + 2, W - 60, 3, world(key).accent[1]);
    text(b, tier, W / 2, y + 12, world(key).accent[2], { scale: 2, align: 'center' });
    text(b, off, W / 2, y + 36, WHITE, { scale: 3, align: 'center' });
    text(b, min, W / 2, y + 74, DIM, { align: 'center' });
  };
  card(250, t.tier4, t.off3, t.min3, 'delta');
  card(356, t.tier8, t.off5, t.min5, 'omega');
  para(b, t.codeHow, W / 2, 466, W - 50, WHITE);
  text(b, `${t.linkBio} · ${HANDLE}`, W / 2, 530, GOLD, { align: 'center' });
  frame(b, rgba('#ffd23f'));
  return finish(b);
}

function storyShare(t) {
  const { w: W, h: H } = STORY;
  const b = scene('beta', W, H, { horizon: 0.8 });
  shade(b, 0, 0, W, H, 0.5);
  text(b, t.shareTitle, W / 2, 100, WHITE, { scale: fit(t.shareTitle, W - 20, 4), align: 'center' });
  // a small mock of the result picture
  const mx = W / 2 - 60, my = 150, mw = 120, mh = 214;
  b.rect(mx - 3, my - 3, mw + 6, mh + 6, world('beta').accent[1]);
  b.blit(scene('beta', mw, mh, { horizon: 0.7 }), mx, my);
  shade(b, mx, my + 120, mw, 70, 0.6);
  text(b, 'BETA', W / 2, my + 20, world('beta').accent[2], { scale: 2, align: 'center' });
  hero(b, 'beta', W / 2, my + 112, { zoom: 2 });
  text(b, '1:12.4', W / 2, my + 130, WHITE, { scale: 3, align: 'center' });
  text(b, '★★★', W / 2, my + 170, GOLD, { scale: 2, align: 'center' });
  let y = 392;
  for (const line of t.shareLines) y = para(b, line, W / 2, y, W - 40, WHITE, { scale: 1 }) + 2;
  text(b, `${t.linkBio} · ${HANDLE}`, W / 2, 520, PINK, { align: 'center' });
  frame(b, world('beta').accent[1]);
  return finish(b);
}

// ------------------------------------------------------------------- write
function writeAll(lang) {
  const t = T[lang];
  const dir = path.join(OUT, lang);
  fs.mkdirSync(dir, { recursive: true });
  const files = [
    ['post-1-lancio.png', postLaunch(t)],
    ['post-2-dimensioni-00-copertina.png', postDimsCover(t, lang)],
    ...DIMS.map((d, i) => [`post-2-dimensioni-${String(i + 1).padStart(2, '0')}-${d.key}.png`, postDim(t, lang, i)]),
    ['post-3-sconti.png', postDiscounts(t)],
    ['post-4-boss.png', postBosses(t, lang)],
    ['post-5-classifica.png', postBoard(t)],
    ['storia-1-teaser.png', storyTeaser(t)],
    ['storia-2-online.png', storyLive(t)],
    ['storia-3-come-si-gioca.png', storyHow(t)],
    ['storia-4-sconti.png', storyDiscounts(t)],
    ['storia-5-condividi.png', storyShare(t)]
  ];
  for (const [name, bmp] of files) fs.writeFileSync(path.join(dir, name), encodePng(bmp));
  return files.length;
}

const n = writeAll('it') + writeAll('en');
console.log(`${n} immagini scritte in ${OUT}/it e ${OUT}/en`);

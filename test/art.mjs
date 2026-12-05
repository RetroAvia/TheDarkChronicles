// Art direction checks: the rules of docs/DIREZIONE-ARTISTICA.md turned into
// tests, run on the real generators (pure JS, no browser needed).
//   node test/art.mjs
import { WORLDS, HERO, BASE } from '../src/art/palette.js';
import { buildHero, HERO_FRAME } from '../src/art/hero.js';
import { buildEnemies, ENEMY_FRAME } from '../src/art/enemies.js';
import { buildBoss, BOSS_FRAMES } from '../src/art/boss.js';
import { buildSlab } from '../src/art/terrain.js';
import { buildBackdrop, buildSky, STRIP_W } from '../src/art/backdrop.js';
import { buildCrystal, buildCheckpoint, buildPortal, buildSpikeTooth, buildSpring } from '../src/art/props.js';
import { GLYPHS, glyphFor, measureText, wrapText } from '../src/art/font.js';
import { ICONS, EMOJI_ICON } from '../src/art/icons.js';
import { LEVELS, TUTORIAL_LEVEL } from '../src/world/levels.js';
import { unpack } from '../src/gfx/Bitmap.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
};
const section = (t) => console.log(`\n── ${t}`);

// relative luminance (WCAG) of a packed colour
function lum(c) {
  const [r, g, b] = unpack(c).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

// ------------------------------------------------------------------ hero
section('Eroe');
for (const [key, w] of Object.entries(WORLDS)) {
  const hero = buildHero(w.accent);
  const all = Object.values(hero).flat();
  const sizesOk = all.every((f) => f.w === HERO_FRAME && f.h === HERO_FRAME);
  // feet on the frame's bottom edge in every grounded pose
  const grounded = [...hero.idle, ...hero.run, ...hero.land, ...hero.attack, ...hero.shoot];
  const feetOk = grounded.every((f) => { const b = f.bounds(); return b.y + b.h === HERO_FRAME; });
  if (key === 'alpha') {
    check('ogni fotogramma è 32x32', sizesOk);
    check('i piedi poggiano sul bordo inferiore in ogni posa a terra', feetOk);
    const b = hero.idle[0].bounds();
    check('il corpo sta nella hitbox in larghezza (15 px ± casco e jetpack)', b.w <= 20, `larghezza ${b.w}`);
    check('il casco sporge al massimo 4 px sopra la hitbox (22 px)', b.h <= 26, `altezza ${b.h}`);
    check('tutte le animazioni previste', ['idle', 'run', 'jump', 'fall', 'land', 'dash', 'hurt', 'attack', 'shoot'].every((a) => hero[a]?.length));
  } else if (!sizesOk || !feetOk) {
    check(`eroe corretto in ${key}`, false);
  }
}

// --------------------------------------------------------------- enemies
section('Nemici');
for (const [key, w] of Object.entries(WORLDS)) {
  const e = buildEnemies(w.enemy);
  const frames = Object.values(e).flatMap((a) => Object.values(a).flat());
  const ok = frames.every((f) => f.w === ENEMY_FRAME && f.h === ENEMY_FRAME && f.countOpaque() > 20);
  if (!ok) check(`nemici di ${key}`, false);
  // hostile colour must pop from the sky it is seen against
  const c = contrast(w.enemy[2], w.sky[2]);
  check(`${key}: i nemici si staccano dal cielo (contrasto ${c.toFixed(2)} ≥ 2)`, c >= 2);
}
check('le sette famiglie di nemici esistono', Object.keys(buildEnemies(WORLDS.alpha.enemy)).join() === 'crawler,hunter,flyer,turret,armored,hopper,bomber');

// ---------------------------------------------------------------- bosses
section('Boss');
for (const kind of ['entity', 'keeper']) {
  for (const phase of [1, 2, 3, 4]) {
    const anims = buildBoss(kind, phase);
    const S = BOSS_FRAMES[kind].size;
    const ok = Object.values(anims).flat().every((f) => f.w === S && f.h === S && f.countOpaque() > 200);
    if (!ok) check(`${kind} fase ${phase}`, false);
  }
  check(`${kind}: sei stati, quattro fasi`, Object.keys(buildBoss(kind, 1)).length === 6);
}
{
  // each phase must look different from the previous one
  const a = buildBoss('entity', 1).idle[0], b = buildBoss('entity', 4).idle[0];
  let diff = 0;
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) diff++;
  check('la fase 4 del boss è visibilmente diversa dalla fase 1', diff > 150, `${diff} pixel`);
}

// --------------------------------------------------------------- terrain
section('Piattaforme: la grafica non mente sulla collisione');
let slabs = 0, slabBad = [];
for (const lvl of [TUTORIAL_LEVEL, ...LEVELS]) {
  const w = WORLDS[lvl.key];
  const plats = [...lvl.platforms, ...(lvl.bossArena?.platforms || [])];
  for (const p of plats) {
    if (p.spring) continue;
    const kind = p.crumble ? 'crumble' : p.moving ? 'moving' : 'solid';
    const { bmp, ax, ay } = buildSlab(lvl.bossArena?.platforms?.includes(p) ? WORLDS.arena : w, p.w / 2, p.h / 2, { kind, seed: p.x });
    slabs++;
    // body = collision box + 1px outline; only moving platforms add 2px of
    // thruster glow underneath
    const expectW = Math.max(3, Math.round(p.w / 2)) + 2;
    const expectH = Math.max(3, Math.round(p.h / 2)) + 2 + (kind === 'moving' ? 2 : 0);
    if (bmp.w !== expectW || bmp.h !== expectH || ax !== 1 || ay !== 1) slabBad.push(`${lvl.key}@${p.x}`);
  }
}
check(`${slabs} piattaforme disegnate esattamente nella loro hitbox`, slabBad.length === 0, slabBad.slice(0, 5).join(', '));
check('le piattaforme che crollano sono crepate fin dall\'inizio', (() => {
  const a = buildSlab(WORLDS.gamma, 60, 10, { kind: 'solid', seed: 5 }).bmp;
  const b = buildSlab(WORLDS.gamma, 60, 10, { kind: 'crumble', seed: 5 }).bmp;
  let d = 0;
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) d++;
  return d > 60;
})());
check('le punte sono alte quanto la loro hitbox (10 px)', buildSpikeTooth(WORLDS.alpha).h === 10);
check('la molla è alta quanto la sua piattaforma a riposo', (() => {
  const s = buildSpring(WORLDS.beta, 25, 8).rest.bounds();
  return s.y <= 4 && s.y + s.h >= 12;
})());

// ------------------------------------------------------------- backdrops
section('Sfondi');
for (const [key, w] of Object.entries(WORLDS)) {
  const bd = buildBackdrop(w);
  const tiles = bd.far.every((f) => f.w === STRIP_W) && bd.mid[0].w === STRIP_W;
  // seamless: the first and last column of every strip continue each other
  // no seam: the wrap-around edge (last column → first) is no harsher than
  // the harshest edge between two neighbouring columns inside the strip
  const edge = (b, x0, x1) => {
    let n = 0;
    for (let y = 0; y < b.h; y++) if ((b.get(x0, y) !== 0) !== (b.get(x1, y) !== 0)) n++;
    return n;
  };
  const seam = [...bd.far, ...bd.mid].every((b) => {
    let worst = 0;
    for (let x = 0; x + 1 < b.w; x++) worst = Math.max(worst, edge(b, x, x + 1));
    return edge(b, b.w - 1, 0) <= worst;
  });
  if (!tiles || !seam) check(`${key}: strisce continue e senza giunture`, false);
  // backgrounds never use the brightest colours reserved for gameplay
  const sky = buildSky(w, 64, 64);
  const maxSky = Math.max(...[...new Set(sky.px)].map(lum));
  check(`${key}: il cielo resta più scuro di cristalli ed eroe`, maxSky < lum(w.crystal[1]) && maxSky < lum(HERO.red[2]));
}

// ------------------------------------------------------------------ font
section('Font pixel');
const { SITE_HOST } = await import('../src/site.js');
const { _DICTS } = await import('../src/i18n/index.js');
const keyNames = ['SPAZIO', 'SPACE', 'MAIUSC', 'SHIFT', '←', '→', '↑', '↓', 'ESC'];
const allLevels = [TUTORIAL_LEVEL, ...LEVELS];
const texts = [
  ...allLevels.flatMap((l) => [l.name, l.subtitle, l.nameI18n.en, l.subtitleI18n.en]),
  // the in-world signs, in both languages, with the {placeholders} filled in
  ...allLevels.flatMap((l) => l.signs.flatMap((s) => [...s.lines, ...(s.touchLines || []), ...(s.linesEn || []), ...(s.touchLinesEn || [])]))
    .map((line) => line.replace(/\{\w+\}/g, keyNames.join(''))),
  // what the share picture writes with the pixel font
  ...Object.values(_DICTS).flatMap((d) => [...Object.values(d.share), d.title.presents.toUpperCase(), d.popup.token, d.popup.owned]),
  SITE_HOST, '@retroavia_', 'THE DARK CHRONICLES', '3° 1st 2nd',
  'àèéìòùÀÈÉÌÒÙ€%+-×0123456789'
].map((line) => String(line).replace(/\{\w+\}/g, ''));
const missing = new Set();
for (const t of texts) for (const ch of t) if (ch !== ' ' && !GLYPHS.has(ch)) missing.add(ch);
check('ogni carattere dei testi di gioco ha il suo glifo', missing.size === 0, [...missing].join(' '));
check('i caratteri sconosciuti diventano "?" (mai invisibili)', glyphFor('☃') === GLYPHS.get('?'));
check('le lettere accentate senza glifo tornano alla base (Á → A)', glyphFor('Á') === GLYPHS.get('A'));
check('altezza maiuscole 7 px', GLYPHS.get('H').rows.filter((r) => r.includes('#')).length === 7);
check('i cartelli stanno nella loro larghezza massima', TUTORIAL_LEVEL.signs.every((s) => [...s.lines, ...(s.touchLines || [])].every((l) => wrapText(l, 104).every((x) => measureText(x) <= 104))));

// ----------------------------------------------------------------- icons
section('Icone');
check('ogni icona è 9x9', Object.values(ICONS).every((i) => i.w === 9 && i.h === 9 && i.rows.length === 9 && i.rows.every((r) => r.length === 9)));
check('ogni emoji mappata ha un\'icona', Object.values(EMOJI_ICON).every((n) => ICONS[n]));
check('ogni cartello del tutorial ha un\'icona', TUTORIAL_LEVEL.signs.every((s) => ICONS[s.iconName]));
{
  // every emoji written anywhere in the interface or the texts must have a
  // pixel icon (ui/icons.js turns them into icons): none may reach the screen
  // as a raw, OS-dependent emoji
  const fs = await import('node:fs');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`]));
  const files = [
    ...walk('src/ui'), ...walk('src/i18n'),
    'src/core/Game.js', 'src/narrative/story.js', 'src/narrative/story.en.js', 'src/narrative/quiz.js', 'src/narrative/quiz.en.js', 'src/world/classes.js'
  ];
  const re = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?/gu;
  const unmapped = new Set();
  for (const f of files) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(re)) {
      const e = m[0];
      if (!EMOJI_ICON[e] && !EMOJI_ICON[e.replace(/\uFE0F/g, '')] && !EMOJI_ICON[`${e}\uFE0F`]) unmapped.add(`${e} (${f})`);
    }
  }
  check('ogni emoji di interfaccia e testi diventa un\'icona pixel', unmapped.size === 0, [...unmapped].slice(0, 6).join(', '));
}

// ----------------------------------------------------------------- props
section('Oggetti');
for (const [key, w] of Object.entries(WORLDS)) {
  const ok = buildCrystal(w).length === 6 && buildPortal(w).open.length === 6 && buildCheckpoint(w).on.length === 3;
  if (!ok) check(`oggetti di ${key}`, false);
}
check('cristalli, portale e checkpoint in ogni dimensione', true);
check('il contorno di base è quasi nero', lum(BASE.ink) < 0.01);

console.log(failed ? `\n❌ ${failed} CONTROLLI FALLITI` : '\n✅ DIREZIONE ARTISTICA RISPETTATA');
process.exit(failed ? 1 : 0);

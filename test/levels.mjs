// Level checks: the Tiled maps (levels/*.tmj), what is placed in them, and
// — with the route planner (test/lib/planner.mjs) driving the real physics —
// that every level can be finished and every crystal, checkpoint and token
// can be reached with the moves available at that point of the campaign.
//   node test/levels.mjs            (after tools/build-levels.mjs)
import { readFileSync, readdirSync } from 'node:fs';
import { LEVELS, TUTORIAL_LEVEL, BOSS_LEVELS } from '../src/world/levels.js';
import { parseMap, tiledProject } from '../src/world/tmj.js';
import { QUIZ_QUESTIONS } from '../src/narrative/quiz.js';
import { STORY } from '../src/narrative/story.js';
import { Planner, abilitiesFor } from './lib/planner.mjs';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
};
const section = (t) => console.log(`\n── ${t}`);
const overlap = (a, b, m = 1) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > m && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > m;

// ------------------------------------------------------------------ files
section('Mappe Tiled');
const files = readdirSync(new URL('../levels/', import.meta.url)).filter((f) => f.endsWith('.tmj')).sort();
check(`${files.length} mappe .tmj (addestramento + 8 dimensioni)`, files.length === 9, files.join(', '));
for (const f of files) {
  const raw = JSON.parse(readFileSync(new URL(`../levels/${f}`, import.meta.url), 'utf8'));
  let ok = true, msg = '';
  try { parseMap(raw); } catch (e) { ok = false; msg = e.message; }
  check(`${f}: si apre in Tiled (formato mappa ${raw.type}, ${raw.width}x${raw.height} celle) e il gioco la capisce`, ok && raw.type === 'map' && raw.orientation === 'orthogonal', msg);
}
const project = JSON.parse(readFileSync(new URL('../levels/the-dark-chronicles.tiled-project', import.meta.url), 'utf8'));
check('il progetto Tiled descrive tutte le classi di oggetti', JSON.stringify(project.propertyTypes) === JSON.stringify(tiledProject().propertyTypes));
check('id da 0 a 8, in ordine', [TUTORIAL_LEVEL, ...LEVELS].map((l) => l.id).join() === '0,1,2,3,4,5,6,7,8');
check('un boss ogni due dimensioni (2, 4, 6, 8)', BOSS_LEVELS.join() === '2,4,6,8', BOSS_LEVELS.join());
check('i quattro boss sono tutti diversi', new Set(LEVELS.filter((l) => l.bossArena).map((l) => l.bossArena.boss.kind)).size === 4);

// ------------------------------------------------------------ placement
section('Oggetti al posto giusto');
for (const l of [TUTORIAL_LEVEL, ...LEVELS]) {
  const rooms = [{ ...l, name: 'dimensione' }];
  if (l.bossArena) rooms.push({ ...l.bossArena, name: 'arena' });
  const issues = [];
  for (const r of rooms) {
    const solid = r.platforms.filter((p) => !p.oneway && !p.toggle && !p.crusher && !p.moving);
    const things = [
      ...(r.collectibles || []).map((c, i) => ({ n: `cristallo ${i}`, x: c.x, y: c.y, w: 20, h: 20 })),
      ...(r.tokens || []).map((c, i) => ({ n: `gettone ${i}`, x: c.x, y: c.y, w: 22, h: 22 })),
      ...(r.checkpoints || []).map((c, i) => ({ n: `checkpoint ${i}`, x: c.x, y: c.y, w: c.w, h: c.h })),
      ...(r.enemies || []).filter((e) => e.type !== 'boss').map((e, i) => ({ n: `nemico ${i} (${e.type})`, x: e.x, y: e.y, w: e.w, h: e.h })),
      ...(r.goal && !r.goal.hidden ? [{ n: 'portale', x: r.goal.x, y: r.goal.y, w: 40, h: 70 }] : [])
    ];
    for (const t of things) for (const p of solid) if (overlap(t, p, 2)) issues.push(`${r.name}: ${t.n} dentro un blocco a (${p.x}, ${p.y})`);
    // checkpoints, the exit and ground enemies stand on something solid
    const standing = [...(r.checkpoints || []).map((c) => ({ n: 'checkpoint', ...c })), ...(r.goal && !r.goal.hidden ? [{ n: 'portale', ...r.goal, w: 40, h: 70 }] : [])];
    for (const t of standing) {
      const under = r.platforms.some((p) => !p.crumble && !p.toggle && !p.breakable && Math.abs(p.y - (t.y + t.h)) <= 2 && t.x + t.w > p.x && t.x < p.x + p.w);
      if (!under) issues.push(`${r.name}: ${t.n} a (${t.x}, ${t.y}) non poggia su un blocco stabile`);
    }
    for (const h of r.hazards || []) {
      if (h.type !== 'spikes') continue;
      if (!r.platforms.some((p) => Math.abs(p.y - (h.y + h.h)) <= 1 && h.x >= p.x && h.x + h.w <= p.x + p.w)) issues.push(`${r.name}: spine sospese a (${h.x}, ${h.y})`);
    }
    for (const p of r.platforms) if (p.w > 4000 || p.h > 4000) issues.push(`${r.name}: blocco troppo grande a (${p.x}, ${p.y})`);
  }
  check(`L${l.id} ${l.name}`, issues.length === 0, issues.slice(0, 4).join(' · '));
}
for (const l of LEVELS) {
  check(`L${l.id}: 3 gettoni nascosti, almeno 3 checkpoint, un tempo da battere`, l.tokens.length === 3 && l.checkpoints.length >= 3 && l.par >= 40,
    `gettoni ${l.tokens.length}, checkpoint ${l.checkpoints.length}, par ${l.par}`);
}

// ------------------------------------------------------------- planner
section('Percorsi (fisica reale del giocatore)');
for (const l of [TUTORIAL_LEVEL, ...LEVELS]) {
  const t0 = Date.now();
  const r = new Planner(l, abilitiesFor(l.id)).explore().report();
  const ms = Date.now() - t0;
  check(`L${l.id} ${l.name}: finibile, tutto raggiungibile, nessuna trappola (percorso migliore ${r.route.toFixed(1)} s, ${ms} ms)`,
    r.problems.length === 0, r.problems.slice(0, 5).join(' · '));
  if (l.id > 0) {
    // the par (third star) leaves room over the fastest possible route
    check(`L${l.id}: il tempo da battere (${l.par} s) è sopra il percorso migliore`, l.par >= r.route * 1.3, `percorso ${r.route.toFixed(1)} s`);
    check(`L${l.id}: lunghezza da livello vero (percorso migliore 18-60 s)`, r.route >= 18 && r.route <= 60, `${r.route.toFixed(1)} s`);
  }
}

// -------------------------------------------------------- quiz & story
section('Quiz e storia');
{
  const issues = [];
  const seen = new Set();
  QUIZ_QUESTIONS.forEach((q, i) => {
    if (typeof q.correct !== 'number' || q.correct < 0 || q.correct >= q.answers.length) issues.push(`#${i} risposta giusta non valida`);
    if (new Set(q.answers).size !== q.answers.length) issues.push(`#${i} risposte doppie`);
    if (!q.fact || !q.category) issues.push(`#${i} senza curiosità o categoria`);
    const k = q.question.trim().toLowerCase();
    if (seen.has(k)) issues.push(`domanda doppia: ${q.question.slice(0, 40)}`);
    seen.add(k);
  });
  check(`${QUIZ_QUESTIONS.length} domande del quiz valide`, issues.length === 0, issues.slice(0, 3).join(' · '));
  const missing = LEVELS.flatMap((l) => ['intro', 'outro'].map((t) => `${t}${l.id}`)).filter((k) => !STORY[k]);
  check('ogni dimensione ha la storia di inizio e di fine', missing.length === 0, missing.join(', '));
}

console.log(failed ? `\n❌ ${failed} CONTROLLI FALLITI` : '\n✅ LIVELLI OK');
process.exit(failed ? 1 : 0);

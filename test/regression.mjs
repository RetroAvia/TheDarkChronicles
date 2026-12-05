// Regression checks for the bugs found in the September 2026 audit
// (TDC audit, IDs B1-B30). Each check drives the real game code; a failure
// means one of those bugs has come back.
import { installGlobals, installApiFetch, flush, canvas, uiRoot } from './harness.mjs';
installGlobals();

const { Renderer } = await import('../src/core/Renderer.js');
const { Game } = await import('../src/core/Game.js');
const { LEVELS, TUTORIAL_LEVEL } = await import('../src/world/levels.js');
const { Player, MELEE_REACH } = await import('../src/entities/Player.js');
const { Platform } = await import('../src/entities/Platform.js');
const { LevelRuntime } = await import('../src/world/LevelRuntime.js');
const { Boss } = await import('../src/entities/Boss.js');

let failures = 0;
const log = [];
const check = (name, cond, detail = '') => {
  if (cond) log.push(`  ✓ ${name}`);
  else { failures++; log.push(`  ✗ ${name} ${detail}`); }
};
const section = (t) => log.push(`\n── ${t}`);
const inter = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ------------------------------------------------------------------ B4
section('B4 · Spawn e checkpoint lontani dai nemici');
for (const l of [TUTORIAL_LEVEL, ...LEVELS]) {
  const points = [{ n: 'spawn', x: l.spawn.x, y: l.spawn.y }];
  (l.checkpoints || []).forEach((c, i) => {
    points.push({ n: `checkpoint ${i + 1}`, x: c.x + (c.w || 28) / 2 - 15, y: c.y + (c.h || 60) - 44 });
  });
  const bad = [];
  for (const p of points) {
    const box = { x: p.x - 20, y: p.y - 10, w: 70, h: 100 }; // down to where the player lands
    for (const e of l.enemies || []) {
      if (e.type === 'boss' || l.id === 0) continue;
      const w = e.w || 28, h = e.h || 28;
      const flying = e.type === 'flyer' || e.type === 'bomber';
      const reach = e.type === 'turret' ? 0 : (e.range || 80) * (e.type === 'flyer' ? 2.4 : 1) + (e.type === 'bomber' ? 70 : 0);
      const zone = { x: e.x - reach, y: e.y - (flying ? 40 : 0), w: w + 2 * reach, h: h + (flying ? (e.type === 'bomber' ? 480 : 80) : 0) };
      if (inter(box, zone)) bad.push(`${p.n} ↔ ${e.type}@${e.x}`);
      if (e.type === 'turret' && Math.abs((e.y + h / 2) - (p.y + 22)) < 30 && Math.abs(e.x - p.x) < 340) bad.push(`${p.n} nel tiro della torretta@${e.x}`);
    }
  }
  check(`L${l.id} ${l.name}`, bad.length === 0, bad.join(', '));
}

// ------------------------------------------------------------------ B6
section('B6 · I nemici a terra restano sulla loro piattaforma');
for (const l of LEVELS) {
  const rt = new LevelRuntime(l.id);
  let offEdge = 0;
  for (let i = 0; i < 60 * 12; i++) {
    rt.update(1 / 120, 99999, -9999); // player far away: every enemy just patrols
    for (const e of rt.enemies) {
      if (!e.platform || !e.alive) continue;
      const p = e.platform;
      // hoppers leave the ground on purpose while they leap
      if (e.x < p.x - 0.01 || e.x + e.w > p.x + p.w + 0.01 || (!e.airborne && Math.abs(e.y + e.h - p.y) > 0.01)) offEdge++;
    }
  }
  const unbound = rt.enemies.filter((e) => e.type !== 'flyer' && e.type !== 'bomber' && !e.platform).length;
  check(`L${l.id}: nessun nemico nel vuoto (12 s di pattuglia)`, offEdge === 0 && unbound === 0, `fuori=${offEdge} senza piattaforma=${unbound}`);
}

// ------------------------------------------------------------------ B3
section('B3 · I boss combattono solo nella loro arena');
for (const id of [2, 4, 6, 8]) {
  const rt = new LevelRuntime(id);
  const boss = rt.arenaBoss;
  let shots = 0;
  // the player is still in the main dimension: the arena boss sleeps
  for (let i = 0; i < 120 * 10; i++) { rt.update(1 / 120, rt.data.spawn.x, rt.data.spawn.y); if (boss.wantsToFire || boss.emit.length) shots++; }
  check(`L${id}: nessun colpo mentre il giocatore è nella dimensione`, shots === 0 && boss.awake === false, `colpi=${shots}`);
  rt.inBossArena = true;
  const A = rt.data.bossArena;
  for (let i = 0; i < 120 * 14; i++) { rt.update(1 / 120, A.entryX, A.entryY); if (boss.wantsToFire || boss.emit.length) shots++; }
  check(`L${id}: nell'arena si sveglia e attacca`, boss.awake === true && shots > 0, `colpi=${shots}`);
}

// ------------------------------------------------------------------ B20
section('B20 · Il boss attraversa tutte e 4 le fasi');
for (const hp of [5, 8]) {
  const b = new Boss({ x: 0, y: 0, health: hp });
  const phases = new Set();
  for (let h = hp; h >= 1; h--) { b.health = h; phases.add(b.currentPhase); }
  check(`${hp} punti vita → fasi 1, 2, 3, 4`, phases.size === 4, [...phases].join(','));
}

// ------------------------------------------------------------------ B5
section('B5 · La lama colpisce fin dove viene disegnata');
{
  const p = new Player();
  p.x = 100; p.y = 100; p.facing = 1;
  const mb = p.meleeBounds;
  check('portata della lama = MELEE_REACH', Math.abs(mb.x + mb.w - (p.x + p.w / 2) - MELEE_REACH) < 0.01);
  p.facing = -1;
  const ml = p.meleeBounds;
  check('simmetrica verso sinistra', Math.abs((p.x + p.w / 2) - ml.x - MELEE_REACH) < 0.01);
}

// ------------------------------------------------------------------ B22
section('B22 · Uno scatto in aria per salto');
{
  const pl = new Player();
  pl.abilities = { doubleJump: true, dash: true, ranged: false, melee: false };
  const world = { platforms: [new Platform({ x: -100, y: 500, w: 100, h: 20 })] };
  pl.spawn(-40, 456);
  for (let i = 0; i < 30; i++) pl.update(1 / 120, {}, world);
  pl.requestJump();
  let dashes = 0;
  for (let i = 0; i < 240; i++) {
    if (i > 30 && pl.dashCooldown <= 0 && !pl.isDashing) { pl.requestDash(); }
    pl.update(1 / 120, { right: true }, world);
    if (pl.dashJustStarted) dashes++;
    if (pl.y > 900) break;
  }
  check('un solo scatto prima di toccare terra', dashes === 1, `scatti=${dashes}`);
}

// ------------------------------------------------------------------ B7
const renderer = new Renderer(canvas);
const game = new Game(renderer);
section('B7 · Nessun input "fantasma" tra una schermata e l\'altra');
game.save.data.bestLevel = 9;
game.loadLevel(2, { showIntro: true, resetCheckpoint: true });
game.input._pauseEdge = true; // ESC premuto durante la storia
game.input._jumpEdge = true;  // SPAZIO premuto durante la storia
game.beginPlaying();
game.update(1 / 120);
check('il livello parte senza mettersi in pausa', game.state === 'playing', `stato=${game.state}`);
check('e senza saltare da solo', game.player.vy >= 0, `vy=${game.player.vy.toFixed(0)}`);

// ------------------------------------------------------------------ B10
section('B10 · Morire contro il boss finale fa riprovare lo scontro');
game.loadLevel(8, { showIntro: false, resetCheckpoint: true });
game.beginPlaying();
game.player.x = game.level.data.bossArena.triggerX + 5;
for (let i = 0; i < 240; i++) game.update(1 / 120);
check('il portale porta nell\'arena', game.level.inBossArena);
check('la barra del boss è visibile nell\'arena', !!game.bossBar);
game.player.energy = 0;
game.player.invulnerable = false;
game._onPlayerDeath();
for (let i = 0; i < 120; i++) game.update(1 / 120);
check('game over', game.state === 'gameover', game.state);
const screens = uiRoot.querySelectorAll('.ra-screen');
screens[screens.length - 1].querySelectorAll('.ra-btn')[0].click();
check('"Riprova" riparte dentro l\'arena', game.level.inBossArena && game.player.x >= game.level.data.bossArena.room.left, `x=${Math.round(game.player.x)}`);
check('con il boss a piena salute', game.level.boss.health === game.level.boss.maxHealth);

// ------------------------------------------------------------------ B27
section('B27 · Il punteggio dopo un game over');
game.loadLevel(3, { showIntro: false, resetCheckpoint: true });
game.beginPlaying();
game.score = 1000;
game.levelStartScore = 1000;
game.collectedCrystalIndices = new Set([0, 1]);
game.score += 300;
game.triggerGameOver();
let s2 = uiRoot.querySelectorAll('.ra-screen');
s2[s2.length - 1].querySelectorAll('.ra-btn')[0].click();
check('riparte da inizio livello + i cristalli tenuti', game.score === 1100, `score=${game.score}`);
game.score += 50;
game.triggerGameOver();
s2 = uiRoot.querySelectorAll('.ra-screen');
s2[s2.length - 1].querySelectorAll('.ra-btn')[0].click();
check('un secondo game over non conta due volte i cristalli', game.score === 1100, `score=${game.score}`);

// ---------------------------------------------------- bordi del livello
section('Bordi del livello: non si esce dallo schermo');
game.loadLevel(5, { showIntro: false, resetCheckpoint: true });
game.beginPlaying();
game.input.state.left = true;
for (let i = 0; i < 120 * 4; i++) { game.update(1 / 120); game.player.invulnerable = true; }
game.input.state.left = false;
check('camminando a sinistra dallo spawn si resta dentro il livello', game.player.x >= 0, `x=${game.player.x.toFixed(0)}`);

// ------------------------------------------------------------- B1 / B2
section('B1 · I codici non si possono inventare');
{
  const rewards = await import('../src/rewards/rewards.js');
  check('il gioco non contiene più un generatore di codici', typeof rewards.generateRewardCode === 'undefined');
  const { verifyCode, issueCode, DEV_SECRET } = await import('../api/_codes.js');
  const real = issueCode('final', DEV_SECRET);
  check('un codice emesso dal server è valido', verifyCode(real, DEV_SECRET).valid);
  check('un codice inventato con lo stesso formato NO', !verifyCode('RETRO5-0ZK7Q2XM-H8TPWA', DEV_SECRET).valid);
  check('un codice del vecchio gioco viene riconosciuto come tale', verifyCode('RETRO5-GA12X-ABCD', DEV_SECRET).legacy === true);
}

section('B2 · Il premio è salvato appena finisci il livello');
{
  installApiFetch({ mode: 'offline' });
  game.save.data.rewardCodes = {};
  game.save.data.pendingRewards = {};
  game.save.data.unlockedRewards = [];
  game.loadLevel(4, { showIntro: false, resetCheckpoint: true });
  game.beginPlaying();
  game.score = 0;
  game.levelComplete();
  await flush();
  check('subito dopo il traguardo il premio è già in memoria (in attesa)', !!game.save.getPendingRewards().midpoint, JSON.stringify(game.save.data.pendingRewards));
  check('e il gioco è ancora sui risultati / la storia di fine livello', ['level-complete', 'results', 'story'].includes(game.state), game.state);
  game.showReward(4);
  await flush();
  const box = uiRoot.querySelectorAll('.ra-reward-code');
  check('offline la schermata premio mostra l\'errore e "Riprova"', box.length > 0 && box[box.length - 1].classList.contains('is-error'));

  installApiFetch({ mode: 'down' });
  game.showMainMenu('rewards');
  await flush();
  check('server giù: il premio resta in attesa, non si perde', !!game.save.getPendingRewards().midpoint && !game.save.getRewardCode('midpoint'));
  check('la pagina Premi mostra la riga "codice in arrivo"', uiRoot.querySelectorAll('.ra-code-row--pending').length === 1);

  installApiFetch();
  game.showMainMenu();
  await flush(60);
  const code = game.save.getRewardCode('midpoint');
  check('appena il server risponde, il menu recupera il codice da solo', /^RETRO3-/.test(String(code)), String(code));
  check('e non è più in attesa', !game.save.getPendingRewards().midpoint);
}

// ------------------------------------------------------------------ B13
section('B13 · Le risposte del quiz sono mescolate');
{
  const pos = [0, 0, 0, 0];
  let wrongMapping = 0;
  const { QUIZ_QUESTIONS } = await import('../src/narrative/quiz.js');
  for (let i = 0; i < 1200; i++) {
    const q = game._pickQuizQuestion();
    const original = QUIZ_QUESTIONS.find((o) => o.question === q.question);
    if (original.answers[original.correct] !== q.answers[q.correct]) wrongMapping++;
    if (q.answers.length === 4) pos[q.correct]++;
  }
  check('la risposta giusta resta quella giusta', wrongMapping === 0, `errori=${wrongMapping}`);
  const min = Math.min(...pos), max = Math.max(...pos);
  check('ogni posizione è quella giusta circa 1 volta su 4', min > 0 && max / min < 1.5, pos.join('/'));
}

console.log(log.join('\n'));
console.log(`\n${failures === 0 ? '✅ NESSUNA REGRESSIONE' : `❌ ${failures} REGRESSIONI`}`);
process.exit(failures === 0 ? 0 : 1);

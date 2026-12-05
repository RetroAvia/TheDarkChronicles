// The new moves and the dimension mechanics, on the real Player and
// LevelRuntime classes: wall slide and wall jump, ground pound, cracked
// blocks, one-way ledges, rhythm blocks, conveyors, wind, teleport gates,
// crushers, geysers and lightning, and the three new enemies.
//   node test/moves.mjs
import { Player } from '../src/entities/Player.js';
import { Platform } from '../src/entities/Platform.js';
import { Enemy } from '../src/entities/Enemy.js';
import { Hazard } from '../src/entities/Hazard.js';
import { LevelRuntime, TOGGLE_PERIOD } from '../src/world/LevelRuntime.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
};
const section = (t) => console.log(`\n── ${t}`);
const DT = 1 / 60;

function hero(ab = {}) {
  const p = new Player();
  p.abilities = { doubleJump: true, dash: true, melee: true, wallJump: true, pound: true, ...ab };
  return p;
}
function stand(p, plat, x) {
  p.x = x; p.y = plat.y - p.h; p.onGround = true; p.groundPlatform = plat;
}
function step(p, world, input = {}, n = 1) {
  for (let i = 0; i < n; i++) {
    world.applyForces?.(p);
    p.update(DT, input, world);
    world.checkTeleport?.(p, DT);
    if (world.update) world.update(DT, p); else for (const q of world.platforms) q.update(DT);
  }
}
/** A runtime from a bare level description. */
function runtime(platforms, extra = {}) {
  return new LevelRuntime({
    id: 99, key: 'alpha', name: 't', par: 60, width: 4000, height: 2000,
    room: { left: -2000, right: 4000, top: -2000, bottom: 2000 },
    spawn: { x: 0, y: 0 }, platforms, collectibles: [], tokens: [], enemies: [], hazards: [], zones: [], checkpoints: [],
    goal: { x: 3900, y: 0, hidden: true }, ...extra
  });
}

// ------------------------------------------------------------ wall jump
section('Salto dal muro');
{
  const floor = new Platform({ x: -500, y: 500, w: 1500, h: 40 });
  const wall = new Platform({ x: 200, y: -500, w: 40, h: 1000 });
  const world = { platforms: [floor, wall] };
  const p = hero({ doubleJump: false, dash: false });
  stand(p, floor, 150);
  p.requestJump();
  let slid = false, maxVy = 0, kicked = false;
  for (let i = 0; i < 90; i++) {
    step(p, world, { right: true });
    if (p.wallSliding) { slid = true; maxVy = Math.max(maxVy, p.vy); }
    if (slid && !kicked && p.vy > 60) { p.requestJump(); kicked = true; }
    if (p.wallJumpedThisFrame) break;
  }
  check('tenendo verso il muro si scivola piano', slid && maxVy <= 171, `vy max ${maxVy.toFixed(0)}`);
  check('saltando dal muro si viene spinti via e in alto', p.vx < -200 && p.vy < -600, `vx ${p.vx.toFixed(0)} vy ${p.vy.toFixed(0)}`);
  check('il salto dal muro restituisce doppio salto e scatto', p.usedAirJump === false && p.usedAirDash === false);
  // shaft: two walls 100 apart, climb 400 px
  const L = new Platform({ x: 0, y: -1000, w: 40, h: 1500 });
  const R = new Platform({ x: 140, y: -1000, w: 40, h: 1500 });
  const w2 = { platforms: [floor, L, R] };
  const q = hero({ doubleJump: false, dash: false });
  stand(q, floor, 60);
  q.requestJump();
  let last = -1;
  for (let t = 0; t < 4; t += DT) {
    if (q.wallDir && q.vy > -250 && t - last > 0.12) { q.requestJump(); last = t; }
    const d = q.wallDir || (q.vx >= 0 ? 1 : -1);
    step(q, w2, { right: d > 0, left: d < 0 });
  }
  check('in un pozzo largo 100 px si sale rimbalzando da una parete all\'altra', q.y < 500 - 44 - 400, `salito di ${Math.round(456 - q.y)} px`);
  const s = hero({ wallJump: false, doubleJump: false });
  stand(s, floor, 150);
  s.requestJump();
  let wj = false, slide = false;
  for (let i = 0; i < 40; i++) {
    step(s, world, { right: true });
    if (!s.onGround && s.vy > 0 && i % 6 === 0) s.requestJump();
    if (s.wallJumpedThisFrame) wj = true;
    if (s.wallSliding) slide = true;
  }
  check('senza l\'abilità niente salto dal muro', !wj && !slide);
}

// ------------------------------------------------------------ ground pound
section('Schianto a terra');
{
  const floor = new Platform({ x: -500, y: 800, w: 1500, h: 40 });
  const crack = new Platform({ x: 0, y: 500, w: 120, h: 32, breakable: true });
  const world = { platforms: [floor, crack] };
  const p = hero();
  p.x = 40; p.y = 300;
  p.requestPound();
  step(p, world, {});
  check('in aria si ferma un istante…', p.poundState === 'windup' && p.vx === 0 && p.vy === 0);
  step(p, world, {}, 10);
  check('…poi cade dritto e veloce', p.poundState === 'fall' && p.vy >= 1250);
  let broke = false, landed = false;
  for (let i = 0; i < 90 && !landed; i++) { step(p, world, {}); if (p.poundBroke.length) broke = true; if (p.poundLandedThisFrame) landed = true; }
  check('attraversa il blocco incrinato e lo distrugge', broke && crack.gone && crack.broken);
  check('e atterra sotto, con lo schianto', landed && p.groundPlatform === floor);
  crack.reset();
  check('un blocco incrinato rotto resta rotto (apre, non chiude mai una strada)', crack.gone);
  const q = hero({ pound: false });
  q.x = 40; q.y = 300; q.requestPound(); step(q, world, {});
  check('senza l\'abilità il tasto giù non fa nulla', q.poundState === null);
  const g = hero();
  stand(g, floor, 0); g.requestPound(); step(g, world, {});
  check('a terra lo schianto non parte', g.poundState === null);
}

// ------------------------------------------------------------ one-way
section('Sporgenze a senso unico');
{
  const floor = new Platform({ x: -500, y: 500, w: 1500, h: 40 });
  const ledge = new Platform({ x: -100, y: 400, w: 300, h: 12, oneway: true });
  const world = { platforms: [floor, ledge] };
  const p = hero({ doubleJump: false });
  stand(p, floor, 0);
  p.requestJump();
  step(p, world, {}, 70);
  check('si salta attraverso da sotto e si resta sopra', p.onGround && p.groundPlatform === ledge);
}

// ------------------------------------------------------------ toggles
section('Blocchi a ritmo');
{
  const rt = runtime([
    { x: 0, y: 500, w: 200, h: 24, toggle: 'A' },
    { x: 300, y: 500, w: 200, h: 24, toggle: 'B' }
  ]);
  const [a, b] = rt.platforms;
  rt.update(0.1, null);
  check('all\'inizio A è solido, B no', a.solid && !b.solid);
  rt.update(TOGGLE_PERIOD / 2 - 0.4, null);
  check('prima di cambiare lampeggiano (avviso)', a.warn && b.warn);
  rt.update(0.4, null);
  check('poi si scambiano', !a.solid && b.solid);
  const p = hero();
  p.x = 330; p.y = 480;          // inside B while it is switched on
  b.solid = false; b.ghost = null;
  rt.toggleTime = TOGGLE_PERIOD / 2 - 0.01;
  rt.update(0.02, p);
  check('un blocco che si accende addosso al giocatore non lo intrappola', b.solid && b.ghost === p);
}

// ------------------------------------------------------- conveyor, wind
section('Nastri e correnti');
{
  const rt = runtime([{ x: 0, y: 500, w: 600, h: 24, conveyor: 150 }]);
  const p = hero();
  stand(p, rt.platforms[0], 100);
  const x0 = p.x;
  step(p, rt, {}, 60);
  check('un nastro trasporta chi ci sta sopra', p.x - x0 > 120, `spostato di ${Math.round(p.x - x0)} px`);
  const up = runtime([{ x: -500, y: 900, w: 1500, h: 40 }], { zones: [{ type: 'wind', x: 0, y: 200, w: 120, h: 700, fx: 0, fy: -3400, lift: -380 }] });
  const q = hero();
  q.x = 40; q.y = 800;
  step(q, up, {}, 90);
  check('una corrente ascensionale solleva fino alla sua cima', q.y < 400, `y ${Math.round(q.y)}`);
  const down = runtime([{ x: -500, y: 900, w: 1500, h: 40 }], { zones: [{ type: 'wind', x: 0, y: 0, w: 200, h: 900, fx: 0, fy: 2400, lift: 0 }] });
  const c = hero();
  stand(c, down.platforms[0], 60);
  c.requestJump();
  let top = c.y;
  for (let i = 0; i < 60; i++) { step(c, down, {}); top = Math.min(top, c.y); }
  check('una cascata accorcia il salto', 856 - top < 80, `salto di ${Math.round(856 - top)} px`);
}

// ------------------------------------------------------------ teleport
section('Portali neurali');
{
  const rt = runtime([{ x: -500, y: 900, w: 3000, h: 40 }], {
    zones: [
      { type: 'teleport', id: 1, x: 100, y: 816, w: 44, h: 84, to: 2, exit: { x: 1500, y: 816, w: 44, h: 84 } },
      { type: 'teleport', id: 2, x: 1500, y: 816, w: 44, h: 84, to: 1, exit: { x: 100, y: 816, w: 44, h: 84 } }
    ].map((z) => ({ ...z, flash: 0 }))
  });
  const p = hero();
  stand(p, rt.platforms[0], 40);
  for (let i = 0; i < 60 && p.x < 1000; i++) step(p, rt, { right: true });
  check('entrando in un portale si esce dal gemello', p.x > 1400, `x ${Math.round(p.x)}`);
  step(p, rt, {}, 120);
  check('fermi nel portale d\'arrivo non si torna indietro', p.x > 1400, `x ${Math.round(p.x)}`);
}

// ------------------------------------------------------------ crusher
section('Presse');
{
  const c = new Platform({ x: 0, y: 300, w: 96, h: 64, crusher: { travel: 200, wait: 0.5, phase: 0 } });
  let slam = false, maxY = 300, sawShake = false, danger = false;
  for (let i = 0; i < 240; i++) {
    c.update(DT);
    if (c.shaking) sawShake = true;
    if (c.crushZone) danger = true;
    if (c.justSlammed) slam = true;
    maxY = Math.max(maxY, c.y);
  }
  check('trema prima di cadere (avviso)', sawShake);
  check('cade esattamente della sua corsa, poi risale', slam && maxY === 500 && c.y < 500);
  check('solo mentre cade ha una zona pericolosa sotto', danger && !c.crushZone);
}

// -------------------------------------------------------- geyser, bolt
section('Geyser e fulmini');
{
  const g = new Hazard({ x: 0, y: 0, w: 40, h: 260, type: 'geyser', cycle: 2.8, activeRatio: 0.34, phase: 0 });
  let warnBeforeFire = false, wasWarn = false;
  for (let i = 0; i < 400; i++) {
    g.update(DT);
    if (g.telegraph) wasWarn = true;
    if (g.justActivated && wasWarn) warnBeforeFire = true;
  }
  check('il geyser ribolle prima di eruttare', warnBeforeFire);
  const b = new Hazard({ x: 0, y: 0, w: 600, h: 400, type: 'lightning', cycle: 3, activeRatio: 0.08, phase: 0, track: true });
  const p = hero(); p.x = 420; p.y = 300;
  for (let i = 0; i < 180; i++) b.update(DT, p);
  check('il fulmine sceglie la colonna dove sta il giocatore quando avvisa', Math.abs(b.strikeX - (p.x + 15)) < 1, `${b.strikeX}`);
  p.x = 100;
  for (let i = 0; i < 20; i++) b.update(DT, p);
  check('e poi non la cambia più (si può schivare)', Math.abs(b.strikeX - 435) < 1);
}

// -------------------------------------------------------- new enemies
section('Nemici nuovi');
{
  const plat = new Platform({ x: 0, y: 500, w: 400, h: 24 });
  const a = new Enemy({ x: 100, y: 472, w: 30, h: 28, type: 'armored', vx: 1 });
  a.platform = plat;
  check('il corazzato para da davanti', a.shieldBlocks(a.x + a.w + 20) === true);
  check('ma non da dietro', a.shieldBlocks(a.x - 20) === false);
  const h = new Enemy({ x: 100, y: 474, w: 28, h: 26, type: 'hopper' });
  h.platform = plat;
  let crouched = false, hopped = false, landed = false, stayed = true;
  for (let i = 0; i < 400; i++) {
    h.update(DT, 300, 450);
    if (h.state === 'crouch') crouched = true;
    if (h.justHopped && crouched) hopped = true;
    if (h.justLanded) landed = true;
    if (h.x < plat.x - 0.01 || h.x + h.w > plat.x + plat.w + 0.01) stayed = false;
  }
  check('il saltatore si accuccia (avviso), salta verso il giocatore e riatterra', crouched && hopped && landed);
  check('senza mai uscire dalla sua piattaforma', stayed);
  const b = new Enemy({ x: 100, y: 100, w: 26, h: 26, type: 'bomber', range: 100 });
  let armed = false, dropped = false;
  for (let i = 0; i < 200; i++) {
    b.update(DT, b.x - 2, 400);
    if (b.state === 'arm') armed = true;
    if (b.wantsToDrop && armed) dropped = true;
  }
  check('il bombardiere arma la bomba (lampeggia) poi la sgancia sul giocatore', armed && dropped);
}

// ---------------------------------------------------------------- bosses
section('I quattro boss');
{
  const { LEVELS } = await import('../src/world/levels.js');
  for (const L of LEVELS.filter((l) => l.bossArena)) {
    const rt = new LevelRuntime(L.id);
    rt.inBossArena = true;
    const boss = rt.boss;
    const room = L.bossArena.room;
    // an ideal player: stands mid-arena, walks under the boss when it is
    // open, and strikes at once
    let t = 0, openings = 0, shots = 0, outside = 0, wasOpen = false, lastOpen = 0, longestWait = 0;
    const px0 = (room.left + room.right) / 2;
    while (t < 240 && !boss.defeated) {
      const px = boss.vulnerable ? boss.x + boss.w / 2 - 15 : px0 + Math.sin(t) * 150;
      const py = L.bossArena.entryY;
      boss.update(DT, px, true, py);
      shots += (boss.wantsToFire ? 1 : 0) + boss.emit.length;
      if (boss.x < room.left - 1 || boss.x + boss.w > room.right + 1 || boss.y < room.top - 200 || boss.y + boss.h > room.bottom + 1) outside++;
      if (boss.vulnerable && !wasOpen) { openings++; longestWait = Math.max(longestWait, t - lastOpen); lastOpen = t; }
      wasOpen = boss.vulnerable;
      if (boss.vulnerable && boss.hitCooldown <= 0) boss.takeDamage();
      t += DT;
    }
    check(`L${L.id} ${boss.name}: si può battere (${t.toFixed(0)} s, ${boss.maxHealth} colpi)`, boss.defeated && t < 150, `vita ${boss.health}`);
    check(`L${L.id}: attacca davvero (${shots} colpi sparati)`, shots > 10);
    check(`L${L.id}: la finestra per colpirlo arriva spesso (attesa massima ${longestWait.toFixed(1)} s)`, longestWait < 16);
    check(`L${L.id}: resta dentro la sua arena`, outside === 0, `${outside} passi fuori`);
  }
}

console.log(failed ? `\n❌ ${failed} CONTROLLI FALLITI` : '\n✅ MOSSE E MECCANICHE OK');
process.exit(failed ? 1 : 0);

// Route planner: proves a level can be played, with the game's REAL physics.
//
// The level is cut into "segments" — stretches of ground the hero can walk
// along — and from each segment the planner tries a set of moves (running
// jumps, double jumps, dashes, wall climbs, drops, ground pounds…) by driving
// the real Player through a real LevelRuntime (enemies and hazards removed:
// they are obstacles to dodge, not walls). Every landing becomes an edge of a
// graph. Then:
//   - the exit (or the boss threshold) must be reachable from the spawn;
//   - every crystal, checkpoint and token must be touched on the way;
//   - no reachable segment may be a trap you can neither leave nor die in;
//   - the fastest route gives an estimate of the par time.
//
// Moving blocks, rhythm blocks and crushers are simulated from several
// starting phases: a jump that only works at the right moment still counts
// (the player can wait for it).

import { Player } from '../../src/entities/Player.js';
import { LevelRuntime, TOGGLE_PERIOD } from '../../src/world/LevelRuntime.js';

const DT = 1 / 60;
const PW = 30, PH = 44;
const RUN_SPEED = 270;
const WINDOW_X = 1100, WINDOW_Y = 900;

const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function isTimed(p) {
  return !!(p.moving || p.toggle || p.crusher || p.crumble);
}

/** Walkable stretches on top of every platform the hero can stand on. */
export function segmentsOf(platforms) {
  const segs = [];
  platforms.forEach((p, i) => {
    if (p.spring) return;
    if (p.moving || p.crusher || p.toggle) {
      segs.push({ id: segs.length, plat: i, x0: p.x, x1: p.x + p.w, y: p.y, dynamic: true });
      return;
    }
    // blocks sitting in the hero's way on top of this one cut it into pieces
    const cuts = [];
    for (let j = 0; j < platforms.length; j++) {
      if (j === i) continue;
      const q = platforms[j];
      if (q.oneway || q.toggle || q.spring || q.moving || q.crusher) continue;
      if (q.y < p.y && q.y + q.h > p.y - PH + 2 && q.x < p.x + p.w && q.x + q.w > p.x) cuts.push([q.x - PW, q.x + q.w]);
    }
    cuts.sort((a, b) => a[0] - b[0]);
    let start = p.x;
    const end = p.x + p.w - PW;
    for (const [c0, c1] of cuts) {
      if (c0 > start) segs.push({ id: segs.length, plat: i, x0: start, x1: Math.min(c0, end + PW), y: p.y });
      start = Math.max(start, c1);
    }
    if (start <= end) segs.push({ id: segs.length, plat: i, x0: start, x1: p.x + p.w, y: p.y });
  });
  // a segment must fit the hero
  return segs.filter((s) => s.x1 - s.x0 >= 12).map((s, id) => ({ ...s, id }));
}

// ------------------------------------------------------------------ plans

function makePlans(ab) {
  const plans = [];
  for (const dir of [1, -1]) {
    plans.push({ name: 'drop', dir, drop: true });
    for (const runup of [0, 0.22]) {
      plans.push({ name: 'jump', dir, runup });
      plans.push({ name: 'hop', dir, runup, cut: 0.1 });
      plans.push({ name: 'jump-stop', dir, runup, stopAt: 0.3 });
      if (ab.doubleJump) for (const dj of [0.18, 0.34, 0.5]) plans.push({ name: 'dj', dir, runup, dj });
      if (ab.dash) for (const dash of [0.12, 0.3, 0.48]) plans.push({ name: 'dash', dir, runup, dash });
      if (ab.doubleJump && ab.dash) for (const [dj, dash] of [[0.3, 0.46], [0.22, 0.6], [0.45, 0.62]]) plans.push({ name: 'dj+dash', dir, runup, dj, dash });
    }
    if (ab.wallJump) {
      plans.push({ name: 'climb', dir, climb: 'shaft' });
      plans.push({ name: 'climb-over', dir, climb: 'over' });
      plans.push({ name: 'climb-back', dir, climb: 'back' });
    }
    if (ab.pound) plans.push({ name: 'pound', dir, pound: 0.3 });
    // hop onto a spring, then (maybe) double jump at the top of the bounce
    for (const sdj of ab.doubleJump ? [null, 0.2, 0.35] : [null]) plans.push({ name: 'spring', dir, springDJ: sdj });
  }
  plans.push({ name: 'up', dir: 0 });
  if (ab.doubleJump) plans.push({ name: 'up-dj', dir: 0, dj: 0.3 });
  if (ab.pound) plans.push({ name: 'up-pound', dir: 0, pound: 0.35 });
  return plans;
}

/** The controller for one plan: input for this step, given time and state. */
function controller(plan, p, t, mem) {
  const input = { left: false, right: false, jumpPress: false, release: false, dash: false, pound: false };
  const hold = (d) => { input.right = d > 0; input.left = d < 0; };
  if (plan.springDJ !== undefined) {
    if (!mem.jumped) { input.jumpPress = true; mem.jumped = true; }
    if (t > 0.08 && mem.bounceT === undefined) input.release = true;   // a short hop onto it
    if (p.springBouncedThisFrame) mem.bounceT = t;
    if (plan.springDJ !== null && mem.bounceT !== undefined && !mem.dj && t - mem.bounceT >= plan.springDJ) { input.jumpPress = true; mem.dj = true; }
    hold(plan.dir);
    return input;
  }
  if (plan.drop) { hold(plan.dir); return input; }
  const tj = plan.runup || 0;
  if (t < tj) { hold(plan.dir); return input; }
  const ta = t - tj;
  if (!mem.jumped) { input.jumpPress = true; mem.jumped = true; }
  if (plan.climb) {
    // reactive wall climbing
    const onWall = p.wallDir !== 0;
    if (onWall && p.vy > -260 && (mem.lastWJ === undefined || t - mem.lastWJ > 0.12)) {
      input.jumpPress = true;
      mem.lastWJ = t;
      mem.wall = p.wallDir;
      mem.jumps = (mem.jumps || 0) + 1;
    }
    let d = plan.dir;
    if (mem.wall !== undefined) {
      if (plan.climb === 'shaft') d = p.wallJumpLock > 0 ? -mem.wall : (p.vx >= 0 ? 1 : -1);
      else if (plan.climb === 'back') d = p.wallJumpLock > 0 ? 0 : mem.wall;
      else if (plan.climb === 'over') d = mem.jumps >= 2 ? plan.dir : (p.wallJumpLock > 0 ? 0 : mem.wall);
    }
    if (plan.climb === 'shaft' && onWall) d = p.wallDir;
    hold(d);
    if (mem.jumps > 8) mem.giveUp = true;
    return input;
  }
  hold(plan.stopAt !== undefined && ta > plan.stopAt ? 0 : plan.dir);
  if (plan.cut !== undefined && ta > plan.cut) input.release = true;
  if (plan.dj !== undefined && !mem.dj && ta >= plan.dj) { input.jumpPress = true; mem.dj = true; }
  if (plan.dash !== undefined && !mem.dash && ta >= plan.dash) { input.dash = true; mem.dash = true; }
  if (plan.pound !== undefined && !mem.pound && ta >= plan.pound) { input.pound = true; mem.pound = true; }
  return input;
}

// ------------------------------------------------------------------ sims

export class Planner {
  /**
   * @param {object} level     parsed level data (world/tmj.js parseMap)
   * @param {object} abilities { doubleJump, dash, pound, wallJump }
   */
  constructor(level, abilities) {
    this.level = level;
    this.ab = { wallJump: true, melee: true, ...abilities };
    this.platforms = level.platforms;
    this.segs = segmentsOf(this.platforms);
    this.plans = makePlans(this.ab);
    this.room = level.room;
    this.items = [
      ...level.collectibles.map((c, i) => ({ kind: 'crystal', i, x: c.x, y: c.y - 5, w: 20, h: 30 })),
      ...(level.tokens || []).map((c, i) => ({ kind: 'token', i, x: c.x, y: c.y - 3, w: 22, h: 28 })),
      ...(level.checkpoints || []).map((c, i) => ({ kind: 'checkpoint', i, x: c.x, y: c.y, w: c.w || 28, h: c.h || 60 }))
    ];
    const goal = level.bossArena
      ? { x: level.bossArena.triggerX, y: this.room.top, w: 4000, h: this.room.bottom - this.room.top }
      : { x: level.goal.x, y: level.goal.y, w: 40, h: 70 };
    this.goal = goal;
    this.sims = 0;
  }

  /** A trimmed level around (x, y): only nearby terrain and zones. A cracked
   * block right above the start is taken as already broken: standing under
   * it means the player came down through it. */
  _world(x, y, phase, seg = null) {
    const near = (r) => r.x < x + WINDOW_X && r.x + r.w > x - WINDOW_X && r.y < y + WINDOW_Y && r.y + r.h > y - WINDOW_Y;
    const brokenAbove = (p) => seg && p.breakable && p.y < seg.y && p.x < seg.x1 + 40 && p.x + p.w > seg.x0 - 40;
    const L = this.level;
    const data = {
      ...L,
      platforms: this.platforms.filter((p) => near(p) && !brokenAbove(p)),
      collectibles: [], tokens: [], enemies: [], hazards: [], checkpoints: [], signs: undefined,
      zones: (L.zones || []).filter((z) => z.type === 'teleport' || near(z)),
      bossArena: undefined
    };
    const world = new LevelRuntime(data);
    // map back to the full platform list (for landings)
    world._index = data.platforms.map((p) => this.platforms.indexOf(p));
    // bring timed blocks to the requested phase
    if (phase) {
      world._updateToggles(phase, null);
      for (const pl of world.platforms) if (pl.moving || pl.crusher) pl.update(phase);
    }
    return world;
  }

  /** Runs one plan from a standing start. Returns the outcome. */
  simulate(seg, x, plan, phase = 0) {
    this.sims++;
    const world = this._world(x, seg.y, phase, seg);
    const p = new Player();
    p.abilities = { ...this.ab };
    const idx = world._index.indexOf(seg.plat);
    const plat = world.platforms[idx];
    const px = seg.dynamic ? plat.x + (x - seg.x0) : x;
    p.x = Math.max(plat.x - PW + 6, Math.min(plat.x + plat.w - 6, px));
    p.y = plat.y - PH;
    p.onGround = true;
    p.groundPlatform = plat;
    p.facing = plan.dir || 1;
    const mem = {};
    const touched = new Set();
    let t = 0;
    let goal = false;
    let wasAir = false;
    while (t < 3.2) {
      const input = controller(plan, p, t, mem);
      if (input.jumpPress) p.requestJump();
      if (input.release) p.releaseJump();
      if (input.dash) p.requestDash();
      if (input.pound) p.requestPound();
      world.applyForces(p);
      p.update(DT, input, world);
      if (p.x < this.room.left) p.x = this.room.left;
      if (p.x + PW > this.room.right) p.x = this.room.right - PW;
      if (p.y < this.room.top - 200) { p.y = this.room.top - 200; if (p.vy < 0) p.vy = 0; }
      world.checkTeleport(p, DT);
      world._updateToggles(DT, p);
      for (const pl of world.platforms) pl.update(DT);
      t += DT;
      const b = p.bounds;
      for (let k = 0; k < this.items.length; k++) if (overlap(b, this.items[k])) touched.add(k);
      if (overlap(b, this.goal)) { goal = true; break; }
      if (p.y > this.room.bottom + 60) return { fell: true, touched, t };
      if (mem.giveUp) break;
      if (!p.onGround) wasAir = true;
      if (p.onGround && wasAir && t > 0.08 && !p.springBouncedThisFrame) {
        const gi = world._index[world.platforms.indexOf(p.groundPlatform)];
        return { land: { plat: gi, x: p.x }, touched, t };
      }
      if (!wasAir && t > 1.2) {
        // never left the ground: walked into something — a walk, not a jump
        const gi = world._index[world.platforms.indexOf(p.groundPlatform)];
        return gi >= 0 ? { land: { plat: gi, x: p.x }, touched, t } : { touched, t, timeout: true };
      }
    }
    return { goal, touched, t, timeout: !goal };
  }

  /** The segment the hero stands on after landing on platform `plat` at x. */
  segmentAt(plat, x) {
    let best = null;
    for (const s of this.segs) {
      if (s.plat !== plat) continue;
      const d = x < s.x0 ? s.x0 - x : x > s.x1 - PW ? x - (s.x1 - PW) : 0;
      if (!best || d < best.d) best = { s, d };
    }
    return best ? best.s : null;
  }

  /** Start points on a segment: both ends, every ~140 px in between, and
   * just before any spring standing on it (to hop onto it). */
  _starts(seg) {
    const a = seg.x0, b = Math.max(seg.x0, seg.x1 - PW);
    const xs = [a, b];
    const n = Math.floor((b - a) / 140);
    for (let i = 1; i <= n; i++) xs.push(a + ((b - a) * i) / (n + 1));
    for (const q of this.platforms) {
      if (!q.spring || Math.abs(q.y + q.h - seg.y) > 4 || q.x + q.w < seg.x0 || q.x > seg.x1) continue;
      for (const sx of [q.x - 70, q.x - 40, q.x + q.w + 10, q.x + q.w + 40]) if (sx >= a && sx <= b) xs.push(sx);
    }
    return [...new Set(xs.map((v) => Math.round(v)))];
  }

  /** Items touched just by walking along a segment. */
  _walkItems(seg) {
    const box = { x: seg.x0, y: seg.y - PH, w: seg.x1 - seg.x0, h: PH };
    const out = [];
    this.items.forEach((it, k) => { if (overlap(box, it)) out.push(k); });
    if (overlap(box, this.goal)) out.push('goal');
    return out;
  }

  /** Explores the level from the spawn. */
  explore() {
    const L = this.level;
    const spawnSeg = this.segmentAt(this._platformUnder(L.spawn.x, L.spawn.y + PH), L.spawn.x);
    if (!spawnSeg) throw new Error('lo spawn non poggia su nessuna piattaforma');
    this.spawnSeg = spawnSeg;
    const edges = new Map(); // seg id -> [{to, t, x0, x1, fell, goal}]
    const touchedBy = new Map(); // item index -> seg id it was first reached from
    const reached = new Set([spawnSeg.id]);
    const queue = [spawnSeg];
    let goalFrom = null;
    const timedNear = (seg) => this.platforms.some((q) => isTimed(q) && Math.abs(q.x - seg.x0) < WINDOW_X && Math.abs(q.y - seg.y) < WINDOW_Y);
    while (queue.length) {
      const seg = queue.shift();
      const list = [];
      for (const k of this._walkItems(seg)) {
        if (k === 'goal') { goalFrom ??= seg.id; list.push({ goal: true, t: 0, x0: seg.x0, x1: seg.x0 }); } else if (!touchedBy.has(k)) touchedBy.set(k, seg.id);
      }
      const phases = timedNear(seg) ? [0, TOGGLE_PERIOD * 0.3, TOGGLE_PERIOD * 0.62, 1.7] : [0];
      const seenLanding = new Set();
      for (const x of this._starts(seg)) {
        for (const plan of this.plans) {
          for (const ph of phases) {
            const r = this.simulate(seg, x, plan, ph);
            for (const k of r.touched) if (!touchedBy.has(k)) touchedBy.set(k, seg.id);
            if (r.goal) { goalFrom ??= seg.id; list.push({ goal: true, t: r.t, x0: x }); break; }
            if (r.fell) { list.push({ fell: true, t: r.t, x0: x }); continue; }
            if (!r.land) continue;
            const to = this.segmentAt(r.land.plat, r.land.x);
            if (!to) continue;
            if (to.id === seg.id && Math.abs(r.land.x - x) < 30) continue;
            const key = `${to.id}/${Math.round(r.land.x / 40)}`;
            if (!seenLanding.has(key)) {
              seenLanding.add(key);
              list.push({ to: to.id, t: r.t, x0: x, x1: r.land.x });
            }
            if (!reached.has(to.id)) { reached.add(to.id); queue.push(to); }
            break; // one working phase is enough for this start/plan
          }
        }
      }
      edges.set(seg.id, list);
    }
    this.edges = edges;
    this.reached = reached;
    this.touchedBy = touchedBy;
    this.goalFrom = goalFrom;
    return this;
  }

  /** The platform something at (x, feetY) falls onto. */
  _platformUnder(x, feetY) {
    let best = -1, by = Infinity;
    this.platforms.forEach((p, i) => {
      if (p.spring || p.oneway && p.y < feetY - 8) return;
      if (p.y >= feetY - 8 && x + PW > p.x && x < p.x + p.w && p.y < by) { best = i; by = p.y; }
    });
    return best;
  }

  /** Segments from which the exit can still be reached. */
  _canFinish() {
    const ok = new Set();
    for (const [id, list] of this.edges) if (list.some((e) => e.goal)) ok.add(id);
    let grew = true;
    while (grew) {
      grew = false;
      for (const [id, list] of this.edges) {
        if (ok.has(id)) continue;
        if (list.some((e) => e.to !== undefined && ok.has(e.to))) { ok.add(id); grew = true; }
      }
    }
    return ok;
  }

  /** Dijkstra from the spawn: the fastest route to the exit, in seconds. */
  fastestRoute() {
    const dist = new Map([[this.spawnSeg.id, { t: 0, x: this.level.spawn.x }]]);
    const done = new Set();
    let best = Infinity;
    for (;;) {
      let cur = null;
      for (const [id, d] of dist) if (!done.has(id) && (!cur || d.t < cur.d.t)) cur = { id, d };
      if (!cur) break;
      done.add(cur.id);
      for (const e of this.edges.get(cur.id) || []) {
        const walk = Math.abs((e.x0 ?? cur.d.x) - cur.d.x) / RUN_SPEED;
        const t = cur.d.t + walk + e.t;
        if (e.goal) { best = Math.min(best, t); continue; }
        if (e.to === undefined) continue;
        const prev = dist.get(e.to);
        if (!prev || t < prev.t) dist.set(e.to, { t, x: e.x1 });
      }
    }
    return best;
  }

  report() {
    const canFinish = this._canFinish();
    const problems = [];
    if (this.goalFrom === null) problems.push("l'uscita non è raggiungibile dall'inizio");
    this.items.forEach((it, k) => {
      if (!this.touchedBy.has(k)) problems.push(`${it.kind} #${it.i} a (${it.x}, ${it.y}) non è raggiungibile`);
    });
    const traps = [];
    for (const id of this.reached) {
      if (canFinish.has(id)) continue;
      const list = this.edges.get(id) || [];
      if (list.some((e) => e.fell)) continue; // you can drop into the void and respawn
      const s = this.segs[id];
      traps.push(`tratto a x ${Math.round(s.x0)}–${Math.round(s.x1)}, y ${s.y}: da qui non si esce né si arriva al traguardo`);
    }
    problems.push(...traps);
    const route = this.goalFrom !== null ? this.fastestRoute() : Infinity;
    return { problems, route, sims: this.sims, segments: this.segs.length, reached: this.reached.size };
  }
}

/** Abilities the player is guaranteed to have when a level starts. */
export function abilitiesFor(levelId) {
  if (levelId === 0) return { doubleJump: true, dash: true, pound: true };
  return { doubleJump: levelId >= 2, dash: levelId >= 3, pound: levelId >= 4 };
}

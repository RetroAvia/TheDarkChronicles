// The two bosses.
//
//   entity  L'Entità Suprema — the final boss (hitbox 96x96 world = 48x48
//           art). A hunched, floating horror: bone crown, clawed arms,
//           tattered smoke for a lower body, a glowing core in its chest.
//   keeper  Il Custode del Nucleo — Delta's miniboss (64x64 world = 32x32
//           art). A mechanical sentinel: an armoured octagonal shell around
//           one great eye, hazard-striped, on a thruster.
//
// Every fight state has its own pose AND its own glow colour, so the
// telegraph → attack → vulnerable rhythm reads from shape as well as colour:
//   idle        red glow, drifting
//   telegraph   white-hot, rearing back, maw half open
//   attack      red-hot, maw wide open, arms spread
//   chargeTell  white, crouched low, claws forward
//   charge      red, lunging forward
//   vulnerable  green, slumped, the core exposed
// Each phase adds eyes and cracks (the "it is getting worse" cue).

import { Bitmap, mix, dither, withAlpha, rgba } from '../gfx/Bitmap.js';
import { BOSS, BASE } from './palette.js';
import { paintShaded, mask } from './shade.js';

export const BOSS_FRAMES = {
  entity: { size: 88, anchor: { x: 44, y: 50 } },
  keeper: { size: 56, anchor: { x: 28, y: 30 } },
  wind: { size: 80, anchor: { x: 40, y: 38 } },
  weaver: { size: 76, anchor: { x: 38, y: 38 } }
};

const WIND = {
  feather: ['#07201e', '#12453f', '#25786a', '#4fb89c', '#a8ffdc'].map((h) => rgba(h)),
  mask: ['#3a2f3c', '#8d7f8e', '#d8cfd8', '#fffaf2'].map((h) => rgba(h))
};
const WEAVER = {
  flesh: ['#12051c', '#2e0c44', '#58207a', '#9048b8', '#d8a0ff'].map((h) => rgba(h)),
  leg: ['#0c0414', '#2e1442', '#5a2c78', '#9a66c0'].map((h) => rgba(h))
};

const STATE_CORE = {
  idle: 'idle', telegraph: 'telegraph', attack: 'attack',
  chargeTell: 'telegraph', charge: 'attack', vulnerable: 'vulnerable'
};

// ----------------------------------------------------------------- entity

function entityFrame(state, f, phase) {
  const S = BOSS_FRAMES.entity.size;
  const b = new Bitmap(S, S);
  const core = BOSS.core[STATE_CORE[state]];
  const hide = BOSS.hide;
  const bone = BOSS.bone;
  const cx = 44;
  const bob = state === 'idle' ? [0, -1, -1, 0][f % 4] : state === 'vulnerable' ? 2 : 0;
  const crouch = state === 'chargeTell' ? 5 : 0;
  const lean = state === 'charge' ? 4 : state === 'telegraph' ? -2 : 0;
  const rear = state === 'telegraph' ? -3 : 0;
  const slump = state === 'vulnerable' ? 5 : 0;
  const by = 54 + bob + crouch;                           // torso centre
  const hx = cx + 2 + lean, hy = 36 + bob + crouch + rear + slump;
  const mouth = state === 'attack' ? 1 : state === 'telegraph' ? 0.5 : state === 'charge' ? 0.7 : 0;

  // 1. smoke tails
  for (let i = 0; i < 6; i++) {
    const x0 = cx - 15 + i * 6 + lean;
    const sway = Math.round(Math.sin((f / 4) * Math.PI * 2 + i * 1.3) * 2);
    for (let y = by + 6; y < S - 2; y++) {
      const t = (y - (by + 6)) / (S - 2 - (by + 6));
      const half = Math.max(0, 3.2 * (1 - t));
      const x = Math.round(x0 + sway * t * 1.5);
      for (let dx = -half; dx <= half; dx++) {
        if (!dither(x + dx, y, 1 - t * 0.9)) continue;
        b.set(Math.round(x + dx), y, t > 0.6 ? hide[1] : hide[2]);
      }
    }
  }

  // 2. arms (behind the torso): shoulder → hand, per state
  const hands = {
    idle: [[cx - 24, by + 10 + (f % 2)], [cx + 26, by + 10 + ((f + 1) % 2)]],
    telegraph: [[cx - 28, by - 14], [cx + 28, by - 16]],
    attack: [[cx - 34, by - 2], [cx + 34, by - 4]],
    chargeTell: [[cx - 14, by + 12], [cx + 32, by + 10]],
    charge: [[cx - 30, by + 2], [cx + 18, by + 12]],
    vulnerable: [[cx - 22, by + 16], [cx + 22, by + 16]]
  }[state];
  const shoulders = [[cx - 16 + lean, by - 6], [cx + 16 + lean, by - 6]];
  const armMask = mask(S, S, (m, c) => {
    hands.forEach(([hxx, hyy], i) => {
      const [sx, sy] = shoulders[i];
      const nx = -(hyy - sy), ny = hxx - sx;
      const len = Math.hypot(nx, ny) || 1;
      const w0 = 5, w1 = 3;
      m.polygon([
        [sx + (nx / len) * w0, sy + (ny / len) * w0],
        [hxx + (nx / len) * w1, hyy + (ny / len) * w1],
        [hxx - (nx / len) * w1, hyy - (ny / len) * w1],
        [sx - (nx / len) * w0, sy - (ny / len) * w0]
      ], c);
    });
  });
  paintShaded(b, armMask, [hide[1], hide[2], hide[3], hide[4]], { depth: 2 });
  // claws
  hands.forEach(([hxx, hyy], i) => {
    const dir = i === 0 ? -1 : 1;
    for (let k = -1; k <= 1; k++) {
      const tipX = hxx + dir * 5, tipY = hyy + 3 + k * 3;
      b.line(hxx, hyy + k * 2, tipX, tipY, bone[2]);
      b.set(tipX, tipY, bone[3]);
      b.set(tipX + dir, tipY + 1, bone[1]);
    }
  });

  // 3. torso: a hunched mass with a hump
  const torso = mask(S, S, (m, c) => {
    m.ellipse(cx + lean, by, 22, 15, c);
    m.ellipse(cx - 6 + lean, by - 8, 16, 11, c);
  });
  paintShaded(b, torso, [hide[1], hide[2], hide[3], hide[4]], { depth: 3 });

  // 4. glowing cracks (more of them each phase) and the core
  const cracks = [
    [[0, 0], [-8, -6], [-14, -4]],
    [[0, 0], [7, -7], [10, -12]],
    [[0, 2], [9, 5], [15, 3]],
    [[0, 2], [-9, 6], [-15, 3]],
    [[-6, -8], [-12, -12]],
    [[5, 6], [3, 11]]
  ].slice(0, 2 + phase);
  const ccx = cx + 1 + lean, ccy = by + 1;
  for (const path of cracks) {
    for (let i = 0; i + 1 < path.length; i++) {
      b.line(ccx + path[i][0], ccy + path[i][1], ccx + path[i + 1][0], ccy + path[i + 1][1], core[1]);
    }
  }
  const coreR = state === 'vulnerable' ? 5 : 3;
  b.polygon([[ccx, ccy - coreR - 1], [ccx + coreR, ccy], [ccx, ccy + coreR + 1], [ccx - coreR, ccy]], core[2]);
  b.set(ccx - 1, ccy - 1, core[3]);
  if (state === 'vulnerable') { b.set(ccx, ccy - 2, core[3]); b.set(ccx - 2, ccy, core[3]); }

  // 5. head
  const head = mask(S, S, (m, c) => {
    m.ellipse(hx, hy, 13, 11, c);
    m.ellipse(hx + 1, hy + 7, 9, 6, c); // jaw
  });
  paintShaded(b, head, [hide[1], hide[2], hide[3], hide[4]], { depth: 3 });

  // 6. bone crown: spikes along the top of the skull, growing each phase
  const grow = 1 + (phase - 1) * 0.14;
  const spikes = [[-10, 7], [-5, 11], [1, 15], [7, 11], [11, 7]];
  for (const [dx, hgt] of spikes) {
    const baseY = hy - Math.round(Math.sqrt(Math.max(0, 1 - (dx / 13) ** 2)) * 10);
    const tipY = baseY - Math.round(hgt * grow);
    const tipX = hx + dx + Math.round(dx * 0.35);
    b.polygon([[hx + dx - 2.5, baseY + 1], [tipX + 0.5, tipY], [hx + dx + 2.5, baseY + 1]], bone[2]);
    b.line(hx + dx + 1, baseY, tipX + 1, tipY + 1, bone[1]);
    b.set(tipX, tipY + 1, bone[3]);
  }

  // 7. eyes: slits in the state colour; an extra pair of eyes per phase
  const eyes = [[-6, -2], [6, -2]];
  if (phase >= 2) eyes.push([0, -6]);
  if (phase >= 3) eyes.push([-9, 2], [9, 2]);
  if (phase >= 4) eyes.push([-3, -8], [3, -8]);
  const dim = state === 'vulnerable';
  for (const [dx, dy] of eyes) {
    const ex = hx + dx, ey = hy + dy;
    b.hline(ex - 2, ex + 1, ey, dim ? core[0] : core[2]);
    b.hline(ex - 1, ex, ey - 1, dim ? core[0] : core[1]);
    if (!dim) b.set(ex, ey, core[3]);
  }

  // 8. maw with fangs
  const mh = 1 + Math.round(mouth * 5);
  const my = hy + 6 + Math.round(mouth * 2);
  b.ellipse(hx + 1, my, 6, mh, BASE.ink);
  if (mouth > 0) b.ellipse(hx + 1, my + 1, 4, Math.max(1, mh - 2), withAlpha(core[1], 255));
  for (let i = -2; i <= 2; i++) {
    const fx = hx + 1 + i * 2 + (i > 0 ? 1 : 0);
    b.set(fx, my - mh + 1, bone[3]);
    b.set(fx, my - mh + 2, bone[2]);
    if (mouth > 0.4) { b.set(fx, my + mh - 1, bone[2]); }
  }

  return b.outlined(BASE.ink);
}

// ----------------------------------------------------------------- keeper

function keeperFrame(state, f, phase) {
  const S = BOSS_FRAMES.keeper.size;
  const b = new Bitmap(S, S);
  const core = BOSS.core[STATE_CORE[state]];
  const metal = BOSS.metal;
  const stripe = [mix(BASE.gold, metal[1], 0.2), BASE.gold];
  const cx = 28 + (state === 'charge' ? 2 : 0);
  const cy = 30 + (state === 'idle' ? [0, -1, -1, 0][f % 4] : state === 'chargeTell' ? 2 : 0);
  const open = state === 'vulnerable' ? 3 : 0;

  // landing struts: the Keeper stands on its floor (hitbox bottom = row 46)
  for (const sx of [-7, 6]) {
    b.rect(cx + sx, cy + 12, 2, 4, metal[1]);
    b.rect(cx + sx - 1, cy + 15, 4, 1, metal[2]);
  }

  // stabiliser fins on the diagonals (flare out while charging)
  const flare = state === 'chargeTell' || state === 'charge' ? 3 : 0;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const bx = cx + sx * 10, byy = cy + sy * 10;
    b.polygon([
      [bx - sx * 4, byy + sy], [bx + sx * (6 + flare), byy + sy * (6 + flare)], [bx + sx, byy - sy * 4]
    ], metal[2]);
    b.line(bx, byy, bx + sx * (5 + flare), byy + sy * (5 + flare), metal[3]);
    b.set(bx + sx * (5 + flare), byy + sy * (5 + flare), stripe[1]);
  }

  // shell: an octagon, split open when vulnerable
  const oct = (r) => Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  for (const half of [-1, 1]) {
    const m = mask(S, S, (mm, c) => {
      mm.polygon(oct(16).map(([x, y]) => [cx + x, cy + y + half * open]), c);
      // keep only this half
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if ((y - (cy + half * open)) * half < 0) mm.set(x, y, 0);
    });
    paintShaded(b, m, [metal[1], metal[2], metal[3], metal[4]], { depth: 2 });
  }
  // hazard band around the rim
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const x = Math.round(cx + Math.cos(a) * 13), y = Math.round(cy + Math.sin(a) * 13 + Math.sign(Math.sin(a)) * open);
    if (b.isSet(x, y)) b.set(x, y, Math.floor(a * 6) % 2 ? stripe[1] : metal[0]);
  }
  // cracks per phase
  const cracks = [[[-12, -4], [-7, -2], [-6, 3]], [[11, -6], [7, -3]], [[3, 12], [1, 8], [5, 6]]].slice(0, phase - 1);
  for (const path of cracks) {
    for (let i = 0; i + 1 < path.length; i++) b.line(cx + path[i][0], cy + path[i][1], cx + path[i + 1][0], cy + path[i + 1][1], BASE.ink);
  }
  // spikes out while charging
  if (state === 'charge' || state === 'chargeTell') {
    for (const dy of [-8, 0, 8]) {
      b.polygon([[cx + 14, cy + dy - 2], [cx + 21, cy + dy], [cx + 14, cy + dy + 2]], metal[3]);
    }
  }

  // the eye
  const er = state === 'telegraph' ? 7 : state === 'vulnerable' ? 6 : 5;
  b.ellipse(cx, cy, er + 1, er + 1, BASE.ink);
  b.ellipse(cx, cy, er, er, core[1]);
  b.ellipse(cx - 1, cy - 1, er - 2, er - 2, core[2]);
  const pupil = state === 'attack' || state === 'charge' ? 1 : state === 'vulnerable' ? 0 : 2;
  if (pupil) b.ellipse(cx + 1, cy, pupil, pupil + 1, BASE.ink);
  b.set(cx - 2, cy - 3, core[3]);
  b.set(cx - 3, cy - 2, core[3]);

  return b.outlined(BASE.ink);
}

// ------------------------------------------------------------------- wind
// Il Signore dei Venti — Beta's boss (hitbox 88x72 world = 44x36 art). A
// harpy of the upper winds: a pale porcelain mask, a crest of long feathers,
// two great wings. It hovers, rains feathers, then swoops — and after the
// swoop it crashes, sprawled on the ground: the moment to strike.

function wingPath(cx, cy, side, lift, spread) {
  // shoulder → elbow → tip, and the trailing edge back to the body
  const s = side;
  const ex = cx + s * 14, ey = cy - 4 - lift * 0.6;
  const tx = cx + s * (20 + spread), ty = cy - 2 - lift;
  return [[cx + s * 4, cy - 6], [ex, ey - 4], [tx, ty], [tx - s * 2, ty + 5], [ex + s * 2, cy + 8 - lift * 0.3], [cx + s * 4, cy + 6]];
}

function windFrame(state, f, phase) {
  const S = BOSS_FRAMES.wind.size;
  const b = new Bitmap(S, S);
  const core = BOSS.core[STATE_CORE[state]];
  const fe = WIND.feather, mk = WIND.mask;
  const flap = [0, 3, 6, 3][f % 4];
  const down = state === 'vulnerable';
  const cx = 40, cy = down ? 50 : 36 + (state === 'idle' ? [0, -1, -2, -1][f % 4] : 0);
  const lift = { idle: flap, telegraph: 10, attack: -2, chargeTell: 12, charge: -6, vulnerable: -10 }[state];
  const spread = { idle: 12, telegraph: 10, attack: 16, chargeTell: 4, charge: 2, vulnerable: 14 }[state];

  // 1. wings (behind the body): the main shape, primaries fanning out of the
  // trailing edge, a lit leading edge
  for (const side of [-1, 1]) {
    const path = wingPath(cx, cy, side, lift, spread);
    const [shoulder, elbow, tip, tipLow, trail] = path;
    const m = mask(S, S, (mm, c) => {
      mm.polygon(path, c);
      for (let k = 0; k < 5; k++) {
        const t = (k + 0.5) / 5;
        const bx = Math.round(tipLow[0] + (trail[0] - tipLow[0]) * t), by = Math.round(tipLow[1] + (trail[1] - tipLow[1]) * t);
        const len = 5 - Math.abs(k - 1) * 0.6;
        mm.polygon([[bx - 2, by - 1], [bx + 2, by - 1], [bx + side * 1, by + len]], c);
      }
    });
    paintShaded(b, m, [fe[1], fe[2], fe[3], fe[4]], { depth: 2 });
    b.line(shoulder[0], shoulder[1], elbow[0], elbow[1] + 1, fe[4]);
    b.line(elbow[0], elbow[1] + 1, tip[0], tip[1] + 1, fe[3]);
    // a darker band of coverts across the middle of the wing
    b.line(Math.round((shoulder[0] + trail[0]) / 2), Math.round((shoulder[1] + trail[1]) / 2), Math.round((elbow[0] + tipLow[0]) / 2), Math.round((elbow[1] + tipLow[1]) / 2), fe[1]);
  }

  // 2. tail: a fan of feathers
  const tailLen = state === 'charge' ? 6 : down ? 8 : 12;
  const tail = mask(S, S, (mm, c) => mm.polygon([[cx - 4, cy + 8], [cx + 4, cy + 8], [cx + 8, cy + 8 + tailLen], [cx, cy + 10 + tailLen], [cx - 8, cy + 8 + tailLen]], c));
  paintShaded(b, tail, [fe[1], fe[2], fe[3], fe[4]], { depth: 1 });
  b.line(cx, cy + 9, cx, cy + 8 + tailLen, fe[1]);

  // 3. body
  const body = mask(S, S, (mm, c) => mm.ellipse(cx, cy + 2, 7, 10, c));
  paintShaded(b, body, [fe[0], fe[1], fe[2], fe[3]], { depth: 2 });

  // 4. crest: long feathers swept back, longer each phase
  const crest = 7 + phase * 2;
  for (const [dx, k] of [[-4, 0.8], [0, 1], [4, 0.8]]) {
    b.line(cx + dx, cy - 12, cx + dx - 2, cy - 12 - Math.round(crest * k), fe[3]);
    b.set(cx + dx - 2, cy - 12 - Math.round(crest * k), fe[4]);
  }

  // 5. the mask: a pale oval with a beak point, cracked per phase
  const my = cy - 8;
  const face = mask(S, S, (mm, c) => {
    mm.ellipse(cx, my, 7, 8, c);
    mm.polygon([[cx - 3, my + 5], [cx + 3, my + 5], [cx, my + 11]], c);
  });
  paintShaded(b, face, [mk[0], mk[1], mk[2], mk[3]], { depth: 2 });
  const cracks = [[[-5, -4], [-2, -1], [-3, 3]], [[5, -5], [2, -2]], [[1, 4], [3, 7]]].slice(0, phase - 1);
  for (const path of cracks) for (let i = 0; i + 1 < path.length; i++) b.line(cx + path[i][0], my + path[i][1], cx + path[i + 1][0], my + path[i + 1][1], mk[0]);
  // eyes (state colour) and the forehead gem
  const dim = state === 'vulnerable';
  for (const ex of [-3, 2]) {
    b.hline(cx + ex, cx + ex + 1, my - 1, dim ? core[0] : core[2]);
    if (!dim) b.set(cx + ex, my - 2, core[3]);
  }
  b.polygon([[cx, my - 7], [cx + 2, my - 5], [cx, my - 3], [cx - 2, my - 5]], core[state === 'vulnerable' ? 2 : 1]);
  b.set(cx - 1, my - 6, core[3]);

  // 6. talons, tucked under the body
  if (!down) for (const dx of [-3, 3]) { b.set(cx + dx, cy + 11, mk[1]); b.set(cx + dx - 1, cy + 12, mk[2]); b.set(cx + dx + 1, cy + 12, mk[2]); }
  return b.outlined(BASE.ink);
}

// ----------------------------------------------------------------- weaver
// Il Tessitore — Zeta's boss (hitbox 72x72 world = 36x36 art). A neural
// spider: a cortex-folded body around one great eye, six long legs, threads
// of light. It teleports between the nodes of its web, aims, fires; when it
// overheats it drops to the floor, eye shut, legs folded.

function weaverFrame(state, f, phase) {
  const S = BOSS_FRAMES.weaver.size;
  const b = new Bitmap(S, S);
  const core = BOSS.core[STATE_CORE[state]];
  const fl = WEAVER.flesh, lg = WEAVER.leg;
  const down = state === 'vulnerable';
  const cx = 38, cy = down ? 46 : 36 + (state === 'idle' ? [0, 1, 1, 0][f % 4] : 0);
  const reach = { idle: 1, telegraph: 1.25, attack: 1.15, chargeTell: 0.8, charge: 1.1, vulnerable: 0.55 }[state];
  const wiggle = state === 'idle' ? [0, 1, 0, -1][f % 4] : 0;

  // 1. legs: three per side, knee up, foot down
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const hipX = cx + side * 8, hipY = cy - 2 + k * 4;
      const kneeX = hipX + side * Math.round((12 + k * 3) * reach), kneeY = hipY - 12 + k * 3 + (k === 1 ? wiggle : 0);
      const footX = kneeX + side * Math.round((6 + k * 2) * reach), footY = down ? cy + 10 : cy + 22 + k;
      b.line(hipX, hipY, kneeX, kneeY, lg[2]);
      b.line(hipX, hipY + 1, kneeX, kneeY + 1, lg[1]);
      b.line(kneeX, kneeY, footX, footY, lg[2]);
      b.set(kneeX, kneeY - 1, lg[3]);
      b.set(footX, footY, core[1]);
    }
  }

  // 2. body: a folded cortex
  const body = mask(S, S, (mm, c) => { mm.ellipse(cx, cy, 13, 11, c); mm.ellipse(cx, cy - 6, 10, 7, c); });
  paintShaded(b, body, [fl[1], fl[2], fl[3], fl[4]], { depth: 3 });
  // folds (sulci), more of them lit per phase
  const folds = [[[-9, -8], [-4, -10], [0, -7]], [[2, -12], [6, -9], [9, -10]], [[-11, -1], [-8, 2]], [[11, 0], [8, 3]], [[-6, 6], [-2, 8]], [[4, 7], [8, 6]]];
  folds.forEach((path, i) => {
    const glow = i < phase + 1;
    for (let j = 0; j + 1 < path.length; j++) b.line(cx + path[j][0], cy + path[j][1], cx + path[j + 1][0], cy + path[j + 1][1], glow ? mix(fl[1], core[1], 0.6) : fl[1]);
  });

  // 3. the eye
  const er = state === 'telegraph' ? 6 : 5;
  if (down) {
    b.hline(cx - 5, cx + 5, cy + 1, BASE.ink);
    b.hline(cx - 4, cx + 4, cy + 2, core[1]);
  } else {
    b.ellipse(cx, cy + 1, er + 1, er, BASE.ink);
    b.ellipse(cx, cy + 1, er, er - 1, core[1]);
    b.ellipse(cx - 1, cy, er - 2, er - 2, core[2]);
    const pupil = state === 'attack' ? 1 : 2;
    b.rect(cx, cy - pupil + 1, 1, pupil * 2, BASE.ink);
    b.set(cx - 2, cy - 2, core[3]);
  }

  // 4. threads of light while aiming / firing
  if (state === 'telegraph' || state === 'attack') {
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + f * 0.4;
      const r0 = 15, r1 = state === 'attack' ? 26 : 21;
      b.line(Math.round(cx + Math.cos(a) * r0), Math.round(cy + Math.sin(a) * r0), Math.round(cx + Math.cos(a) * r1), Math.round(cy + Math.sin(a) * r1), core[2]);
    }
  }
  // 5. fading out / in (teleport): drop pixels with dither
  if (state === 'chargeTell') {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (b.isSet(x, y) && !dither(x, y, f % 2 ? 0.4 : 0.65)) b.set(x, y, 0);
  }
  return b.outlined(BASE.ink);
}

// ---------------------------------------------------------------- sheets

const ANIMS = {
  idle: 4, telegraph: 2, attack: 2, chargeTell: 2, charge: 2, vulnerable: 2
};

/** All animations of one boss at one phase (1-4). */
const FRAME_FN = { keeper: keeperFrame, entity: entityFrame, wind: windFrame, weaver: weaverFrame };

export function buildBoss(kind, phase = 1) {
  const fn = FRAME_FN[kind] || entityFrame;
  const out = {};
  for (const [state, n] of Object.entries(ANIMS)) {
    out[state] = Array.from({ length: n }, (_, f) => fn(state, f, phase));
  }
  return out;
}

/** The "breaking apart" frames when a boss is defeated: the idle pose
 * shattered into drifting shards (the renderer adds the light burst). */
export function buildBossShards(kind) {
  const src = (FRAME_FN[kind] || entityFrame)('idle', 0, 4);
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const b = new Bitmap(src.w, src.h);
    const cx = src.w / 2, cy = src.h / 2;
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const c = src.get(x, y);
        if (!c) continue;
        // shards: 6x6 cells pushed outward, dropping out with dither
        const gx = Math.floor(x / 6), gy = Math.floor(y / 6);
        const dx = gx * 6 + 3 - cx, dy = gy * 6 + 3 - cy;
        const d = Math.hypot(dx, dy) || 1;
        const push = f * (1.5 + ((gx * 7 + gy * 13) % 5) * 0.4);
        const tx = Math.round(x + (dx / d) * push), ty = Math.round(y + (dy / d) * push + f * f * 0.3);
        if (!dither(gx, gy, 1 - f / 6)) continue;
        b.set(tx, ty, f > 3 ? mix(c, BASE.gold, 0.4) : c);
      }
    }
    frames.push(b);
  }
  return frames;
}

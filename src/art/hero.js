// The hero: the RetroAvia mascot — red flight helmet, aviator goggles, red
// jacket over a black flight suit, silver jetpack.
//
// Authored as hand-drawn part grids (head, torso, arm, legs, jetpack,
// flame) that each animation frame places at its own offsets — a pixel
// "rig". Parts face right; every frame is outlined with a selective outline
// and mirrored once for facing left (see art/index.js).
//
// Frame: 32x32 art px. The hitbox (15x22 art px = 30x44 world units) is
// centred on column 16 with its bottom edge on the frame's bottom edge, so a
// frame is drawn at (hitbox centre - 16, hitbox bottom - 32). The helmet
// rises ~3px above the hitbox, like a hat brim: it never collides.

import { Bitmap, rgba } from '../gfx/Bitmap.js';
import { HERO, BASE } from './palette.js';

export const HERO_FRAME = 32;
export const HERO_ANCHOR = { x: 16, y: 32 };

/** A skin (world/skins.js) as colour ramps, falling back to the classic. */
function ramps(skin) {
  const R = (list, fallback) => (list ? list.map((h) => rgba(h)) : fallback);
  return {
    red: R(skin?.red, HERO.red),
    suit: R(skin?.suit, HERO.suit),
    metal: R(skin?.metal, HERO.metal),
    lens: skin?.lens ? skin.lens.map((h) => rgba(h)) : null
  };
}

function heroPalette(lens, skin) {
  const r = ramps(skin);
  const [rd, r1, r2, r3, r4] = r.red;
  const [k, s1, s2, s3] = r.suit;
  const [m0, m1, m2, m3, m4] = r.metal;
  const [, f1, f2, f3] = HERO.skin;
  const [g0, g1, g2] = HERO.strap;
  const l = r.lens || lens;
  return {
    D: rd, r: r1, R: r2, L: r3, H: r4,
    k, s: s1, S: s2, T: s3,
    n: m0, m: m1, M: m2, W: m3, w: m4,
    f: f1, F: f2, G: f3,
    g: g0, q: g1, Q: g2,
    o: l[0], O: l[1], P: l[2],
    _outlineRed: r.red[0]
  };
}

// ------------------------------------------------------------------ parts
// Letters: D/r/R/L/H red ramp · k/s/S/T suit · n/m/M/W/w metal ·
// f/F/G skin · g/q/Q goggle strap · o/O/P lens (dimension accent).

// 14x12. Leather flight helmet with ear flap, goggles over the eyes.
const HEAD = [
  '....RRRRR.....',
  '..RRLLLLRRR...',
  '.RLLHHHLLRRR..',
  '.RLHHLLRRRRRR.',
  'rRLLLRRRRRRRRR',
  'gggRRRRqqqqqqq',
  'ggrRRRqwPqqwPq',
  'rrrDrRqOoqqOoq',
  'rDrDrRRqqFFqqF',
  '.rrDrRRFFFGGFF',
  '..rrDRRFFFFFf.',
  '...DDrRFFffF..'
];
// Same head, eyes squeezed (hurt) — goggles knocked to a flat line.
const HEAD_HURT = HEAD.map((row, i) => (i === 6 ? 'ggrRRRqqqqqqqq' : i === 7 ? 'rrrDrRqOOOOOOq' : row));

const NECK = ['kkkkkkk'];

// 9x6, jacket + belt (buckle W). Lit from the top-left.
const TORSO = [
  '.RLLLrRR.',
  'RLLLLrRRr',
  'RLLLrrRRr',
  'rLLLrRRrr',
  'rRRrrRrrD',
  'ggWgggggk'
];

// Front arm variants. Origin = shoulder (top-left of the sleeve). The dark
// D edge separates the sleeve from the jacket behind it.
const ARM = {
  down: ['LR', 'RR', 'Rr', 'Rr', 'ST'],
  swingF: ['LR.', '.RR', '.Rr', '..ST'],
  swingB: ['.LR', '.RR', 'Rr.', 'ST.'],
  up: ['..ST', '.RR.', 'LR..', 'R...'],
  back: ['LR.', 'Rr.', 'ST.'],
  forward: ['LRRRrSTMWn', '.rrrrkTnn.'],
  windup: ['.LR', 'LR.', 'ST.', 'Q..'],
  thrust: ['LRRRrSTQQ', '.rrrrkS..']
};

// Legs: 11 wide, hip at the top. Front leg in lighter suit (T/S), back leg
// darker (s/k) so the two read apart when they cross.
const LEGS = {
  stand: [
    '.sSs.TSs...',
    '.sSs.TSs...',
    '.sSs.TSs...',
    'kssk.kSSk..',
    'kkkk.kkkkk.'
  ],
  contact: [
    '..sSsTSs...',
    '.sSs..TSs..',
    'sSs....TSs.',
    'kk.....kSSk',
    'k......kkkk'
  ],
  down: [
    '..sSsTSs...',
    '.sSs..TS...',
    '.ssk..TSs..',
    '.kkk..kSSk.',
    '......kkkk.'
  ],
  pass: [
    '...sSTS....',
    '...sTSs....',
    '...kTSk....',
    '...kSSk....',
    '...kkkkk...'
  ],
  up: [
    '...sSTSs...',
    '..sSs.TSs..',
    '..kkk..TSs.',
    '..kk...kSSk',
    '.......kkkk'
  ],
  tuck: [
    '.sSsTTSs...',
    '..ssSSTSk..',
    '...kkkkkk..',
    '....kkkk...'
  ],
  dangle: [
    '.sSs..TSs..',
    '.sSs..TSs..',
    '.ssk..kSSk.',
    'kkk...kkkk.',
    '...........'
  ],
  squat: [
    'sSSs...TSSs',
    'ss.......TS',
    'kkk.....kSk',
    'kkkk...kkkk'
  ],
  dash: [
    'sSSSSTTTTs.',
    '.ssSSSSSSkk',
    'kk......kkk'
  ]
};

// 5x8: tank with a red band, a small wing fin on top, nozzle at the bottom.
const JETPACK = [
  'WM...',
  'WWMm.',
  'WMMmn',
  'MMmmn',
  'RRrrD',
  'Mmmmn',
  'Mmmnn',
  '.nnn.'
];

const FLAME = {
  small: ['.P.', '.O.'],
  mid: ['PPP', '.O.', '.o.'],
  big: ['PPP', 'POP', '.O.', '.o.'],
  side: ['.oOPP', 'oOPPP', '.oOPP'],
  sideBig: ['..oOPP', 'ooOPPP', '..oOPP']
};

function flamePalette() {
  const [c0, c1, c2, c3] = HERO.flame;
  return { P: c3, O: c2, o: c1, x: c0 };
}

// ----------------------------------------------------------------- frames

const OUTLINE_CACHE = new WeakMap();
function outlineFor(pal) {
  let fn = OUTLINE_CACHE.get(pal);
  if (fn) return fn;
  const map = new Map();
  for (const c of [pal.D, pal.r, pal.R, pal.L, pal.H]) map.set(c, pal._outlineRed || HERO.red[0]);
  for (const c of [pal.f, pal.F, pal.G]) map.set(c, HERO.skin[0]);
  const flame = flamePalette();
  for (const c of Object.values(flame)) map.set(c, HERO.flame[0]);
  fn = (c) => map.get(c) ?? BASE.ink;
  OUTLINE_CACHE.set(pal, fn);
  return fn;
}

// Layout of the reference pose inside the 32x32 frame (see the header).
const BASE_X = 7;      // grid column 0 of the rig → frame column
const LEG_TOP = 26;    // first leg row in the frame (boots end on row 30)

/**
 * Builds one pose. Options:
 *   legs   key of LEGS           arm   key of ARM
 *   bob    upper body y offset   lean  upper body x offset
 *   headY / headX  extra head offset (follow-through)
 *   flame  key of FLAME (jetpack nozzle, pointing down)
 *   side   key of FLAME for the dash (pointing back)
 *   hurt   squeezed goggles
 */
function pose(pal, o = {}) {
  const b = new Bitmap(HERO_FRAME, HERO_FRAME);
  const legs = LEGS[o.legs || 'stand'];
  const legY = LEG_TOP + (5 - legs.length) + (o.legDrop || 0);
  const bob = o.bob || 0;
  const lean = o.lean || 0;
  const torsoX = BASE_X + 4 + lean;
  const torsoY = legY - TORSO.length + bob;
  const neckY = torsoY - 1;
  const headX = BASE_X + 1 + lean + (o.headX || 0);
  const headY = neckY - HEAD.length + (o.headY || 0);
  const packX = torsoX - 5;
  const packY = neckY;

  const fl = flamePalette();
  if (o.flame) b.grid(packX + 1, packY + JETPACK.length, FLAME[o.flame], fl);
  if (o.side) {
    const f = FLAME[o.side];
    b.grid(packX - f[0].length + 1, packY + 3, f, fl);
  }
  b.grid(packX, packY, JETPACK, pal);
  b.grid(BASE_X + 4 + (o.legX || 0) - 1, legY, legs, pal);
  b.grid(torsoX, torsoY, TORSO, pal);
  b.grid(torsoX + 1, neckY, NECK, pal);
  b.grid(headX, headY, o.hurt ? HEAD_HURT : HEAD, pal);
  const arm = ARM[o.arm || 'down'];
  b.grid(torsoX + 5 + (o.armX || 0) - (o.arm === 'swingB' || o.arm === 'up' || o.arm === 'windup' ? 1 : 0), torsoY + (o.armY || 0), arm, pal);
  return b.outlined(outlineFor(pal));
}

/** Every animation as an array of bitmaps (facing right).
 * @param lens  the dimension's accent ramp (goggle lenses)
 * @param skin  a skin from world/skins.js (optional) */
export function buildHero(lens, skin = null) {
  const pal = heroPalette(lens, skin);
  const P = (o) => pose(pal, o);
  return {
    idle: [
      P({}),
      P({}),
      P({ bob: 1, headY: 0 }),
      P({ bob: 1 })
    ],
    run: [
      P({ legs: 'contact', arm: 'swingB', lean: 1 }),
      P({ legs: 'down', arm: 'down', lean: 1, bob: 1 }),
      P({ legs: 'pass', arm: 'swingF', lean: 1 }),
      P({ legs: 'up', arm: 'swingF', lean: 1, bob: -1 }),
      P({ legs: 'down', arm: 'down', lean: 1, bob: 1 }),
      P({ legs: 'pass', arm: 'swingB', lean: 1 })
    ],
    jump: [
      P({ legs: 'tuck', arm: 'up', flame: 'mid', bob: 0 }),
      P({ legs: 'tuck', arm: 'up', flame: 'big', bob: 0 })
    ],
    fall: [
      P({ legs: 'dangle', arm: 'back', flame: 'small' }),
      P({ legs: 'dangle', arm: 'back' })
    ],
    land: [P({ legs: 'squat', arm: 'down', bob: 1 })],
    dash: [
      P({ legs: 'dash', arm: 'back', lean: 2, side: 'sideBig' }),
      P({ legs: 'dash', arm: 'back', lean: 2, side: 'side' })
    ],
    hurt: [P({ legs: 'dangle', arm: 'up', lean: -1, hurt: true })],
    attack: [
      P({ arm: 'windup', lean: -1 }),
      P({ arm: 'thrust', lean: 1 }),
      P({ arm: 'forward', lean: 1 })
    ],
    shoot: [P({ arm: 'forward' })],
    // Wall slide: drawn facing AWAY from the wall (see ScenePainter.hero),
    // so the arm reaching back is the hand dragging on it.
    wall: [
      P({ legs: 'dangle', arm: 'back', lean: -1 }),
      P({ legs: 'dangle', arm: 'back', lean: -1, bob: 1 })
    ],
    // Ground pound: curled up for the wind-up, then a knees-first drop.
    poundWindup: [P({ legs: 'tuck', arm: 'up', bob: -1, headY: 1 })],
    pound: [
      P({ legs: 'tuck', arm: 'down', bob: 1 }),
      P({ legs: 'tuck', arm: 'down', bob: 1, headY: 1 })
    ]
  };
}

// The corrupted entities. One silhouette per behaviour, so the player can
// read what a creature will do before it moves:
//   crawler ('patrol')  low, spined bug that walks back and forth
//   hunter              longer, horned hound; eyes flare red when it charges
//   flyer               bat-winged drone; folds its wings to dive
//   turret              armoured dome with a barrel; the lens charges before
//                       every shot
// Drawn facing right with the letters o/d/m/l (outline, dark, mid, light),
// e (eye), w (teeth/highlight), r (alert red), and palette-swapped for each
// dimension (art/palette.js WORLDS[key].enemy).

import { Bitmap, rgba } from '../gfx/Bitmap.js';
import { BASE } from './palette.js';

export const ENEMY_FRAME = 24;

function pal(enemy) {
  const [o, d, m, l, e] = enemy;
  return { o, d, m, l, e, w: BASE.white, r: BASE.danger, R: BASE.dangerLight, k: BASE.ink, g: rgba('#8a8aa4'), G: rgba('#c8c8dc'), n: rgba('#3c3c4c') };
}

/** Places a grid in a 24x24 frame, bottom-centred (ground enemies) or
 * centred (flyers), then outlines it with the palette's outline colour. */
function frame(p, rows, { center = false, dy = 0, dx = 0 } = {}) {
  const b = new Bitmap(ENEMY_FRAME, ENEMY_FRAME);
  const w = Math.max(...rows.map((r) => r.length));
  const x = Math.floor((ENEMY_FRAME - w) / 2) + dx;
  const y = center ? Math.floor((ENEMY_FRAME - rows.length) / 2) + dy : ENEMY_FRAME - 1 - rows.length + dy;
  b.grid(x, y, rows.map((r) => r.padEnd(w, '.')), p);
  return b.outlined(p.o);
}

// ---------------------------------------------------------------- crawler
const CRAWLER_BODY = [
  '....d..d..d....',
  '...dmd.md.md...',
  '..dmllmmlmmmd..',
  '.dmllmmmmmmmmd.',
  '.dmlmmmmmmmemmd',
  'dmmmmmmmmmmeemd',
  'dmmmmmmmmmmmmdd',
  'ddmmmmmmmmmdwdw',
  '.dddddddddddd..'
];
const CRAWLER_LEGS = [
  ['.d..d....d..d..', 'd...d...d...d..'],
  ['..d..d..d..d...', '.d...d.d...d...'],
  ['.d..d....d..d..', '..d..d...d..d..'],
  ['..d..d..d..d...', '.d...d.d...d...']
];

function crawler(p) {
  const walk = CRAWLER_LEGS.map((legs, i) => frame(p, [...CRAWLER_BODY, ...legs], { dy: i % 2 ? -1 : 0 }));
  const dead = frame(p, [
    '..d..d..d..d...',
    '.dmllmmmmmmmdd.',
    'dmmmmmmmmmmkkmd',
    'ddddddddddddddd'
  ]);
  return { walk, dead: [dead] };
}

// ----------------------------------------------------------------- hunter
const HUNTER = {
  // calm: jaw shut, one eye; hunting: jaw open, eye burning red
  body: [
    '..............dd.',
    '.............dld.',
    '..d.d.d.....dmd..',
    '.dmdmdmdd..dmmmd.',
    'dmllmmmmmmdmlmEEd',
    'dmlmmmmmmmmmmmmmd',
    'dmmmmmmmmmmmmmdwd',
    '.ddmmmmmmmmmdddd.',
    '..dddddddddd.....'
  ],
  bodyOpen: [
    '..............dd.',
    '.............dld.',
    '..d.d.d.....dmd..',
    '.dmdmdmdd..dmmmd.',
    'dmllmmmmmmdmlmEEd',
    'dmlmmmmmmmmmmmmdd',
    'dmmmmmmmmmmmmdw..',
    '.ddmmmmmmmmmmmdwd',
    '..dddddddddd.ddd.'
  ],
  legs: [
    ['..dd.dd...dd.dd..', '..d...d...d...d..'],
    ['...dd.dd.dd.dd...', '...d..d..d..d....'],
    ['..dd.dd...dd.dd..', '.d...d.....d...d.'],
    ['...dd.dd.dd.dd...', '....d..d..d..d...']
  ]
};

function hunter(p) {
  const eyeCalm = { ...p, E: p.e };
  const eyeHunt = { ...p, E: p.r };
  const mk = (pp, body, i, lean = 0) => frame(pp, [...body, ...HUNTER.legs[i]], { dy: i % 2 ? 0 : -1, dx: lean });
  return {
    walk: [0, 1, 2, 3].map((i) => mk(eyeCalm, HUNTER.body, i)),
    run: [0, 1, 2, 3].map((i) => mk(eyeHunt, HUNTER.bodyOpen, i, 1)),
    dead: [frame(eyeCalm, [
      '..d.d.d.d.....dd.',
      '.dmllmmmmmmmmdmkm',
      'dmmmmmmmmmmmmmmdw',
      'ddddddddddddddddd'
    ])]
  };
}

// ------------------------------------------------------------------ flyer
const FLYER_BODY = [
  '....dmmmd....',
  '...dmlllmd...',
  '...dmlmmmd...',
  '...dmEmEmd...',
  '...dmmmmmd...',
  '....dwdwd....',
  '.....d.d.....'
];
const WINGS = {
  up: [
    'dd.........dd',
    'dmd.......dmd',
    'dmmd.....dmmd',
    '.dmmd...dmmd.',
    '..dmd...dmd..'
  ],
  mid: [
    '.............',
    '.............',
    'ddd.......ddd',
    'dmmdd...ddmmd',
    '.ddmd...dmdd.'
  ],
  down: [
    '.............',
    '.............',
    '.............',
    '..ddd...ddd..',
    '.dmmd...dmmd.',
    'dmmd.....dmmd',
    'dd.........dd'
  ]
};

function flyerFrame(p, wing, eye) {
  const b = new Bitmap(ENEMY_FRAME, ENEMY_FRAME);
  const pp = { ...p, E: eye };
  const x = Math.floor((ENEMY_FRAME - 13) / 2);
  const y = 8;
  b.grid(x, y - 2, WINGS[wing], pp);
  b.grid(x, y, FLYER_BODY, pp);
  return b.outlined(p.o);
}

function flyer(p) {
  const fly = ['up', 'mid', 'down', 'mid'].map((w) => flyerFrame(p, w, p.e));
  const alert = ['up', 'mid', 'down', 'mid'].map((w) => flyerFrame(p, w, p.r));
  const dive = [frame({ ...p, E: p.r }, [
    '..dmd..',
    '.dmmmd.',
    'dmlmmmd',
    'dmEmEmd',
    'dmmmmmd',
    '.dmmmd.',
    '.dwdwd.',
    '..d.d..'
  ], { center: true })];
  const dead = [frame({ ...p, E: p.o }, [
    'dd.ddmmmdd.dd',
    '.dmdmmmmmdmd.',
    '..dmmkmkmmd..',
    '...ddddddd...'
  ])];
  return { fly, alert, dive, dead };
}

// ----------------------------------------------------------------- turret
// Metal casing (g/G/n) is shared by every dimension; only the dome and the
// lens carry the dimension's enemy colours, so turrets read as machines.
const TURRET_DOME = [
  '....ddddd....',
  '..ddmllmmdd..',
  '.dmllmmmmmmd.',
  '.dmlmmLLmmmd.',
  'dmmmmLLLmmmmd',
  'dmmmmmLmmmmmd'
];
const TURRET_BASE = [
  'nnGGGGGGGGGnn',
  'nGgggggggggGn',
  'ngnngnngnngnn',
  '.nnnnnnnnnnn.'
];
function turretFrame(p, lens, flash = false) {
  const b = new Bitmap(ENEMY_FRAME, ENEMY_FRAME);
  const pp = { ...p, L: lens };
  const x = Math.floor((ENEMY_FRAME - 13) / 2);
  const baseY = ENEMY_FRAME - 1 - TURRET_BASE.length;
  const domeY = baseY - TURRET_DOME.length;
  // barrel out of the right side
  b.grid(x + 11, domeY + 3, ['ggGGGn', 'nnggnn'], pp);
  if (flash) b.grid(x + 17, domeY + 2, ['.w', 'ww', '.w'], pp);
  b.grid(x, domeY, TURRET_DOME, pp);
  b.grid(x, baseY, TURRET_BASE, pp);
  return b.outlined(p.o);
}

function turret(p) {
  return {
    idle: [turretFrame(p, p.d)],
    charge: [turretFrame(p, p.e), turretFrame(p, p.R), turretFrame(p, p.w)],
    fire: [turretFrame(p, p.w, true)],
    dead: [frame(p, [
      '..ddmmmmmdd..',
      '.dmmkkkkkmmd.',
      'nnGGGGGGGGGnn',
      '.nnnnnnnnnnn.'
    ])]
  };
}

// ---------------------------------------------------------------- armored
// Corazzato: a heavier crawler with a riveted metal shield on its front.
// The shield stops the blade and the shot from the front; the top of its
// shell does not — stomp it, pound next to it, or hit it from behind.
const ARMORED_BODY = [
  '.....ddddd.....',
  '...ddmllmmdd...',
  '..dmllllmmmmd..',
  '.dmlllmmmmmmmd.',
  '.dmllmmmmmmmemd',
  'dmmmmmmmmmmmeed',
  'dmmmmmmmmmmmmdd',
  'ddmmmmmmmmmmdd.',
  '.ddddddddddddd.'
];
const SHIELD = [
  '.nn.',
  'nGGn',
  'nGgn',
  'nGgn',
  'nGRn',
  'nGgn',
  'nGgn',
  'nggn',
  'nnnn',
  '.nn.'
];
function armoredFrame(p, legs, dy) {
  const b = new Bitmap(ENEMY_FRAME, ENEMY_FRAME);
  const rows = [...ARMORED_BODY, ...legs];
  const x = Math.floor((ENEMY_FRAME - 18) / 2);
  const y = ENEMY_FRAME - 1 - rows.length + dy;
  b.grid(x, y, rows, p);
  b.grid(x + 14, y - 1, SHIELD, p);
  return b.outlined(p.o);
}
function armored(p) {
  const walk = CRAWLER_LEGS.map((legs, i) => armoredFrame(p, legs, i % 2 ? -1 : 0));
  // a hit on the shield: it flashes white for a moment (block frame)
  const block = [armoredFrame({ ...p, G: p.w, g: p.G }, CRAWLER_LEGS[0], 0)];
  const dead = frame(p, [
    '..nn..d..d.d...',
    '.dmllmmmmmmmdd.',
    'dmmmmmmmmmmkkmd',
    'ddddddddddddddd'
  ]);
  return { walk, block, dead: [dead] };
}

// ----------------------------------------------------------------- hopper
// Saltatore: a squat, big-legged hopper. It crouches before every jump (the
// warning), leaps toward the player and lands with a thud.
const HOPPER = {
  idle: [
    '....dddd.....',
    '..ddmllmdd...',
    '.dmlllmmmEd..',
    '.dmllmmmmmmd.',
    'dmmmmmmmmmwmd',
    'dmmmmmmmmmmmd',
    '.ddmmmmmmmdd.',
    'dmmd.....dmmd',
    'dddd.....dddd'
  ],
  crouch: [
    '.............',
    '....dddd.....',
    '..ddmllmdd...',
    '.dmlllmmmEd..',
    'dmllmmmmmmmmd',
    'dmmmmmmmmmwmd',
    'dmmmmmmmmmmmd',
    'ddmmdddddmmdd',
    'ddddd...ddddd'
  ],
  jump: [
    '....dddd.....',
    '..ddmllmdd...',
    '.dmlllmmmEd..',
    '.dmllmmmmmmd.',
    'dmmmmmmmmmwmd',
    '.dmmmmmmmmmd.',
    '..ddmmmmmdd..',
    '...dmd.dmd...',
    '..dmd...dmd..',
    '..dd.....dd..'
  ]
};
function hopper(p) {
  const calm = { ...p, E: p.e };
  const angry = { ...p, E: p.r };
  return {
    idle: [frame(calm, HOPPER.idle), frame(calm, HOPPER.idle, { dy: -1 })],
    crouch: [frame(angry, HOPPER.crouch)],
    jump: [frame(angry, HOPPER.jump)],
    dead: [frame(calm, [
      '....dddd.....',
      '.ddmmmmmmdd..',
      'dmmmmmmmmkkmd',
      'ddddddddddddd'
    ])]
  };
}

// ----------------------------------------------------------------- bomber
// Sganciatore: a rotor drone that carries a bomb under its belly. When the
// player is below it, the bomb blinks red, then drops.
const BOMBER_BODY = [
  '..dddddddd..',
  '.dmllllmmmd.',
  'dmllmmmmmEmd',
  'dmmmmmmmmmmd',
  '.dnnnnnnnnd.',
  '....nggn....'
];
const ROTOR = [
  ['GGGGG..GGGGG', '.....nn.....'],
  ['..GGGGGGGG..', '.....nn.....'],
  ['....GGGG....', '.....nn.....']
];
function bomberFrame(p, rotor, bomb) {
  const b = new Bitmap(ENEMY_FRAME, ENEMY_FRAME);
  const x = Math.floor((ENEMY_FRAME - 12) / 2);
  const pp = { ...p, E: p.e, B: bomb };
  b.grid(x, 5, ROTOR[rotor], pp);
  b.grid(x, 7, BOMBER_BODY, pp);
  if (bomb) b.grid(x + 4, 13, ['.nn.', 'nBBn', 'nBBn', '.nn.'], pp);
  return b.outlined(p.o);
}
function bomber(p) {
  const bombCol = p.n;
  return {
    fly: [0, 1, 2, 1].map((r) => bomberFrame(p, r, bombCol)),
    arm: [0, 1, 2, 1].map((r, i) => bomberFrame(p, r, i % 2 ? p.r : p.R)),
    empty: [0, 1, 2, 1].map((r) => bomberFrame(p, r, null)),
    dead: [frame(p, [
      '..dddddddd..',
      '.dmmkmmkmmd.',
      'dnnnnnnnnnnd'
    ])]
  };
}

/** The bomb itself (a projectile with gravity): 6x6 art. */
export function buildBomb(enemyPalette) {
  const p = pal(enemyPalette);
  return [0, 1].map((f) => {
    const b = new Bitmap(8, 8);
    b.grid(1, 1, ['.nn...', 'nggn..', 'nGgnw.', 'nggn..', '.nn...'].map((r) => r.padEnd(6, '.')), p);
    if (f) b.set(5, 2, p.r);
    return b.outlined(p.o);
  });
}

/** Every enemy sheet for one dimension's palette. */
export function buildEnemies(enemyPalette) {
  const p = pal(enemyPalette);
  return {
    crawler: crawler(p),
    hunter: hunter(p),
    flyer: flyer(p),
    turret: turret(p),
    armored: armored(p),
    hopper: hopper(p),
    bomber: bomber(p)
  };
}

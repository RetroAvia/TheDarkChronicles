// The game's colour system (see docs/DIREZIONE-ARTISTICA.md).
//
// Rules every sprite follows:
// - ramps go dark → light and are hue-shifted: shadows lean cold (blue /
//   purple), highlights lean warm, so shading never looks like "the same
//   colour, only greyer";
// - light comes from the top-left;
// - characters are outlined with a darker shade of the material they wrap
//   (selective outline), never with flat black, so they stay readable on the
//   dark backgrounds of every dimension;
// - backgrounds use only the low half of their ramps: the brightest,
//   most saturated colours are reserved for things the player must read
//   (hero, enemies, crystals, hazards).

import { rgba } from '../gfx/Bitmap.js';

const R = (list) => list.map((h) => rgba(h));

/** Colours that never change between dimensions. */
export const BASE = {
  ink: rgba('#0a0812'),
  white: rgba('#fff8ec'),
  flash: rgba('#ffffff'),
  shadow: rgba('#000000', 110),
  danger: rgba('#ff2d4a'),
  dangerLight: rgba('#ff8a98'),
  good: rgba('#7dffb0'),
  gold: rgba('#ffd23f')
};

/** The hero — the RetroAvia mascot. Brand red and black never change;
 * only the goggle lenses pick up each dimension's accent. */
export const HERO = {
  red: R(['#3a0d1c', '#6e1226', '#b41c2e', '#e23a45', '#ff7d6e']),
  suit: R(['#0f0e1a', '#1f1c30', '#35304d', '#4f4870']),
  metal: R(['#2c3048', '#566080', '#8f9bb8', '#d3dcea', '#ffffff']),
  skin: R(['#4a2324', '#9c5a47', '#d99a74', '#f6c9a0']),
  strap: R(['#1a1522', '#3a3246', '#5c526c']),
  flame: R(['#d6301e', '#ff7a2e', '#ffc23d', '#fff1a8', '#ffffff'])
};

/**
 * One entry per dimension (keys match world/levels.js), plus 'arena'.
 *   sky      5 colours, zenith → horizon, blended with ordered dither
 *   far/mid  background silhouette colours (far is hazier)
 *   ground   terrain ramp: out(line), dk, md, lt, top(surface)
 *   accent   the dimension's signature light: dk, md, lt
 *   enemy    out, dk, md, lt + eye
 *   crystal  dk, md, lt, hi
 *   css      the same accent as a CSS colour, for UI and canvas effects
 */
const W = (o) => ({
  ...o,
  sky: R(o.sky), far: R(o.far), mid: R(o.mid),
  ground: R(o.ground), accent: R(o.accent), enemy: R(o.enemy), crystal: R(o.crystal),
  hex: { accent: o.accent[1], accentLight: o.accent[2], enemy: o.enemy[2], crystal: o.crystal[1] }
});

export const WORLDS = {
  alpha: W({
    name: 'Osservatorio stellare',
    sky: ['#05071a', '#090d28', '#0e1438', '#141c4a', '#1d275e'],
    far: ['#161f4e', '#121a42'], mid: ['#0d1332', '#0a0f28'],
    ground: ['#070913', '#131b36', '#1f2c54', '#304378', '#4b68aa'],
    accent: ['#0a5f80', '#00c2ef', '#8cf4ff'],
    enemy: ['#12081f', '#4b2a93', '#8a58ea', '#c9a8ff', '#fff4b8'],
    crystal: ['#0a4a66', '#00a8d8', '#5ee8ff', '#e8fdff'],
    stars: ['#cfe0ff', '#6fd6ff'],
    theme: 'observatory'
  }),
  beta: W({
    name: 'Arcipelago sospeso',
    sky: ['#021216', '#041d22', '#07292c', '#0c3736', '#154b45'],
    far: ['#0e3a36', '#0b302d'], mid: ['#082623', '#061e1c'],
    ground: ['#07120f', '#1c2d27', '#2c4538', '#3f6149', '#4f9a62'],
    accent: ['#0b6b48', '#00d98a', '#9dffcf'],
    enemy: ['#051620', '#0d5a7c', '#1fb0dc', '#8ae8ff', '#fff4b8'],
    crystal: ['#0a5c3f', '#00c86e', '#6bffb0', '#eafff4'],
    stars: ['#d6fff0', '#6cffc0'],
    theme: 'islands'
  }),
  gamma: W({
    name: 'Crinali infuocati',
    sky: ['#110405', '#1d0707', '#2b0a09', '#3e100b', '#5a1a0e'],
    far: ['#35100c', '#2a0d0a'], mid: ['#1e0908', '#170706'],
    ground: ['#0c0606', '#241312', '#3a1f19', '#563127', '#7a4631'],
    accent: ['#a8280f', '#ff6b35', '#ffc36b'],
    enemy: ['#1a0510', '#6e0a44', '#d11c82', '#ff7cc0', '#fff4b8'],
    crystal: ['#7a2f0e', '#e0561f', '#ffa25c', '#fff0dc'],
    stars: ['#ffd8c0', '#ff9a5c'],
    theme: 'volcanic'
  }),
  delta: W({
    name: 'Griglia assoluta',
    sky: ['#060608', '#0b0b0e', '#101010', '#17160c', '#221f0c'],
    far: ['#1c1a10', '#16150d'], mid: ['#111009', '#0d0c08'],
    ground: ['#08080a', '#1b1b22', '#2d2d38', '#464657', '#6a6a82'],
    accent: ['#8a6a00', '#ffd23f', '#fff3a8'],
    enemy: ['#041414', '#0b6a6a', '#17c2c2', '#8cfcfc', '#ff4a64'],
    crystal: ['#7a6a0e', '#e0b41a', '#ffe46b', '#fffbe0'],
    stars: ['#fff6d0', '#ffd23f'],
    theme: 'grid'
  }),
  epsilon: W({
    name: 'Cascata di dati',
    sky: ['#020910', '#03131c', '#051d29', '#082a3a', '#0d3c52'],
    far: ['#0b3244', '#092838'], mid: ['#071f2c', '#051822'],
    ground: ['#030a10', '#0c2331', '#15394e', '#1f5471', '#3a88ab'],
    accent: ['#0a5c88', '#28c8ff', '#b4f2ff'],
    enemy: ['#04140c', '#0c6a48', '#1fc47c', '#8cffc2', '#fff4b8'],
    crystal: ['#0a4a66', '#1aa4e0', '#7be3ff', '#effcff'],
    stars: ['#dff6ff', '#7be3ff'],
    theme: 'waterfall'
  }),
  zeta: W({
    name: 'Labirinto neurale',
    sky: ['#08020f', '#10041c', '#18062a', '#230a3b', '#321052'],
    far: ['#2a0e44', '#220b38'], mid: ['#18082a', '#130620'],
    ground: ['#0a0412', '#211037', '#361b55', '#4f2a7a', '#7448aa'],
    accent: ['#6a1e9e', '#c15cff', '#f2bcff'],
    enemy: ['#1a0510', '#6e0a44', '#dc2288', '#ff86c6', '#fff4b8'],
    crystal: ['#5c0e7a', '#a93ce0', '#dd99ff', '#fbeeff'],
    stars: ['#f3dcff', '#d78cff'],
    theme: 'neural'
  }),
  eta: W({
    name: 'Rovine della soglia',
    sky: ['#0b0603', '#170e04', '#251705', '#382308', '#52360e'],
    far: ['#3a2610', '#2e1e0c'], mid: ['#20150a', '#1a1108'],
    ground: ['#0c0804', '#2a2014', '#44351f', '#63512f', '#8c7543'],
    accent: ['#7a4e0e', '#ffb838', '#ffe6a0'],
    enemy: ['#1a0a04', '#86360f', '#e8672a', '#ffb07a', '#fff4b8'],
    crystal: ['#7a5a0e', '#e6a81e', '#ffe066', '#fffbe6'],
    stars: ['#fff0cc', '#ffcf70'],
    theme: 'ruins'
  }),
  omega: W({
    name: 'Tempesta corrotta',
    sky: ['#080205', '#130309', '#1e050d', '#2b0812', '#3c0c19'],
    far: ['#2e0a16', '#240812'], mid: ['#19060d', '#13050a'],
    ground: ['#0a0306', '#27101b', '#3e1828', '#5b2238', '#80304a'],
    accent: ['#8a0e22', '#ff3b3b', '#ffa0a0'],
    enemy: ['#12081f', '#4b2a93', '#8a58ea', '#c9a8ff', '#ff5c5c'],
    crystal: ['#7a0e1e', '#d81e32', '#ff6b6b', '#ffe8ea'],
    stars: ['#ffd6dc', '#ff7a8a'],
    theme: 'storm'
  }),
  arena: W({
    name: 'Cattedrale sommersa',
    sky: ['#040002', '#0a0105', '#120309', '#1b050e', '#270813'],
    far: ['#1e0710', '#18050c'], mid: ['#120408', '#0e0306'],
    ground: ['#060204', '#1d0e13', '#2d171e', '#42212a', '#5c2d38'],
    accent: ['#8a0e22', '#ff2d4a', '#ffa3b0'],
    enemy: ['#12081f', '#4b2a93', '#8a58ea', '#c9a8ff', '#ff5c5c'],
    crystal: ['#7a0e1e', '#d81e32', '#ff6b6b', '#ffe8ea'],
    stars: ['#ffc0c8', '#ff5c70'],
    theme: 'cathedral'
  })
};

export function getWorld(key) {
  return WORLDS[key] || WORLDS.alpha;
}

/** The two bosses have their own fixed palettes (they are characters, not
 * scenery), with the state glow supplied at draw time. */
export const BOSS = {
  hide: R(['#07040c', '#1d1026', '#341b41', '#502b61', '#78448c']),
  bone: R(['#2a2030', '#6a5a70', '#b8a8bc', '#efe4f2']),
  metal: R(['#101016', '#2c2c3a', '#4a4a60', '#727290', '#b0b0cc']),
  core: {
    idle: R(['#5a0a18', '#c81e3a', '#ff5c70', '#ffd0d6']),
    telegraph: R(['#6a6a80', '#c8c8e0', '#f4f4ff', '#ffffff']),
    attack: R(['#6a0a0a', '#e01e1e', '#ff6a5a', '#ffe0d0']),
    vulnerable: R(['#0a5a36', '#22c878', '#7dffb0', '#e6fff0'])
  }
};

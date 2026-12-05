// The wardrobe: hero skins bought with RetroAvia tokens (found hidden in the
// levels, one more for every boss beaten) or earned with stars, bosses and a
// week at the top of the leaderboard. Tokens and skins have no value outside
// the game: they never turn into discounts, and cannot be sold or traded.
//
// A skin repaints the hero's jacket/helmet ramp (`red`, dark → light, 5
// colours), the flight suit (`suit`, 4) and optionally the metal (`metal`, 5)
// and the goggle lenses (`lens`, 3; otherwise the dimension's accent).
// Names describe colours only: no brand or product names.

export const SKINS = [
  {
    id: 'classic',
    name: 'Classico RetroAvia',
    note: 'Il giubbotto rosso di sempre.',
    price: 0
  },
  {
    id: 'verde',
    name: 'Schermo Verde',
    note: 'Quattro toni di verde, come gli schermi portatili del 1989.',
    price: 4,
    red: ['#0f2a10', '#1f4a1f', '#3f6f22', '#6f9a1c', '#a8c84a'],
    suit: ['#0b1a0b', '#132c13', '#1d3d1d', '#2a522a'],
    metal: ['#1b3319', '#3b5c2a', '#6f9a3c', '#a8c86a', '#dcefa0'],
    lens: ['#1f4a1f', '#8bac0f', '#dcefa0']
  },
  {
    id: 'viola',
    name: 'Viola Cristallo',
    note: 'Guscio viola trasparente.',
    price: 4,
    red: ['#221036', '#43206e', '#6c3aac', '#9a6ad8', '#d2b8ff'],
    suit: ['#120a1c', '#221533', '#35234d', '#4a3569']
  },
  {
    id: 'ghiaccio',
    name: 'Ghiaccio',
    note: 'Bianco polare e azzurro.',
    price: 5,
    red: ['#27415a', '#4d7aa0', '#86b4d6', '#c4e2f4', '#ffffff'],
    suit: ['#101826', '#1c2a40', '#2c3f5c', '#415a7c'],
    metal: ['#2f3c52', '#5f7392', '#9bb0cc', '#dbe6f4', '#ffffff']
  },
  {
    id: 'corallo',
    name: 'Corallo',
    note: 'Rosa corallo e crema.',
    price: 5,
    red: ['#4a1624', '#8e2a44', '#d4506a', '#f5869a', '#ffd0d6'],
    suit: ['#2a1a16', '#433029', '#5f4639', '#7d604c']
  },
  {
    id: 'notte',
    name: 'Notte',
    note: 'Nero opaco con luci ciano.',
    price: 6,
    red: ['#07070c', '#15151f', '#252533', '#39394d', '#5c5c78'],
    suit: ['#050508', '#0e0e16', '#181824', '#242434'],
    metal: ['#101820', '#1d3340', '#2a6a80', '#40c8e8', '#b8f4ff'],
    lens: ['#0a5f80', '#00e0ff', '#c8faff']
  },
  {
    id: 'oro',
    name: 'Oro',
    note: 'Per chi colleziona le stelle.',
    stars: 20,
    red: ['#4a3208', '#8a5f10', '#c8921c', '#f0c440', '#fff2a8'],
    suit: ['#1a1408', '#2c220e', '#403216', '#574520'],
    metal: ['#4a3a14', '#8a6e2a', '#c8a850', '#f0dc98', '#ffffff']
  },
  {
    id: 'campione',
    name: 'Campione',
    note: 'Per chi ha chiuso una settimana al primo posto.',
    champion: true,
    red: ['#0b1440', '#1a2e7a', '#2f55c4', '#5f8cf0', '#b8d0ff'],
    suit: ['#070a1a', '#0e1530', '#172247', '#233263'],
    metal: ['#4a3a14', '#8a6e2a', '#c8a850', '#f0dc98', '#ffffff'],
    lens: ['#8a5f10', '#ffd23f', '#fff2a8']
  },
  {
    id: 'ombra',
    name: 'Ombra',
    note: "Il ricordo dell'Entità Suprema, sconfitta.",
    boss: 'entity',
    red: ['#080408', '#1a0c1c', '#2e1632', '#46204c', '#6a3470'],
    suit: ['#020203', '#08060a', '#100c14', '#1a1420'],
    metal: ['#140a14', '#2a142a', '#4a1e40', '#ff2d4a', '#ffb0bc'],
    lens: ['#5a0a18', '#ff2d4a', '#ffd0d6']
  }
];

export function skinById(id) {
  return SKINS.find((s) => s.id === id) || null;
}

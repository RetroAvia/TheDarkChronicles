// The campaign: 8 dimensions plus the playable tutorial ("level 0").
//
// Levels are Tiled maps (/levels/*.tmj, see world/tmj.js for the object
// classes), compiled into maps.generated.js by tools/build-levels.mjs. Each
// map is checked by test/levels.mjs against the player's real physics: every
// crystal, token, checkpoint and the exit must be reachable with the moves
// the player has at that point of the campaign, and no ledge may trap them.
//
// The tutorial is kept OUT of LEVELS (it is never LEVELS[8], never counted
// in LEVELS.length): MAX_LEVELS, the reward levels, bestLevel clamping and
// the menu map all stay about the 8 dimensions only. getLevel(0) returns it.

import { MAPS } from './maps.generated.js';
import { parseMap } from './tmj.js';

const parsed = Object.keys(MAPS)
  .map(Number)
  .sort((a, b) => a - b)
  .map((id) => parseMap(MAPS[id], id));

export const TUTORIAL_LEVEL = parsed.find((l) => l.id === 0);
export const LEVELS = parsed.filter((l) => l.id > 0);

/** The level each boss guards (one every two dimensions). */
export const BOSS_LEVELS = LEVELS.filter((l) => l.bossArena || l.enemies.some((e) => e.type === 'boss')).map((l) => l.id);

export function getLevel(index) {
  if (index === 0) return TUTORIAL_LEVEL;
  return LEVELS[index - 1];
}

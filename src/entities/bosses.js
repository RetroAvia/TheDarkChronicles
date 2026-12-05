// The four bosses, one every two dimensions:
//   wind    Il Signore dei Venti   Beta    (entities/WindBoss.js)
//   keeper  Il Custode del Nucleo  Delta   (entities/Boss.js)
//   weaver  Il Tessitore           Zeta    (entities/WeaverBoss.js)
//   entity  L'Entità Suprema       Omega   (entities/Boss.js)
// Every boss shares one interface with Game: bounds/hurtBounds, vulnerable,
// takeDamage/takeRangedDamage, currentPhase, the consume*Flag one-shots,
// `emit` (projectiles to spawn this step) and update(dt, playerX, engaged, playerY).

import { Boss } from './Boss.js';
import { WindBoss } from './WindBoss.js';
import { WeaverBoss } from './WeaverBoss.js';

export const BOSS_NAMES = {
  wind: 'Il Signore dei Venti',
  keeper: 'Il Custode del Nucleo',
  weaver: 'Il Tessitore',
  entity: "L'Entità Suprema"
};

/**
 * @param {object} data  boss object from the level (x, y, w, h, kind, health, name?)
 * @param {object} room  bounds of the room it lives in {left, right, top, bottom}
 */
export function createBoss(data, room) {
  const kind = data.kind || (data.w >= 80 ? 'entity' : 'keeper');
  const name = data.name || BOSS_NAMES[kind];
  // Patrol as far as the room allows, keeping clear of its walls.
  const margin = 50;
  const roomRange = room
    ? Math.max(40, Math.min(data.x - room.left - margin, room.right - (data.x + data.w) - margin))
    : data.range;
  const range = data.range && data.range < roomRange ? data.range : roomRange;
  const opts = { ...data, kind, name, range, room };
  if (kind === 'wind') return new WindBoss(opts);
  if (kind === 'weaver') return new WeaverBoss(opts);
  return new Boss(opts);
}

// Single source of truth for the two reward tiers — shared by the game (the
// reward screens) and by the serverless functions in /api that issue and
// verify the codes. Pure data: no browser or Node APIs in here.
//
// The discount mechanics (3% over 150€, 5% over 180€) are business terms:
// change them only on purpose.

export const REWARD_TIERS = {
  midpoint: { level: 4, prefix: 'RETRO3', discount: '3%', minimum: '150€' },
  final: { level: 8, prefix: 'RETRO5', discount: '5%', minimum: '180€' }
};

export function tierByPrefix(prefix) {
  return Object.keys(REWARD_TIERS).find((t) => REWARD_TIERS[t].prefix === prefix) || null;
}

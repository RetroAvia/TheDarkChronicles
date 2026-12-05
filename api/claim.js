// POST /api/claim  { "tier": "midpoint" | "final" }  →  { code, tier, discount, minimum }
//
// Issues a signed discount code. Stateless: no database, no personal data —
// the player's name and email never reach this function. The only
// configuration is the CODE_SECRET environment variable on Vercel.

import { REWARD_TIERS } from '../src/rewards/tiers.js';
import { getSecret, issueCode } from './_codes.js';
import { readJson, send } from './_http.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method-not-allowed' });

  const secret = getSecret();
  if (!secret) return send(res, 503, { error: 'not-configured' });

  const body = await readJson(req);
  const tier = body && typeof body.tier === 'string' ? body.tier : '';
  const info = REWARD_TIERS[tier];
  if (!info) return send(res, 400, { error: 'invalid-tier' });

  const code = issueCode(tier, secret);
  return send(res, 200, { code, tier, discount: info.discount, minimum: info.minimum });
}

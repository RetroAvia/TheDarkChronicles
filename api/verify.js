// GET /api/verify?code=RETRO5-XXXXXXXX-XXXXXX
//   → { valid, tier, discount, minimum, issuedOn } or { valid: false, reason }
//
// Used by the verification page (public/verifica.html). It only says whether
// a code was really issued by this server; tracking which codes have already
// been redeemed stays with RetroAvia.

import { getSecret, verifyCode } from './_codes.js';
import { send } from './_http.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'method-not-allowed' });

  const secret = getSecret();
  if (!secret) return send(res, 503, { error: 'not-configured' });

  const url = new URL(req.url || '/', 'http://localhost');
  const code = (url.searchParams.get('code') || '').slice(0, 64);
  if (!code) return send(res, 400, { valid: false, reason: 'missing' });

  return send(res, 200, verifyCode(code, secret));
}

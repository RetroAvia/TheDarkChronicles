// Discount-code crypto, shared by /api/claim and /api/verify.
// (Files starting with "_" are never exposed as endpoints by Vercel.)
//
// A code looks like  RETRO5-0ZK7Q2XM-H8TPWA
//   RETRO5    tier prefix (RETRO3 = 3%, RETRO5 = 5%)
//   0Z        issue day (days since 2026-01-01, modulo 1024)
//   K7Q2XM    6 random characters (30 bits)
//   H8TPWA    HMAC-SHA256 signature of everything before it, keyed with
//             CODE_SECRET — the part nobody can produce without the key.
//
// Nothing is stored anywhere: a code proves it was issued by this server,
// and the verify page (public/verifica.html) checks exactly that.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { REWARD_TIERS, tierByPrefix } from '../src/rewards/tiers.js';

// Crockford base32: no I, L, O, U — nothing that reads like 1 or 0.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const EPOCH = Date.UTC(2026, 0, 1);
const DAY_MS = 86400000;
const DAY_CYCLE = 1024; // two base32 characters

/** Used only outside Vercel production (local `npm run dev`, previews), so
 * the game can be tested without configuring anything. Codes signed with it
 * are NOT valid in production. */
export const DEV_SECRET = 'retroavia-dev-only-secret-not-for-production';

export function getSecret(env = process.env) {
  if (env.CODE_SECRET && env.CODE_SECRET.length >= 16) return env.CODE_SECRET;
  if (env.VERCEL_ENV === 'production') return null; // misconfigured: refuse
  return DEV_SECRET;
}

function toBase32(buf, length) {
  let out = '';
  let acc = 0;
  let bits = 0;
  for (let i = 0; i < buf.length && out.length < length; i++) {
    acc = ((acc << 8) | buf[i]) & 0xffff;
    bits += 8;
    while (bits >= 5 && out.length < length) {
      bits -= 5;
      out += ALPHABET[(acc >> bits) & 31];
    }
  }
  return out;
}

function daysSinceEpoch(now) {
  return Math.floor((now - EPOCH) / DAY_MS);
}

function sign(prefix, body, secret) {
  return toBase32(createHmac('sha256', secret).update(`${prefix}-${body}`).digest(), 6);
}

export function issueCode(tier, secret, now = Date.now()) {
  const info = REWARD_TIERS[tier];
  if (!info) throw new Error(`unknown tier ${tier}`);
  const d = ((daysSinceEpoch(now) % DAY_CYCLE) + DAY_CYCLE) % DAY_CYCLE;
  const body = ALPHABET[(d >> 5) & 31] + ALPHABET[d & 31] + toBase32(randomBytes(5), 6);
  return `${info.prefix}-${body}-${sign(info.prefix, body, secret)}`;
}

/** Tolerates lowercase, spaces, missing dashes and the classic look-alike
 * typos (O for 0, I/L for 1). */
export function parseCode(input) {
  const raw = String(input || '').toUpperCase().replace(/[\s_]+/g, '').replace(/[–—]/g, '-');
  const m = raw.match(/^RETR[O0]([35])-?([0-9A-Z]{8})-?([0-9A-Z]{6})$/);
  if (!m) return null;
  const fix = (s) => s.replace(/O/g, '0').replace(/[IL]/g, '1');
  const prefix = `RETRO${m[1]}`;
  return { prefix, body: fix(m[2]), sig: fix(m[3]), code: `${prefix}-${fix(m[2])}-${fix(m[3])}` };
}

/** Codes made by the first version of the game, in the browser, before the
 * server existed: they cannot be verified, only recognised. */
export function isLegacyCode(input) {
  return /^RETRO[35]-[A-Z]{2}[0-9A-Z]{3}-[0-9A-Z]{4}$/.test(String(input || '').toUpperCase().trim());
}

export function verifyCode(input, secret, now = Date.now()) {
  if (isLegacyCode(input)) return { valid: false, legacy: true, reason: 'legacy' };
  const parsed = parseCode(input);
  if (!parsed) return { valid: false, reason: 'format' };
  if ([...parsed.body, ...parsed.sig].some((c) => !ALPHABET.includes(c))) return { valid: false, reason: 'format' };
  const expected = Buffer.from(sign(parsed.prefix, parsed.body, secret));
  const given = Buffer.from(parsed.sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return { valid: false, reason: 'signature', code: parsed.code };
  }
  const tier = tierByPrefix(parsed.prefix);
  const info = REWARD_TIERS[tier];
  // The issue day is stored modulo 1024 days: pick the latest matching day
  // that is not in the future.
  const dayMod = ALPHABET.indexOf(parsed.body[0]) * 32 + ALPHABET.indexOf(parsed.body[1]);
  const today = daysSinceEpoch(now);
  const day = today - ((((today - dayMod) % DAY_CYCLE) + DAY_CYCLE) % DAY_CYCLE);
  const issuedOn = new Date(EPOCH + day * DAY_MS).toISOString().slice(0, 10);
  return { valid: true, code: parsed.code, tier, discount: info.discount, minimum: info.minimum, issuedOn };
}

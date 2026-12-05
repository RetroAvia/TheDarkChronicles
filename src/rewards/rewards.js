// Reward codes — client side.
//
// Codes are issued and signed by the server (/api/claim, see api/_codes.js);
// the game can no longer mint them itself. Until the first version, codes
// were generated here in the browser with Math.random(), so anyone could
// write a valid-looking one without playing; now a code only counts if the
// verification page (/verifica) says it was signed by the server.
//
// Redemption model (unchanged): the codes are NOT wired to a store checkout.
// The player emails the code to RetroAvia, which verifies it, keeps track of
// who has already redeemed which tier and applies the discount by hand.
// One player, one code per tier: the game stores the code it received and
// shows that same code on every replay (SaveManager.rewardCodes).

import { REWARD_TIERS } from './tiers.js';
import { t } from '../i18n/index.js';

export const MIDPOINT_LEVEL = REWARD_TIERS.midpoint.level;

/** Where players send their code to redeem it. */
export const REWARD_EMAIL = 'retroaviaofficial@gmail.com';

export const INSTAGRAM_HANDLE = 'retroavia_';
export const INSTAGRAM_URL = `https://www.instagram.com/${INSTAGRAM_HANDLE}`;
export const RETROAVIA_SITE_URL = 'https://retroavia.github.io/RetroAvia/';
export const RETROAVIA_LAB_URL = 'https://configuratore-five.vercel.app/';

const CLAIM_URL = '/api/claim';
const CODE_PATTERN = /^RETRO[35]-[0-9A-Z]{8}-[0-9A-Z]{6}$/;

/** Reward tiers are keyed by name, not by level number, so the save file
 * stays valid even if the campaign length changes again later. */
export function getRewardTier(level) {
  return level === MIDPOINT_LEVEL ? 'midpoint' : 'final';
}

export function getRewardInfo(level) {
  const { prefix, discount, minimum } = REWARD_TIERS[getRewardTier(level)];
  return { prefix, discount, minimum };
}

/** Asks the server for a signed code. Resolves to the code, or rejects if
 * the server is unreachable, not configured or answers nonsense. */
export async function requestRewardCode(tier, { timeoutMs = 9000 } = {}) {
  const info = REWARD_TIERS[tier];
  if (!info) throw new Error(`unknown tier ${tier}`);
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(CLAIM_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tier }),
      signal: ctrl?.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const code = typeof data?.code === 'string' ? data.code : '';
    if (!CODE_PATTERN.test(code) || !code.startsWith(`${info.prefix}-`)) throw new Error('bad-response');
    return code;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function rewardMessage({ code, discount, minimum, heroName, level }) {
  const isFinal = level >= REWARD_TIERS.final.level;
  const subject = t('email.subject', { code });
  const body = [
    t('email.hello'),
    '',
    isFinal ? t('email.final') : t('email.level', { level }),
    '',
    `   ${t('email.code')}: ${code}`,
    `   ${t('email.discount', { discount, minimum })}`,
    '',
    t('email.explorer', { name: heroName || t('common.explorer') }),
    '',
    t('email.closing'),
    ''
  ].join('\n');
  return { subject, body };
}

/** Pre-filled email for redeeming a code (opens the device's mail app). */
export function buildRewardMailto(details) {
  const { subject, body } = rewardMessage(details);
  return `mailto:${REWARD_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Same email, composed in Gmail on the web — the fallback for computers
 * with no mail app configured, where a mailto: link silently does nothing. */
export function buildRewardGmailUrl(details) {
  const { subject, body } = rewardMessage(details);
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(REWARD_EMAIL)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

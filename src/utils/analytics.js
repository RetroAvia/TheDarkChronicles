// Privacy-friendly event tracking hook — a no-op until an analytics script is
// added to index.html. Plausible (cookieless, EU-hosted) is supported out of
// the box: add its <script> tag and every event below starts flowing, with no
// cookie banner needed. See README → "Analytics".
//
// Events: game_start, level_complete, reward_issued, reward_pending,
// code_copied, code_email, code_gmail, game_complete, tutorial_start.

export function track(name, props = {}) {
  try {
    if (typeof window === 'undefined') return;
    if (typeof window.plausible === 'function') window.plausible(name, { props });
    window.dispatchEvent?.(new CustomEvent('retroavia:track', { detail: { name, props } }));
  } catch {
    /* analytics must never break the game */
  }
}

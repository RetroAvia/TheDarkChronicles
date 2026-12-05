// Minimal Upstash Redis client over its REST API (no npm dependency).
// Vercel's Upstash integration sets KV_REST_API_URL / KV_REST_API_TOKEN;
// the UPSTASH_REDIS_REST_* names work too. Without them the leaderboard
// simply reports itself as disabled.

export function redisConfig(env = process.env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '';
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
}

/**
 * Runs several commands in one round trip. Returns the results in order;
 * a command that failed yields an Error in its slot.
 * @param {{url: string, token: string}} cfg
 * @param {Array<Array<string|number>>} commands e.g. [['ZADD', 'k', 'LT', 1200, 'id']]
 */
export async function pipeline(cfg, commands, { timeoutMs = 4000, fetchImpl = globalThis.fetch } = {}) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(commands.map((c) => c.map(String))),
      signal: ctrl?.signal
    });
    if (!res.ok) throw new Error(`redis HTTP ${res.status}`);
    const data = await res.json();
    return data.map((r) => (r && r.error ? new Error(r.error) : r?.result ?? null));
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Weekly leaderboard — client side (the server is api/leaderboard.js, on
// Upstash Redis). Every call fails soft: offline, or with the leaderboard
// not configured on the server, the game simply doesn't show it.
//
// How a time gets in:
//   1. POST /api/leaderboard {action:'player'}     → a signed player id, once
//   2. POST /api/leaderboard {action:'run', level} → a signed "run ticket" when
//      the level starts (the server stamps the time)
//   3. POST /api/leaderboard {action:'score', …}   → the server checks the
//      ticket, that as much real time has passed as the time claimed, and
//      that the time is humanly possible, then keeps the best of the week.
// Only the hero name is shown, and only if the player agreed to it.
// When a week closes, the first of each dimension becomes its champion and
// enters the hall of fame (GET ?hall=1): glory only, no prizes.

const URL = '/api/leaderboard';

/** The short code that identifies a player ("7F3K-QX2M"): the first 8
 * characters of the random id the server signed for them. Only this device
 * knows it; RetroAvia sees the same code next to each name in the top 10, so
 * a champion who writes to RetroAvia can prove the name is really theirs. */
export function playerCode(token) {
  const m = /^([0-9a-z]{14})\./.exec(String(token || ''));
  if (!m) return null;
  const c = m[1].slice(0, 8).toUpperCase();
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

async function call(body, { timeoutMs = 7000, method = 'POST', query = '' } = {}) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(URL + query, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify(body) : undefined,
      signal: ctrl?.signal
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class Leaderboard {
  constructor(save) {
    this.save = save;
    this.available = false;
    this._run = null;
    this._hall = null;
    this.ready = typeof fetch === 'function'
      ? call(null, { method: 'GET', query: '?status=1' }).then((r) => { this.available = !!r?.enabled; return this.available; })
      : Promise.resolve(false);
  }

  async _player() {
    const lb = this.save.data.leaderboard;
    if (lb.player) return lb.player;
    const r = await call({ action: 'player' });
    if (!r?.player) return null;
    this.save.setLeaderboard({ player: r.player });
    return r.player;
  }

  /** Called when a level starts from its beginning. */
  startRun(level) {
    this._run = null;
    if (!this.available || this.save.data.leaderboard.optIn === false) return;
    call({ action: 'run', level }).then((r) => { if (r?.run) this._run = { level, ticket: r.run }; });
  }

  /** Sends a finished time. Resolves to {rank, total, improved} or null. */
  async submit(level, time, name) {
    if (!this.available || !this._run || this._run.level !== level) return null;
    const player = await this._player();
    if (!player) return null;
    const r = await call({ action: 'score', run: this._run.ticket, player, time: Math.round(time * 1000), name: name || 'Explorer' });
    this._run = null;
    return r && Number.isFinite(r.rank) ? r : null;
  }

  /** The hall of fame: the champions of the last weeks, and the weeks this
   * player was one ({weeks, mine}). Asked once per session: it changes on
   * Mondays only. */
  hall() {
    if (!this.available) return Promise.resolve(null);
    if (!this._hall) {
      const player = this.save.data.leaderboard.player || '';
      this._hall = call(null, { method: 'GET', query: `?hall=1&player=${encodeURIComponent(player)}` })
        .then((r) => (r && Array.isArray(r.weeks) ? r : null));
      this._hall.then((r) => { if (!r) this._hall = null; });   // try again next time
    }
    return this._hall;
  }

  /** This week's top times for a level (and the player's own rank). */
  async top(level) {
    if (!this.available) return null;
    const player = this.save.data.leaderboard.player || '';
    return call(null, { method: 'GET', query: `?level=${encodeURIComponent(level)}&player=${encodeURIComponent(player)}` });
  }
}

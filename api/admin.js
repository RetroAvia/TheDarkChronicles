// /api/admin — RetroAvia's own view of the weekly leaderboard: the top 10
// of every dimension with the player codes, for the Instagram stories of the
// leaderboard and of the week's champions. Protected by ADMIN_PASSWORD (a
// Vercel environment variable, never in the code): without it the endpoint
// is off.
//
//   POST { action: 'top', week: 'current'|'previous' }
//        → { week, weekStart, levels: [{ level, entries: [{ rank, name, time, code }] }] }
//
// There is no draw and no prize here on purpose: the leaderboard is for
// glory only, so it is not a prize competition (DPR 430/2001, see
// docs/LANCIO.md). Every request carries "Authorization: Bearer <password>".
// Wrong passwords are counted per address: after 10 in 15 minutes the
// address must wait.

import { timingSafeEqual, createHash } from 'node:crypto';
import { readJson, send } from './_http.js';
import { redisConfig, pipeline } from './_upstash.js';
import { romeWeek, pastWeek, boardKey, NAMES, clientIp } from './leaderboard.js';
import { LEVELS } from '../src/world/levels.js';

const PREFIX = 'tdc';
const MAX_FAILS = 10;
const FAIL_WINDOW_S = 15 * 60;

/** The code the player sees in the game (see src/online/leaderboard.js). */
export function codeOf(id) {
  const c = String(id).slice(0, 8).toUpperCase();
  return `${c.slice(0, 4)}-${c.slice(4)}`;
}

function samePassword(given, expected) {
  // compare hashes: equal length, constant time
  const a = createHash('sha256').update(String(given)).digest();
  const b = createHash('sha256').update(String(expected)).digest();
  return timingSafeEqual(a, b);
}

function weekFor(which, now) {
  return which === 'previous' ? pastWeek(now, 1) : romeWeek(now);
}

async function topLists(run, week) {
  const levels = LEVELS.map((l) => l.id);
  const tops = await run(levels.map((lv) => ['ZRANGE', boardKey(week.id, lv), 0, 9, 'WITHSCORES']));
  const ids = new Set();
  const lists = tops.map((raw, i) => {
    const entries = [];
    for (let k = 0; Array.isArray(raw) && k + 1 < raw.length; k += 2) {
      entries.push({ id: raw[k], time: Number(raw[k + 1]) });
      ids.add(raw[k]);
    }
    return { level: levels[i], entries };
  });
  const idList = [...ids];
  const [names] = idList.length ? await run([['HMGET', NAMES, ...idList]]) : [[]];
  const nameOf = new Map(idList.map((id, i) => [id, names?.[i] || 'Explorer']));
  return lists.map((l) => ({
    level: l.level,
    entries: l.entries.map((e, i) => ({ rank: i + 1, name: nameOf.get(e.id), time: e.time, code: codeOf(e.id), id: e.id }))
  }));
}

export default async function handler(req, res, deps = {}) {
  const env = deps.env || process.env;
  const cfg = redisConfig(env);
  const password = env.ADMIN_PASSWORD || '';
  const now = deps.now ? deps.now() : Date.now();
  const run = (cmds) => pipeline(cfg, cmds, { fetchImpl: deps.fetch || globalThis.fetch });

  if (req.method !== 'POST') return send(res, 405, { error: 'method-not-allowed' });
  if (!cfg || password.length < 12) return send(res, 503, { error: 'admin-disabled' });

  const ip = clientIp(req);
  const failKey = `${PREFIX}:adminfail:${ip}`;
  const given = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '');
  try {
    const [fails] = await run([['GET', failKey]]);
    if (Number(fails) >= MAX_FAILS) return send(res, 429, { error: 'too-many-attempts' });
    if (!given || !samePassword(given, password)) {
      await run([['INCR', failKey], ['EXPIRE', failKey, FAIL_WINDOW_S]]);
      return send(res, 401, { error: 'wrong-password' });
    }
  } catch {
    return send(res, 502, { error: 'store-unreachable' });
  }

  const body = await readJson(req);
  if (!body || typeof body !== 'object') return send(res, 400, { error: 'bad-json' });
  const week = weekFor(body.week, now);

  try {
    if (body.action === 'top') {
      const levels = await topLists(run, week);
      return send(res, 200, {
        week: week.id,
        weekStart: week.start,
        levels: levels.map((l) => ({ level: l.level, entries: l.entries.map(({ id, ...e }) => e) }))
      });
    }
  } catch {
    return send(res, 502, { error: 'store-unreachable' });
  }
  return send(res, 400, { error: 'bad-action' });
}

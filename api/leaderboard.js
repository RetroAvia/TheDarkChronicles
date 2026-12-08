// /api/leaderboard — the weekly leaderboard (Upstash Redis).
//
//   GET  ?status=1                        → { enabled }
//   GET  ?level=N&player=<token>          → { week, weekLabel, entries:[{name,time,me}], me:{rank,time}|null }
//   GET  ?hall=1&player=<token>           → { weeks:[{week,weekStart,champions:[{level,name,time,me}]}], mine:[{week,level}] }
//   POST { action:'player' }              → { player }   a signed player id
//   POST { action:'run', level }          → { run }      a signed ticket, stamped now
//   POST { action:'score', run, player, time, name } → { rank, total, improved }
//
// Honesty checks on every score: the ticket and the player id must carry
// this server's signature; at least as much real time must have passed
// since the ticket was issued as the time claimed; the time must be humanly
// possible for that level (a fraction of its par); a ticket counts once; and
// one address may send only so many scores a minute. Only the hero name is
// stored — nothing that identifies a person — and weeks expire on their own.
//
// The hall of fame: when a week is over, the first place of every dimension
// becomes that week's champion and is written down for good (one small
// record per week). Nobody has to close the week: the first visit after it
// ends does it. Champions win glory only — no prize, no draw — so the
// leaderboard is not a prize competition (see docs/LANCIO.md).
// Configuration on Vercel: the Upstash integration (KV_REST_API_URL and
// KV_REST_API_TOKEN) and the CODE_SECRET the discount codes already use.

import { createHmac, randomBytes } from 'node:crypto';
import { getSecret } from './_codes.js';
import { readJson, send } from './_http.js';
import { redisConfig, pipeline } from './_upstash.js';
import { LEVELS } from '../src/world/levels.js';

const PREFIX = 'tdc';
const TICKET_TTL_MS = 45 * 60 * 1000;
const WEEK_TTL_S = 40 * 24 * 3600;
const RATE_PER_MIN = 20;
const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';

// ---------------------------------------------------------------- crypto

function lbKey(secret) {
  return createHmac('sha256', secret).update('tdc-leaderboard-v1').digest();
}

function sign(key, text, len = 16) {
  return createHmac('sha256', key).update(text).digest('base64url').slice(0, len);
}

function randomId(n = 14) {
  const bytes = randomBytes(n);
  let s = '';
  for (let i = 0; i < n; i++) s += ALPHABET[bytes[i] % 32];
  return s;
}

export function makePlayer(key) {
  const id = randomId(14);
  return `${id}.${sign(key, `p:${id}`)}`;
}

export function checkPlayer(key, token) {
  if (typeof token !== 'string') return null;
  const m = /^([0-9a-z]{14})\.([A-Za-z0-9_-]{16})$/.exec(token);
  if (!m || sign(key, `p:${m[1]}`) !== m[2]) return null;
  return m[1];
}

export function makeRun(key, level, now = Date.now()) {
  const nonce = randomId(10);
  const body = `${level}.${now.toString(36)}.${nonce}`;
  return `${body}.${sign(key, `r:${body}`)}`;
}

export function checkRun(key, ticket, now = Date.now()) {
  if (typeof ticket !== 'string') return null;
  const m = /^(\d{1,2})\.([0-9a-z]{6,12})\.([0-9a-z]{10})\.([A-Za-z0-9_-]{16})$/.exec(ticket);
  if (!m) return null;
  const body = `${m[1]}.${m[2]}.${m[3]}`;
  if (sign(key, `r:${body}`) !== m[4]) return null;
  const issued = parseInt(m[2], 36);
  if (!Number.isFinite(issued) || now - issued > TICKET_TTL_MS || issued > now + 5000) return null;
  return { level: Number(m[1]), issued, nonce: m[3] };
}

// ------------------------------------------------------------------ rules

/** Fastest time accepted for a level, in ms: well under the best possible
 * route (the par is ~1.6x it), well over what a script would claim. */
export function minTimeMs(level) {
  const l = LEVELS.find((x) => x.id === level);
  return l ? Math.round(l.par * 0.3 * 1000) : Infinity;
}

// only unmistakable insults: a short list never catches ordinary names
const BLOCKED = ['cazz', 'merd', 'stronz', 'puttan', 'vaffan', 'frocio', 'fuck', 'shit', 'bitch', 'nazi', 'hitler'];

/** A clean display name: letters, digits, spaces and . - _, 12 characters. */
export function cleanName(raw) {
  let s = String(raw || '').normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12);
  const flat = s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
  if (!s || BLOCKED.some((w) => flat.includes(w))) s = 'Explorer';
  return s;
}

/** ISO week of a moment, on the Rome calendar: "2026-W39", plus the date of
 * its Monday for the label. The leaderboard restarts every Monday. */
export function romeWeek(now = Date.now()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(now)).filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]));
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const dow = (d.getUTCDay() + 6) % 7;               // Monday = 0
  const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - dow);
  const thursday = new Date(d); thursday.setUTCDate(d.getUTCDate() - dow + 3);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((thursday - yearStart) / 86400000 + 1) / 7);
  const months = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  return {
    id: `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`,
    label: `settimana dal ${monday.getUTCDate()} ${months[monday.getUTCMonth()]}`,
    start: monday.toISOString().slice(0, 10)
  };
}

export const boardKey = (week, level) => `${PREFIX}:lb:${week}:${level}`;
export const NAMES = `${PREFIX}:names`;
export const HALL = `${PREFIX}:hall`;
const HALL_BACKFILL = 5;   // closed weeks checked at each visit (boards live 40 days)
const HALL_SHOWN = 12;     // weeks returned

/** The week `n` weeks before the one containing `now` (counted from its
 * Monday, so a daylight-saving change can never skip or repeat a week). */
export function pastWeek(now, n) {
  const [y, m, d] = romeWeek(now).start.split('-').map(Number);
  return romeWeek(Date.UTC(y, m - 1, d - 7 * n, 12));
}

/** Writes down the champions of the weeks that closed since the last visit,
 * then returns the whole hall of fame, newest week first, empty weeks left
 * out. Each champion carries the player's id: only the handler uses it (to
 * say "that was you"), it never leaves the server. */
export async function hallOfFame(run, now) {
  const past = Array.from({ length: HALL_BACKFILL }, (_, i) => pastWeek(now, i + 1));
  const [stored] = await run([['HMGET', HALL, ...past.map((w) => w.id)]]);
  const missing = past.filter((w, i) => !stored?.[i]);
  if (missing.length) {
    const tops = await run(missing.flatMap((w) => LEVELS.map((l) => ['ZRANGE', boardKey(w.id, l.id), 0, 0, 'WITHSCORES'])));
    const records = missing.map((w, wi) => ({
      week: w.id,
      weekStart: w.start,
      champions: LEVELS.map((l, li) => {
        const raw = tops[wi * LEVELS.length + li];
        return Array.isArray(raw) && raw.length >= 2 ? { level: l.id, id: raw[0], time: Number(raw[1]) } : null;
      }).filter(Boolean)
    }));
    const ids = [...new Set(records.flatMap((r) => r.champions.map((c) => c.id)))];
    const [names] = ids.length ? await run([['HMGET', NAMES, ...ids]]) : [[]];
    const nameOf = new Map(ids.map((id, i) => [id, names?.[i] || 'Explorer']));
    for (const r of records) for (const c of r.champions) c.name = nameOf.get(c.id);
    // HSETNX: the first visit writes the week, nobody can rewrite it later
    await run(records.map((r) => ['HSETNX', HALL, r.week, JSON.stringify(r)]));
  }
  const [flat] = await run([['HGETALL', HALL]]);
  const weeks = [];
  for (let i = 0; Array.isArray(flat) && i + 1 < flat.length; i += 2) {
    try {
      const r = JSON.parse(flat[i + 1]);
      if (r?.champions?.length) weeks.push(r);
    } catch { /* a damaged record is skipped, never fatal */ }
  }
  return weeks.sort((a, b) => (a.week < b.week ? 1 : -1));
}

export function clientIp(req) {
  const fwd = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket?.remoteAddress || 'unknown';
}

// --------------------------------------------------------------- handler

export default async function handler(req, res, deps = {}) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const env = deps.env || process.env;
  const cfg = redisConfig(env);
  const secret = getSecret(env);
  const enabled = !!(cfg && secret);
  const now = deps.now ? deps.now() : Date.now();
  const run = (cmds) => pipeline(cfg, cmds, { fetchImpl: deps.fetch || globalThis.fetch });
  const url = new URL(req.url || '/', 'http://x');

  if (req.method === 'GET') {
    if (url.searchParams.get('status')) return send(res, 200, { enabled });
    if (!enabled) return send(res, 503, { error: 'disabled' });
    if (url.searchParams.get('hall')) {
      const me = checkPlayer(lbKey(secret), url.searchParams.get('player'));
      try {
        const weeks = await hallOfFame(run, now);
        return send(res, 200, {
          weeks: weeks.slice(0, HALL_SHOWN).map((w) => ({
            week: w.week,
            weekStart: w.weekStart,
            champions: w.champions.map((c) => ({ level: c.level, name: c.name, time: c.time, me: !!me && c.id === me }))
          })),
          mine: me ? weeks.flatMap((w) => w.champions.filter((c) => c.id === me).map((c) => ({ week: w.week, level: c.level }))) : []
        });
      } catch {
        return send(res, 502, { error: 'store-unreachable' });
      }
    }
    const level = Number(url.searchParams.get('level'));
    if (!LEVELS.some((l) => l.id === level)) return send(res, 400, { error: 'bad-level' });
    const key = lbKey(secret);
    const me = checkPlayer(key, url.searchParams.get('player'));
    const week = romeWeek(now);
    const bk = boardKey(week.id, level);
    try {
      const [top, rank, score] = await run([['ZRANGE', bk, 0, 9, 'WITHSCORES'], ['ZRANK', bk, me || '-'], ['ZSCORE', bk, me || '-']]);
      const ids = [], times = [];
      for (let i = 0; i + 1 < (top || []).length; i += 2) { ids.push(top[i]); times.push(Number(top[i + 1])); }
      const [names] = ids.length ? await run([['HMGET', NAMES, ...ids]]) : [[]];
      return send(res, 200, {
        week: week.id,
        weekLabel: week.label,
        weekStart: week.start,
        entries: ids.map((id, i) => ({ name: names?.[i] || 'Explorer', time: times[i], me: id === me })),
        me: me && rank !== null && !(rank instanceof Error) ? { rank: Number(rank) + 1, time: Number(score) } : null
      });
    } catch {
      return send(res, 502, { error: 'store-unreachable' });
    }
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'method-not-allowed' });
  if (!enabled) return send(res, 503, { error: 'disabled' });
  const body = await readJson(req);
  if (!body || typeof body !== 'object') return send(res, 400, { error: 'bad-json' });
  const key = lbKey(secret);

  if (body.action === 'player') return send(res, 200, { player: makePlayer(key) });

  if (body.action === 'run') {
    const level = Number(body.level);
    if (!LEVELS.some((l) => l.id === level)) return send(res, 400, { error: 'bad-level' });
    return send(res, 200, { run: makeRun(key, level, now) });
  }

  if (body.action === 'score') {
    const ticket = checkRun(key, body.run, now);
    const player = checkPlayer(key, body.player);
    if (!ticket || !player) return send(res, 403, { error: 'bad-signature' });
    const time = Math.round(Number(body.time));
    if (!Number.isFinite(time) || time <= 0 || time > 60 * 60 * 1000) return send(res, 400, { error: 'bad-time' });
    if (time > now - ticket.issued + 2000) return send(res, 403, { error: 'too-fast-for-the-clock' });
    if (time < minTimeMs(ticket.level)) return send(res, 403, { error: 'impossible-time' });
    const name = cleanName(body.name);
    const week = romeWeek(now);
    const bk = boardKey(week.id, ticket.level);
    const minute = Math.floor(now / 60000);
    const rl = `${PREFIX}:rl:${clientIp(req)}:${minute}`;
    try {
      const [fresh, count] = await run([['SET', `${PREFIX}:run:${ticket.nonce}`, '1', 'NX', 'EX', 3600], ['INCR', rl], ['EXPIRE', rl, 120]]);
      if (fresh !== 'OK') return send(res, 409, { error: 'ticket-used' });
      if (Number(count) > RATE_PER_MIN) return send(res, 429, { error: 'slow-down' });
      const [changed, , , rank, total] = await run([
        ['ZADD', bk, 'LT', 'CH', time, player],
        ['HSET', NAMES, player, name],
        ['EXPIRE', bk, WEEK_TTL_S],
        ['ZRANK', bk, player],
        ['ZCARD', bk]
      ]);
      return send(res, 200, { rank: Number(rank) + 1, total: Number(total), improved: Number(changed) > 0, week: week.id });
    } catch {
      return send(res, 502, { error: 'store-unreachable' });
    }
  }

  return send(res, 400, { error: 'bad-action' });
}

// Weekly leaderboard: the server (api/leaderboard.js) against an in-memory
// stand-in for Upstash Redis, and the honesty checks on every score.
//   node test/leaderboard.mjs
import handler, { checkRun, makeRun, checkPlayer, makePlayer, cleanName, romeWeek, minTimeMs, boardKey, HALL } from '../api/leaderboard.js';
import { createHmac } from 'node:crypto';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
};
const section = (t) => console.log(`\n── ${t}`);

// ------------------------------------------------------- fake Upstash
function fakeRedis() {
  const kv = new Map(), zs = new Map(), hs = new Map();
  const z = (k) => zs.get(k) || zs.set(k, new Map()).get(k);
  const sorted = (k) => [...z(k).entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
  const exec = ([cmd, ...a]) => {
    switch (cmd) {
      case 'SET': { if (a.includes('NX') && kv.has(a[0])) return null; kv.set(a[0], a[1]); return 'OK'; }
      case 'INCR': { const v = Number(kv.get(a[0]) || 0) + 1; kv.set(a[0], String(v)); return v; }
      case 'EXPIRE': return 1;
      case 'ZADD': {
        const [k, ...rest] = a; const lt = rest.includes('LT'); const nums = rest.filter((x) => !['LT', 'CH', 'GT', 'NX', 'XX'].includes(x));
        const score = Number(nums[0]), member = nums[1]; const m = z(k);
        if (m.has(member) && lt && score >= m.get(member)) return 0;
        m.set(member, score); return 1;
      }
      case 'ZRANK': { const i = sorted(a[0]).findIndex(([m]) => m === a[1]); return i < 0 ? null : i; }
      case 'ZSCORE': { const v = z(a[0]).get(a[1]); return v === undefined ? null : String(v); }
      case 'ZCARD': return z(a[0]).size;
      case 'ZRANGE': return sorted(a[0]).slice(Number(a[1]), Number(a[2]) + 1).flatMap(([m, s]) => [m, String(s)]);
      case 'HSET': { const h = hs.get(a[0]) || hs.set(a[0], new Map()).get(a[0]); h.set(a[1], a[2]); return 1; }
      case 'HMGET': { const h = hs.get(a[0]) || new Map(); return a.slice(1).map((f) => h.get(f) ?? null); }
      case 'HSETNX': { const h = hs.get(a[0]) || hs.set(a[0], new Map()).get(a[0]); if (h.has(a[1])) return 0; h.set(a[1], a[2]); return 1; }
      case 'HGETALL': return [...(hs.get(a[0]) || new Map()).entries()].flat();
      default: return { error: `unknown ${cmd}` };
    }
  };
  const fetch = async (url, opts) => {
    const cmds = JSON.parse(opts.body);
    return { ok: true, json: async () => cmds.map((c) => { const r = exec(c); return r && r.error ? r : { result: r }; }) };
  };
  return { fetch, zs, kv, hs };
}

let clock = Date.UTC(2026, 8, 23, 10, 0, 0);
const redis = fakeRedis();
const env = { KV_REST_API_URL: 'https://fake.upstash.io', KV_REST_API_TOKEN: 't', CODE_SECRET: 'x'.repeat(32), VERCEL_ENV: 'production' };
async function call({ method = 'POST', body = null, query = '', ip = '1.2.3.4', envOverride = env }) {
  const req = { method, url: `/api/leaderboard${query}`, headers: { 'x-forwarded-for': ip }, body };
  let status = 0, payload = null;
  const res = { setHeader() {}, set statusCode(v) { status = v; }, get statusCode() { return status; }, end(s) { payload = JSON.parse(s); } };
  await handler(req, res, { env: envOverride, fetch: redis.fetch, now: () => clock });
  return { status, body: payload };
}

section('Stato');
check('senza Upstash la classifica si dichiara spenta', (await call({ method: 'GET', query: '?status=1', envOverride: { VERCEL_ENV: 'production' } })).body.enabled === false);
check('con Upstash e CODE_SECRET è accesa', (await call({ method: 'GET', query: '?status=1' })).body.enabled === true);

section('Firme');
const key = createHmac('sha256', env.CODE_SECRET).update('tdc-leaderboard-v1').digest();
const p1 = makePlayer(key);
check('un id giocatore firmato è valido', !!checkPlayer(key, p1));
check('un id inventato no', !checkPlayer(key, 'abcdefghjkmnpq.AAAAAAAAAAAAAAAA'));
const t1 = makeRun(key, 1, clock);
check('un biglietto di partita firmato è valido', checkRun(key, t1, clock + 1000)?.level === 1);
check('un biglietto scaduto (oltre 45 minuti) no', !checkRun(key, t1, clock + 46 * 60000));
check('un biglietto con il livello cambiato no', !checkRun(key, t1.replace(/^1\./, '2.'), clock));

section('Punteggi');
const player = (await call({ body: { action: 'player' } })).body.player;
const player2 = (await call({ body: { action: 'player' } })).body.player;
const ticket = async (level) => (await call({ body: { action: 'run', level } })).body.run;
let tk = await ticket(1);
clock += 70000;
let r = await call({ body: { action: 'score', run: tk, player, time: 68000, name: 'Gabriele' } });
check('un tempo onesto entra in classifica', r.status === 200 && r.body.rank === 1 && r.body.total === 1, JSON.stringify(r.body));
r = await call({ body: { action: 'score', run: tk, player, time: 68000, name: 'Gabriele' } });
check('lo stesso biglietto non vale due volte', r.status === 409, JSON.stringify(r.body));
tk = await ticket(1);
clock += 20000;
r = await call({ body: { action: 'score', run: tk, player: player2, time: 60000, name: 'Luca' } });
check('non si può dichiarare più tempo di quello passato davvero', r.status === 403 && r.body.error === 'too-fast-for-the-clock', JSON.stringify(r.body));
tk = await ticket(1);
clock += 60000;
r = await call({ body: { action: 'score', run: tk, player: player2, time: 5000, name: 'Luca' } });
check(`un tempo impossibile (sotto ${minTimeMs(1) / 1000} s) viene rifiutato`, r.status === 403 && r.body.error === 'impossible-time');
tk = await ticket(1);
clock += 65000;
r = await call({ body: { action: 'score', run: tk, player: player2, time: 61000, name: 'Luca' } });
check('un tempo migliore passa in testa', r.status === 200 && r.body.rank === 1 && r.body.total === 2);
tk = await ticket(1);
clock += 90000;
r = await call({ body: { action: 'score', run: tk, player: player2, time: 80000, name: 'Luca' } });
check('un tempo peggiore non cancella il record della settimana', r.status === 200 && r.body.improved === false && r.body.rank === 1);
r = await call({ body: { action: 'score', run: 'x', player, time: 60000 } });
check('un biglietto falso viene rifiutato', r.status === 403);

section('Classifica');
r = await call({ method: 'GET', query: `?level=1&player=${encodeURIComponent(player)}` });
check('la classifica elenca i nomi in ordine di tempo', r.status === 200 && r.body.entries.map((e) => e.name).join() === 'Luca,Gabriele', JSON.stringify(r.body.entries));
check('e segna la mia riga', r.body.entries[1].me === true && r.body.me.rank === 2);
check('mostra la settimana', /^settimana dal \d+ \w+$/.test(r.body.weekLabel), r.body.weekLabel);

section('Nomi e settimane');
check('i nomi vengono ripuliti', cleanName('  <b>Mario  Rossi!!</b> ') === 'bMario Rossi', cleanName('  <b>Mario  Rossi!!</b> '));
check('gli insulti diventano "Explorer"', cleanName('StronzoX') === 'Explorer');
check('i nomi normali restano (Claudio, Porcaro)', cleanName('Claudio') === 'Claudio' && cleanName('Porcaro') === 'Porcaro');
check('la settimana cambia il lunedì (ora di Roma)', romeWeek(Date.UTC(2026, 8, 20, 21, 0)).id !== romeWeek(Date.UTC(2026, 8, 20, 22, 30)).id,
  `${romeWeek(Date.UTC(2026, 8, 20, 21, 0)).id} / ${romeWeek(Date.UTC(2026, 8, 20, 22, 30)).id}`);

section('Limite di invii');
{
  const tickets = [];
  for (let i = 0; i < 25; i++) tickets.push(await ticket(1));
  clock = Math.ceil((clock + 61000) / 60000) * 60000 + 1000;   // the start of a new minute
  const codes = [];
  for (const t of tickets) codes.push((await call({ body: { action: 'score', run: t, player, time: 60000, name: 'Gabriele' }, ip: '9.9.9.9' })).status);
  check('troppi invii dallo stesso indirizzo in un minuto vengono frenati', codes.slice(0, 20).every((c) => c === 200) && codes.slice(20).every((c) => c === 429), codes.join(','));
}

section('Albo d\'oro (campioni della settimana, solo gloria)');
{
  const weekOfScores = romeWeek(clock).id;
  const lb1 = (await call({ method: 'GET', query: `?level=1&player=${encodeURIComponent(player)}` })).body;
  const leader = lb1.entries[0].name;
  // the "Limite di invii" section above left Gabriele (player) in first place
  const [champ, runnerUp] = lb1.entries[0].me ? [player, player2] : [player2, player];
  let h = await call({ method: 'GET', query: `?hall=1&player=${encodeURIComponent(champ)}` });
  check('durante la settimana nessuno è ancora campione', h.status === 200 && h.body.weeks.length === 0 && h.body.mine.length === 0, JSON.stringify(h.body));
  clock += 8 * 24 * 3600 * 1000;                                   // the next week
  h = await call({ method: 'GET', query: `?hall=1&player=${encodeURIComponent(champ)}` });
  const w = h.body.weeks[0];
  check('a settimana chiusa il primo posto diventa campione', w?.week === weekOfScores && w.champions.length === 1 && w.champions[0].level === 1 && w.champions[0].name === leader, JSON.stringify(h.body));
  check('il campione vede che è lui', w.champions[0].me === true && h.body.mine.length === 1 && h.body.mine[0].week === weekOfScores && h.body.mine[0].level === 1);
  const other = await call({ method: 'GET', query: `?hall=1&player=${encodeURIComponent(runnerUp)}` });
  check('gli altri no', other.body.weeks[0].champions[0].me === false && other.body.mine.length === 0);
  check('gli id dei giocatori non escono dal server', !JSON.stringify(h.body).includes(checkPlayer(key, champ)));
  // the week is written once: a later change to its board rewrites nothing
  redis.zs.get(boardKey(weekOfScores, 1)).set('zzzzzzzzzzzzzz', 1000);
  h = await call({ method: 'GET', query: `?hall=1&player=${encodeURIComponent(champ)}` });
  check('una settimana chiusa non si riscrive più', h.body.weeks[0]?.champions[0]?.name === leader && h.body.weeks[0].champions.length === 1);
  redis.zs.delete(boardKey(weekOfScores, 1));
  h = await call({ method: 'GET', query: `?hall=1&player=${encodeURIComponent(champ)}` });
  check('l\'albo resta anche quando la classifica della settimana scade', h.body.weeks[0]?.champions[0]?.name === leader);
  check('le settimane senza tempi non compaiono', h.body.weeks.length === 1 && redis.hs.get(HALL).size >= 5);
  redis.hs.get(HALL).set('2026-W01', '{rotto');
  h = await call({ method: 'GET', query: '?hall=1' });
  check('un record rovinato viene saltato senza errori', h.status === 200 && h.body.weeks.length === 1 && h.body.mine.length === 0);
}

console.log(failed ? `\n❌ ${failed} CONTROLLI FALLITI` : '\n✅ CLASSIFICA OK');
process.exit(failed ? 1 : 0);

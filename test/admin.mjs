// RetroAvia's leaderboard page (api/admin.js) against an in-memory Upstash
// stand-in: password, attempts limit, the week's top 10 with player codes,
// the champions, and no draw anywhere.
//   node test/admin.mjs
import handler, { codeOf } from '../api/admin.js';
import { boardKey, NAMES, romeWeek, pastWeek } from '../api/leaderboard.js';
import { playerCode } from '../src/online/leaderboard.js';
import { topPlayers, championsOf } from '../src/admin/AdminPanel.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
};
const section = (t) => console.log(`\n── ${t}`);

function fakeRedis() {
  const kv = new Map(), zs = new Map(), hs = new Map();
  const z = (k) => zs.get(k) || zs.set(k, new Map()).get(k);
  const sorted = (k) => [...z(k).entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
  const exec = ([cmd, ...a]) => {
    switch (cmd) {
      case 'GET': return kv.get(a[0]) ?? null;
      case 'INCR': { const v = Number(kv.get(a[0]) || 0) + 1; kv.set(a[0], String(v)); return v; }
      case 'EXPIRE': return 1;
      case 'ZRANGE': return sorted(a[0]).slice(Number(a[1]), Number(a[2]) + 1).flatMap(([m, s]) => [m, String(s)]);
      case 'HMGET': { const h = hs.get(a[0]) || new Map(); return a.slice(1).map((f) => h.get(f) ?? null); }
      default: return { error: `unknown ${cmd}` };
    }
  };
  return {
    kv, zs, hs,
    fetch: async (url, opts) => {
      const cmds = JSON.parse(opts.body);
      return { ok: true, json: async () => cmds.map((c) => { const r = exec(c); return r && r.error ? r : { result: r }; }) };
    }
  };
}

const PASS = 'una-password-lunga';
const env = { KV_REST_API_URL: 'https://fake.upstash.io', KV_REST_API_TOKEN: 't', ADMIN_PASSWORD: PASS };
let clock = Date.UTC(2026, 8, 24, 10, 0, 0);
const redis = fakeRedis();
async function call(body, { pass = PASS, ip = '9.9.9.9', envOverride = env, method = 'POST' } = {}) {
  const req = { method, url: '/api/admin', headers: { 'x-forwarded-for': ip, authorization: pass ? `Bearer ${pass}` : '' }, body };
  let status = 0, payload = null;
  const res = { setHeader() {}, set statusCode(v) { status = v; }, get statusCode() { return status; }, end(s) { payload = JSON.parse(s); } };
  await handler(req, res, { env: envOverride, fetch: redis.fetch, now: () => clock });
  return { status, body: payload };
}

// this week: level 1 has 3 players, level 2 has 2 (one is also in level 1)
const week = romeWeek(clock);
const ids = ['abcdefghjkmnpq', 'zyxwvtsrqpnmkj', '0123456789abcd', 'qqqqrrrrsssstt'];
const put = (lvl, id, ms) => { const m = redis.zs.get(boardKey(week.id, lvl)) || redis.zs.set(boardKey(week.id, lvl), new Map()).get(boardKey(week.id, lvl)); m.set(id, ms); };
put(1, ids[0], 31000); put(1, ids[1], 29000); put(1, ids[2], 35000);
put(2, ids[0], 60000); put(2, ids[3], 58000);
redis.hs.set(NAMES, new Map([[ids[0], 'Gabri'], [ids[1], 'Lampo'], [ids[2], 'Nebbia'], [ids[3], 'Cometa']]));

section('Accesso');
check('senza password configurata è spento', (await call({ action: 'top' }, { envOverride: { ...env, ADMIN_PASSWORD: '' } })).status === 503);
check('una password troppo corta non basta ad accenderlo', (await call({ action: 'top' }, { envOverride: { ...env, ADMIN_PASSWORD: 'corta' } })).status === 503);
check('password sbagliata → 401', (await call({ action: 'top' }, { pass: 'sbagliata' })).status === 401);
check('senza password → 401', (await call({ action: 'top' }, { pass: '' })).status === 401);
check('solo POST', (await call(null, { method: 'GET' })).status === 405);
for (let i = 0; i < 10; i++) await call({ action: 'top' }, { pass: 'tentativo', ip: '6.6.6.6' });
check('dopo 10 tentativi sbagliati quell\'indirizzo aspetta (anche con la password giusta)', (await call({ action: 'top' }, { ip: '6.6.6.6' })).status === 429);
check('gli altri indirizzi no', (await call({ action: 'top' }, { ip: '7.7.7.7' })).status === 200);

section('Top 10 della settimana');
const top = (await call({ action: 'top', week: 'current' })).body;
const l1 = top.levels.find((l) => l.level === 1);
check('una lista per ogni dimensione', top.levels.length === 8);
check('in ordine di tempo, con nome', l1.entries.map((e) => e.name).join() === 'Lampo,Gabri,Nebbia' && l1.entries[0].rank === 1);
check('con il codice giocatore, uguale a quello che il giocatore vede nel gioco', l1.entries[1].code === playerCode(`${ids[0]}.AAAAAAAAAAAAAAAA`) && l1.entries[1].code === 'ABCD-EFGH');
check('gli id interi non escono dal server', !JSON.stringify(top).includes(ids[0]));
check('la settimana scorsa è vuota', (await call({ action: 'top', week: 'previous' })).body.levels.every((l) => !l.entries.length));
check('codeOf formatta 8 caratteri', codeOf('zyxwvtsrqpnmkj') === 'ZYXW-VTSR');

section('Campioni, nessuna estrazione');
const champs = championsOf(top.levels);
check('un campione per ogni dimensione con dei tempi (il primo posto)', champs.length === 2 && champs[0].name === 'Lampo' && champs[1].name === 'Cometa', JSON.stringify(champs));
check('il campione ha il suo codice giocatore', champs[0].code === codeOf(ids[1]));
const list = topPlayers(top.levels);
check('l\'elenco top 10 (CSV) ha ogni giocatore una volta sola, con le sue dimensioni', list.length === 4 && list.find((p) => p.name === 'Gabri').levels.join() === '1,2', JSON.stringify(list));
check('l\'estrazione non esiste più', (await call({ action: 'draw', week: 'current', scope: 'all' })).status === 400);
check('nemmeno lo storico delle estrazioni', (await call({ action: 'draws' })).status === 400);
{
  // last week, seen from a Monday just after a daylight-saving change
  const monday = Date.UTC(2026, 2, 29, 22, 30);   // Monday 30 March 00:30 in Rome
  const prev = pastWeek(monday, 1);
  check('la settimana scorsa è sempre quella giusta, anche col cambio d\'ora', prev.id === '2026-W13' && romeWeek(monday).id === '2026-W14', `${romeWeek(monday).id} → ${prev.id}`);
}

console.log(failed ? `\n❌ ${failed} CONTROLLI FALLITI` : '\n✅ PAGINA CLASSIFICA OK');
process.exit(failed ? 1 : 0);

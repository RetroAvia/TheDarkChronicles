// The leaderboard page for RetroAvia only: open the game's address with
// "#admin" at the end (https://…/#admin) and type the ADMIN_PASSWORD set on
// Vercel. From here:
//   - the champions of the week (first place of each dimension; final once
//     the week has closed on Monday) and the top 10 of every dimension, this
//     week or last week, with the player code next to each name (a champion
//     who writes to RetroAvia shows the same code from the game);
//   - the Instagram stories, as PNG: every champion together, one champion,
//     the top 10 of a dimension;
//   - "Elenco top 10 (CSV)": everyone in the top 10s, once each, with their
//     code. Only needed for a prize competition run by the book (in Italy a
//     prize from a business is a "concorso a premi": docs/LANCIO.md).
// There is no draw and no prize here on purpose: the leaderboard is for
// glory only. Loaded only with #admin (a separate chunk: players never
// download it).
import { leaderboardStory, championStory, championsStory } from '../render/weeklyCards.js';
import { bitmapToCanvas } from '../gfx/SpriteSheet.js';
import { LEVELS } from '../world/levels.js';
import { SITE_HOST } from '../site.js';
import { INSTAGRAM_HANDLE } from '../rewards/rewards.js';

const KEY = 'tdc-admin-pass';
const h = (tag, attrs = {}, kids = []) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) n.setAttribute(k, v);
  }
  for (const c of [].concat(kids)) if (c !== null && c !== undefined) n.append(c);
  return n;
};
const clock = (ms) => {
  const t = Math.max(0, ms) / 1000;
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t % 1) * 10)}`;
};
const dayLabel = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const handle = `@${INSTAGRAM_HANDLE}`;

async function api(body) {
  const pass = sessionStorage.getItem(KEY) || '';
  const res = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pass}` },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
  return data;
}

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const download = (bitmap, name) => bitmapToCanvas(bitmap).toBlob((blob) => saveBlob(blob, name), 'image/png');

/** Everyone in the top 10s, once each (by player code), in order of first
 * appearance, with the dimensions they are in. */
export function topPlayers(levels) {
  const seen = new Map();
  for (const l of levels) {
    for (const e of l.entries) {
      const c = seen.get(e.code) || seen.set(e.code, { name: e.name, code: e.code, levels: [] }).get(e.code);
      c.levels.push(l.level);
    }
  }
  return [...seen.values()];
}

/** The first place of every dimension that has times. */
export function championsOf(levels) {
  return levels.filter((l) => l.entries.length).map((l) => ({ level: l.level, ...l.entries[0] }));
}

const ERRORS = {
  'wrong-password': 'Password sbagliata.',
  'too-many-attempts': 'Troppi tentativi sbagliati: riprova tra 15 minuti.',
  'admin-disabled': 'Pagina spenta: su Vercel mancano ADMIN_PASSWORD (almeno 12 caratteri) o il database Upstash.',
  'store-unreachable': 'Database non raggiungibile in questo momento.'
};
const say = (err) => ERRORS[err.message] || `Errore: ${err.message}`;

export function startAdmin() {
  document.title = 'Classifica — The Dark Chronicles';
  document.querySelector('meta[name="robots"]')?.remove();
  document.head.append(h('meta', { name: 'robots', content: 'noindex' }));
  document.getElementById('boot-splash')?.remove();
  document.getElementById('app')?.remove();
  const style = h('style', {}, `
    body{margin:0;background:#0a0b1a;color:#f4f1ff;font:16px/1.5 system-ui,sans-serif}
    main{max-width:980px;margin:0 auto;padding:20px 16px 60px}
    h1,h2{font-family:'RetroAvia Pixel',monospace;font-weight:400;margin:.4em 0}
    h1{font-size:30px;color:#8cf4ff} h2{font-size:20px;color:#ffd23f}
    button,input,select{font:inherit;min-height:44px;padding:8px 14px;border:3px solid #414a8e;background:#161a38;color:#f4f1ff}
    button{cursor:pointer} button.primary{background:#00c2ef;color:#07050f;border-color:#07050f}
    button:disabled{opacity:.5;cursor:default}
    button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #fff;outline-offset:2px}
    .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px}
    .card{background:#0e1024;border:3px solid #2b3163;padding:12px}
    .champions{background:#1c1640;border:3px solid #ffd23f;padding:12px 16px;margin:12px 0}
    table{width:100%;border-collapse:collapse} td,th{padding:4px 6px;text-align:left;border-bottom:1px solid #2b3163}
    th{color:#a9acd0;font-weight:400;font-size:13px} td.t{font-family:monospace} code{color:#ffd23f;font-size:15px}
    .muted{color:#a9acd0} .err{color:#ff8a8a}
  `);
  document.head.append(style);

  const status = h('p', { class: 'muted', role: 'status' });
  const main = h('main');
  document.body.append(main);

  let week = 'previous';
  let data = null;

  function loginView() {
    main.textContent = '';
    const pass = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Password', placeholder: 'ADMIN_PASSWORD' });
    const go = h('button', { class: 'primary', type: 'submit' }, 'Entra');
    const form = h('form', { class: 'row' }, [pass, go]);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      sessionStorage.setItem(KEY, pass.value);
      try { await load(); } catch (err) { sessionStorage.removeItem(KEY); status.textContent = say(err); status.className = 'err'; }
    });
    main.append(h('h1', {}, 'Classifica · The Dark Chronicles'), h('p', { class: 'muted' }, 'Pagina riservata a RetroAvia. La password resta solo in questa scheda.'), form, status);
    pass.focus();
  }

  async function load() {
    status.textContent = 'Caricamento…';
    data = await api({ action: 'top', week });
    render();
  }

  function render() {
    main.textContent = '';
    const final = week === 'previous';
    const weekText = `settimana dal ${dayLabel(data.weekStart)}`;
    const weekSel = h('select', { 'aria-label': 'Settimana', onchange: (e) => { week = e.target.value; load().catch((err) => { status.textContent = say(err); }); } }, [
      h('option', { value: 'previous' }, 'Settimana scorsa (chiusa)'),
      h('option', { value: 'current' }, 'Questa settimana (in corso)')
    ]);
    weekSel.value = week;

    // ---- the champions
    const champs = championsOf(data.levels);
    const champRows = champs.map((c) => {
      const lvl = LEVELS.find((l) => l.id === c.level);
      return h('tr', {}, [
        h('td', {}, `${c.level} · ${lvl?.name || ''}`), h('td', {}, c.name), h('td', { class: 't' }, clock(c.time)), h('td', {}, h('code', {}, c.code)),
        h('td', {}, h('button', {
          type: 'button',
          onclick: () => download(championStory({
            key: lvl.key, title: 'CAMPIONE DELLA SETTIMANA', level: lvl.name.toUpperCase(), name: c.name, time: c.time,
            detail: `Il miglior tempo della ${weekText}.`, cta: 'BATTI IL SUO TEMPO', url: SITE_HOST, handle
          }), `campione-${data.week}-${lvl.key}.png`)
        }, 'Storia (PNG)'))
      ]);
    });
    const allBtn = h('button', {
      class: 'primary', type: 'button', disabled: champs.length ? null : 'disabled',
      onclick: () => download(championsStory({
        title: final ? 'CAMPIONI DELLA SETTIMANA' : 'IN TESTA ADESSO', week: weekText,
        rows: champs.map((c) => { const lvl = LEVELS.find((l) => l.id === c.level); return { key: lvl.key, level: lvl.name.toUpperCase(), name: c.name, time: c.time }; }),
        cta: 'ENTRA IN CLASSIFICA', url: SITE_HOST, handle
      }), `campioni-${data.week}.png`)
    }, 'Storia di tutti i campioni (PNG)');

    main.append(
      h('h1', {}, 'Classifica · The Dark Chronicles'),
      h('div', { class: 'row' }, [weekSel, h('span', { class: 'muted' }, `${data.week} · ${weekText}`),
        h('button', { type: 'button', onclick: () => { sessionStorage.removeItem(KEY); loginView(); } }, 'Esci')]),
      h('p', { class: 'muted' }, 'La classifica è solo per la gloria: chi chiude la settimana al 1° posto di una dimensione diventa Campione (albo d\'oro e skin «Campione» nel gioco, nome nelle tue storie). Nessuna estrazione e nessun premio con un valore: così non è un concorso a premi. Il codice accanto al nome serve a riconoscere un campione che ti scrive; non si pubblica mai.'),
      h('div', { class: 'champions' }, [
        h('h2', {}, final ? 'Campioni della settimana' : 'In testa adesso (non ancora campioni)'),
        champs.length
          ? h('table', {}, [h('thead', {}, h('tr', {}, [h('th', {}, 'Dimensione'), h('th', {}, 'Nome'), h('th', {}, 'Tempo'), h('th', {}, 'Codice'), h('th', {}, '')])), h('tbody', {}, champRows)])
          : h('p', { class: 'muted' }, 'Nessun tempo in questa settimana.'),
        h('div', { class: 'row' }, allBtn)
      ]),
      h('h2', {}, 'Top 10 per dimensione')
    );

    // ---- the top 10s
    const grid = h('div', { class: 'grid' });
    for (const l of data.levels) {
      const lvl = LEVELS.find((x) => x.id === l.level);
      const rows = l.entries.length
        ? l.entries.map((e) => h('tr', {}, [h('td', {}, String(e.rank)), h('td', {}, e.name), h('td', { class: 't' }, clock(e.time)), h('td', {}, h('code', {}, e.code))]))
        : [h('tr', {}, h('td', { colspan: '4', class: 'muted' }, 'Nessun tempo'))];
      grid.append(h('div', { class: 'card' }, [
        h('h2', {}, `${l.level} · ${lvl?.name || ''}`),
        h('table', {}, [h('thead', {}, h('tr', {}, [h('th', {}, '#'), h('th', {}, 'Nome'), h('th', {}, 'Tempo'), h('th', {}, 'Codice')])), h('tbody', {}, rows)]),
        h('div', { class: 'row' }, h('button', {
          type: 'button', disabled: l.entries.length ? null : 'disabled',
          onclick: () => download(leaderboardStory({
            key: lvl.key, title: 'CLASSIFICA DELLA SETTIMANA', week: weekText, level: lvl.name.toUpperCase(),
            entries: l.entries, cta: 'ENTRA NELLA TOP 10', url: SITE_HOST, handle
          }), `classifica-${data.week}-${lvl.key}.png`)
        }, 'Storia della top 10 (PNG)'))
      ]));
    }

    // ---- the list, for a prize competition run by the book
    const listBtn = h('button', {
      type: 'button',
      onclick: () => {
        const rows = topPlayers(data.levels);
        const csv = ['n;nome;codice;dimensioni', ...rows.map((r, i) => `${i + 1};${r.name.replace(/[;\n]/g, ' ')};${r.code};${r.levels.join(' ')}`)].join('\r\n');
        saveBlob(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }), `top10-${data.week}.csv`);
      }
    }, 'Elenco top 10 (CSV)');

    main.append(grid,
      h('h2', {}, 'Elenco'),
      h('p', { class: 'muted' }, 'Tutti i giocatori delle top 10, una volta sola, con il codice. Serve solo se un giorno organizzi un premio con un valore come concorso a premi a norma (docs/LANCIO.md).'),
      h('div', { class: 'row' }, listBtn),
      status);
    status.textContent = '';
  }

  if (sessionStorage.getItem(KEY)) load().catch((err) => { if (err.status === 401) sessionStorage.removeItem(KEY); loginView(); status.textContent = say(err); });
  else loginView();
}

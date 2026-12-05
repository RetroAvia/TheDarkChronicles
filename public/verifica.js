// Verification page for RetroAvia: asks /api/verify whether a code was really
// issued (signed) by the game server, and keeps a local log of the codes
// already redeemed so the same code can't be applied twice.
(() => {
  const STORE_KEY = 'retroavia.verifica.registro.v1';
  const form = document.getElementById('verify-form');
  const input = document.getElementById('code');
  const btn = document.getElementById('verify-btn');
  const result = document.getElementById('result');
  const logEl = document.getElementById('log');
  const exportBtn = document.getElementById('export-btn');

  const TIER_LABEL = { midpoint: 'Fascia metà gioco (Dimensione 4)', final: 'Fascia finale (Dimensione 8)' };

  function loadLog() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch { return []; }
  }
  function saveLog(list) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(list)); } catch { /* storage unavailable */ }
  }
  const fmtDate = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  function h(tag, attrs = {}, children = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    for (const c of [].concat(children)) if (c != null) n.append(c);
    return n;
  }

  function show(kind, nodes) {
    result.className = `result show ${kind}`;
    result.replaceChildren(...nodes);
  }

  function renderLog() {
    const list = loadLog().slice().sort((a, b) => String(b.usedAt).localeCompare(String(a.usedAt)));
    if (!list.length) {
      logEl.replaceChildren(h('p', { class: 'empty' }, 'Nessun codice segnato come usato.'));
      return;
    }
    const rows = list.map((e) => h('tr', {}, [
      h('td', { class: 'code' }, e.code),
      h('td', {}, e.discount || ''),
      h('td', {}, fmtDate(e.usedAt)),
      h('td', {}, e.note || '')
    ]));
    logEl.replaceChildren(h('table', {}, [
      h('thead', {}, h('tr', {}, [h('th', {}, 'Codice'), h('th', {}, 'Sconto'), h('th', {}, 'Usato il'), h('th', {}, 'Nota')])),
      h('tbody', {}, rows)
    ]));
  }

  function markUsed(data, note) {
    const list = loadLog();
    if (list.some((e) => e.code === data.code)) return;
    list.push({ code: data.code, tier: data.tier, discount: data.discount, issuedOn: data.issuedOn, usedAt: new Date().toISOString(), note: note.trim() });
    saveLog(list);
    renderLog();
  }

  function showValid(data) {
    const used = loadLog().find((e) => e.code === data.code);
    const lines = [
      h('h2', {}, used ? '⚠️ Codice autentico, ma GIÀ USATO' : '✅ Codice autentico'),
      h('p', { class: 'code' }, data.code),
      h('p', {}, `${TIER_LABEL[data.tier] || data.tier} · sconto ${data.discount} su ordini sopra ${data.minimum}`),
      h('p', {}, `Emesso il ${fmtDate(data.issuedOn)}`)
    ];
    if (used) {
      lines.push(h('p', {}, `Segnato come usato il ${fmtDate(used.usedAt)}${used.note ? ` — ${used.note}` : ''}.`));
      show('warn', lines);
      return;
    }
    const noteInput = h('input', { type: 'text', placeholder: 'Nota (es. email o nome del cliente)', 'aria-label': 'Nota' });
    const useBtn = h('button', {
      type: 'button',
      onclick: () => {
        markUsed(data, noteInput.value);
        showValid(data);
      }
    }, 'Segna come usato');
    lines.push(h('div', { class: 'row' }, [noteInput, useBtn]));
    show('ok', lines);
  }

  async function verify(code) {
    btn.disabled = true;
    show('', [h('p', {}, 'Verifica in corso…')]);
    try {
      const res = await fetch(`/api/verify?code=${encodeURIComponent(code)}`, { headers: { Accept: 'application/json' } });
      if (res.status === 503) {
        show('bad', [h('h2', {}, 'Server non configurato'), h('p', {}, 'Manca la variabile CODE_SECRET su Vercel: vedi il README, sezione "Codici sconto".')]);
        return;
      }
      const data = await res.json();
      if (data.valid) { showValid(data); return; }
      if (data.legacy) {
        show('warn', [
          h('h2', {}, '⚠️ Codice della prima versione del gioco'),
          h('p', {}, 'I codici creati prima di settembre 2026 non contengono una firma e non si possono verificare automaticamente: controllalo nel tuo archivio email.')
        ]);
        return;
      }
      const why = data.reason === 'format'
        ? 'Il formato non corrisponde a un codice del gioco.'
        : 'La firma non corrisponde: il codice è stato inventato o modificato.';
      show('bad', [h('h2', {}, '❌ Codice NON valido'), h('p', {}, why)]);
    } catch {
      show('bad', [h('h2', {}, 'Connessione non riuscita'), h('p', {}, 'Controlla la connessione e riprova.')]);
    } finally {
      btn.disabled = false;
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = input.value.trim();
    if (code) verify(code);
  });

  exportBtn.addEventListener('click', () => {
    const list = loadLog();
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = ['codice,fascia,sconto,emesso_il,usato_il,nota']
      .concat(list.map((e) => [e.code, e.tier, e.discount, e.issuedOn, e.usedAt, e.note].map(esc).join(',')))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = h('a', { href: url, download: `codici-usati-${new Date().toISOString().slice(0, 10)}.csv` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  renderLog();
  input.focus();
})();

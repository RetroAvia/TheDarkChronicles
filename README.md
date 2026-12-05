# RetroAvia — The Dark Chronicles

Platform game a **8 dimensioni** con storia, nemici, **quattro boss**, quiz tra
un livello e l'altro e **codici sconto reali** per i clienti RetroAvia. Ogni
dimensione vale **tre stelle**, nasconde **tre gettoni RetroAvia** (per le skin
del guardaroba) e ha la sua **classifica settimanale**.
È tutto **in italiano e in inglese** (lingua scelta dal browser, modificabile
nelle Opzioni), si gioca con tastiera, controller o touch e ha un pannello di
accessibilità completo.
Web app statica (Vite, nessuna dipendenza a runtime) più piccole funzioni
serverless su Vercel per i codici e la classifica.

Indirizzo: **https://the-dark-chronicles.vercel.app** ·
versione **4.2.0** — cosa è cambiato: [`CHANGELOG.md`](CHANGELOG.md).

| Guida | A cosa serve |
|---|---|
| [`docs/GITHUB.md`](docs/GITHUB.md) | Mettere il progetto su GitHub (repository privato), test automatici, collegarlo a Vercel |
| [`docs/PROVE-DISPOSITIVI.md`](docs/PROVE-DISPOSITIVI.md) | Lista di prove su telefoni, tablet e computer veri prima del lancio |
| [`docs/LANCIO.md`](docs/LANCIO.md) | Calendario, testi e immagini dei post e delle storie Instagram, classifica settimanale e campioni, regole sui premi |
| [`docs/LIVELLI.md`](docs/LIVELLI.md) | Modificare i livelli in **Tiled** (anche i cartelli in inglese) |
| [`docs/DIREZIONE-ARTISTICA.md`](docs/DIREZIONE-ARTISTICA.md) | Regole di grafica, interfaccia e musica |

---

## ⚠️ Prima di pubblicare: la chiave dei codici

I codici sconto vengono **firmati dal server** con una chiave segreta. Senza
chiave, in produzione il server si rifiuta di emetterli (i premi restano "in
attesa" nel menu dei giocatori, non si perdono).

1. Genera una chiave lunga e casuale, per esempio da terminale:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Su [vercel.com](https://vercel.com) → il progetto → **Settings →
   Environment Variables** → aggiungi `CODE_SECRET` con quel valore, per
   l'ambiente **Production**.
3. Rifai il deploy.

**Non cambiarla più**: tutti i codici emessi con una chiave diventano non
verificabili se la cambi. Tienila da parte (per esempio in un password
manager). Non va mai scritta nel codice né caricata su GitHub.

---

## Campioni della settimana e pagina della classifica

La classifica si gioca **solo per la gloria**. Quando la settimana si chiude
(lunedì, ora italiana), chi è al 1° posto di una dimensione diventa
**Campione**:

- entra nell'**albo d'oro** della dimensione, nel gioco (menu → Classifica);
- sblocca la skin **«Campione»**, solo estetica, nella pagina Eroe;
- il suo nome da eroe finisce nelle tue storie Instagram.

Non ci sono estrazioni né premi con un valore economico: così la classifica
non è un concorso a premi (in Italia un premio con un valore, dato da
un'azienda a sorte **o per abilità**, lo è; dettagli in
[`docs/LANCIO.md`](docs/LANCIO.md)). Nessuno deve «chiudere» la settimana: lo
fa il server alla prima visita dopo la mezzanotte di domenica, e l'albo d'oro
resta per sempre (un piccolo record per settimana su Upstash).

Per le storie c'è una pagina riservata a te:
**https://the-dark-chronicles.vercel.app/#admin**.

1. Scegli una password lunga (**almeno 12 caratteri**), diversa dalla
   `CODE_SECRET`.
2. Su Vercel → il progetto → **Settings → Environment Variables** → aggiungi
   `ADMIN_PASSWORD` con quel valore (ambiente **Production**) e rifai il
   deploy. Come la `CODE_SECRET`, **non va mai scritta nel codice né caricata
   su GitHub**.
3. Apri `…/#admin` e scrivi la password: vedi i **campioni della settimana
   scorsa** e la top 10 di ogni dimensione (settimana scorsa o in corso), con
   il **codice giocatore** accanto a ogni nome.
4. Scarichi le **storie Instagram** già pronte (PNG 1080×1920): tutti i
   campioni insieme, un campione alla volta (l'eroe con la skin «Campione»),
   la top 10 di una dimensione.

Se un campione ti scrive, ti mostra il suo codice giocatore (menu →
Classifica, in fondo): deve essere uguale a quello della pagina. Il codice non
si pubblica mai. Dopo 10 password sbagliate in 15 minuti dallo stesso
indirizzo la pagina si blocca per un quarto d'ora. Senza `ADMIN_PASSWORD` (o
senza Upstash) la pagina resta spenta.

---

## Classifica settimanale (Upstash, gratis)

La classifica usa un piccolo database Redis di [Upstash](https://upstash.com),
collegato a Vercel in due minuti. Il piano gratuito (500.000 operazioni al
mese, 256 MB) basta per migliaia di partite. Finché non lo colleghi il gioco
funziona normalmente e il pulsante «Classifica» semplicemente non compare.

1. Su [vercel.com](https://vercel.com) → il progetto → **Storage** →
   **Create Database** (o **Marketplace**) → **Upstash → Redis** → piano
   **Free** → regione Europa (per esempio Francoforte) → **Create**.
2. Collegalo al progetto quando te lo chiede (**Connect Project**): Vercel
   aggiunge da solo `KV_REST_API_URL` e `KV_REST_API_TOKEN`.
3. Rifai il deploy.

La classifica usa anche la `CODE_SECRET` dei codici (per firmare giocatori e
partite): nient'altro da configurare. Cosa si salva: solo il **nome da eroe**
scelto dal giocatore e i suoi tempi della settimana, e solo se ha accettato di
partecipare (glielo chiede la prima volta che finisce un livello; può cambiare
idea dalla schermata Classifica). Ogni lunedì (ora italiana) si riparte da
zero; le settimane vecchie si cancellano da sole dopo 40 giorni.

Contro i furbetti, ogni tempo viene controllato dal server: deve arrivare con
un "biglietto" firmato dato all'inizio del livello, deve essere passato davvero
almeno quel tempo, deve essere umanamente possibile per quel livello e ogni
biglietto vale una volta sola. Non è un sistema a prova di hacker esperto (i
premi della classifica sono solo di gloria), ma ferma i trucchi facili.

---

## «Segnala un problema»: i pareri dei giocatori

Nel menu → **Info** c'è **Segnala un problema o lascia un parere**: un modulo
breve (problema, parere o idea, un voto da 1 a 5, una frase) che diventa
un'**email** a `retroaviaofficial@gmail.com`. Non si invia nulla da solo: il
giocatore vede il testo e sceglie se mandarlo, copiarlo o aprirlo in Gmail
web. In fondo all'email ci sono i dati del dispositivo (browser, sistema,
schermo, comandi usati, grafica, lingua, versione) e qualche numero anonimo
dell'ultima partita: esattamente quello che serve per riprodurre un problema
su un telefono vero.

---

## Come funzionano i codici sconto

- Le ricompense si sbloccano completando la **Dimensione 4** (`RETRO3`, sconto
  3% su ordini sopra 150€) e la **Dimensione 8** (`RETRO5`, sconto 5% su
  ordini sopra 180€). Le fasce sono in `src/rewards/tiers.js`, unica fonte sia
  per il gioco sia per il server.
- Appena il giocatore tocca il portale del livello premio, il gioco salva il
  premio come "in attesa" e chiede il codice al server (`/api/claim`). Se il
  server non risponde (offline, chiave mancante) il premio resta salvato e il
  menu lo richiede da solo alla prossima apertura, o con **Genera ora**.
- Un codice ha questa forma: `RETRO5-0ZK7Q2XM-H8TPWA`. Le ultime 6 lettere
  sono una **firma HMAC**: senza la chiave nessuno può creare un codice
  valido, nemmeno leggendo il codice del gioco.
- **Un giocatore, un codice per fascia.** Il codice ricevuto è salvato nel
  browser (`rewardCodes`, `src/core/SaveManager.js`): rigiocare mostra lo
  stesso codice, e "Azzera progressi" non lo cancella.
- I codici **non sono collegati a un checkout**: il giocatore te lo manda per
  email (mailto, Gmail web o copia dell'indirizzo) o su Instagram, e tu lo
  applichi a mano.
- Il server **non conserva nessun dato** dei giocatori: né nomi né email.

### Verificare un codice: `/verifica`

Apri `https://<il-tuo-dominio>/verifica`, incolla il codice ricevuto:

- ✅ **autentico** — con fascia, sconto e data di emissione;
- ❌ **non valido** — inventato o modificato;
- ⚠️ **vecchio formato** — codici creati dalla versione precedente del gioco
  (prima di settembre 2026), che non si possono verificare automaticamente.

Con **Segna come usato** (più una nota, es. l'email del cliente) la pagina
ricorda i codici già applicati e ti avvisa se qualcuno riprova lo stesso. Il
registro resta **solo nel browser** in cui lo usi: esportalo ogni tanto con
**Esporta CSV**.

---

## Struttura del progetto

```
the-dark-chronicles/
├── index.html                 punto di ingresso + meta social + splash
├── levels/                    I LIVELLI, mappe di Tiled (.tmj) + progetto Tiled
├── lancio/                    immagini dei post e delle storie (npm run lancio)
├── .github/workflows/         test automatici su GitHub Actions
├── e2e/                       test end-to-end nel browser vero (Playwright)
├── api/                       funzioni serverless (Vercel)
│   ├── claim.js                 POST: emette un codice firmato
│   ├── verify.js                GET: verifica un codice
│   ├── leaderboard.js           classifica settimanale (Upstash Redis)
│   ├── admin.js                 top 10 e campioni per la pagina #admin (ADMIN_PASSWORD)
│   ├── _codes.js                formato, firma HMAC, verifica dei codici
│   ├── _upstash.js              client REST minimo per Upstash
│   └── _http.js                 utilità richiesta/risposta
├── public/                    asset statici copiati così come sono
│   ├── fonts/                   font "RetroAvia Pixel" (generato, vedi tools/)
│   ├── verifica.html/.js        pagina di verifica dei codici
│   ├── og-image.png             anteprima 1200×630 per i social (generata)
│   ├── icon-*.png, manifest     installabilità (icone generate)
│   └── robots.txt
├── docs/                      guide (GitHub, prove, lancio, livelli, grafica)
├── tools/                     compilatore dei livelli, anteprime, font, kit social
├── test/                      verifiche headless (vedi sotto)
└── src/
    ├── main.js                bootstrap (e pagina #admin)
    ├── version.js             numero di versione mostrato nel menu
    ├── site.js                indirizzo del sito (per immagini e condivisione)
    ├── i18n/                  lingue: it.js, en.js (tutti i testi dell'interfaccia)
    ├── admin/                 pagina della classifica per RetroAvia (solo con #admin)
    ├── style/                 tema, layout e animazioni dell'interfaccia
    ├── art/                   TUTTA la grafica, disegnata in codice:
    │   ├── palette.js           colori di eroe, boss e delle 8 dimensioni
    │   ├── hero.js              l'eroe (parti in pixel + animazioni + skin)
    │   ├── enemies.js, boss.js  7 nemici e i 4 boss
    │   ├── terrain.js           blocchi e masse di roccia per dimensione
    │   ├── props.js             cristalli, gettoni, checkpoint, portali, luci
    │   ├── backdrop.js          sfondi parallax per dimensione
    │   ├── font.js              il font pixel (glifi)
    │   └── icons.js             le icone pixel
    ├── gfx/                   bitmap, sprite sheet, testo pixel su canvas
    ├── render/                scena, sfondi, mappa, immagine da condividere,
    │                          storie della classifica (posterKit, weeklyCards)
    ├── audio/                 motore chiptune e colonna sonora
    ├── core/
    │   ├── Game.js              macchina a stati, collisioni, regia, premi
    │   ├── GameLoop.js          loop a passo fisso (120 Hz) + interpolazione
    │   ├── Renderer.js          buffer pixel, camera a pixel interi, upscale
    │   ├── Camera.js            inseguimento orizzontale + verticale
    │   ├── InputManager.js      tastiera, touch e gamepad unificati
    │   ├── quality.js           qualità grafica, scosse, movimento ridotto
    │   ├── ParticleSystem.js    particelle + punteggi fluttuanti
    │   ├── AudioEngine.js       effetti procedurali + regia della musica
    │   └── SaveManager.js       progressi, stelle, gettoni, skin, codici
    ├── entities/              eroe, nemici, i 4 boss, blocchi, pericoli
    ├── world/                 lettura delle mappe Tiled, livelli, classi, skin
    ├── online/                client della classifica settimanale
    ├── narrative/             storia e 98 domande di quiz (+ versioni .en.js)
    ├── rewards/               fasce e richiesta dei codici
    ├── utils/                 matematica, dispositivo, analytics
    ├── testing/               agganci per i test end-to-end (solo build e2e)
    └── ui/                    titolo, menu a pagine (ui/menu/), mappa, HUD,
                               risultati, condivisione, modali, controlli, icone
```

---

## Sviluppo locale

Richiede [Node.js](https://nodejs.org) 18 o superiore.

```bash
npm install
npm run dev        # http://localhost:5173, con hot reload e /api attive
npm run build      # build statica in dist/
npm run preview    # prova la build di produzione (senza /api)
npm test           # verifiche headless (vedi sotto)
npm run livelli    # ricompila i livelli dopo averli modificati in Tiled
npm run mappe      # anteprime PNG di tutti i livelli in art-review/
npm run lancio     # rigenera le immagini di post e storie in lancio/it e lancio/en
npm run e2e:setup  # una volta sola: scarica Playwright e i browser (~500 MB)
npm run e2e        # test end-to-end nei 5 browser (vedi sotto)
npm run e2e:veloce # solo Chrome e il telefono Android: la prova rapida
```

In `npm run dev` le funzioni `/api` girano dentro Vite: i codici sono firmati
con una **chiave di sviluppo** e quindi non sono validi in produzione. Per
provare tutto esattamente come online, usa `vercel dev`.

### Le verifiche headless

`npm test` ricompila i livelli ed esegue undici controlli, senza browser e
senza dipendenze (circa 20 secondi):

| Comando | Cosa verifica |
|---|---|
| `test/run.mjs` | Avvia il gioco vero su un DOM/canvas simulato: menu, tutorial, tutti gli 8 livelli con input casuali, portale e arena, codici firmati, pausa, punteggio, qualità grafica, loop a passo fisso. |
| `test/regression.mjs` | Un controllo per ogni bug degli audit: respawn lontano dai nemici, nemici sulle piattaforme, boss che dormono finché non entri nell'arena, fasi del boss, portata della lama, scatto aereo, input tra schermate, "Riprova" nell'arena, punteggio, codici offline/online, quiz mescolati. |
| `test/moves.mjs` | Le mosse nuove (salto dal muro, schianto) e le meccaniche (blocchi incrinati, sporgenze, blocchi a ritmo, nastri, correnti, portali, presse, geyser, fulmini), i nemici nuovi e una battaglia automatica contro ciascuno dei 4 boss. |
| `test/levels.mjs` | Le mappe Tiled e tutto ciò che contengono; poi il **pianificatore di percorsi** gioca ogni livello con la fisica vera: uscita raggiungibile, ogni cristallo, gettone e checkpoint raggiungibili con le mosse di quel punto della campagna, nessuna trappola senza uscita, tempo da battere sensato. |
| `test/progress.mjs` | Stelle, record, gettoni, guardaroba (anche la skin «Campione»), migrazione del salvataggio dalla v4.0, schermata dei risultati, modulo «Segnala un problema». |
| `test/i18n.mjs` | Italiano e inglese: stesse chiavi e stessi segnaposto nelle due lingue, ogni testo usato dal codice esiste, storia, 98 domande e livelli tradotti e allineati, scelta automatica della lingua, plurali e ordinali. |
| `test/leaderboard.mjs` | La classifica contro un Redis simulato: firme, biglietti usati una volta, tempi impossibili rifiutati, limite di invii, settimane sul calendario italiano, nomi ripuliti, albo d'oro (campioni scritti a settimana chiusa e mai riscritti). |
| `test/admin.mjs` | La pagina #admin: password obbligatoria, blocco dopo i tentativi sbagliati, top 10 con codici giocatore, campioni della settimana, nessuna estrazione possibile, settimana scorsa giusta anche col cambio d'ora. |
| `test/art.mjs` | Le regole della direzione artistica: misure e ancoraggi degli sprite, blocchi disegnati esattamente nella loro hitbox, contrasto dei nemici, sfondi senza giunture, glifi del font, nessuna emoji a schermo. |
| `test/audio.mjs` | La colonna sonora: battute complete, tonalità di ogni dimensione, scheduler (anticipo, cambi di brano, boss, schede in background, audio spento). |
| `test/viewports.mjs` | Rirenderizza tutto su 8 viewport reali e stampa quanto mondo è visibile. |

Se modifichi un livello, `npm test` è il modo più rapido per sapere se hai
rotto qualcosa prima ancora di aprire il browser.

### I test end-to-end (Playwright)

`npm run e2e` compila una build speciale (`dist-e2e/`, con qualche aggancio di
prova che nella build vera non esiste), la apre in **Chrome, Firefox, Safari
(WebKit), un Pixel 7 e un iPhone 14 simulati** e gioca davvero: titolo e menu
con mouse, tastiera e frecce, cambio di lingua, nuovo eroe, storia, livello,
pausa, risultati, condivisione, classifica e premi (con le `/api` simulate),
tasti personalizzati, aiuti, contrasto elevato, invito a ruotare il telefono.
Su ogni schermata gira anche un **controllo di accessibilità** (`e2e/a11y.js`):
nomi dei controlli, contrasto dei testi, dimensione dei bersagli touch,
focus, lingua della pagina. In caso di errore trovi screenshot e video in
`test-results/`.

Sul PC i cinque browser girano insieme e si dividono la macchina: è normale
che ci mettano qualche minuto (Firefox e Safari sono i più lenti). Per una
prova rapida basta `npm run e2e:veloce`.

Su GitHub gli stessi test partono da soli a ogni push
(`.github/workflows/test.yml`): prima `npm test` e la build, poi i test nei
cinque browser in parallelo. Come attivarlo: [`docs/GITHUB.md`](docs/GITHUB.md).
I test automatici non sostituiscono le prove a mano sui dispositivi veri:
[`docs/PROVE-DISPOSITIVI.md`](docs/PROVE-DISPOSITIVI.md).

---

## Dove intervenire per modifiche future

| Cosa vuoi cambiare | File |
|---|---|
| Testi dell'interfaccia (menu, pulsanti, avvisi) | `src/i18n/it.js` e `src/i18n/en.js` (stesse chiavi in entrambi: lo controlla `npm test`) |
| Testi della storia | `src/narrative/story.js` e `story.en.js` |
| Domande dei quiz (le risposte vengono mescolate da sole) | `src/narrative/quiz.js` e `quiz.en.js` (stesso ordine) |
| Nomi dei livelli e cartelli, in due lingue | proprietà della mappa in Tiled (`nomeEn`, `testoEn`…) — vedi `docs/LIVELLI.md` |
| Indirizzo del sito (immagini da condividere, storie) | `src/site.js` |
| Tasti predefiniti | `DEFAULT_KEYS` in `src/core/InputManager.js` |
| Immagini di post e storie del lancio | `tools/make-social.mjs` (testi in cima al file), poi `npm run lancio` |
| **Percentuali e soglie degli sconti** | `src/rewards/tiers.js` |
| Email e Instagram per il riscatto | `src/rewards/rewards.js` |
| **Livelli** (terreno, nemici, cristalli, gettoni, checkpoint, arene) | `levels/*.tmj` in **Tiled** — guida in `docs/LIVELLI.md` |
| Tempo da battere (terza stella) di un livello | proprietà `par` della mappa in Tiled |
| Skin del guardaroba (colori, prezzi) | `src/world/skins.js` |
| Colori di ogni dimensione | `src/art/palette.js` + `src/style/theme.css` |
| Sfondi parallax | `src/art/backdrop.js` |
| Aspetto di eroe, nemici, boss, piattaforme, oggetti | `src/art/*.js` (poi `npm run art` per rivederli) |
| Musica | `src/audio/songs.js` |
| Icone dell'interfaccia | `src/art/icons.js` |
| Difficoltà di salto, movimento, portata della lama | costanti in cima a `src/entities/Player.js` |
| Boss (fasi, pattern) | `src/entities/Boss.js` (Custode, Entità), `WindBoss.js`, `WeaverBoss.js`; la vita è nella mappa |
| Inquadratura e zoom | `MIN_VIEW_W` / `MIN_VIEW_H` in `src/core/Renderer.js` |
| Numero di versione | `package.json` + `src/version.js` |

> Regole per i checkpoint (verificate da `npm test`): mai su un blocco che
> crolla, si muove o si spegne, mai vicino a un nemico a terra, a una torretta
> o sotto un nemico volante o un bombardiere.
>
> `src/style/theme.css` ha una riga `[data-dimension="N"]` per ciascuna delle
> 8 dimensioni: se aggiungi un livello, aggiungi anche la sua riga.

---

## Comandi di gioco

| Azione | Tastiera | Controller | Touch |
|---|---|---|---|
| Muoviti | `←` `→` oppure `A` `D` | stick sinistro / croce | frecce in basso a sinistra |
| Salta / doppio salto | `SPAZIO`, `W`, `↑` | A / ✕ | pulsante grande a destra |
| Salto dal muro | `SPAZIO` contro una parete | A / ✕ | salta contro una parete |
| Schianto (dal livello 4, in aria) | `↓` o `S` | giù | pulsante giù (dorato) |
| Scatto (dal livello 3, uno per salto) | `MAIUSC` o `K` | B / ◯, RB, RT | pulsante scatto |
| Lama al plasma | `E` o `L` | X / ▢ | pulsante lama (azzurro) |
| Fuoco a distanza | `F` o `J` | Y / △, LB, LT | pulsante sparo (viola) |
| Pausa / riprendi | `ESC` o `P` | START | pausa in alto a destra |
| Rispondere al quiz | `1` `2` `3` `4` | croce + A | tocco |
| Avanzare nella storia | `INVIO` / `SPAZIO` | A | tocco |
| Menu: cambiare pagina | `Q` / `E` (o `PAG↑` / `PAG↓`) | LB / RB | schede in alto |
| Menu: muoversi, scegliere, tornare | frecce, `INVIO`, `ESC` | croce, A, B | tocco |

I tasti si possono **cambiare** in Opzioni → Comandi (due tasti per azione;
frecce ed `ESC` funzionano sempre). I comandi touch compaiono da soli al primo
tocco dello schermo e spariscono se si usa la tastiera; nelle Opzioni si
scelgono dimensione, opacità e la disposizione per mancini. Su telefono in
verticale compare un invito a ruotare il dispositivo: si può rifiutare, o
disattivare del tutto nelle Opzioni.

## Lingue e accessibilità

- **Italiano e inglese**, tutto tradotto: interfaccia, storia, quiz, cartelli
  nei livelli, email dei premi, immagine da condividere. Chi ha il browser in
  italiano gioca in italiano, tutti gli altri in inglese; si cambia in
  Opzioni → Lingua (anche dalla schermata del titolo).
- **Opzioni → Accessibilità**: velocità del gioco (100%, 85%, 70%), energia
  extra (+1, +2), testo più grande, contrasto elevato, gioco in verticale. Con
  velocità o energia extra le stelle e gli sconti valgono lo stesso, ma i tempi
  non entrano nella classifica (lo dice il gioco stesso).
- **Opzioni → Grafica e movimento**: scosse, lampi e bagliori, animazioni
  (come il sistema, piene, ridotte).
- Ogni schermata si usa **da tastiera, controller o lettore di schermo**:
  finestre con focus trattenuto ed `ESC` per chiudere, annunci vocali per
  inizio livello, checkpoint e premi, testo della storia letto per intero,
  bersagli touch di almeno 44 px sui telefoni.

---

## Deploy su Vercel

Il progetto è già configurato (`vercel.json`, preset Vite, output in `dist/`,
funzioni in `api/`).

La guida passo passo, con GitHub Desktop e senza terminale, è
[`docs/GITHUB.md`](docs/GITHUB.md). In breve:

1. Carica la cartella su un repository **privato** di GitHub.
2. Su Vercel: **Add New… → Project** → importa il repository → **Deploy**
   (o, se il progetto esiste già, **Settings → Git → Connect**).
3. Le variabili `CODE_SECRET`, `ADMIN_PASSWORD` e quelle di Upstash restano
   **solo su Vercel** (Settings → Environment Variables), mai nel repository.
4. L'indirizzo `https://the-dark-chronicles.vercel.app` è già scritto nei meta
   di `index.html` e in `src/site.js`. Se un giorno passi a un dominio tuo,
   cambialo in entrambi i posti. `og:image` **deve** restare un URL assoluto:
   WhatsApp, Telegram e LinkedIn non risolvono i percorsi relativi. Verifica
   su [opengraph.xyz](https://www.opengraph.xyz/).

> **Piano di Vercel.** Il piano gratuito **Hobby** è pensato per l'uso
> personale e non commerciale; un gioco che promuove un negozio e i suoi
> sconti rientra nell'uso commerciale, per cui Vercel chiede il piano **Pro**.
> Controlla le condizioni aggiornate sul sito di Vercel prima del lancio.

`vercel.json` imposta anche le intestazioni di sicurezza, tra cui una
**Content-Security-Policy** rigorosa: il gioco carica script e font solo dal
proprio dominio. Se aggiungi un servizio esterno (per
esempio gli analytics) va aggiunto anche lì.

---

## Analytics

Il gioco invia già eventi anonimi (`game_start`, `level_complete`,
`reward_issued`, `reward_pending`, `code_copied`, `code_email`,
`code_gmail`, `game_complete`, `tutorial_start`) a un gancio che non fa nulla
finché non attivi un servizio. Con [Plausible](https://plausible.io) (senza
cookie, niente banner):

1. crea il sito su Plausible e incolla in `index.html`, prima di `</head>`,
   lo snippet `<script defer data-domain=… src="https://plausible.io/js/…">`
   che ti propone (con il supporto agli eventi personalizzati attivo);
2. in `vercel.json`, nella Content-Security-Policy, aggiungi
   `https://plausible.io` a `script-src` e a `connect-src`.

Gli eventi arrivano come "custom events" con le loro proprietà (livello,
fascia del codice, secondi impiegati).

---

## Font

Il gioco usa due font, entrambi senza richieste esterne:

- **RetroAvia Pixel**, il font del gioco, per titoli, pulsanti, HUD e numeri.
  È in `public/fonts/` ed è generato dagli stessi glifi che il gioco disegna
  (`src/art/font.js`), quindi dentro e fuori dal canvas le scritte sono
  identiche.
- Il **font di sistema** del dispositivo per i testi lunghi (storia, quiz).

Nessun visitatore passa più da Google Fonts: più veloce e pulito lato GDPR.
Per rigenerare il font dopo aver modificato un glifo: `node tools/font-json.mjs
> glifi.json` e poi `python3 tools/build-font.py glifi.json
public/fonts/retroavia-pixel` (serve `pip install fonttools`). Il font ha anche
le lettere accentate usate in inglese e in italiano e i simboli `@ # °`.

---

## Note tecniche

- **Passo fisso**: la simulazione avanza sempre a 120 passi al secondo e il
  disegno interpola tra un passo e l'altro, quindi salti e tempi sono
  identici a 30, 60 o 144 fps.
- **Pixel art generata dal codice**: nessun file immagine di gioco. Sprite,
  piattaforme e sfondi sono disegnati come griglie di pixel in `src/art/`,
  cotti una volta sola in canvas e disegnati su un buffer a bassa
  risoluzione (circa 490×260) poi ingrandito. Un pixel d'arte vale 2 unità
  del mondo, quindi livelli e fisica non cambiano.
- **Musica chiptune e effetti procedurali**: nessun file audio. Dieci brani
  (titolo, uno per dimensione, boss) su un motore a quattro canali stile
  Game Boy; gli effetti sono intonati alla tonalità del brano in corso.
  Musica ed effetti hanno volumi separati.
- **Salvataggio** in `localStorage`, chiave `retroavia.dimensions.v4`, con
  migrazione automatica delle chiavi `v2`/`v3` e controllo dei dati corrotti.
  Con i livelli nuovi (`levelsVersion` 2) i vecchi record di tempo, fatti su
  mappe molto più corte, vengono azzerati; progressi e codici restano.
- **Livelli in Tiled**: le mappe `.tmj` sono la fonte; `tools/build-levels.mjs`
  le controlla e le compila in `src/world/maps.generated.js` (lo fanno da soli
  `npm run dev`, `npm run build` e `npm test`).
- **Qualità grafica adattiva** (`src/core/quality.js`): Auto/Alta/Leggera
  dalle impostazioni. La Leggera spegne le luci additive e l'upscale
  "nitido" e dimezza le particelle.
- **Accessibilità**: `prefers-reduced-motion` spegne scosse, lampi e
  animazioni decorative (salvo scelta diversa nelle Opzioni); dettagli nella
  sezione «Lingue e accessibilità».
- **Condivisione**: a fine livello e a fine gioco «Condividi» crea
  un'immagine (storia 1080×1920 o quadrata 1080×1080) disegnata con la grafica
  del gioco e la passa al telefono (Instagram, WhatsApp…); dove non si può, la
  scarica.
- **Il game loop è a prova di eccezione**: un errore non congela mai la
  pagina e il giocatore vede un avviso.

---

## Prima di annunciarlo

- [ ] `CODE_SECRET` impostata su Vercel (vedi in cima)
- [ ] Upstash collegato per la classifica
- [ ] `ADMIN_PASSWORD` impostata su Vercel e pagina `#admin` provata
- [ ] Repository privato su GitHub con i test verdi (`docs/GITHUB.md`)
- [ ] `npm test` verde, poi `npm run build && npm run preview` e una partita
      completa
- [ ] Le prove su dispositivi veri di `docs/PROVE-DISPOSITIVI.md`
- [ ] Un codice di prova verificato su `/verifica`
- [ ] Piano di Vercel adatto all'uso commerciale (vedi «Deploy su Vercel»)
- [ ] Analytics attivo (sezione sopra)
- [ ] Una pagina o un post con i **termini della promozione**: validità dei
      codici, scadenza, cumulabilità, un codice per cliente
- [ ] Conferma di un consulente sui codici sconto dei livelli 4 e 8 (vedi
      «Premi e legge» in `docs/LANCIO.md`)
- [ ] Le immagini di `lancio/` e il calendario di `docs/LANCIO.md`

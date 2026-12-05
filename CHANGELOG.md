# Changelog

Gli ID tra parentesi (B1…B30) rimandano all'audit tecnico del 23 settembre
2026 ("The Dark Chronicles — Audit tecnico e piano Level Up").

## 4.2.0 — 25 settembre 2026

Fase 5 della roadmap: rifinitura e lancio.

### Titolo, menu e mappa
- **Schermata del titolo**: il logo sopra le otto dimensioni che scorrono una
  dopo l'altra, «premi un tasto» e la scelta della lingua.
- **Menu a pagine**: Gioca, Eroe, Classifica, Premi, Opzioni, Info. Si cambia
  pagina con le schede, con `Q` / `E` (o `PAG↑` / `PAG↓`) e con LB / RB sul
  controller; `ESC` o B tornano al titolo.
- **Mappa illustrata** delle dimensioni nella pagina Gioca: isole, percorso,
  teschi sui livelli con boss, regali sui livelli premio, l'eroe sulla
  dimensione scelta. Si sceglie con frecce, croce, mouse o tocco.
- La pagina **Eroe** riunisce nome, classe e guardaroba; **Premi** riunisce
  codici e sconti; **Info** ha come si gioca, i comandi e «Segnala un
  problema».
- Primo avvio: una finestra per scegliere nome e classe dell'eroe.

### Opzioni
- **Lingua** (automatica, italiano, inglese).
- **Audio**: suono, musica ed effetti separati.
- **Grafica e movimento**: qualità, scosse, lampi e bagliori, animazioni.
- **Comandi**: tasti personalizzabili (due per azione, con tasti riservati
  protetti e ripristino), comandi touch con dimensione, opacità e
  disposizione per mancini, guida del controller.
- **Accessibilità**: velocità del gioco (100/85/70%), energia extra (+1/+2),
  testo più grande, contrasto elevato, gioco in verticale. Con gli aiuti
  attivi stelle e sconti valgono lo stesso, ma i tempi non vanno in
  classifica.

### Inglese
- **Tutto il gioco è tradotto**: interfaccia (`src/i18n/`), storia
  (`story.en.js`), le 98 domande dei quiz (`quiz.en.js`, con anagrammi e
  cifrari rifatti per l'inglese), nomi dei livelli e cartelli (proprietà
  `nomeEn`, `testoEn`… in Tiled), email dei premi.
- La lingua segue il browser (italiano per chi ha il browser in italiano,
  inglese per tutti gli altri) e si cambia dalle Opzioni o dal titolo.
- I cartelli mostrano i tasti che il giocatore usa davvero (`{jump}`,
  `{dash}`… nelle mappe), anche dopo averli cambiati.

### Accessibilità
- Ogni finestra trattiene il focus, si chiude con `ESC` e restituisce il focus
  al pulsante da cui era partita.
- Menu e finestre si usano interamente con frecce, controller e lettore di
  schermo; annunci vocali all'inizio di ogni livello (con i cristalli da
  trovare) e per checkpoint e premi; il testo della storia viene letto per
  intero, non lettera per lettera.
- Contrasto dei testi verificato, bersagli touch di almeno 44 px sui
  telefoni, lampi ridotti su richiesta anche nelle arene dei boss.
- Corretto: su un telefono aperto già in verticale l'invito a ruotare non
  compariva finché non si girava lo schermo.

### Condivisione e lancio
- **Condividi** a fine livello e a fine gioco: un'immagine disegnata con la
  grafica del gioco (storia 1080×1920 o quadrata) con tempo, stelle, eroe e
  sfida, passata direttamente a Instagram, WhatsApp e simili; sul computer si
  scarica.
- **Kit di lancio**: `npm run lancio` genera in `lancio/it` e `lancio/en` 18
  immagini per lingua (5 post, di cui un carosello da 9, e 5 storie). Testi,
  calendario e testi alternativi in `docs/LANCIO.md`.
- **Campioni della settimana** (solo gloria, nessun premio né estrazione):
  quando la settimana si chiude, il 1° di ogni dimensione diventa Campione,
  entra nell'**albo d'oro** della pagina Classifica (scritto una volta e per
  sempre) e sblocca la skin **«Campione»**, solo estetica. Il primo della
  settimana in corso ha una corona. Ogni giocatore vede il suo codice
  giocatore, per farsi riconoscere.
- **Pagina riservata `…/#admin`** protetta da `ADMIN_PASSWORD`: campioni e top
  10 di ogni dimensione con i codici giocatore, storie Instagram pronte da
  scaricare (tutti i campioni, un campione, la top 10). Le regole sui premi
  sono in `docs/LANCIO.md`.
- Le schede delle dimensioni nella pagina Classifica sono più grandi (44 px),
  come ogni bersaglio touch.
- Corretto (trovato dai test su Safari): dopo un clic con il mouse, Q / E ed
  ESC non cambiavano pagina del menu, perché Safari non dà il focus al
  pulsante cliccato.
- «Segnala un problema o lascia un parere» (Info) sostituisce il modulo del
  livello pilota: diventa un'email con i dati del dispositivo.
- Font del gioco rigenerato con `@`, `#` e `°`; splash di caricamento senza
  testo (la lingua si conosce solo a gioco caricato) e avviso «JavaScript
  disattivato» in due lingue.

### Test
- **Test end-to-end** con Playwright (`e2e/`) in Chrome, Firefox, Safari e
  su Android e iPhone emulati, con un controllo di accessibilità su ogni
  schermata.
- **GitHub Actions** (`.github/workflows/test.yml`): `npm test`, build e test
  nei browser a ogni push. Guida: `docs/GITHUB.md`.
- Lista di prove sui dispositivi veri: `docs/PROVE-DISPOSITIVI.md`.
- Sul PC i test hanno più tempo (120 s, il doppio per i due più lunghi): i
  cinque browser insieme si dividono la macchina. `npm run e2e:veloce` prova
  solo Chrome e Android.
- Nuovi controlli headless: `test/i18n.mjs` (lingue) e `test/admin.mjs`
  (pagina #admin); `test/leaderboard.mjs` controlla anche l'albo d'oro.

## 4.1.0 — 24 settembre 2026

Fase 4 della roadmap: i contenuti. Tutte le 8 dimensioni e l'addestramento
sono rifatti da zero, ora come mappe di **Tiled**, e ognuno dura da uno a due
minuti invece di una decina di secondi.

### Livelli
- **Livelli in Tiled** (`levels/*.tmj`), con il progetto Tiled che elenca
  tutte le classi di oggetti e le loro proprietà. Guida: `docs/LIVELLI.md`.
  Un compilatore (`tools/build-levels.mjs`) controlla le mappe e le prepara per
  il gioco; `npm run dev`, `npm run build` e `npm test` lo eseguono da soli.
- **Alpha è il livello pilota**: otto sezioni, dal primo muro da scalare alla
  torre dell'osservatorio. È anche il livello dove si impara il salto dal
  muro, con un cartello e un primo muro che si supera anche premendo salto a
  caso.
- **Ogni dimensione ha la sua meccanica**:
  - Alpha: pareti da scalare e molle.
  - Beta: correnti ascensionali e vento contrario.
  - Gamma: geyser di fuoco e rocce che crollano.
  - Delta: blocchi a ritmo e laser.
  - Epsilon: nastri trasportatori e cascate che spingono giù.
  - Zeta: camere collegate da portali neurali.
  - Eta: presse e pavimenti incrinati.
  - Omega: fulmini che cercano il giocatore, più un po' di tutto.
- Terreno nuovo: **masse di roccia** (con il bordo illuminato e la roccia che
  si scurisce in profondità), sporgenze a senso unico, blocchi incrinati,
  blocchi a ritmo, nastri, presse.
- **I cristalli non bloccano più il portale**: raccoglierli tutti vale una
  stella. In un livello lungo, dover tornare indietro per un cristallo
  mancato era solo frustrante.
- Ogni stanza ha un soffitto invisibile 200 px sopra il suo bordo: le pareti
  pensate come pareti non si scavalcano saltando dal muro fino al cielo.

### Mosse
- **Salto dal muro**, per tutti fin dall'inizio: tenendo verso una parete si
  scivola piano, saltando ci si stacca in alto e si recuperano doppio salto e
  scatto. Ha sempre la stessa altezza, anche con un tocco rapido (sul
  telefono).
- **Schianto a terra** (↓ o S in aria, pulsante dorato sul touch), dalla
  Dimensione 4: rompe i blocchi incrinati, stordisce i nemici a terra vicini,
  rimbalza più in alto sulle molle.

### Nemici e boss
- Tre nemici nuovi:
  - **Corazzato**: lo scudo para lama e colpi di fronte. Si batte saltandogli
    in testa, colpendolo alle spalle o con lo schianto.
  - **Saltatore**: si accuccia e poi balza verso il giocatore.
  - **Bombardiere**: sorvola la zona e sgancia una bomba su chi passa sotto,
    dopo aver fatto lampeggiare l'ordigno.
- **Quattro boss, uno ogni due dimensioni, ognuno nella sua arena**:
  - **Il Signore dei Venti** (Beta), nuovo: volteggia in alto e lancia
    ventagli di piume. Poi si getta in picchiata e si schianta al suolo,
    stordito: è il momento di colpirlo. Dalla fase 3 soffia raffiche
    nell'arena.
  - **Il Custode del Nucleo** (Delta), ora in un'arena vera.
  - **Il Tessitore** (Zeta), nuovo: si teletrasporta tra i nodi della sua
    tela e mira (una linea bianca avvisa dove sparerà). Poi fa fuoco, si
    surriscalda e cade a terra. Dalla fase 3 chiama dei droni.
  - **L'Entità Suprema** (Omega), come prima.
- Ogni arena ha i colori della sua dimensione; solo quella finale resta la
  cattedrale. Il nome del boss compare nella barra e nell'avviso d'ingresso.

### Progressione
- **Tre stelle per livello**: il traguardo, tutti i cristalli, il tempo da
  battere. Il tempo da battere è ricavato dal percorso più veloce possibile
  calcolato dal pianificatore.
- **Tre gettoni RetroAvia nascosti in ogni dimensione**, più uno per ogni boss
  sconfitto. Si trovano una volta sola: rigiocando compaiono trasparenti.
  **Valgono solo nel gioco.**
- **Guardaroba** con otto skin: sei si comprano con i gettoni, Oro si sblocca
  con 20 stelle, Ombra sconfiggendo l'Entità Suprema. I nomi descrivono solo i
  colori, niente marchi.
- **Schermata dei risultati** a fine livello: stelle (animate quelle nuove),
  tempo e record, cristalli, gettoni, punteggio, posizione in classifica.
- **Record sulla mappa**: sotto ogni dimensione le stelle ottenute; toccandola
  compaiono record, tempo da battere e gettoni trovati.
- **HUD** con cronometro e i tre gettoni del livello.

### Classifica settimanale
- I tempi migliori della settimana per ogni dimensione, su **Upstash Redis**
  (piano gratuito, collegato da Vercel: vedi il README). Senza database il
  gioco funziona come prima e il pulsante non compare.
- Si partecipa solo con il nome da eroe e solo dopo averlo accettato.
  Controlli sul server:
  - un biglietto firmato all'inizio del livello, usabile una volta sola;
  - il tempo dichiarato non può superare quello passato davvero;
  - il tempo deve essere umanamente possibile per quel livello;
  - un limite di invii al minuto;
  - i nomi vengono ripuliti.
- Si riparte ogni lunedì, ora italiana.

### Livello pilota e test con i clienti
- Dopo la prima vittoria su Alpha compare un breve modulo facoltativo
  (divertimento, difficoltà, durata, salto dal muro, una frase). Le risposte e
  qualche dato anonimo della partita (tempo, colpi, cadute, punti dove si è
  morti) diventano un'email pronta da inviare a RetroAvia. Non parte niente
  da solo.

### Qualità
- **Pianificatore di percorsi** (`test/lib/planner.mjs`): gioca ogni livello
  con la fisica vera. Controlla che si possa finire, che ogni cristallo,
  gettone e checkpoint sia raggiungibile con le mosse di quel punto della
  campagna, e che non ci siano trappole senza uscita.
- **Test nuovi** (quattro suite):
  - `moves` (mosse, meccaniche e una battaglia automatica contro ogni boss);
  - `levels`;
  - `progress`;
  - `leaderboard`.
  Tolti `reachability` e `data-check`, superati dal pianificatore.
- **Più veloce anche con livelli dieci volte più grandi**: si disegna solo ciò
  che è sullo schermo e il terreno viene preparato al caricamento. Con la CPU
  rallentata 4 volte il gioco va a 42-50 fotogrammi al secondo.
- Salvataggio compatibile. Progressi, codici sconto e impostazioni restano.
  I vecchi record di tempo, fatti su livelli molto più corti, si azzerano.
- `npm run mappe` salva un'immagine di ogni livello intero.
- Storia aggiornata per boss, mosse e meccaniche nuove. Nell'ultima pagina il
  codice va inviato a RetroAvia (prima diceva di mandarlo su Instagram).

## 4.0.0 — 24 settembre 2026

Fase 3 della roadmap: direzione artistica e motore della versione definitiva.
Guida completa in `docs/DIREZIONE-ARTISTICA.md`.

### Motore
- **Si resta sul motore proprietario, senza Phaser**: la fase 1 gli ha già
  dato passo fisso, input unificato e test. Mancava il livello grafico, che
  ora c'è. Non si aggiunge nessuna libreria da scaricare.
- **Disegno in pixel art su un buffer a bassa risoluzione** (circa 490×260,
  un pixel d'arte = 2 unità del mondo). Sullo schermo lo ingrandisce un
  upscale "nitido": pixel tutti uguali e scorrimento fluido. Livelli, fisica
  e salti restano identici.
- **Molto più veloce sui telefoni**: niente più `shadowBlur`, le luci sono
  sprite pre-disegnati. Con la CPU rallentata 4 volte l'arena del boss passa
  da circa 7 a circa 45 fotogrammi al secondo.
- Corretto: l'interpolazione tra un passo di simulazione e l'altro (fase 1)
  non era mai attiva, perché `main.js` non passava il valore al disegno.
  Ora il movimento è fluido anche su schermi a 144 Hz.

### Grafica
- **Eroe animato**: la mascotte RetroAvia, con casco rosso, occhiali e
  jetpack. Nove animazioni: fermo, corsa, salto, caduta, atterraggio,
  scatto, colpito, fendente, sparo.
- **Quattro famiglie di nemici**, ognuna con la sua silhouette e con i colori
  della propria dimensione. Il cacciatore mostra i denti e ha l'occhio rosso
  quando carica; il volante chiude le ali per picchiare; la torretta carica
  la lente prima di sparare.
- **I due boss disegnati da zero**. Ogni stato ha una posa e un colore (in
  guardia, avviso, attacco, carica, vulnerabile) e ogni fase aggiunge occhi
  e crepe.
- **Piattaforme diverse per ognuna delle 8 dimensioni**, disegnate
  esattamente dentro la loro hitbox. Quelle che crollano sono crepate fin
  dall'inizio, quelle mobili hanno il bordo illuminato.
- **Sfondi parallax per ogni dimensione**:
  - Alpha: pianeta con anelli e costellazioni.
  - Beta: aurora e isole.
  - Gamma: vulcano e sole rosso.
  - Delta: città e griglia infinita.
  - Epsilon: cascate di dati.
  - Zeta: rete neurale che pulsa.
  - Eta: la grande Soglia al tramonto.
  - Omega: tempesta con fulmini.
  - Arena: cattedrale sotto la luna di sangue.
- Cristalli che ruotano, checkpoint con bandiera, portale animato (spento
  finché mancano cristalli), punte, laser e molle in pixel art.
- Cartelli del tutorial e punteggi fluttuanti scritti con il font pixel del
  gioco, con le icone delle azioni.
- Scena animata del titolo dietro il menu. Icone dell'app e anteprima social
  (`og-image`) rifatte con la stessa grafica.

### Interfaccia
- **Stile "console retrò"**: pannelli pieni con angoli a gradini e bisello,
  pulsanti che si abbassano di un pixel quando li premi, schermate con un
  leggero dithering. Niente più vetro sfocato.
- **Font "RetroAvia Pixel"**, disegnato per il gioco e ospitato sul sito,
  per titoli, pulsanti e HUD. Per i testi lunghi si usa il font di sistema.
  **Nessuna richiesta a Google Fonts**: la CSP ora ammette solo font dal
  proprio dominio. (B28 risolto del tutto)
- **Icone pixel al posto di tutte le emoji**: 66 icone per HUD, menu,
  comandi touch, storia e quiz. Le emoji restano solo nei testi scritti e
  vengono convertite in automatico, anche nelle etichette per gli screen
  reader.
- HUD con cuori, contatore dei cristalli e punteggio in pixel; storia in un
  riquadro di dialogo in stile JRPG; boss bar a segmenti; comandi touch con
  icone.

### Musica
- **Colonna sonora chiptune**:
  - motore a quattro canali stile Game Boy (due onde quadre, basso "wave",
    batteria a rumore);
  - dieci brani: titolo, uno per ogni dimensione, tema del boss;
  - ogni brano è un giro di circa 30-40 secondi con variazione.
- Gli effetti sonori sono **intonati alla tonalità del brano** in corso.
- Il tema del boss si traspone nella tonalità della dimensione e
  **accelera a ogni fase**. Sconfitto il boss, torna la musica del livello.
- Il menu ha finalmente la sua musica, che parte al primo tocco come
  chiedono i browser.

### Strumenti e test
- `npm run art` esporta tutti gli sprite ingranditi per rivederli.
- `tools/make-images.mjs` genera icone e `og-image`.
- `tools/build-font.py` genera il font web dai glifi del gioco.
- `game.debugHitboxes = true` (solo in sviluppo) mostra tutte le hitbox.
- Nuove suite:
  - `test/art.mjs` verifica le regole della direzione artistica;
  - `test/audio.mjs` verifica brani, tonalità e scheduler.

## 3.1.0 — 24 settembre 2026

### Codici sconto
- **I codici sono emessi e firmati dal server** (`/api/claim`, firma HMAC con
  la chiave `CODE_SECRET`): non si possono più inventare né generare dalla
  console del browser. (B1)
- **Pagina `/verifica`** per controllare in pochi secondi un codice ricevuto
  (autentico, falso, vecchio formato) e segnare quelli già usati, con
  esportazione CSV.
- **Il premio è salvato nell'istante in cui si supera il livello**, prima
  della storia e del quiz: chiudere la scheda in quel momento non lo fa più
  perdere. (B2)
- **Nessun premio perso offline**: se il server non risponde il premio resta
  "in attesa", la schermata offre "Riprova ora" e il menu lo recupera da solo.
- Riscatto anche senza app di posta: **Apri in Gmail** e **Copia indirizzo**
  accanto al mailto; il testo dell'email ora distingue il premio di metà gioco
  da quello finale. (B14)
- Le fasce di sconto hanno un'unica fonte (`src/rewards/tiers.js`) condivisa da
  gioco e server. Percentuali e soglie invariate.

### Equità e gameplay
- **Il miniboss di Delta combatte solo quando entri nella sua pedana**: prima
  sparava da fuori schermo dall'inizio del livello. La barra del boss compare
  al suo risveglio, con avviso e ruggito. (B3)
- **Checkpoint e spawn spostati lontano dai nemici** (9 checkpoint su 16 e lo
  spawn di Epsilon facevano ricomparire il giocatore addosso a un nemico);
  alcune torrette e un volante riposizionati a guardia di cristalli e uscite. (B4)
- **La lama colpisce fin dove viene disegnata** (portata unica, 42 px). (B5)
- **Pausa d'impatto** di qualche frame e **punteggi fluttuanti** (+50, +100…)
  su ogni colpo, uccisione e cristallo.
- **I nemici a terra restano sulla loro piattaforma** e seguono quelle mobili;
  se la loro piattaforma crolla, cadono. (B6)
- **Morire contro il boss finale fa riprovare lo scontro**, non tutta Omega. (B10)
- Il miniboss attraversa davvero tutte e 4 le fasi; la barra del boss indica
  solo gli attacchi che il giocatore possiede. (B20, B21)
- **Uno scatto in aria per salto** (prima si potevano concatenare e planare
  per 600+ px). (B22)
- Dopo un Game Over i cristalli tenuti mantengono i loro punti, senza contarli
  due volte. (B27)
- Punte che fluttuavano nel vuoto a Zeta rimesse su una piattaforma.
- Bordi invisibili a inizio e fine livello: non si può più uscire dallo
  schermo a sinistra dello spawn e cadere nel vuoto senza vederlo.

### Motore
- **Simulazione a passo fisso (120 Hz) con interpolazione**: salti, tempi e
  difficoltà identici a 30, 60 o 144 fps (prima il salto era l'8% più basso a
  30 fps). (B9)
- **Input unificato tastiera + touch + controller** (Gamepad API), con gli
  input azzerati a ogni cambio schermata: niente più pausa o salto "fantasma"
  all'inizio di un livello. (B7)
- Particelle rimosse a costo costante. (B25)

### Interfaccia e mobile
- **I comandi touch seguono l'input reale**: compaiono al primo tocco,
  spariscono con la tastiera (prima comparivano su molti PC con touchscreen). (B26)
- In orizzontale **l'inquadratura lascia spazio ai comandi**; in verticale
  tutti i pulsanti rientrano nello schermo; pulsanti con cattura del puntatore
  (una direzione non resta mai "incastrata") e vibrazione leggera. (B11, B12)
- Pulsante **schermo intero** sui telefoni che lo permettono.
- **Impostazioni**: volume musica, volume effetti, scosse dello schermo
  (piene/ridotte/spente), qualità grafica, audio. Dal menu e dalla pausa.
- **Da tastiera**: SPAZIO attiva i pulsanti, INVIO/SPAZIO fanno avanzare la
  storia, tasti 1-4 per il quiz, focus automatico sul pulsante principale. (B8)
- **Riepilogo di fine livello** (tempo, record, cristalli, bonus, punteggio) e
  **record per livello** sulla mappa; menu con stato "campagna completata" e
  "Rigioca". (B18, B19)
- La storia già letta si mostra subito intera nei replay.
- Finestra di conferma del gioco al posto del `confirm()` del browser. (B24)
- Cartelli del tutorial non più sovrapposti, con istruzioni touch sui
  telefoni. (B16)
- "Riduci movimento" del sistema ora spegne anche scosse e lampi. (B17)
- Font di ripiego di sistema invece di Courier New quando Google Fonts non si
  carica. (B28)
- Numero di versione nel menu.

### Quiz
- **Risposte mescolate** a ogni domanda: prima la risposta giusta non era mai
  la quarta. (B13)
- Corrette quattro domande (buco nero, radar → altimetro, continenti,
  Wonder Woman). (B23)

### Audio
- Bus separati per musica ed effetti.
- Accompagnamento ritmico durante i boss, con tempo che cresce a ogni fase.

### Sicurezza, test e progetto
- Intestazioni in `vercel.json`: Content-Security-Policy rigorosa,
  Permissions-Policy, HSTS, X-Frame-Options.
- Nuova suite `test/regression.mjs` (un controllo per ogni bug corretto);
  `reachability` e `data-check` ora falliscono davvero in caso di problemi;
  falso positivo sulla molla di Beta eliminato. (B30)
- Gancio per analytics senza cookie (Plausible), inattivo finché non lo si
  configura.
- Codice morto rimosso, commenti "storici" riscritti per descrivere il
  comportamento attuale, commento errato su `rewardCodes` corretto. (B29)

## 3.0.0 — 15 settembre 2026

Prima versione pubblicabile: vedi `MODIFICHE-APPLICATE.md`.

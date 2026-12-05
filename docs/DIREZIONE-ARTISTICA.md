# The Dark Chronicles — Direzione artistica e motore (v4.1)

Guida di riferimento per chiunque aggiunga grafica, suoni o livelli. Le regole
segnate con ✔ sono verificate automaticamente da `npm test` (`test/art.mjs`,
`test/audio.mjs`): se una modifica le rompe, il test fallisce.

## 1. Decisione sul motore

**Resta il motore proprietario, non si passa a Phaser.** Nel report di analisi
Phaser 3 era consigliato per la v4. Dopo la fase 1 il quadro è cambiato:

| | Motore attuale (scelto) | Phaser 3 |
|---|---|---|
| Passo fisso, interpolazione, input tastiera/touch/controller | già presenti e testati | da rifare sulle API di Phaser |
| Grafica pixel, sprite, font, parallasse | aggiunti in questa fase (`src/gfx`, `src/render`) | pronti |
| Test automatici (150+ controlli) | restano validi | da riscrivere quasi tutti |
| Peso da scaricare | +0 KB di librerie | circa 1 MB (≈340 KB compressi) in più |
| Lavoro | fatto | riscrittura di circa 5.000 righe |

Il gioco si apre da un link su Instagram, spesso su rete mobile: ogni KB in
meno conta. Le funzioni che Phaser darebbe in più (fisica generica, tilemap di
Tiled) servono solo con il level design della fase 4. Quando arriveranno, si
aggiungerà al motore un caricatore di mappe Tiled: le piattaforme sono già
rettangoli, quindi il formato si converte in modo diretto.

## 2. Griglia e risoluzione

- **1 pixel d'arte = 2 unità del mondo.** Il mondo resta progettato in unità
  (livelli, fisica e salti invariati); la grafica vive su una griglia grossa il
  doppio.
- Il gioco si disegna su un **buffer a bassa risoluzione**: circa 490×260 pixel
  su uno schermo 16:9, la dimensione di uno schermo GBA "largo". Poi viene
  ingrandito a schermo (`Renderer.present`).
- **La camera si aggancia ai pixel interi.** Il resto sotto il pixel si applica
  al momento dell'ingrandimento, così lo scorrimento resta fluido e gli sprite
  non tremano.
- **Ingrandimento "sharp bilinear"** sugli schermi a bassa densità: prima un
  ingrandimento intero senza filtro, poi un piccolo filtro bilineare. Pixel
  netti, tutti della stessa larghezza, senza sfarfallio mentre si scorre. Sui
  telefoni ad alta densità basta il nearest-neighbour.
- Mai ruotare o scalare uno sprite: niente pixel "misti". Squash & stretch,
  morte e colpi sono **fotogrammi disegnati**, non trasformazioni.

## 3. Colore

Tutti i colori stanno in `src/art/palette.js`.

- **Rampe dal buio alla luce con spostamento di tinta**: le ombre tendono al
  blu o viola, le luci al caldo.
- **Luce da in alto a sinistra**, sempre.
- **Contorno selettivo**: ogni sprite è bordato di 1 px con la tonalità più
  scura del suo stesso materiale (rosso scuro attorno al casco, inchiostro
  attorno alla tuta), mai con il nero piatto.
- **Gerarchia**: gli sfondi usano solo la metà scura delle rampe. I colori
  saturi e chiari sono riservati a ciò che il giocatore deve leggere: eroe,
  nemici, cristalli, pericoli.
  - ✔ Il cielo di ogni dimensione è più scuro di cristalli ed eroe.
  - ✔ I nemici hanno contrasto ≥ 2:1 sul cielo.

### Palette per dimensione

| Dimensione | Tema | Accento | Nemici | Brano |
|---|---|---|---|---|
| Alpha — Il Risveglio | osservatorio stellare, pianeta con anelli | `#00c2ef` ciano | viola | La minore, 112 bpm |
| Beta — Le Isole Fluttuanti | arcipelago sospeso, aurora | `#00d98a` verde | azzurro | Si maggiore, 118 bpm |
| Gamma — Il Guanto di Sfida | crinali di lava, vulcano, sole rosso | `#ff6b35` arancio | magenta | Sol minore, 132 bpm |
| Delta — Precisione Assoluta | griglia infinita, città, sole a bande | `#ffd23f` giallo | ciano | Do minore, 126 bpm |
| Epsilon — La Cascata Digitale | cascate di dati dal cielo, pioggia | `#28c8ff` azzurro | verde | Fa maggiore, 110 bpm |
| Zeta — Il Labirinto Neurale | rete di neuroni pulsanti | `#c15cff` viola | rosa | Sol# minore, 104 bpm |
| Eta — L'Ultima Soglia | rovine d'oro, grande arco, tramonto | `#ffb838` ambra | arancio | Fa# minore, 116 bpm |
| Omega — Lo Scontro Finale | guglie corrotte, tempesta, fulmini | `#ff3b3b` rosso | viola | Si♭ minore, 140 bpm |
| Arena del boss | cattedrale sommersa, luna di sangue | `#ff2d4a` cremisi | — | tema del boss |

## 4. Personaggi

Gli sprite sono disegnati a mano come piccole griglie di pixel, con una lettera
per colore, in `src/art/*.js`. Le parti (testa, busto, braccio, gambe, jetpack,
fiamma) sono composte per ogni fotogramma: un "rig" in pixel.

### Eroe (`art/hero.js`)

La mascotte RetroAvia: casco rosso da aviatore con paraorecchie, occhiali da
aviatore, giacca rossa, tuta nera, jetpack argento con aletta. Le lenti degli
occhiali prendono il colore della dimensione.

- Fotogramma 32×32. La hitbox (15×22 px) è centrata sulla colonna 16 con il
  bordo inferiore sul fondo del fotogramma.
  - ✔ I piedi poggiano sul bordo inferiore in ogni posa a terra.
  - ✔ Il casco sporge al massimo 4 px sopra la hitbox.
- Animazioni:

| Animazione | Fotogrammi |
|---|---|
| idle | 4 |
| run | 6 |
| jump | 2, con fiamma |
| fall | 2 |
| land | 1 |
| dash | 2, con fiamma all'indietro |
| hurt | 1 |
| attack | 3, con l'arco della lama a parte |
| shoot | 1 |
| wall (scivolata sul muro) | 2, girato verso l'esterno: la mano dietro striscia sulla parete |
| poundWindup | 1, raccolto a palla |
| pound (schianto) | 2, ginocchia in giù |

- **Skin** (`world/skins.js`): 9 varianti che cambiano solo la palette di
  giubbotto e casco (Classico, Schermo Verde, Viola Cristallo, Ghiaccio,
  Corallo, Notte, Oro, Campione, Ombra). Nessun nome di marchio. Campione,
  blu reale con metallo e lenti d'oro, è la skin dei campioni della settimana
  e compare anche nelle loro storie Instagram.

### Nemici (`art/enemies.js`)

Una silhouette per comportamento, così si capisce cosa farà un nemico prima che
si muova. Ogni dimensione cambia solo la palette.

| Tipo | Aspetto | Animazioni |
|---|---|---|
| crawler (pattuglia) | insetto basso con aculei | walk ×4, dead |
| hunter | segugio con corno; quando carica, bocca aperta e occhio rosso | walk ×4, run ×4, dead |
| flyer | drone alato; chiude le ali per picchiare | fly ×4, alert ×4, dive, dead |
| turret | cupola corazzata; la lente si carica prima di ogni colpo | idle, charge ×3, fire, dead |
| armored (corazzato) | strisciante con uno scudo davanti: il colpo sullo scudo lampeggia bianco | walk ×4, block, dead |
| hopper (saltatore) | tozzo, zampe grandi; si acquatta con l'occhio rosso prima di ogni balzo | idle ×2, crouch, jump, dead |
| bomber (sganciatore) | drone a rotore con la bomba sotto la pancia; la bomba lampeggia quando sta per cadere | fly ×4, arm ×4, empty ×4, dead |

- Fotogramma 24×24.
- Il colpo subito è un fotogramma tutto bianco, cotto in anticipo
  (`SpriteSheet` con `flash`).

### Boss (`art/boss.js`)

| Boss | Hitbox | Fotogramma |
|---|---|---|
| **Il Signore dei Venti** (Beta) | 44×36 | 80×80 |
| **Il Custode del Nucleo** (Delta) | 32×32 | 56×56 |
| **Il Tessitore** (Zeta) | 36×36 | 76×76 |
| **L'Entità Suprema** (Omega) | 48×48 | 88×88 |

- L'Entità: corona d'osso, braccia artigliate, fumo al posto delle gambe,
  nucleo nel petto.
- Il Custode: guscio ottagonale corazzato attorno a un occhio, con strisce di
  pericolo.
- Il Signore dei Venti: arpia con maschera di porcellana, cresta di piume e
  due grandi ali; dopo la picchiata resta a terra, ali aperte.
- Il Tessitore: ragno neurale, corpo a pieghe di corteccia attorno a un
  grande occhio, sei zampe, fili di luce; quando si surriscalda cade a terra
  con l'occhio chiuso.
- Ogni stato ha **una posa e un colore**, così il ritmo avviso → attacco →
  finestra si legge anche senza guardare il colore:

| Stato | Posa | Colore |
|---|---|---|
| inattivo | fluttua | rosso |
| avviso | si impenna | bianco |
| attacco | bocca spalancata | rosso vivo |
| avviso carica | si acquatta | — |
| carica | slancio in avanti | — |
| vulnerabile | si accascia | verde |

- ✔ Ogni fase aggiunge occhi e crepe, e la fase 4 è visibilmente diversa dalla
  fase 1.

## 5. Mondo

- **Piattaforme** (`art/terrain.js`): una "lastra" generata per la sua misura
  reale, con un disegno diverso per dimensione (blocchi con circuiti, erba e
  terra, basalto con lava, lamiere con strisce di pericolo, vetro bagnato,
  tessuto neurale, arenaria con fregio d'oro, roccia corrotta, pietra gotica).
  - ✔ Sono disegnate esattamente nella loro hitbox: la testa del giocatore
    sbatte sotto le piattaforme, quindi niente roccia appesa che mentirebbe.
  - Le mobili hanno il bordo illuminato e i propulsori.
  - ✔ Quelle che crollano sono crepate fin dall'inizio.
  - I blocchi alti più di ~30 px diventano **masse** di roccia: bordo
    illuminato in cima, corsi più scuri e qualche puntino, senza rumore.
  - Blocchi nuovi, ciascuno riconoscibile al primo sguardo: fragile (crepe
    profonde), sporgenza (solo il bordo, si attraversa da sotto), alterno
    A/B (pieno o solo contorno, lampeggia prima di cambiare), nastro
    (cinghia che scorre nel verso del moto), pressa (piastra con strisce di
    pericolo e ombra a terra dove cadrà).
- **Oggetti** (`art/props.js`): i gettoni RetroAvia (moneta d'oro con la
  "R" del marchio, che gira in 6 fotogrammi) e i teletrasporti di Zeta
  (anello ovale di neuroni attorno a un nucleo che pulsa).
- **Sfondi** (`art/backdrop.js`), dal fondo in avanti:
  1. cielo a bande con dithering ordinato 4×4;
  2. elemento del cielo (pianeta, aurora, sole, luna);
  3. strato lontano (parallasse 0,12);
  4. strato medio (0,28);
  5. particelle in primo piano, davanti all'azione: pioggia, braci, pulviscolo.

  ✔ Ogni striscia è larga 512 px e si ripete senza giunture.
- **Luce**: bagliori pre-disegnati come sprite additivi (`buildGlow`), mai
  `shadowBlur`. Con la qualità "Leggera" si spengono.
- **Testo nel mondo** (cartelli del tutorial, punteggi fluttuanti): font pixel
  sul buffer, con icone pixel.

## 6. Interfaccia

- Stile "console retrò": pannelli pieni con bordo di 1 pixel d'interfaccia
  (`--u`, 3 px, 2 px sui telefoni), **angoli smussati a gradini** (`--notch`)
  e bisello illuminato dall'alto. Niente vetro sfocato e niente bagliori.
- Il pulsante principale prende il colore della dimensione; premuto, scende di
  un pixel.
- **Font**:
  - **RetroAvia Pixel**, il font del gioco, per titoli, pulsanti, HUD e numeri.
    È generato dagli stessi glifi del gioco (`tools/build-font.py`) e ospitato
    sul sito. Dimensioni a multipli di 10 px, 15 px sui telefoni.
  - Per i testi lunghi (storia, quiz, note) il font di sistema, il più
    leggibile su ogni dispositivo.
  - Nessuna richiesta a Google Fonts.
  - ✔ Ogni carattere dei testi di gioco ha il suo glifo.
- **Icone**: 82 icone pixel 9×9 (`art/icons.js`) al posto delle emoji, che
  cambiano aspetto su ogni sistema e non seguono la palette.
  - `el()` converte da sola ogni emoji in icona e la toglie dalle etichette per
    lo screen reader.
  - ✔ Nessuna emoji arriva a schermo così com'è.
- **Animazioni** a scatti (`steps()`), come una console: niente movimenti
  elastici.
- Icone dell'app e anteprima social (`og-image`) sono generate dalla stessa
  arte: `node tools/make-images.mjs public`.
- **Titolo, mappa, immagini da condividere** (dalla 4.2): stesse regole del
  gioco, stessa palette e stesso font.
  - La schermata del titolo usa gli sfondi veri delle dimensioni, a rotazione.
  - La mappa delle dimensioni (`render/MapPainter.js`) è disegnata alla
    risoluzione dell'arte (288×118) e ingrandita a pixel interi: isole nei
    colori di ogni dimensione, teschio sui livelli con boss, regalo su quelli
    con premio.
  - L'immagine «Condividi» (`render/shareCard.js`) e le immagini del lancio e
    della classifica (`render/posterKit.js`, `render/weeklyCards.js`,
    `tools/make-social.mjs`) sono composte con gli sprite del gioco e
    ingrandite ×3 o ×4, mai sfumate. Il testo importante sta lontano dai bordi
    (Instagram copre l'alto e il basso delle storie e taglia i lati dei post
    nella griglia).

## 7. Musica e suono

- **Motore** (`audio/Chiptune.js`): quattro canali come il Game Boy.
  - due onde quadre (duty 12,5/25/50 %);
  - canale "wave" per il basso (triangolo a 4 bit);
  - rumore per la batteria, con hi-hat metallico da LFSR a 7 bit.
  - Lo scheduler legge in anticipo sull'orologio audio.
- **Brani** (`audio/songs.js`): titolo, uno per dimensione e il tema del boss.
  - Ogni brano è una progressione di accordi con una melodia scritta a mano:
    8 battute suonate due volte, e la seconda passata ha un'eco della melodia e
    un fill finale. Il giro dura circa 30-40 secondi.
  - ✔ Ogni battuta ha 16 sedicesimi.
  - ✔ Nessuna nota lunga fuori tonalità.
  - ✔ Ogni brano è nella tonalità degli effetti della sua dimensione.
- **Effetti intonati**: i suoni di cristalli, checkpoint e portale usano la
  scala pentatonica della tonalità del brano in corso.
- **Boss**: il tema si traspone nella tonalità della dimensione e accelera a
  ogni fase (×1,06, ×1,12, ×1,2).

## 8. Strumenti

| Comando | Cosa fa |
|---|---|
| `npm test` | tutti i controlli, compresi grafica e audio |
| `npm run art` | esporta in `art-review/` i fogli di tutti gli sprite ingranditi, per rivederli fuori dal gioco |
| `npm run mappe` | esporta in `art-review/` ogni livello intero disegnato con la grafica del gioco (vedi `docs/LIVELLI.md`) |
| `node tools/make-images.mjs public` | rigenera icone dell'app e `og-image` |
| `npm run lancio` | rigenera in `lancio/it` e `lancio/en` post e storie del lancio (vedi `docs/LANCIO.md`) |
| `node tools/font-json.mjs > glifi.json` poi `python3 tools/build-font.py glifi.json public/fonts/retroavia-pixel` | rigenera il font web dopo aver modificato i glifi (richiede `fonttools`) |
| `game.debugHitboxes = true` nella console (solo in sviluppo) | mostra tutte le hitbox sopra gli sprite |

## 9. Come aggiungere grafica

1. Disegna le parti come griglie di lettere nel file dell'entità. Mantieni le
   misure del fotogramma e il punto di ancoraggio.
2. `npm run art` e guarda il foglio ingrandito.
3. Controlla in gioco con `debugHitboxes`.
4. `npm test`.

Se in futuro un artista consegna sprite sheet in PNG, basta sostituire il
generatore con un caricatore di immagini: `SpriteSheet` e `ScenePainter` non
cambiano.

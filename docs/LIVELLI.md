# Guida ai livelli — Tiled

I livelli di The Dark Chronicles sono mappe di [Tiled](https://www.mapeditor.org),
l'editor di mappe gratuito, salvate nella cartella `levels/`:

| File | Livello |
|---|---|
| `00-addestramento.tmj` | il tutorial giocabile |
| `01-alpha.tmj` … `08-omega.tmj` | le 8 dimensioni |
| `the-dark-chronicles.tiled-project` | il progetto: classi, proprietà e menu a tendina |

Le mappe sono fatte **solo di oggetti** (rettangoli e punti), senza tile: la
grafica viene generata dal gioco in base al tipo e alle dimensioni di ogni
oggetto. Un blocco disegnato in Tiled è esattamente il blocco su cui il
giocatore cammina.

## Aprire e modificare

1. Installa Tiled (1.10 o più recente).
2. **File → Apri file o progetto** → `levels/the-dark-chronicles.tiled-project`.
   Il progetto aggiunge le classi del gioco: nel pannello Proprietà di ogni
   oggetto compaiono i campi giusti, con i menu a tendina.
3. Apri una mappa dal pannello Progetto, modifica, salva.
4. `npm run dev` ricompila da solo le mappe; `npm test` le verifica (vedi
   sotto). Un errore grave (manca l'inizio, manca il portale…) blocca la
   compilazione con un messaggio in italiano.

La griglia è di 16 pixel del mondo: tieni attivo **Aggancia alla griglia** per
allineare i blocchi. Il giocatore è largo 30 e alto 44 pixel.

## Le classi degli oggetti

Scegli la classe nel campo **Classe** dell'oggetto. Le proprietà non
impostate prendono il valore predefinito.

### Terreno (rettangoli)

| Classe | Cosa fa | Proprietà |
|---|---|---|
| `blocco` | terreno solido su tutti i lati. Se alto più di ~30 px diventa una massa di roccia col bordo illuminato | — |
| `crollo` | cede 0,45 s dopo l'atterraggio; torna quando riparti dal checkpoint | — |
| `mobile` | si muove avanti e indietro | `asse` (x/y), `ampiezza` (px), `velocita`, `fase` |
| `molla` | rimbalzo alto (~210 px) | — |
| `fragile` | incrinato: lo rompe solo lo **schianto**. Rotto resta rotto | — |
| `sporgenza` | a senso unico: ci si salta attraverso da sotto | — |
| `alterno` | blocco a ritmo: A e B si alternano ogni 1,4 s, lampeggiano prima | `gruppo` (A/B) |
| `nastro` | trasporta chi ci sta sopra | `velocita` (px/s, negativa = a sinistra) |
| `pressa` | aspetta, trema, cade di `corsa` px, risale | `corsa`, `attesa` (s), `fase` |

### Flusso del livello

| Classe | Forma | Cosa fa |
|---|---|---|
| `inizio` | punto | dove compare l'eroe (il punto è ai suoi piedi) |
| `checkpoint` | rettangolo 28×60 | salva il tentativo |
| `portale` | rettangolo 40×70 | l'uscita del livello |
| `soglia` | rettangolo | nei livelli con boss: superare il suo bordo sinistro apre il buco nero verso l'arena |
| `arena` | rettangolo | i confini della stanza del boss: tutto ciò che sta dentro appartiene all'arena |
| `ingressoArena` | punto | dove arriva l'eroe nell'arena |
| `stanza` | rettangolo | facoltativo: i confini della dimensione (serve quando c'è un'arena) |

### Oggetti, nemici e pericoli

| Classe | Forma | Proprietà |
|---|---|---|
| `cristallo` | 20×20 | — |
| `gettone` | 22×22 | — (tre per livello, nascosti) |
| `nemico` | ~26×26, appoggiato su un blocco | `tipo` (strisciante, cacciatore, volante, torretta, corazzato, saltatore, bombardiere), `verso` (1/-1), `raggio`, `velocita`, `cadenza` |
| `boss` | appoggiato sul pavimento dell'arena | `tipo` (venti, custode, tessitore, entita), `vita` |
| `pericolo` | rettangolo | `tipo` (spine, laser, geyser, fulmine), `ciclo` (s), `attivo` (frazione del ciclo), `fase`, `insegue` (fulmini: colpisce dove sta il giocatore) |
| `vento` | rettangolo | `spintaX`, `spintaY` (negativa = corrente verso l'alto, positiva = cascata), `limite` (velocità massima di salita) |
| `teletrasporto` | rettangolo 44×84 | `verso`: l'oggetto gemello (scegli l'altro portale); impostalo su entrambi |
| `cartello` | punto (dove il palo tocca terra) | `icona`, `testo` e `testoTouch` (una riga per a capo), `testoEn` e `testoTouchEn` (le stesse righe in inglese) — vedi «Testi in due lingue» |

### Proprietà della mappa

In **Mappa → Proprietà della mappa**: `id` (numero del livello), `chiave`
(alpha…omega: colori, sfondo e musica), `nome` e `sottotitolo` (con le
versioni inglesi `nomeEn` e `sottotitoloEn`), `sblocca` (l'abilità che si
ottiene finendo il livello) e `par`: il **tempo da battere** in secondi per la
terza stella.

## Testi in due lingue

Il gioco è in italiano e in inglese, quindi ogni testo scritto in Tiled ha il
suo gemello inglese:

| Dove | Italiano | Inglese |
|---|---|---|
| Proprietà della mappa | `nome`, `sottotitolo` | `nomeEn`, `sottotitoloEn` |
| Cartello (tastiera e controller) | `testo` | `testoEn` |
| Cartello (telefono e tablet) | `testoTouch` | `testoTouchEn` |

Se una versione inglese manca, il gioco usa quella italiana (e `npm test` lo
segnala per nomi e sottotitoli). Tieni le righe corte: un cartello ha spazio
per circa 22 caratteri per riga.

Nei cartelli per tastiera **non scrivere i tasti**: i giocatori possono
cambiarli nelle Opzioni. Scrivi il nome dell'azione tra graffe e il gioco lo
sostituisce con il tasto che quel giocatore usa davvero:

| Segnaposto | Tasto predefinito |
|---|---|
| `{left}` `{right}` | `←` `→` |
| `{jump}` | `SPAZIO` |
| `{down}` | `↓` |
| `{dash}` | `MAIUSC` |
| `{attack}` | `E` |
| `{shoot}` | `F` |
| `{pause}` | `P` |

Esempio: `SCATTO` / `Salta, poi {dash}` / `per allungare il salto`. Nei
cartelli touch si scrive invece il nome del pulsante (`tocca SALTA`).

## Le regole che controlla `npm test`

`test/levels.mjs` apre ogni mappa e la fa **giocare al pianificatore di
percorsi**: guida l'eroe vero, con la sua fisica, provando da ogni tratto di
terreno salti, doppi salti, scatti, salti dal muro, molle, cadute e schianti.
Poi controlla che:

- l'uscita (o la soglia dell'arena) sia raggiungibile dall'inizio;
- **ogni cristallo, gettone e checkpoint** sia raggiungibile con le mosse che
  il giocatore ha **a quel punto della campagna** (doppio salto dal livello 2,
  scatto dal 3, schianto dal 4; il salto dal muro sempre);
- nessun tratto raggiungibile sia una **trappola**: un posto da cui non si esce
  e non si può nemmeno cadere nel vuoto;
- il tempo da battere sia almeno 1,3 volte il percorso più veloce possibile;
- niente dentro i blocchi, checkpoint e portale appoggiati su terreno stabile,
  tre gettoni e almeno tre checkpoint per livello;
- (`test/regression.mjs`) nessun nemico vicino a un checkpoint o all'inizio.

Il pianificatore stampa anche il **percorso migliore** in secondi: utile per
tarare il `par`. Un giocatore alla prima partita impiega di solito da 2 a 3
volte quel tempo.

`npm run mappe` salva in `art-review/` un'immagine di ogni livello intero,
disegnato con la grafica del gioco: il modo più veloce per vedere una mappa a
colpo d'occhio.

## Consigli di level design

- **Insegna, poi metti alla prova.** Ogni meccanica compare prima in un punto
  sicuro con un cartello, poi in versioni più difficili.
- I **checkpoint** ogni 20-30 secondi di gioco, sempre su terreno fermo.
- Le **pareti di confine** (tra camere di Zeta, per esempio) devono partire
  sopra il soffitto invisibile della stanza (200 px sopra il bordo alto della
  mappa): con il salto dal muro si scala qualunque parete più bassa.
- I **gettoni** premiano la curiosità: dietro un blocco incrinato, in cima a
  un pozzo, su una sporgenza fuori dal percorso.
- Nei livelli con boss, la `soglia` va messa sull'ultimo terreno sicuro prima
  del buco nero, e l'`arena` a destra della dimensione, con un po' di vuoto
  in mezzo.

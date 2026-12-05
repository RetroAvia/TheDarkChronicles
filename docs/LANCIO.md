# Il lancio su Instagram

Tutto quello che serve per annunciare The Dark Chronicles su `@retroavia_`:
le immagini (già pronte, in italiano e in inglese), il calendario, i testi da
incollare, i testi alternativi, poi la routine del lunedì con i **campioni
della settimana** e le regole da rispettare sui **premi**.

---

## Le immagini: cartella `lancio/`

`npm run lancio` (o `node tools/make-social.mjs lancio`) le rigenera in pochi
secondi, disegnate con la grafica del gioco. Ci sono due cartelle con gli
stessi file: `lancio/it` e `lancio/en`. Post: **1080×1350** (4:5, il formato
verticale del feed). Storie: **1080×1920** (9:16).

| File | Cosa mostra | Dove |
|---|---|---|
| `post-1-lancio.png` | titolo, l'eroe in salto, «8 dimensioni · 4 boss · sconti veri», link | post del giorno del lancio |
| `post-2-dimensioni-00-copertina.png` … `-08-omega.png` | copertina + una slide per dimensione (meccanica, boss, premio) | **carosello** da 9 immagini, in quest'ordine |
| `post-3-sconti.png` | i due codici sconto: Dimensione 4 → 3%, Dimensione 8 → 5% | post |
| `post-4-boss.png` | i quattro boss | post |
| `post-5-classifica.png` | la classifica settimanale e il titolo di Campione | post |
| `storia-1-teaser.png` | «Qualcosa si sta risvegliando… presto» | storia, prima del lancio |
| `storia-2-online.png` | «È online!» | storia del lancio, **con adesivo link** |
| `storia-3-come-si-gioca.png` | tastiera, telefono, controller | storia |
| `storia-4-sconti.png` | gli sconti | storia, con adesivo link |
| `storia-5-condividi.png` | «Batti il nostro tempo»: invito a condividere il risultato | storia |

Nella **griglia del profilo** Instagram mostra le anteprime in 3:4, quindi
taglia un po' i lati dei post 4:5 (nel feed si vedono interi): per questo il
contenuto importante sta sempre al centro.

Per cambiare un testo delle immagini: in cima a `tools/make-social.mjs` c'è
l'oggetto `T` con tutte le frasi, in italiano e in inglese; poi
`npm run lancio`.

---

## Il calendario

Conviene lanciare **di lunedì**: la classifica riparte da zero ogni lunedì
(ora italiana), così la prima settimana dura sette giorni pieni.

| Giorno | Feed | Storie |
|---|---|---|
| **−3** (venerdì) | — | `storia-1-teaser` |
| **0** (lunedì, lancio) | `post-1-lancio` | `storia-2-online` con adesivo link, poi `storia-3-come-si-gioca` |
| **+1** | carosello `post-2-dimensioni` (9 immagini) | condividi il carosello nelle storie |
| **+3** | `post-3-sconti` | `storia-4-sconti` con adesivo link |
| **+5** | `post-4-boss` | ricondividi le storie dei giocatori che ti taggano |
| **+7** (lunedì) | `post-5-classifica` | i primi **campioni della settimana** (vedi sotto) + `storia-5-condividi` |
| poi **ogni lunedì** | — | la storia dei campioni della settimana appena chiusa |

Il giorno del lancio metti il link nella **bio** (Modifica profilo → Link →
`https://the-dark-chronicles.vercel.app`). Nelle storie usa l'**adesivo
link** (icona degli adesivi → «Link»): si tocca direttamente, senza passare
dalla bio. Tieni le storie del lancio in una **storia in evidenza** «Gioca».

---

## I testi dei post

Da incollare così come sono. La versione inglese serve se pubblichi anche per
chi segue dall'estero (per esempio come secondo carosello o nei commenti);
altrimenti basta l'italiano.

### Post 1 — il lancio

> 🎮 **The Dark Chronicles è online!**
>
> Il nostro primo videogioco: un platform in pixel art con 8 dimensioni da
> salvare, 4 boss e un'Entità Suprema da sconfiggere. Si gioca gratis dal
> browser, su telefono, tablet o computer, anche con il controller.
>
> E non è solo un gioco: finisci la Dimensione 4 e la Dimensione 8 e sblocchi
> **codici sconto veri** per il negozio RetroAvia.
>
> 👉 Link in bio · the-dark-chronicles.vercel.app
>
> #retrogaming #pixelart #platformer #indiegame #retroavia

> 🎮 **The Dark Chronicles is live!**
>
> Our first video game: a pixel-art platformer with 8 dimensions to save,
> 4 bosses and a Supreme Entity to defeat. Free to play in your browser, on
> phone, tablet or computer, controller included.
>
> Clear Dimension 4 and Dimension 8 to unlock **real discount codes** for the
> RetroAvia shop.
>
> 👉 Link in bio · the-dark-chronicles.vercel.app
>
> #retrogaming #pixelart #platformer #indiegame #retroavia

### Post 2 — il carosello delle dimensioni

> Otto dimensioni, otto modi di giocare. ➡️ Scorri e scegli la tua preferita.
>
> Alpha e i muri da scalare, Beta e le correnti d'aria, Gamma e i geyser,
> Delta e i blocchi a ritmo, Epsilon e i nastri, Zeta e i teletrasporti, Eta
> e le presse, Omega e i fulmini. Ogni due dimensioni ti aspetta un boss.
>
> Qual è la più difficile per te? Scrivilo nei commenti 👇
>
> #pixelart #platformer #gamedev #retrogaming #retroavia

> Eight dimensions, eight ways to play. ➡️ Swipe and pick your favourite.
>
> Alpha's walls, Beta's air currents, Gamma's geysers, Delta's rhythm blocks,
> Epsilon's conveyor belts, Zeta's teleporters, Eta's crushers and Omega's
> lightning. A boss waits every two dimensions.
>
> Which one is the hardest for you? Tell us below 👇
>
> #pixelart #platformer #gamedev #retrogaming #retroavia

### Post 3 — gli sconti

> 💸 **Gioca e risparmia.**
>
> Finisci la **Dimensione 4**: sconto del **3%** sugli ordini sopra 150€.
> Finisci la **Dimensione 8**: sconto del **5%** sugli ordini sopra 180€.
>
> Il codice è personale: mandacelo in DM o per email e lo applichiamo al tuo
> prossimo ordine RetroAvia. Condizioni nel link in bio.
>
> #retroavia #sconti #retrogaming #pixelart #giocaonline

> 💸 **Play and save.**
>
> Clear **Dimension 4**: **3% off** orders over 150€.
> Clear **Dimension 8**: **5% off** orders over 180€.
>
> The code is personal: send it to us by DM or email and we'll apply it to
> your next RetroAvia order. Terms at the link in bio.
>
> #retroavia #discount #retrogaming #pixelart #browsergame

Prima di questo post pubblica (anche solo in una storia in evidenza o sul
sito) i **termini della promozione**: validità, scadenza, cumulabilità, un
codice per cliente.

### Post 4 — i boss

> 👾 Quattro boss, uno ogni due dimensioni: il Signore dei Venti, il Custode
> del Nucleo, il Tessitore e l'Entità Suprema.
>
> Chi ti ha fatto perdere più vite? 😅
>
> 👉 Link in bio
>
> #bossfight #pixelart #platformer #indiegame #retroavia

> 👾 Four bosses, one every two dimensions: the Lord of the Winds, the Core
> Keeper, the Weaver and the Supreme Entity.
>
> Which one cost you the most lives? 😅
>
> 👉 Link in bio
>
> #bossfight #pixelart #platformer #indiegame #retroavia

### Post 5 — la classifica

> 🏆 **Classifica settimanale.** Ogni lunedì si riparte da zero: il tuo nome
> da eroe e il tuo tempo, dimensione per dimensione. Chi chiude la settimana
> al primo posto diventa **Campione**: entra nell'albo d'oro, sblocca una skin
> esclusiva e ogni lunedì lo festeggiamo nelle storie.
>
> Pensi di essere veloce? Dimostralo 👇
>
> #speedrun #retrogaming #pixelart #leaderboard #retroavia

> 🏆 **Weekly leaderboard.** It starts from zero every Monday: your hero name
> and your time, dimension by dimension. Finish the week in first place to
> become **Champion**: you enter the hall of fame, unlock an exclusive skin and
> we celebrate you in our stories every Monday.
>
> Think you're fast? Prove it 👇
>
> #speedrun #retrogaming #pixelart #leaderboard #retroavia

Nei testi e nelle storie non si promettono mai premi o sconti per la
classifica: è solo gloria (vedi «Premi e legge», in fondo).

---

## I testi alternativi (accessibilità)

Instagram li chiede in **Impostazioni avanzate → Accessibilità → Scrivi testo
alternativo**, prima di pubblicare. Servono a chi usa un lettore di schermo.

| Immagine | Testo alternativo |
|---|---|
| post-1 | Locandina in pixel art di The Dark Chronicles: un eroe con il casco rosso salta tra due piattaforme verso un portale azzurro, sotto le scritte 8 dimensioni, 4 boss, sconti veri e gioca gratis dal browser. |
| post-2 copertina | Copertina del carosello «Le 8 dimensioni»: otto riquadri colorati numerati da 1 a 8, da Alpha a Omega; un teschio segna le dimensioni con un boss, un regalo quelle con uno sconto. |
| post-2 slide | Dimensione N, nome: l'eroe su una piattaforma nello scenario della dimensione, con la meccanica principale scritta sotto. |
| post-3 | Due pannelli con i codici sconto: Dimensione 4, sconto del 3% sopra 150 euro; Dimensione 8, sconto del 5% sopra 180 euro. |
| post-4 | I quattro boss in pixel art con i loro nomi: il Signore dei Venti, un uccello verde (Beta); il Custode del Nucleo, uno scudo con un occhio rosso (Delta); il Tessitore, un ragno viola (Zeta); l'Entità Suprema, un gigante scuro con le corna (Omega). |
| post-5 | Un podio in pixel art, la scritta classifica settimanale e un esempio di classifica con tre nomi e i loro tempi, una corona accanto al primo; sotto, le regole in breve. |
| storia dei campioni | Campioni della settimana: per ogni dimensione il nome del primo classificato e il suo tempo. |
| storia di un campione | Campione della settimana della Dimensione N: il nome da eroe, il tempo e l'eroe con la skin Campione. |
| storie | Il testo della storia, parola per parola (le storie non hanno un campo apposito: basta che il testo sia grande e leggibile, come nelle immagini del kit). |

---

## Ogni lunedì: i campioni della settimana

Domenica a mezzanotte (ora italiana) la settimana si chiude: il 1° di ogni
dimensione diventa **Campione**, entra nell'albo d'oro del gioco e sblocca la
skin «Campione». Il server lo fa da solo alla prima visita; tu pensi solo alle
storie.

1. Apri `https://the-dark-chronicles.vercel.app/#admin` ed entra con la
   `ADMIN_PASSWORD`. Si apre sulla **settimana scorsa** (quella appena
   chiusa).
2. **Storia di tutti i campioni (PNG)**: una storia con il campione di ogni
   dimensione e il suo tempo. È la storia del lunedì.
3. Se vuoi dare più spazio a qualcuno: accanto a ogni campione c'è
   **Storia (PNG)**, con il suo nome, il tempo e l'eroe con la skin
   «Campione». Più sotto, per ogni dimensione, **Storia della top 10 (PNG)**.
4. Pubblicale con l'adesivo link e salvale nella storia in evidenza
   «Campioni».

Nelle storie ci sono solo i **nomi da eroe** scelti dai giocatori, mai altro.
Chi ha scelto di non partecipare alla classifica non compare. Se un campione
ti scrive per farsi riconoscere, ti mostra il suo **codice giocatore** (menu
→ Classifica, in fondo): deve essere uguale a quello accanto al suo nome nella
pagina. Il codice **non si pubblica mai**.

La vista **Questa settimana (in corso)** mostra chi è in testa adesso: utile
per una storia a metà settimana («chi riesce a battere Lampo?»), ma non sono
ancora campioni.

---

## Premi e legge

Non sono un avvocato: quello che segue viene dal testo del DPR 430/2001 e dai
commenti degli addetti ai lavori.

**La classifica, così com'è, non è un concorso a premi.** In Italia lo diventa
quando un'azienda promette un **premio con un valore economico** a chi vince,
sia **a sorte** sia **per abilità** (art. 2): anche «premio al primo in
classifica», senza estrazione, è un concorso. Il titolo di Campione, l'albo
d'oro, la skin solo estetica e il nome nelle storie non hanno un valore
economico: sono gloria.

Perché resti così:

- **mai** promettere premi, sconti o regali per la classifica, nemmeno «ogni
  tanto» o «a sorpresa»;
- la skin «Campione» resta **solo estetica**: non si vende, non si scambia, non
  vale sconti. La legge non parla di oggetti virtuali: è l'unico punto su cui,
  per scrupolo, chiederei conferma;
- **non funziona** dare un codice sconto alla top 10: l'esclusione per gli
  sconti (art. 6, lettera c) vale per le operazioni a premio legate a un
  acquisto, non per le gare, quindi un buono vinto in classifica resta un
  premio;
- **non funziona** nemmeno un premio «piccolo»: l'esclusione dei premi di
  minimo valore (art. 6, lettera d) si interpreta in modo strettissimo
  (matite, bandierine, calendari e simili).

**Se un giorno vuoi mettere in palio un premio vero**, va organizzato come
concorso a premi a norma, con un commercialista o un'agenzia specializzata. Di
solito servono: un regolamento scritto (promotore, durata, chi partecipa, come
si vince, premio e valore, consegna, a quale ONLUS va un premio non
assegnato); la comunicazione al Ministero (servizio online «PREMA») almeno 15
giorni prima; una cauzione pari al valore dei premi; l'assegnazione davanti a
un notaio o a un funzionario della Camera di Commercio, che ne scrive il
verbale; la consegna entro 6 mesi. Le sanzioni per un concorso non comunicato
vanno da circa 2.000 a oltre 10.000 euro. Per quel caso la pagina `#admin` ha
**Elenco top 10 (CSV)**: tutti i giocatori delle top 10, una volta ciascuno,
con il codice. Le regole di Instagram chiedono inoltre che ogni promozione
dica che non è sponsorizzata, appoggiata, gestita o associata a Instagram.

**Da chiedere nella stessa consulenza:** i codici sconto dei livelli 4 e 8
(3% e 5%). Li ottiene chiunque arrivi a quel livello, senza estrazione e senza
acquisto. Di solito uno sconto offerto a tutti non si considera un premio, ma
conviene averne conferma.

Fonti: [testo del DPR 430/2001](https://www.mimit.gov.it/images/stories/normativa/dPR_26_ottobre_2001_n430.pdf)
· [concorsi a premi e minimo valore](https://www.insidemarketing.it/concorsi-a-premi-online-normativa-italiana/)
· [obblighi dei concorsi a premi](https://www.erikabonollo.it/concorsi-a-premi/)

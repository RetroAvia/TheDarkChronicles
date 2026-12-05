# Prove sui dispositivi veri

I test automatici (`npm test` e i test nei browser su GitHub) controllano che
tutto funzioni, ma non sentono il gioco in mano: la risposta dei comandi touch,
l'audio, il calore del telefono, un notch che copre un pulsante. Per questo,
prima del lancio, una partita vera su ogni tipo di dispositivo.

Si fa sul sito pubblicato (`https://the-dark-chronicles.vercel.app`), non in
locale. Bastano 10-15 minuti a dispositivo; puoi chiedere aiuto a qualche
amico o cliente e dividere la lista.

## Se trovi un problema

Menu → **Info** → **Segnala un problema o lascia un parere**. Scrivi cosa
stavi facendo e cosa è successo: l'email che si prepara contiene già
browser, sistema, schermo, comandi, grafica, lingua e versione del gioco, cioè
tutto quello che serve per riprodurlo. Uno screenshot o un video breve
aiutano sempre.

---

## Le prove da fare ovunque

Su ogni dispositivo, in quest'ordine:

- [ ] **Primo avvio** (in una finestra anonima o dopo aver cancellato i dati
      del sito): schermata del titolo con le dimensioni che scorrono, lingua
      giusta (italiano se il dispositivo è in italiano), finestra del nuovo
      eroe.
- [ ] **Menu**: tutte e sei le pagine (Gioca, Eroe, Classifica, Premi,
      Opzioni, Info); la mappa si sceglie toccando o con le frecce.
- [ ] **Addestramento** fino alla fine.
- [ ] **Dimensione Alpha** fino al portale: salti, doppio salto, salto dal
      muro, cristalli, checkpoint, una morte e il ritorno al checkpoint.
- [ ] **Audio**: la musica parte dopo il primo tocco o tasto; volume di musica
      ed effetti dalle Opzioni; si ferma quando cambi app o scheda.
- [ ] **Risultati** con stelle e tempo; **Condividi**: si apre il menu di
      condivisione del sistema (telefoni) o si scarica l'immagine (computer).
      L'immagine è nitida e con il tempo giusto.
- [ ] **Classifica**: dopo aver accettato di partecipare, il proprio nome
      compare nella dimensione giocata, con la corona se sei primo. Sotto la
      classifica c'è l'albo d'oro della dimensione; in fondo alla pagina il
      codice giocatore.
- [ ] **Pausa** e **Riprendi**, poi **Menu principale**; chiudendo e
      riaprendo il sito i progressi ci sono ancora.
- [ ] **Lingua**: passa a English dalle Opzioni: menu, cartelli nel livello,
      storia e quiz in inglese. Poi torna all'italiano.
- [ ] **Opzioni → Accessibilità**: testo grande e contrasto elevato si vedono
      subito; con velocità 85% il gioco rallenta e a fine livello i risultati
      avvisano che il tempo non entra in classifica.
- [ ] **Un quiz** tra due livelli: le risposte si scelgono bene.
- [ ] **Fluidità**: nessuno scatto evidente dopo 5 minuti; il dispositivo non
      scotta. Se scatta, prova Opzioni → Grafica → Leggera e annota la
      differenza.

---

## Telefoni

### iPhone — Safari (e un altro browser, per esempio Chrome)
- [ ] In **verticale**: compare l'invito a ruotare; ruotando sparisce.
      «Gioca anche in verticale» nelle Opzioni lo spegne.
- [ ] In **orizzontale**: il notch e la barra in basso non coprono pulsanti,
      HUD o comandi.
- [ ] **Comandi touch**: movimento, salto (anche tenendo premuto per il salto
      alto), scatto, lama, sparo, schianto. Nessun pulsante «si incolla».
      Prova dimensione Grandi e la disposizione per mancini.
- [ ] Nessuno zoom involontario tocco dopo tocco, nessuna selezione di testo
      tenendo premuto.
- [ ] **Audio** con l'interruttore silenzioso attivo e disattivo (con il
      silenzioso Safari può tacere: è normale su iPhone).
- [ ] **Condividi** → Instagram → Storia: l'immagine arriva intera.
- [ ] **Aggiungi alla schermata Home** (Condividi di Safari): l'icona è quella
      del gioco e si apre a tutto schermo.
- [ ] **Risparmio energetico** attivo: il gioco resta giocabile (iOS può
      dimezzare i fotogrammi; la fisica non cambia).
- [ ] Un codice sconto: **Premi** → Copia / Email funzionano.

### Android — Chrome (e Samsung Internet, se c'è)
- [ ] Le stesse prove dell'iPhone (verticale, orizzontale, comandi, audio,
      condivisione).
- [ ] **Tasto Indietro** del telefono: fa uscire dal sito (è il browser a
      gestirlo); riaprendolo, stelle, record e premi ci sono ancora.
- [ ] **Schermo intero** dal pulsante in alto (su Android esiste; su iPhone
      il pulsante non compare).
- [ ] Un telefono economico o vecchio, se ce l'hai: con grafica Auto il gioco
      deve restare fluido, altrimenti prova Leggera.
- [ ] **Installa app** dal menu di Chrome: si apre come un'app.

## Tablet

### iPad — Safari
- [ ] In orizzontale; in verticale compare l'invito a ruotare come sui
      telefoni (o si gioca in verticale scegliendolo nelle Opzioni).
- [ ] Con una **tastiera** collegata: il gioco passa ai comandi da tastiera e
      i pulsanti touch spariscono; toccando lo schermo tornano.

## Computer

### Windows — Chrome ed Edge
- [ ] Tastiera: frecce/WASD, SPAZIO, MAIUSC, E, F, ESC. Il menu si usa tutto
      con frecce, INVIO ed ESC; Q / E cambiano pagina.
- [ ] **Opzioni → Comandi**: cambia il tasto del salto; il cartello nel
      livello mostra il tasto nuovo; «Tasti predefiniti» lo rimette.
- [ ] **Mouse**: tutto cliccabile, la mappa si sceglie cliccando.
- [ ] **Scala dello schermo** di Windows al 125% o 150%: niente è sfocato o
      tagliato. Finestra piccola e finestra a tutto schermo (F11).
- [ ] **Firefox**, se lo usi: una partita veloce.

### Mac — Safari (e Chrome)
- [ ] Le stesse prove di Windows.
- [ ] Con **Riduci movimento** attivo nelle impostazioni del Mac
      (Accessibilità → Schermo): niente scosse né lampi.

## Controller

Un controller **Xbox** o **PlayStation**, via USB o Bluetooth, su un computer
(e se puoi su un telefono Android):

- [ ] Il gioco lo riconosce premendo un tasto qualsiasi.
- [ ] In gioco: A salta, X lama, B scatto, Y spara, giù schianto, START pausa.
- [ ] Nei menu: croce per muoversi, A per scegliere, B per tornare, LB / RB
      per cambiare pagina. Quiz e storia si usano senza toccare la tastiera.

## Lettore di schermo (una prova veloce)

- [ ] **VoiceOver** su iPhone o Mac, oppure **TalkBack** su Android, oppure
      **NVDA** su Windows: il titolo, le pagine del menu, i pulsanti e le
      finestre vengono letti con un nome sensato; all'inizio di un livello
      viene annunciato il nome della dimensione.

---

## Registro delle prove

Copia questa tabella in una nota e spunta man mano:

| Dispositivo | Sistema e browser | Chi | Esito | Note |
|---|---|---|---|---|
| iPhone | iOS … / Safari | | | |
| iPhone | iOS … / Chrome | | | |
| Android | Android … / Chrome | | | |
| iPad | iPadOS … / Safari | | | |
| PC Windows | Chrome | | | |
| PC Windows | Edge | | | |
| Mac | Safari | | | |
| Controller | Xbox / PS | | | |

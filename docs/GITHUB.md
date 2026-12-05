# Il progetto su GitHub (repository privato) e collegato a Vercel

Con il progetto su GitHub:

- ogni modifica resta salvata con la sua storia (si può sempre tornare
  indietro);
- a ogni invio partono da soli **i test** (`npm test` e i test nei browser);
- **Vercel pubblica da solo** ogni versione nuova, senza caricare file a mano.

Serve una volta sola, circa 20 minuti. Nessun terminale: si usa **GitHub
Desktop**.

> **Le chiavi non vanno mai su GitHub.** `CODE_SECRET`, `ADMIN_PASSWORD` e
> le variabili di Upstash vivono solo su Vercel (Settings → Environment
> Variables). Nel progetto non ce n'è traccia, e il file `.gitignore` esclude
> già i file `.env` in cui certi strumenti le salvano. Non scriverle in un
> file della cartella, neanche "per ricordartele".

---

## 1. Prima di iniziare: controlla la cartella

In `C:\The Dark Chronicles` ci deve essere il file **`.gitignore`** (Windows
può nasconderlo: in Esplora file → **Visualizza → Mostra → Elementi
nascosti**). Dice a Git cosa non caricare: `node_modules`, le build (`dist`,
`dist-e2e`), l'`archivio` delle versioni vecchie, i risultati dei test, le
immagini generate di `lancio/`, i file `.env`.

Controlla anche che nella cartella **non ci siano** file con password o chiavi
(per esempio un `chiavi.txt` o un `.env`): se ci sono, spostali fuori.

Infine controlla che ci sia il file dei test automatici:
`C:\The Dark Chronicles\.github\workflows\test.yml`. Se manca, crea le
cartelle `.github` e `workflows` e mettilo lì (è anche nello zip completo del
progetto). Nella stessa cartella, se c'è un file vuoto `.probe`, cancellalo.

## 2. Account e GitHub Desktop

1. Crea un account gratuito su [github.com](https://github.com) (se non ce
   l'hai), con l'email di RetroAvia.
2. Scarica e installa [GitHub Desktop](https://desktop.github.com), poi
   accedi con quell'account (**File → Options → Accounts → Sign in**).

## 3. Crea il repository dalla cartella

1. In GitHub Desktop: **File → Add local repository…** → scegli
   `C:\The Dark Chronicles`.
2. Ti dice che non è ancora un repository Git: clicca **create a
   repository**.
3. Nella finestra che si apre:
   - **Name**: `the-dark-chronicles`
   - **Initialize this repository with a README**: non spuntato (il
     `README.md` c'è già)
   - **Git ignore**: *None* (c'è già il nostro `.gitignore`)
   - **License**: *None*
   - **Create repository**.
4. A sinistra vedi l'elenco dei file che entreranno nel primo salvataggio.
   Scorrilo: **non** devono esserci `node_modules`, `dist`, `archivio` o file
   `.env`. Se ci sono, il `.gitignore` manca: fermati e ricontrolla il punto 1.
5. In basso a sinistra, **Summary**: `Versione 4.2.0` → **Commit to main**.

## 4. Pubblicalo come privato

1. In alto: **Publish repository**.
2. Lascia spuntato **Keep this code private** (importante: il codice resta
   visibile solo a te).
3. **Publish repository**. Dopo qualche secondo il progetto è su
   `github.com/<il-tuo-account>/the-dark-chronicles`.

## 5. I test automatici (GitHub Actions)

Non c'è niente da attivare: il file `.github/workflows/test.yml` fa partire i
test da solo a ogni invio sul ramo `main`.

1. Su github.com apri il repository → scheda **Actions**.
2. C'è un'esecuzione «Test» in corso: dentro vedi **Gioco (Node)** (le
   verifiche di `npm test` e la build, 2-3 minuti) e cinque **Browser**
   (Chrome, Firefox, Safari, Android, iPhone, 5-10 minuti).
3. Tutto verde = tutto a posto. Se qualcosa è rosso, apri l'esecuzione: in
   fondo, sotto **Artifacts**, c'è il rapporto con screenshot e video di cosa
   non va (resta 7 giorni). Puoi mandarmelo così com'è.

Le esecuzioni si possono anche far ripartire a mano: **Actions → Test → Run
workflow**.

**Quanto costa.** Con un repository privato l'account gratuito include
**2.000 minuti al mese** di Actions. Un giro completo di test ne usa circa
35-45 (i cinque browser girano in parallelo, ma si contano tutti), quindi
bastano per una quarantina di invii al mese. Se i minuti finiscono, i test si
fermano fino al mese dopo: nessun addebito se non hai inserito un metodo di
pagamento. Il sito continua a funzionare comunque: i test non c'entrano con
la pubblicazione.

## 6. Collega Vercel al repository

Da qui in poi Vercel pubblica da solo ogni volta che invii una modifica su
`main`.

**Se il progetto su Vercel esiste già** (il sito
`the-dark-chronicles.vercel.app` è online):

1. [vercel.com](https://vercel.com) → il progetto → **Settings → Git**.
2. **Connect Git Repository** → **GitHub**. La prima volta Vercel chiede di
   installare la sua app su GitHub: scegli **Only select repositories** →
   `the-dark-chronicles` → **Install**.
3. Scegli il repository. Il ramo di produzione è `main`.

**Se il progetto non esiste ancora:**

1. Vercel → **Add New… → Project** → **Import** accanto a
   `the-dark-chronicles` (se non compare, **Adjust GitHub App Permissions**
   e dagli accesso a quel repository).
2. **Project Name**: `the-dark-chronicles` (è il nome che dà l'indirizzo
   `the-dark-chronicles.vercel.app`). Il resto è già configurato da
   `vercel.json`: **Deploy**.
3. Poi aggiungi le variabili (sezioni in cima al `README.md`): `CODE_SECRET`,
   `ADMIN_PASSWORD`, e collega Upstash da **Storage**. Rifai il deploy
   (**Deployments → ⋯ → Redeploy**).

Le variabili d'ambiente **non passano da GitHub**: restano dove sono, su
Vercel, e valgono per ogni nuova pubblicazione.

## 7. Da ora in poi: come si lavora

1. Modifichi i file nella cartella (o te li consegno io).
2. GitHub Desktop mostra cosa è cambiato. Scrivi un **Summary** (per esempio
   «Nuovi cartelli in Beta») → **Commit to main** → **Push origin**.
3. Su GitHub partono i test; su Vercel parte la pubblicazione (1-2 minuti).
   Nella scheda **Deployments** di Vercel vedi quando è online.

Vercel pubblica anche se un test fallisce: prima di annunciare una novità
guarda che su GitHub la spunta sia **verde**. Se una pubblicazione va male,
su Vercel → **Deployments** → la versione precedente → **⋯ → Promote to
Production** la rimette online in un attimo.

**Se vuoi provare una modifica prima di pubblicarla:** in GitHub Desktop
**Current branch → New branch** (es. `prova-beta`), fai commit e **Publish
branch**. Vercel crea un indirizzo di anteprima solo per quel ramo, e i test
partono aprendo una **Pull request** verso `main`. Quando ti convince,
unisci la Pull request su GitHub: va in produzione.

---

## Se una chiave finisce su GitHub per sbaglio

Considerala pubblica anche se il repository è privato, e cancellare il file
dopo non basta (resta nella storia):

- **`ADMIN_PASSWORD`**: cambiala su Vercel e rifai il deploy. Nessun danno.
- **Token di Upstash**: rigeneralo su Upstash (o da Vercel → Storage) e rifai
  il deploy.
- **`CODE_SECRET`**: cambiarla invalida la verifica dei codici già emessi.
  Valuta con calma: se il repository è privato e nessun altro vi ha accesso,
  il rischio è basso; se è stato condiviso o reso pubblico, cambiala e
  verifica a mano i codici vecchi che ti arrivano.

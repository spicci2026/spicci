# Quante persone entrano in Spicci, e cosa fanno

Due strumenti separati: il **conteggio anonimo degli ingressi**, per tutti e senza cookie, e **Google Analytics 4**, solo per chi accetta. Non si sommano: il primo dice quanti entrano, il secondo cosa fa chi ha accettato.

# Conteggio anonimo degli ingressi (GoatCounter)

Chiesto dal titolare il 2 gennaio 2027 ("contare tutti quelli che entrano nel sito"). Google Analytics vede solo chi accetta i cookie; questo conta anche gli altri.

## Accendere e spegnere
1. Il titolare crea l'account su https://www.goatcounter.com/signup con l'indirizzo del sito (info@spiccibonus.it). Le condizioni del servizio chiedono che lo faccia una persona, non un programma. La password non va scritta qui né in chat.
2. In `strumenti/sito.json`, campo `conteggio`, va il nome dell'account (per `https://spicci.goatcounter.com` si scrive `spicci`). Poi si alza la lettera in `sw.js`, `node strumenti/genera-pagine.mjs`, `node strumenti/verifica.mjs`, pubblicazione.
3. Per spegnere si svuota il campo e si rifà il punto 2. Spento, non parte nessuna richiesta e privacy e cookie non ne parlano: la verifica controlla che testi e interruttore vadano d'accordo.

Se il sito si vende, l'account passa all'acquirente cambiando email e password, oppure l'acquirente ne crea uno suo e si cambia il nome nel campo.

## Cosa parte, e cosa no
- Per ogni pagina pubblica aperta, home compresa: indirizzo pubblico (il `canonical`, mai quello scritto nella barra), titolo, dominio di provenienza (`https://l.instagram.com`, mai il percorso). Un indirizzo inesistente diventa `/pagina-non-trovata`.
- Se la visita comincia da fuori, in più un evento `ingressi`. Passare da una pagina all'altra di Spicci non lo ripete.
- Mai: risposte del profilo, Comune, età, parametri dell'indirizzo (`utm_…`, `fbclid`), ricerche, filtri, promemoria, condivisioni. Nessun cookie, niente scritto nel browser, nessuno script del servizio: solo una richiesta fatta da `sito.js`.
- Il servizio riceve, come ogni sito, indirizzo IP e tipo di browser. Li tiene in memoria per circa 8 ore per non contare due volte la stessa visita, ne ricava Paese, browser e sistema, e salva solo totali per ora e per giorno. Dati in Finlandia e in Germania, gestore in Irlanda (https://www.goatcounter.com/help/privacy). Nelle impostazioni del servizio la voce "Individual pageviews" è spenta di partenza e **deve restare spenta**: è quello che dice l'informativa.

## Leggere i numeri
- Riga `ingressi`: quante visite cominciano, per ora, giorno, settimana o mese. È il numero da guardare.
- Ogni altra riga è una pagina. Quella di un annuncio (`/aiuti/…`) dice quanti ci sono arrivati. Toccandola si vede da dove.
- Il totale generale somma tutte le righe, pagina per pagina: non è il numero di chi entra.
- In italiano: impostazioni dell'utente, voce "Language".
- È un conto di visite, non di persone: chi torna il giorno dopo conta di nuovo. Il numero vero è un po' più alto, perché restano fuori chi blocca questi servizi, chi ha Global Privacy Control, chi si è escluso e chi usa l'app installata, e perché due telefoni uguali sulla stessa rete possono sembrare uno solo.
- Per non contare le proprie visite: aprire `cookie.html` da ogni dispositivo e toccare "Non contare le mie visite" (chiave `spicci-nonconta`, resta su quel browser).

## Perché senza consenso
Il conteggio non scrive né legge identificativi sul dispositivo, riguarda un solo sito, produce solo totali e non viene incrociato con altri dati. La base giuridica indicata nell'informativa è il legittimo interesse (art. 6.1.f GDPR), con opposizione in un tocco. Il punto meno certo è l'indirizzo IP: le linee guida del Garante del 10 giugno 2021 ammettono le statistiche senza consenso se sono aggregate, riguardano un solo sito e, quando il servizio è di terzi, se almeno l'ultima parte dell'IP è mascherata; GoatCounter non lo salva, ma lo riceve intero. Non è un parere legale: se cambiano le regole del Garante, o se il titolare vuole un contratto sul trattamento dei dati (GoatCounter non ne pubblica uno), si può passare a un servizio europeo a pagamento cambiando solo l'indirizzo in `sito.js` e il nome nelle informative.

# Statistiche facoltative (Google Analytics 4)

Dal 15 dicembre 2026, su decisione del titolare, le statistiche del sito usano **Google Analytics 4** (proprietà "spiccibonus.it", stream "Sito Spicci", ID di misurazione `G-PF66EELP9N`, account Google del sito info@spiccibonus.it). Sostituiscono il contatore "sp1" su stat.spiccibonus.it, mai messo in servizio.

## Come funziona
- L'ID sta solo in `strumenti/sito.json` (campo `ga4`). `node strumenti/genera-pagine.mjs` lo copia in `sito-config.js` con il criterio `ga1` e aggiorna privacy e cookie policy. Con `ga4` vuoto le statistiche sono spente e il banner non chiede nulla.
- `sito.js` carica `gtag.js` **solo dopo** "Accetta statistiche" nel banner. Consent Mode v2: `analytics_storage` concesso, `ad_storage`, `ad_user_data` e `ad_personalization` sempre negati. Google Signals e personalizzazione degli annunci disattivati.
- **Mai** nella schermata dell'app (`index.html`, `data-pagina="app"`), nell'app installata, nei frame, con Global Privacy Control, nelle pagine cookie/privacy/termini/404.
- Il codice di Spicci genera una sola `page_view` per documento visibile, con titolo e indirizzo della pagina pubblica **senza parametri né frammento**. Per la provenienza imposta solo l’origine HTTP o HTTPS. Le misurazioni automatiche dello stream di Google vanno controllate separatamente.
- `sp_apri_ente` conta un clic sul link ufficiale HTTPS esterno di una scheda in `bonus/`. Il generatore lo identifica con `data-sp-ente` e `target="_blank"`. Il conteggio indica un clic, senza confermare la presentazione o l’accoglimento della domanda. Non sommarlo all’evento automatico `click` di Google.
- `sp_contatto_pro` conta l’apertura del collegamento email Pro. I due eventi personalizzati sono privi di parametri aggiuntivi. Non inviamo eventi di ricerca, compilazione del profilo, scelta dei filtri o salvataggio dei promemoria.
- Dall'1 gennaio 2027 la prima richiesta è una striscia in basso che non blocca la pagina. Dati raccolti, eventi e versione dell'informativa non sono cambiati, quindi chi aveva già scelto non rivede la domanda.
- Le pagine delle campagne (`aiuti/`) si misurano come le altre: una `page_view` per visita, con il loro indirizzo. Ogni annuncio ha la sua pagina, quindi l'indirizzo dice già da quale annuncio arriva la visita, senza sigle nell'indirizzo. Vedi `strumenti/campagne.md`.
- Scelta salvata nel browser (`spicci-consenso`, versione `ga1`, informativa `2026-12-15.2`) per sei mesi. Alla revoca o alla scadenza: consenso negato, `ga-disable-<ID>` e cancellazione dei cookie `_ga` e `_ga_*`.

## Impostazioni nella proprietà Google Analytics (da fare una volta, dal titolare)
- Amministrazione → Raccolta e conservazione dei dati → Conservazione dei dati: **14 mesi** (è quanto dice l'informativa).
- Amministrazione → Raccolta e conservazione dei dati → Google Signals: **disattivato**.

## Controlli
`node strumenti/verifica.mjs` esegue `strumenti/verifica-statistiche.mjs` senza rete. I test coprono rifiuto, X ed Esc, accettazione, assenza di parametri privati, clic ammessi ed esclusi, revoca e nuova accettazione anche tra schede, cancellazione dei cookie, memoria bloccata, scadenza, informativa cambiata, pagine escluse e app.

Prima di aumentare la spesa, controllare su un dispositivo di prova il traffico del browser e gli eventi ricevuti nella proprietà GA4. I test locali controllano la coda dei comandi e il caricamento richiesto dal sito. Non verificano la ricezione su Google, le impostazioni dello stream o l’attribuzione degli annunci.

1. In una nuova sessione, rifiutare le statistiche e aprire una scheda. Nessuna richiesta a Google Analytics o Tag Manager deve partire.
2. Accettare, aprire una scheda e seguire il link ufficiale una volta. Controllare una sola visualizzazione della scheda e un solo `sp_apri_ente`. Verificare che misurazione avanzata, ricerca sul sito e interazioni con moduli non inviino contenuti o parametri dei filtri.
3. Revocare e riprovare dalla scheda già aperta. Controllare che cessino gli invii e che i cookie `_ga` e `_ga_*` siano rimossi.
4. Confrontare i clic ufficiali con le visite alle pagine di destinazione per cui è stato dato il consenso. Il costo per clic della campagna va letto nella piattaforma pubblicitaria. Le visite rilevate da GA4 non coprono chi rifiuta o usa l’app: per il totale vale il conteggio anonimo.

Il conteggio anonimo ha prove sue (punto 4b): conta una volta sola chi rifiuta e chi accetta, non porta con sé dati privati, non scrive niente, resta fermo per app, frame, Global Privacy Control, robot ed esclusi, e da spento non manda nulla.

## Per cambiare
Nuove finalità, nuovi eventi o parametri richiedono: nuova versione del criterio e dell'informativa in `sito.js` e in `genera-pagine.mjs`, testi di privacy e cookie aggiornati, test aggiornati, approvazione del titolare. AdSense resta spento finché il titolare non lo approva (servirà una gestione del consenso pubblicitario certificata).

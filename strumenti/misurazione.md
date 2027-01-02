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
- `sito.js` carica `gtag.js` **solo dopo** "Accetta statistiche". Consent Mode v2: `analytics_storage` concesso, `ad_storage`, `ad_user_data` e `ad_personalization` sempre negati. Google Signals e personalizzazione degli annunci disattivati.
- **Mai** nell'app installata, nei frame di altri siti, con Global Privacy Control, nelle pagine cookie/privacy/termini/404 e nelle pagine dei momenti difficili (segno `spicci-riservata`: lì non compare nemmeno la richiesta sui cookie).
- Nella schermata dell'app (`index.html`) il programma di Google **non si carica mai**. I passi fatti lì passano dal ponte (vedi sotto).
- Il codice di Spicci genera una sola `page_view` per documento visibile, con titolo e indirizzo della pagina pubblica **senza parametri né frammento**. Per la provenienza imposta solo l'origine HTTP o HTTPS. Le misurazioni automatiche dello stream di Google vanno controllate separatamente.
- Le pagine delle campagne (`aiuti/`) si misurano come le altre: ogni annuncio ha la sua pagina, quindi l'indirizzo dice già da quale annuncio arriva la visita, senza sigle nell'indirizzo. Vedi `strumenti/campagne.md`.
- La prima richiesta è una striscia in basso che non blocca la pagina. Scelta salvata nel browser (`spicci-consenso`, versione `ga1`, informativa `2027-01-02.1`) per sei mesi. Alla revoca o alla scadenza: consenso negato, `ga-disable-<ID>` e cancellazione dei cookie `_ga` e `_ga_*`.

## Passi fatti (dal 2 gennaio 2027)
Chiesti dal titolare ("traccia 4 eventi chiave prima di scalare budget": scelta della Regione, scelta della categoria, apertura del dettaglio, clic sul sito ufficiale, più salvataggio e promemoria). Sono sette eventi, **tutti senza parametri**: dicono che il passo è avvenuto, mai quale zona, categoria o bonus, mai una risposta del profilo.

| Evento | Quando parte | Dove |
|---|---|---|
| `sp_sceglie_zona` | la persona scrive il Comune o sceglie la Regione (una volta per pagina) | app, pagine per gli annunci, filtri di temi e Regioni |
| `sp_sceglie_categoria` | sceglie "Cosa ti serve" o una categoria nei filtri (una volta per pagina) | app, filtri |
| `sp_apri_dettaglio` | apre "Come averlo" nell'app; sul sito, la pagina di un bonus | app, `bonus/` |
| `sp_apri_ente` | tocca il link al sito ufficiale | app, `bonus/` |
| `sp_salva` | salva un bonus con la stella o spunta il primo passo fatto | app, `bonus/` |
| `sp_promemoria` | aggiunge una scadenza al calendario | app, `bonus/`, `scadenze.html` |
| `sp_condividi` | tocca "Condividi" | app, `bonus/` |

Resta `sp_contatto_pro` (apertura dell'email nella pagina Pro).

- Le pagine non inviano niente: lanciano un segnale interno (`spicci-passo`). Solo `sito.js` decide se contarlo: serve il consenso, il segnale non deve venire da una parte con `data-riservata` (momenti difficili), zona e categoria contano una volta per pagina, al massimo 40 passi per pagina. I passi prima del consenso vengono scartati e non consumano questi limiti. Se ripeti una scelta dopo aver accettato, conta solo la nuova azione. La revoca elimina i passi ancora in attesa nel ponte.
- **Il ponte.** Nella schermata dell'app il programma di Google non si carica: con il consenso (dato su una pagina pubblica) l'app apre `misura.html` in un riquadro nascosto dello stesso sito. Il ponte riceve solo il nome del passo, da un elenco fisso, e lo passa a Google con l'indirizzo `https://spiccibonus.it/`. Non vede il modulo, le risposte, le schede aperte. Nell'app la richiesta sui cookie non compare: lì si contano solo i passi di chi ha già accettato.
- Chi aveva accettato prima del 2 gennaio 2027 rivede la richiesta: l'informativa è cambiata (versione `2027-01-02.1`). Chi aveva rifiutato non viene disturbato fino alla scadenza dei sei mesi.
- Che cosa **non** si può sapere, per scelta: quale bonus viene salvato o condiviso di più dentro l'app. Sul sito si vede dalle pagine: `sp_condividi`, `sp_promemoria` e `sp_apri_ente` arrivano con l'indirizzo della pagina `bonus/…` da cui partono. Per avere il nome anche dall'app servono la richiesta del titolare, una nuova informativa e testi aggiornati.

## Impostazioni nella proprietà Google Analytics (da fare una volta, dal titolare)
- Amministrazione → Raccolta e conservazione dei dati → Conservazione dei dati: **14 mesi** (è quanto dice l'informativa).
- Amministrazione → Raccolta e conservazione dei dati → Google Signals: **disattivato**.
- Amministrazione → Visualizzazione dei dati → Eventi: dopo un giorno o due di traffico compaiono gli eventi `sp_…`. Segna come **evento chiave** `sp_apri_ente` (è il risultato che conta: la persona va sul sito dell'ente) e, se vuoi un secondo traguardo, `sp_salva`.
- Esplora → Esplorazione imbuto: passi `page_view` → `sp_sceglie_zona` → `sp_apri_dettaglio` → `sp_apri_ente`. Dice in quale passo si perde più gente. Come leggerlo e quando intervenire: `strumenti/decidere-dai-dati.md`.

## Controlli
`node strumenti/verifica.mjs` esegue `strumenti/verifica-statistiche.mjs` senza rete. I test coprono rifiuto, X ed Esc, accettazione, assenza di parametri privati, clic ammessi ed esclusi, revoca e nuova accettazione anche tra schede, cancellazione dei cookie, memoria bloccata, scadenza, informativa cambiata, pagine escluse e app. Per i passi fatti (punto 4c): niente senza consenso, nessun parametro, niente dalle parti riservate, zona e categoria una volta sola, il ponte accetta solo i nomi dell'elenco e solo dalla pagina che lo ha aperto.

Prima di aumentare la spesa, controllare su un dispositivo di prova il traffico del browser e gli eventi ricevuti nella proprietà GA4. I test locali controllano la coda dei comandi e il caricamento richiesto dal sito. Non verificano la ricezione su Google, le impostazioni dello stream o l'attribuzione degli annunci.

1. In una nuova sessione, rifiutare le statistiche, aprire una scheda e fare una ricerca nell'app. Nessuna richiesta a Google Analytics o Tag Manager deve partire.
2. Accettare su una pagina pubblica, aprire una scheda e seguire il link ufficiale una volta. In Amministrazione → DebugView (o in Rapporti → Tempo reale) devono comparire una visualizzazione, un `sp_apri_dettaglio` e un `sp_apri_ente`, senza parametri oltre a quelli standard di Google.
3. Con il consenso dato, fare una ricerca nell'app: devono comparire `sp_sceglie_zona`, `sp_sceglie_categoria` e, aprendo "Come averlo", `sp_apri_dettaglio`, tutti con l'indirizzo `https://spiccibonus.it/`. Aprendo "Momenti difficili" non deve comparire niente.
4. Revocare e riprovare dalla scheda già aperta. Controllare che cessino gli invii e che i cookie `_ga` e `_ga_*` siano rimossi.
5. Confrontare i clic ufficiali con le visite alle pagine di destinazione per cui è stato dato il consenso. Il costo per clic della campagna va letto nella piattaforma pubblicitaria. Le visite rilevate da GA4 non coprono chi rifiuta o usa l'app installata: per il totale vale il conteggio anonimo.

Il conteggio anonimo ha prove sue (punto 4b): conta una volta sola chi rifiuta e chi accetta, non porta con sé dati privati, non scrive niente, resta fermo per app, frame, Global Privacy Control, robot ed esclusi, e da spento non manda nulla.

## Per cambiare
Nuove finalità, nuovi eventi, un parametro o un'altra destinazione richiedono: la richiesta del titolare, una nuova versione dell'informativa in `sito.js` (`INFORMATIVA`: chi aveva accettato viene richiesto di nuovo), testi di privacy e cookie aggiornati in `genera-pagine.mjs`, test aggiornati. AdSense resta spento finché il titolare non lo approva (servirà una gestione del consenso pubblicitario certificata).

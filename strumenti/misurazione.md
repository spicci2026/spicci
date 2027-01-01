# Statistiche facoltative di Spicci (Google Analytics 4)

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
4. Confrontare i clic ufficiali con le visite alle pagine di destinazione per cui è stato dato il consenso. Il costo per clic della campagna va letto nella piattaforma pubblicitaria. Le visite rilevate da GA4 non coprono chi rifiuta o usa l’app.

## Per cambiare
Nuove finalità, nuovi eventi o parametri richiedono: nuova versione del criterio e dell'informativa in `sito.js` e in `genera-pagine.mjs`, testi di privacy e cookie aggiornati, test aggiornati, approvazione del titolare. AdSense resta spento finché il titolare non lo approva (servirà una gestione del consenso pubblicitario certificata).

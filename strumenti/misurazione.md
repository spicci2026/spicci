# Statistiche facoltative di Spicci (Google Analytics 4)

Dal 15 dicembre 2026, su decisione del titolare, le statistiche del sito usano **Google Analytics 4** (proprietà "spiccibonus.it", stream "Sito Spicci", ID di misurazione `G-PF66EELP9N`, account Google del sito info@spiccibonus.it). Sostituiscono il contatore "sp1" su stat.spiccibonus.it, mai messo in servizio.

## Come funziona
- L'ID sta solo in `strumenti/sito.json` (campo `ga4`). `node strumenti/genera-pagine.mjs` lo copia in `sito-config.js` con il criterio `ga1` e aggiorna privacy e cookie policy. Con `ga4` vuoto le statistiche sono spente e il banner non chiede nulla.
- `sito.js` carica `gtag.js` **solo dopo** "Accetta statistiche" nel banner. Consent Mode v2: `analytics_storage` concesso, `ad_storage`, `ad_user_data` e `ad_personalization` sempre negati. Google Signals e personalizzazione degli annunci disattivati.
- **Mai** nella schermata dell'app (`index.html`, `data-pagina="app"`), nell'app installata, nei frame, con Global Privacy Control, nelle pagine cookie/privacy/termini/404.
- Si invia solo l'indirizzo della pagina **senza parametri né frammento** e il titolo, più tre eventi senza parametri: `sp_apri_ente` (clic verso il sito ufficiale da una scheda), `sp_contatto_pro` (email Pro), `sp_ricerca_completata` (oggi non usato, perché la ricerca avviene nell'app). Mai dati del profilo.
- Scelta salvata nel browser (`spicci-consenso`, versione `ga1`, informativa `2026-12-15.2`) per sei mesi. Alla revoca o alla scadenza: consenso negato, `ga-disable-<ID>` e cancellazione dei cookie `_ga` e `_ga_*`.

## Impostazioni nella proprietà Google Analytics (da fare una volta, dal titolare)
- Amministrazione → Raccolta e conservazione dei dati → Conservazione dei dati: **14 mesi** (è quanto dice l'informativa).
- Amministrazione → Raccolta e conservazione dei dati → Google Signals: **disattivato**.

## Controlli
`node strumenti/verifica.mjs` esegue `strumenti/verifica-statistiche.mjs`, che prova senza rete: nessun invio prima della scelta, rifiuto e X, accettazione (un solo caricamento, pubblicità negata, indirizzo senza parametri), revoca con cancellazione dei cookie, scadenza, informativa cambiata, pagine escluse e app.

## Per cambiare
Nuove finalità, nuovi eventi o parametri richiedono: nuova versione del criterio e dell'informativa in `sito.js` e in `genera-pagine.mjs`, testi di privacy e cookie aggiornati, test aggiornati, approvazione del titolare. AdSense resta spento finché il titolare non lo approva (servirà una gestione del consenso pubblicitario certificata).

# Statistiche facoltative di Spicci

Dal 15 dicembre 2026 è autorizzata la sola misura aggregata sp1 sul web, dopo accettazione del visitatore. Sponsor disattivati. La versione delle scelte è 2026-12-15.1. La pagina cookie permette la revoca diretta. La prova in isolamento del database con dati sintetici è distinta dal ripristino di un backup del fornitore. La mancanza di dati non equivale a zero visite. Nessun servizio di terzi va inserito nei campi storici ga4 o adsense. L'app installata resta esclusa.

## Attivazione controllata

1. Verificare e documentare proprietà di stat.spiccibonus.it, TLS e funzionamento di /salute, backup e ripristino, accessi, log di sistema, accordi con i fornitori, informative e prova del consenso. Conservare il verbale di collaudo fuori dal repository. La preferenza locale da sola non fornisce al gestore un registro centrale dei consensi.
2. Solo dopo l'approvazione del titolare, impostare la proprietà JSON `"statisticheApprovate": "sp1"` in `strumenti/sito.json`. Adeguare nel generatore la versione delle informative alla data effettiva. Incrementare la versione della cache in `sw.js`. Non pubblicare segreti, indirizzi di amministrazione o esportazioni.
3. Dalla radice eseguire `node strumenti/genera-pagine.mjs` e `node strumenti/verifica.mjs`. Controllare le modifiche a configurazione e informative. Pubblicare insieme. Verificare su browser pulito rifiuto, chiusura, accettazione, due schede, revoca e app. Controllare che il solo POST dopo accettazione non includa Referer, cookie, testo o URL della scheda.
4. Per sospendere rimuovere la proprietà, rigenerare, aggiornare la cache, rieseguire le prove e pubblicare. In caso di urgenza fermare anche il servizio ricevente per le schede rimaste aperte. Se cambia la finalità aggiornare versione, informative, interfaccia e test prima di una nuova scelta.

## Criteri sp1

- Scelta nel browser valida sei mesi di calendario. Alla prima richiesta la X equivale a un rifiuto. Sono escluse le pagine informative sulla privacy, cookie, termini ed errore, i frame, l'app e GPC.
- I parametri ammessi sono v, e, browser, visita, ritorno, prima_ricerca, primo_ente, percorso e fonte. Il server somma contatori giornalieri. Nessun identificativo del browser e nessuna variabile del profilo.
- Browser mensile stimato al primo evento consentito del mese, fuso di Roma. Nuova visita dopo almeno 30 minuti di inattività o cambio mese. Visita di ritorno se sono trascorsi da 30 minuti a 30 giorni. La fonte è generale e solo all'inizio della visita. Diretto comprende anche origine non disponibile o interna.
- Il rapporto percorsi / prime ricerche misura le visite con almeno un clic verso un ente dopo la ricerca tra le visite con ricerca. Un clic Pro indica apertura del collegamento email. Le metriche escludono l'effettivo invio di email o domande.
- Consenso, cancellazioni, dispositivi, orologi, schede concorrenti, blocchi, bot ed errori di rete influenzano le stime. Non sommare browser mensili come persone distinte. Segnalare mesi incompleti e periodi di guasto. Riconciliare i dati con fonti indipendenti. Non trasferire profili o singole richieste a terzi.

## Controllo dei cambiamenti

La statistica di base conta le aperture e i clic in totale. Non offre una classifica. Non aggiungere URL, query, dati del profilo o identificatori. Il server sp1 rifiuta i campi aggiuntivi. Una classifica richiede un protocollo compatibile e il collaudo del ricevitore prima della pubblicazione. Conservare una copia della versione del testo e dei test corrispondenti. L’emissione di una richiesta non prova la consegna né l’identità del visitatore.

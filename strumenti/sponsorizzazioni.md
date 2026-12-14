# Spazi sponsorizzati di Spicci

L’unica configurazione iniziale è `{"attiva": false}` in `strumenti/sponsor.json`. La pagina pubblicita.html accoglie proposte senza prenotare spazi. La pubblicazione di un annuncio richiede una campagna concreta e l’approvazione del titolare. L’offerta non comprende accesso a dati, liste, richieste o recapiti. Nessun pixel o accesso alle statistiche del sito è incluso.

## Una campagna alla volta

- Definisci nome pubblico dello sponsor, periodo, prezzo fisso, contenuto, pagina, link, approvazione, prova di esposizione, esclusioni e gestione delle interruzioni. Verifica diritti, condizioni fiscali e contrattuali, uso dell’hosting e informative prima del lancio. Tieni il contratto fuori dal repository.
- Spicci ospita il messaggio sul proprio sito. Tutti i visitatori della stessa pagina che lo autorizzano vedono la stessa proposta. Nessun inserimento nel questionario, nei risultati personali, nelle singole schede, nelle pagine comunali o nell’app installata.
- Accetta solo indirizzi HTTPS verificati direttamente, senza accorciatori, parametri, reindirizzamenti di tracciamento, richieste di pagamento per ottenere un bonus o moduli che simulano gli enti. Controlla manualmente anche la destinazione finale e ripeti il controllo durante la campagna.
- Le pagine ammesse sono `/bonus/`, `/regioni/`, `/scadenze.html` e le pagine regionali presenti nell’indice. Lo spazio è in fondo alla pagina. Non si acquista priorità nei risultati.
- La preferenza locale facoltativa è distinta dalle statistiche. La X rifiuta le nuove richieste. Se il messaggio cambia, un’accettazione precedente non vale per il nuovo annuncio. Il rifiuto resta valido sei mesi. Per pubblicità personalizzata di terzi serve un progetto separato con verifica dei fornitori e degli obblighi applicabili.

## Formato di collaudo

Usa solo in una copia di prova, con orari UTC e fine esclusiva. Le date sotto sono fittizie. Il campo attiva deve rimanere falso in produzione fino all’approvazione. Non includere altri campi.

```json
{
  "attiva": false,
  "tipo": "contesto-1",
  "nome": "Inserzionista di esempio",
  "titolo": "Esempio di spazio pubblicitario",
  "testo": "Testo breve e riconoscibile, distinto dalle informazioni sui bonus.",
  "sito": "https://example.org/",
  "dal": "2027-01-01T00:00:00Z",
  "fino": "2027-02-01T00:00:00Z",
  "pagine": ["/scadenze.html"]
}
```

Aggiorna la data delle informative, incrementa la versione di sw.js, esegui `node strumenti/genera-pagine.mjs` e `node strumenti/verifica.mjs`. Rivedi le differenze. Prova dispositivo mobile, navigazione da tastiera, rifiuto, revoca, consenso parziale e app. Verifica che il solo caricamento del sito non invii richieste allo sponsor e che il suo link non trasmetta il referrer. Conserva una prova di pubblicazione datata e privata. Non promettere impressioni, clic o risultati commerciali senza misurarli.

## Chiusura

Il codice usa l’orologio del dispositivo per togliere il messaggio alla fine della finestra. Alla scadenza o per sospendere anticipatamente, ripristina `{"attiva": false}`, aggiorna la cache, rigenera, verifica e pubblica. Controlla la produzione e i dispositivi con cache. Versioni offline e schede già aperte possono richiedere un aggiornamento. Conserva separatamente fatture, compensi e rapporti concordati.

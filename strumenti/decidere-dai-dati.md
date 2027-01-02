# Decidere dai dati, non a sensazione

Punto 14 del piano del titolare del 2 gennaio 2027: confrontare le pagine per gli annunci, guardare quanti se ne vanno subito da telefono, capire quali bonus vengono salvati o condivisi di più, e tagliare o spostare in fondo ciò che confonde.

Questa pagina dice **quali numeri guardare, dove si leggono e che cosa fare quando escono**. Le soglie sono un punto di partenza ragionato, non una legge: dopo il primo mese di traffico vanno riviste con i numeri veri di Spicci, e la revisione va scritta qui.

## Prima regola: niente decisioni con pochi numeri
- Una pagina si giudica con **almeno 100 visite** e **almeno 14 giorni** di dati. Sotto, si aspetta.
- Si confrontano solo cose simili: due pagine per gli annunci tra loro, non una pagina per gli annunci con la pagina di un bonus.
- Google Analytics vede solo chi ha accettato le statistiche. Le percentuali (quanti fanno un passo su quanti entrano) restano buone; i totali no. Per i totali vale il conteggio anonimo (`strumenti/misurazione.md`).
- Una modifica alla volta. Se cambiano insieme titolo, annuncio e pagina non si sa che cosa ha funzionato.

## I quattro numeri

### 1. Quale pagina per gli annunci funziona
**Che cosa**: su 100 persone che aprono una pagina `aiuti/…`, quante scrivono il Comune e partono con la ricerca.

**Dove**: Google Analytics → Esplora → Forma libera. Righe: "Percorso pagina". Valori: "Conteggio eventi". Colonne: "Nome evento", tenendo solo `page_view` e `sp_sceglie_zona`. Filtro: il percorso contiene `/aiuti/`. La quota è `sp_sceglie_zona` diviso `page_view`, pagina per pagina.

**Che cosa fare**
- Calcola la quota di ogni pagina con almeno 100 visite e trova quella di mezzo (la mediana).
- Pagina **sopra una volta e mezza** la mediana: è quella su cui spostare il budget.
- Pagina **sotto la metà** della mediana: l'annuncio promette una cosa che la pagina non mostra subito. Confronta le parole dell'annuncio con il titolo della pagina e con "Aperti adesso". Se in quella Regione ci sono pochi aiuti aperti, ferma l'annuncio: la pagina non si tocca (un altro annuncio può ancora puntarci).
- Tutte le pagine basse allo stesso modo: il problema non è la pagina ma chi arriva. Si rivede il pubblico dell'annuncio, non il sito.

### 2. Chi se ne va subito, da telefono
**Che cosa**: la "frequenza di rimbalzo" di Google Analytics, cioè le visite che durano meno di 10 secondi, senza una seconda pagina e senza un evento chiave. È il contrario del "tasso di coinvolgimento".

**Dove**: Rapporti → Coinvolgimento → Pagina di destinazione. Con la matita in alto a destra si aggiungono le metriche "Tasso di coinvolgimento" e "Frequenza di rimbalzo" (di base non ci sono). Poi "Aggiungi confronto": Categoria del dispositivo uguale a `mobile`, e un secondo confronto con `desktop`.

**Che cosa fare**
- Telefono **più di 10 punti peggio** del computer sulla stessa pagina, con almeno 100 visite da telefono: apri quella pagina su un telefono vero, con una mano sola. Di solito è qualcosa che non si vede senza scorrere. Poi fai la prova con una persona (`strumenti/prove-con-persone.md`).
- Rimbalzo alto **su tutte le pagine di un annuncio**, telefono e computer: l'annuncio porta persone a cui la pagina non serve.
- Rimbalzo alto sulla pagina di un bonus **ma molti clic sul sito ufficiale**: va bene così. La persona ha trovato quello che cercava ed è andata dall'ente. Per questo `sp_apri_ente` va segnato come evento chiave: quelle visite smettono di contare come rimbalzi.

### 3. Dove si perde la gente
**Che cosa**: l'imbuto in quattro passi. Entra → sceglie la zona → apre un dettaglio → va sul sito ufficiale.

**Dove**: Esplora → Esplorazione imbuto. Passi: `page_view`, `sp_sceglie_zona`, `sp_apri_dettaglio`, `sp_apri_ente`. Da leggere una volta per tutto il sito e una volta solo da telefono.

**Che cosa fare**: si lavora **solo sul passo dove si perde più gente**.

| Il salto più grande è | Vuol dire | Si guarda |
|---|---|---|
| da "entra" a "sceglie la zona" | la prima schermata non convince o il campo non si vede | prima schermata, titolo, pulsante, pagine per gli annunci |
| da "zona" a "apre un dettaglio" | i risultati non sembrano fatti per quella persona | l'ordine in "Per te", le situazioni proposte in cima, i riassunti delle schede (campo `b`) |
| da "dettaglio" a "sito ufficiale" | la scheda non fa venire voglia di fare il passo | i passi in `todo`, i documenti, il riquadro di verifica |

### 4. Quali bonus interessano di più
**Che cosa**: per ogni pagina `bonus/…`, quanti clic sul sito ufficiale, quante condivisioni, quanti promemoria, quanti passi spuntati.

**Dove**: Esplora → Forma libera. Righe: "Percorso pagina". Colonne: "Nome evento" (`sp_apri_ente`, `sp_condividi`, `sp_promemoria`, `sp_salva`). Filtro: il percorso contiene `/bonus/`.

**Che cosa fare**
- I **primi dieci** per clic sul sito ufficiale: sono i bonus da tenere più aggiornati (riaprire la pagina ufficiale, campo `v`), i candidati per gli annunci e per il campo `top`.
- Un bonus **molto condiviso ma con pochi clic** sul sito ufficiale: interessa, ma la scheda non basta a fare il passo. Si rilegge il campo `todo`.
- Una pagina con **molte visite e nessun clic** in 30 giorni: o il bando è chiuso (si controlla la fonte), o il link porta a una pagina che non parla di quel bonus, o il titolo promette altro.
- Quello che succede **dentro l'app** qui non si vede bonus per bonus: per scelta, dall'app arriva solo il fatto che un passo è avvenuto, senza il nome. Vedi sotto.

## "Taglia o sposta in fondo ciò che confonde"
Si toglie o si sposta qualcosa solo se lo dicono **due segnali insieme**: un numero di questa pagina e almeno due persone su cinque nelle prove dal vivo. Uno solo dei due non basta.
- **Sezioni dell'app** (Controllo lampo, Regioni, Imprese e le altre): che cosa viene aperto dentro l'app non si misura. Decidono le prove con le persone e le richieste che arrivano.
- **Pagine pubbliche**: Rapporti → Coinvolgimento → Pagine e schermate dice quali non apre nessuno. Una pagina generata che in 90 giorni ha meno di 10 visite non si cancella (può servire a Google e agli annunci): si toglie dai menu se ci sta.
- **Prima schermata, ordine dei risultati, pagine per gli annunci**: si cambiano solo con un numero di questa pagina, una prova con le persone o una richiesta del titolare. Ogni modifica va nel registro con il numero che l'ha motivata e con quello atteso dopo.

## Che cosa non si può sapere, e perché
- Quale Comune, quale bisogno, quale età: mai. Le risposte restano sul dispositivo.
- Quale bonus viene salvato o condiviso **dentro l'app**: no, solo quante volte in tutto. Sulle pagine pubbliche sì, perché l'evento arriva con l'indirizzo della pagina.
- Da quale annuncio arriva chi poi va sul sito ufficiale dall'app: no. Si vede fino a "ha scritto il Comune" sulla pagina dell'annuncio.

Per sapere di più (per esempio il nome del bonus anche dall'app) servono la richiesta del titolare, una nuova informativa e una nuova domanda sui cookie a chi aveva già accettato: `strumenti/misurazione.md`, "Per cambiare".

## Ogni mese, in mezz'ora
1. Numero 3 (l'imbuto): dov'è il salto più grande? È lo stesso del mese scorso?
2. Numero 1: c'è una pagina per gli annunci da spingere o un annuncio da fermare?
3. Numero 2: c'è una pagina che da telefono va molto peggio?
4. Numero 4: i primi dieci bonus sono stati riaperti sulla fonte ufficiale nell'ultimo mese?
5. Una riga in `strumenti/registro.md`: che cosa dicevano i numeri e che cosa si è deciso, anche se la decisione è "niente".

I numeri si possono anche dare a Claude: un'esportazione dei rapporti (in alto a destra, "Condividi questo rapporto" → "Scarica il file") oppure, se è collegato, il connettore di Google Analytics. Claude legge, propone e scrive la riga nel registro; la decisione resta del titolare.

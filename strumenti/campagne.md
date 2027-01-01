# Pagine per gli annunci

Dall'1 gennaio 2027 (richiesta del titolare) il sito ha una pagina di arrivo per ogni tema e Regione con abbastanza aiuti. Titolo uguale all'annuncio, niente menu, una sola cosa da fare: scrivere Comune ed età. Nell'app il primo passo è già compilato.

## Quale indirizzo usare
- Un tema in una Regione: `https://spiccibonus.it/aiuti/affitto-e-bollette-emilia-romagna.html`
- Un tema in tutta Italia: `https://spiccibonus.it/aiuti/affitto-e-bollette.html`
- L'elenco completo, per Regione: `https://spiccibonus.it/aiuti/`
- Un bonus solo: la sua pagina in `bonus/`. Ha già importo, requisiti, documenti e pulsante verso l'ente.

Temi: affitto-e-bollette, famiglia-e-figli, scuola-e-universita, lavoro-e-disoccupati, salute-e-assistenza, pensionati-e-over-65, partite-iva-e-imprese, auto-e-trasporti, prima-casa-e-lavori. Le Regioni sono scritte come nell'indirizzo delle pagine `regioni/`.

## Prima di pubblicare un annuncio
1. Apri la pagina e guarda "Aperti adesso": se in quella Regione oggi non c'è niente di locale, la pagina lo dice e mostra gli aiuti nazionali. Conviene puntare su un'altra Regione o sulla versione nazionale.
2. Usa nell'annuncio le stesse parole del titolo della pagina. Niente promesse: "Vedi quali fanno per te", non "Ti spettano".
3. Gli importi nell'annuncio devono essere quelli della scheda, con le parole che li limitano ("fino a", "con ISEE fino a").
4. L'immagine che compare con il link è in `immagini/anteprime/`. Per le storie c'è "Condividi" sulla scheda: disegna un'immagine 1080×1920 con importo e scadenza.

## Cosa si misura, e cosa no
- **Quanti arrivano dall'annuncio**: con il conteggio anonimo acceso, la riga con l'indirizzo della pagina (`/aiuti/…`) conta tutti, anche chi rifiuta i cookie. È il numero da confrontare con i clic pagati. Vedi `strumenti/misurazione.md`.
- Visite alla pagina di arrivo e clic verso i siti ufficiali (`sp_apri_ente`), solo di chi accetta le statistiche. In Google Analytics: Rapporti → Coinvolgimento → Pagina di destinazione. Per vederlo come conversione: Amministrazione → Eventi → segna `sp_apri_ente` come evento chiave.
- Ogni annuncio con la sua pagina: così si confrontano senza aggiungere sigle al link. Le sigle `utm_…` si possono scrivere, ma Spicci non le invia a Google.
- Non si misura chi inizia la ricerca, chi salva un promemoria o chi condivide. Non ci sono pixel di Meta, TikTok o altri: il costo per clic si legge nella piattaforma degli annunci. Per cambiare questa scelta servono una decisione del titolare e una nuova informativa (`strumenti/misurazione.md`).

## Aggiungere un tema
Una voce in `CAMPAGNE` (`strumenti/genera-pagine.mjs`), poi `node strumenti/genera-pagine.mjs`, `node strumenti/immagini.cjs … anteprime nuove` e di nuovo il generatore.

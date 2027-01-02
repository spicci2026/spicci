# Annunci a pagamento

Dal 2 gennaio 2027 (piano del titolare in quattro fasi: "manda ogni annuncio su una pagina identica alla promessa del click", "traccia gli eventi prima di scalare budget", "confronta la conversione delle diverse landing regionali"). Questa pagina dice come si scrive un annuncio di Spicci, che cosa chiedono le piattaforme e come si fa una prova. Le pagine di arrivo sono descritte in `strumenti/campagne.md`, i numeri da guardare in `strumenti/decidere-dai-dati.md`.

Budget, avvio e pausa li decide sempre il titolare. Claude prepara testi e immagini e legge i risultati.

## Come si scrive un annuncio di Spicci
1. **Una pagina, una promessa.** Il titolo dell'annuncio è il titolo della pagina di arrivo, parola per parola ("Bonus famiglia e figli in Lombardia"). L'immagine usa lo stesso disegno della pagina.
2. **Importi solo dalla scheda**, con le parole che li limitano ("fino a"). Se la scheda cambia, cambia l'annuncio. Un numero di aiuti si scrive per difetto ("oltre 20") e si ricontrolla prima di partire.
3. **Mai parlare della persona.** Niente "Hai figli?", "Hai un ISEE basso?", "Sei disoccupato?", "Hai più di 65 anni?". Meta non ammette annunci che affermano o lasciano intendere caratteristiche personali di chi legge, comprese la situazione economica, l'età e la salute. Si parla dell'aiuto, non di chi lo legge: "Bonus famiglia e figli in Toscana", "Vedi quali fanno per te".
4. **Niente politica, leggi o giudizi.** Nell'Unione europea Meta non fa più girare annunci su temi sociali, elezioni o politica (dal 6 ottobre 2025), e tra i temi sociali ci sono economia, diritti civili e sociali e salute. TikTok non ammette pubblicità politica. Un annuncio di Spicci promuove un servizio: dice che cosa si trova e dove, senza nominare Governo, manovra, partiti o riforme e senza dire se una misura è giusta o sbagliata.
5. **Si dice chi siamo.** Nel testo: "Spicci è un servizio gratuito e indipendente, non un ente pubblico". Sull'immagine: "Servizio indipendente, non è un ente pubblico".
6. **Linguaggio di Spicci.** "Vedi quali fanno per te", "potresti averne diritto". Mai "ti spettano", mai promesse.

## Che cosa chiedono le piattaforme (controllato il 2 gennaio 2027)
Le regole cambiano: prima di una prova nuova si riaprono queste pagine.

**Meta (Facebook e Instagram)**
- Caratteristiche personali: https://transparency.meta.com/policies/ad-standards/objectionable-content/privacy-violations-personal-attributes/
- Temi sociali, elezioni e politica, non ammessi nell'UE: https://transparency.meta.com/en-gb/policies/ad-standards/SIEP-advertising/SIEP/ e https://about.fb.com/news/2025/07/ending-political-electoral-and-social-issue-advertising-in-the-eu/
- Categorie speciali (casa, lavoro, prodotti e servizi finanziari): in Europa vanno dichiarate per gli annunci che offrono case, posti di lavoro o credito. https://developers.facebook.com/docs/marketing-api/audiences/special-ad-category . Gli annunci su famiglia, scuola, trasporti o salute non ci rientrano. Per "affitto e bollette", "prima casa" e "lavoro" va valutato caso per caso: per questo la prima prova non parte da lì.
- Immagini: feed 1:1 o 4:5 (consigliato 1440×1800), storie e reel 9:16. Testo principale tra 50 e 150 caratteri, titolo intorno ai 27 (oltre i 40 si taglia), descrizione intorno ai 27.
- Budget minimo: pochi dollari al giorno per gruppo di inserzioni, diverso secondo l'obiettivo e la valuta. Le guide parlano di circa 1 dollaro al giorno per le impressioni e, per i clic, di 1 o di 5: non concordano. Il minimo esatto lo mostra Gestione inserzioni quando si scrive il budget.
- Senza il pixel di Meta (Spicci non lo usa, per scelta: `strumenti/misurazione.md`) l'obiettivo è "Traffico" e la prestazione da ottimizzare sono i **clic sul link**.

**TikTok**
- Niente pubblicità politica: https://ads.tiktok.com/help/article/tiktok-ads-policy-politics-government-and-elections
- Le immagini girano solo come carosello: da 2 a 35 immagini, una sola didascalia e un solo pulsante per tutte, un solo link, musica obbligatoria. https://ads.tiktok.com/help/article/specifications-for-carousel-ads
- Didascalia: entro 100 caratteri. La pagina dei caroselli non dà un limite; TikTok consiglia di non superarli perché il resto finisce dietro "Altro". https://ads.tiktok.com/help/article/tiktok-reservation-in-feed-ads-reach-frequency
- Budget minimo: più di 50 dollari al giorno per campagna e più di 20 al giorno per gruppo di annunci. https://ads.tiktok.com/help/article/budget . Tre Regioni vogliono almeno 60 dollari al giorno: non è una prima prova.

## Le immagini
Le fa `strumenti/immagini.cjs`, con la grafica delle anteprime (verde, oro, DM Sans, il disegno della Regione, il logo intatto):

```
python3 -m http.server 8101        (dalla cartella del sito)
CHROME=/usr/bin/google-chrome node strumenti/immagini.cjs http://127.0.0.1:8101/ annunci strumenti/annunci/2027-01 famiglia-e-figli-lombardia famiglia-e-figli-toscana
```

Per ogni pagina di `aiuti/` escono tre file:
- `…-feed.png`, 4:5 (1440×1800): titolo della pagina, senza numeri. È l'immagine dell'annuncio su Facebook e Instagram.
- `…-storia-1.png`, 9:16 (1080×1920): la stessa, in verticale, con il testo fuori dalle fasce coperte dalle app.
- `…-storia-2.png`, 9:16: tre aiuti nazionali con l'importo, letti dalle prime tessere della pagina. **Porta importi: va rifatta se una di quelle schede cambia.** Con la prima fa il carosello per TikTok.

Lo script si ferma se un testo non entra nell'immagine.

## Come si fa una prova
- **Una cosa alla volta.** Stesso tema in più Regioni (dice dove conviene spendere), oppure più temi nella stessa Regione (dice quale bisogno tira). Mai le due cose insieme.
- **Due testi per pagina**, stessa immagine e stesso titolo: così la differenza la fa il testo.
- **Stesso budget per ogni pagina**, deciso al livello del gruppo di inserzioni, per 14 giorni.
- **Quanto mettere** (lo decide il titolare; questa è una stima per orientarsi). Per l'Italia non ci sono dati pubblici affidabili sul costo di un clic. Nel confronto più citato (WordStream e LocaliQ 2026, campagne degli Stati Uniti) un clic di una campagna traffico costa intorno a 0,60 dollari; altre rilevazioni parlano di pochi centesimi. https://searchlab.nl/it/costi/quanto-costa-facebook-ads e https://metricool.com/it/tendenze-social-ads/ . Con il valore più prudente, le 100 visite che servono costano 60-70 euro per pagina: circa 5 euro al giorno per gruppo, cioè 15 al giorno e 210 in 14 giorni per tre pagine.
- **Prima di partire**: conteggio anonimo acceso (`strumenti/misurazione.md`), così si contano tutte le visite e non solo quelle di chi accetta i cookie; pagine riaperte, con il numero di aiuti ancora sopra quello scritto nell'annuncio.
- **Quante visite servono**: almeno 100 per pagina in 14 giorni, cioè circa 7 al giorno. Dopo tre giorni, se una pagina è sotto le 20 visite, si alza il budget di quella.
- **Che cosa si legge**: il testo migliore è quello con il costo per clic più basso (si vede nella piattaforma). La pagina migliore è quella in cui più persone scrivono il Comune (`sp_sceglie_zona` diviso le visite). Le regole per decidere sono in `strumenti/decidere-dai-dati.md`.
- **Se un annuncio viene rifiutato**: si chiede la revisione dicendo che è un servizio gratuito di informazione, senza opinioni e senza offerte di credito, casa o lavoro. Non si riscrive aggiungendo parole sulla persona o sulla politica.

## Le prove
Ogni prova ha la sua cartella in `strumenti/annunci/`, con le immagini usate e un file `testi.md` con annunci, impostazioni e, alla fine, risultati e decisioni.

| Prova | Che cosa confronta | Pagine | Stato |
|---|---|---|---|
| `2027-01` | Tema "famiglia e figli" in tre Regioni, due testi per pagina | Lombardia, Toscana, Emilia-Romagna | Pronta, in attesa del via del titolare |

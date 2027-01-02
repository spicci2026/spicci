// Prova automatica dei primi 30 secondi (piano del titolare del 2/1/2027, punto 13).
// Cinque persone inventate arrivano sul sito da cinque porte diverse, con telefoni diversi, e fanno la prima ricerca.
// Per ognuna il programma segna: che cosa si vede senza scorrere, quanti tocchi e quanti caratteri servono per arrivare
// al primo aiuto, quanti secondi ci metterebbe una persona (stima prudente), e se qualcosa si rompe.
// NON sostituisce la prova con cinque persone vere (strumenti/prove-con-persone.md): un programma non esita, non si
// distrae e non fraintende. Serve a scoprire prima gli inciampi meccanici, e a rifare la prova dopo ogni modifica.
//
// Vuole Playwright con Chrome e il sito aperto in locale, come strumenti/immagini.cjs:
//   python3 -m http.server 8101                                            (dalla cartella del sito)
//   CHROME=/usr/bin/google-chrome node strumenti/cinque-percorsi.cjs http://127.0.0.1:8101/ [cartella per le schermate]
// Esce con codice 1 se una persona non arriva al primo aiuto entro 30 secondi stimati, o se trova un errore.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const SITO = process.argv[2] || 'http://127.0.0.1:8101/', FOTO = process.argv[3] || '';
// Quanto ci mette una persona, con prudenza: guardare una schermata nuova, un tocco, un carattere scritto, scorrere.
const T = { guarda: 4, tocco: 1.5, carattere: 0.4, scorri: 2, carica: 1.5 };
const PERSONE = [
  { nome: 'Giulia, 27 anni, Milano', arriva: 'dalla home, con un telefono piccolo', w: 375, h: 667, pagina: '', comune: 'Milano', bisogno: 'casa', sit: 'Vivo in affitto' },
  { nome: 'Marco, 41 anni, Bari', arriva: 'da un annuncio sulla famiglia in Puglia', w: 390, h: 844, pagina: 'aiuti/famiglia-e-figli-puglia.html', comune: 'Bari', sit: 'Ho figli che vanno a scuola' },
  { nome: 'Anna, 68 anni, Torino', arriva: 'da Google, sulla pagina del Piemonte', w: 360, h: 740, pagina: 'regioni/piemonte.html', comune: 'Torino', sit: 'Uso bus, treni o metro' },
  { nome: 'Luca, 21 anni, Napoli', arriva: 'da un link ricevuto su WhatsApp', w: 390, h: 844, pagina: 'bonus/assegno-unico-universale.html', comune: 'Napoli' },
  { nome: 'Sara, 35 anni, Gubbio', arriva: 'dalla home, da un Comune non ancora in catalogo, senza scegliere un bisogno', w: 412, h: 915, pagina: '', comune: 'Gubbio' },
];

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  let male = 0;
  for (const P of PERSONE) {
    const c = await b.newContext({ viewport: { width: P.w, height: P.h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'it-IT', serviceWorkers: 'block', reducedMotion: 'reduce' });
    const p = await c.newPage(), errori = [], passi = []; let sec = 0, tocchi = 0, scritti = 0, n = 0;
    p.on('pageerror', (e) => errori.push(String(e)));
    const nota = (t, s) => { sec += s; passi.push(`${String(Math.round(sec)).padStart(3)} s  ${t}`); };
    const foto = async (t) => { if (FOTO) { fs.mkdirSync(FOTO, { recursive: true }); await p.screenshot({ path: path.join(FOTO, `${PERSONE.indexOf(P) + 1}-${++n}-${t}.png`) }); } };
    // Un elemento "si vede" se sta tutto nella finestra, sopra la barra in basso dell'app.
    const siVede = (sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), nav = document.querySelector('.app nav'), fondo = nav && getComputedStyle(nav).position === 'fixed' ? nav.getBoundingClientRect().top : innerHeight; return r.height > 0 && r.top >= 0 && r.bottom <= fondo; }, sel);
    const porta = async (sel) => { if (!(await siVede(sel))) { await p.locator(sel).first().scrollIntoViewIfNeeded(); await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); nota('scorre per trovare ' + sel, T.scorri); return true; } return false; };
    try {
      await p.goto(SITO + P.pagina); await p.waitForTimeout(600); nota(`arriva ${P.arriva} e guarda la pagina`, T.carica + T.guarda); await foto('arrivo');
      const app = !P.pagina, campo = app ? '#comune' : 'form.avvio [name=comune]', invio = app ? '#go1' : 'form.avvio button[type=submit]';
      // Chi apre la scheda di un bonus deve vedere subito il bonus e il sito ufficiale; la ricerca viene dopo. Gli altri devono vedere subito il campo del Comune.
      const scheda = P.pagina.startsWith('bonus/'), vedeCampo = scheda ? await siVede('a[data-sp-ente]') : await siVede(campo), vedeInvio = await siVede(invio);
      passi.push(scheda ? `       senza scorrere vede: il pulsante del sito ufficiale ${vedeCampo ? 'sì' : 'NO'}` : `       senza scorrere vede: il campo del Comune ${vedeCampo ? 'sì' : 'NO'}, il pulsante ${vedeInvio ? 'sì' : 'no'}`);
      await porta(campo);
      await p.locator(campo).first().click(); tocchi++; await p.locator(campo).first().pressSequentially(P.comune, { delay: 20 }); scritti += P.comune.length; await p.waitForTimeout(700);
      nota(`scrive "${P.comune}"`, T.tocco + P.comune.length * T.carattere);
      if (app && P.bisogno) { const s = `label.bis:has(input[value=${P.bisogno}])`; await porta(s); await p.locator(s).click(); tocchi++; nota('sceglie cosa le serve', T.tocco + 1); }
      await porta(invio); await foto('prima-di-premere');
      await p.locator(invio).first().click(); tocchi++; nota('preme "Vedi i miei aiuti"', T.tocco);
      await p.waitForSelector('#v-perte:not([hidden]) #heroN', { timeout: 15000 }); await p.waitForTimeout(700); nota('compaiono i risultati', T.carica); await foto('risultati');
      const quanti = +(await p.textContent('#heroN')) || 0, schede = await p.locator('#listPerte .scheda').count(), vedeScheda = await siVede('#listPerte .scheda h3');
      nota(`legge il numero in cima: ${quanti} aiuti`, T.guarda);
      // La ricompensa subito: un aiuto chiamato per nome senza scorrere, in una scheda oppure nella riga di una situazione ("Ho un figlio sotto i 3 anni → Bonus asilo nido").
      const riga = '#listPerte .invito .sblocca small', vedeRiga = await siVede(riga), righe = await p.locator('#listPerte .invito .sblocca .opt').count(); let alPrimo = 0, piu = '';
      const titolo1 = async () => (schede ? await p.locator('#listPerte .scheda h3').first().textContent() : '');
      if (vedeScheda) { nota(`legge la prima scheda: ${await titolo1()}`, T.guarda); alPrimo = sec; }
      else if (vedeRiga) { nota(`legge la prima situazione con il suo aiuto: ${await p.locator(riga).first().textContent()}`, T.guarda); alPrimo = sec; }
      if (P.sit && righe) { const r = p.locator('#listPerte .invito .sblocca .opt', { hasText: P.sit });
        if (await r.count()) { if (!(await r.first().evaluate((e) => { const q = e.getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight - 70; }))) { await r.first().scrollIntoViewIfNeeded(); nota('scorre fino alle situazioni', T.scorri); }
          await r.first().click(); tocchi++; await p.waitForTimeout(500); piu = (await p.textContent('#toast')) || ''; nota(`tocca "${P.sit}": ${piu}`, T.tocco + T.carica); await foto('dopo-la-situazione'); }
        else passi.push(`       la situazione "${P.sit}" non è tra quelle proposte`); }
      if (!alPrimo || piu) { if (schede && !(await siVede('#listPerte .scheda h3'))) { await p.evaluate(() => document.querySelector('#listPerte .scheda').scrollIntoView({ block: 'start' })); nota('scorre fino alla prima scheda', T.scorri); }
        nota(`legge la prima scheda: ${await titolo1()}`, T.guarda); if (!alPrimo) alPrimo = sec; }
      // Un passo in più: apre "Come averlo" e trova il riquadro di verifica e il sito ufficiale.
      if (schede) { await p.locator('#listPerte .scheda .bt.pri').first().click(); tocchi++; await p.waitForTimeout(300); nota('apre "Come averlo"', T.tocco + T.guarda); await foto('come-averlo'); }
      const haVerifica = schede ? await p.locator('#listPerte .verifica-box').count() : 0, haEnte = schede ? await p.locator('#listPerte .scheda a.bt[target=_blank]').count() : 0;
      const etaChiesta = await p.locator('#listPerte .eta-box').count(), banner = await p.locator('.app-invito').count();
      const guai = [];
      if (!vedeCampo) guai.push(scheda ? 'il pulsante del sito ufficiale non si vede senza scorrere' : 'il campo del Comune non si vede senza scorrere');
      if (!quanti || !schede) guai.push('nessun aiuto dopo la ricerca');
      if (!vedeRiga && !vedeScheda) guai.push('dopo la ricerca nessun aiuto si vede per nome senza scorrere');
      if (P.sit && piu && !/in più per te/.test(piu)) guai.push(`toccando "${P.sit}" non compare nessun aiuto in più`);
      if (alPrimo > 30) guai.push(`il primo aiuto arriva dopo ${Math.round(alPrimo)} secondi stimati`);
      if (schede && (!haVerifica || !haEnte)) guai.push('manca il riquadro di verifica o il sito ufficiale');
      if (!etaChiesta) guai.push('nei risultati manca la domanda sull’età');
      if (banner && tocchi <= 3) guai.push('l’invito a installare compare troppo presto');
      if (errori.length) guai.push('errori: ' + errori.join(' | '));
      console.log(`\n${P.nome} — arriva ${P.arriva} (schermo ${P.w}×${P.h})`); passi.forEach((x) => console.log('  ' + x));
      console.log(`  → primo aiuto per nome dopo circa ${Math.round(alPrimo)} secondi e ${scritti} caratteri scritti; ${quanti} aiuti alla prima ricerca${piu ? ', poi ' + piu.toLowerCase() : ''}.`);
      if (guai.length) { male++; guai.forEach((g) => console.log('  ATTENZIONE: ' + g)); } else console.log('  Nessun inciampo.');
    } catch (e) { male++; console.log(`\n${P.nome}: la prova si è fermata — ${String(e).split('\n')[0]}`); passi.forEach((x) => console.log('  ' + x)); await foto('fermo').catch(() => {}); }
    await c.close();
  }
  await b.close();
  console.log(male ? `\n${male} percorsi con un inciampo: da guardare prima di pubblicare.` : '\nCinque percorsi su cinque arrivano al primo aiuto entro 30 secondi stimati.');
  process.exit(male ? 1 : 0);
})();

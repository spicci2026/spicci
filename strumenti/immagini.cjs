// Rifà condividi.png (l'immagine dei link condivisi, 1200×630) e, solo se richiesto, le tre schermate del manifest (screenshots/, 1080×1920).
// Serve solo quando cambia la grafica. Vuole Playwright con Chrome e il sito aperto in locale:
//   python3 -m http.server 8101      (dalla cartella del sito)
//   CHROME=/usr/bin/google-chrome node strumenti/immagini.cjs http://127.0.0.1:8101/            → condividi.png
//   CHROME=/usr/bin/google-chrome node strumenti/immagini.cjs http://127.0.0.1:8101/ schermate  → anche screenshots/
// Poi si alleggerisce con un programma per PNG a 256 colori (pngquant, oppure sharp con palette:true).
const path = require('path');
const { chromium } = require('playwright');

const SITO = process.argv[2] || 'http://127.0.0.1:8101/';
const RADICE = path.join(__dirname, '..');
// profilo inventato, solo per la schermata "Per te"
const PROFILO = { eta: '34', genere: '', regione: 'Emilia-Romagna', provincia: '', lavoro: 'dipendente', nucleo: '3', figli: '1', isee: '', iseeFascia: '15001-25000', comune: 'Rimini', affitto: true, under3: true, mezzi: true };

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });

  const c = await b.newContext({ viewport: { width: 1200, height: 630 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const p = await c.newPage();
  await p.goto(SITO);
  await p.evaluate(() => {
    // logo, moneta e titolo sono quelli della prima schermata, solo più grandi
    const logo = document.querySelector('.mast .logo').outerHTML, moneta = document.querySelector('.mast .coin').outerHTML;
    document.body.className = 'app';
    document.body.innerHTML = `<style>
      body{width:1200px;height:630px;overflow:hidden;position:relative;background:var(--bg)}
      .l{position:absolute;left:72px;top:58px;transform:scale(1.9);transform-origin:0 0}
      .l .logo{display:flex;align-items:center;gap:9px;text-decoration:none;color:var(--ink);letter-spacing:-1.55px;font-weight:700;font-size:30px}
      .intro{position:absolute;left:70px;top:196px;padding:0}
      .intro h1{font-size:94px}
      .intro h1 span:after{height:13px;border-top-width:8px;bottom:-7px}
      .m{position:absolute;right:96px;top:112px;width:300px;height:300px}
      .m .coin{transform:rotate(-13deg) scale(8.6);transform-origin:50% 50%;position:absolute;left:133px;top:133px}
      .f{position:absolute;left:0;right:0;bottom:0;height:128px;background:linear-gradient(125deg,#064947,#00826b);color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 72px;font:600 31px/1.25 DM,sans-serif;letter-spacing:-.02em}
      .f b{font-size:36px}</style>
      <div class="l">${logo}</div><div class="intro"><h1>Trova i bonus<br><span>che fanno per te.</span></h1></div><div class="m">${moneta}</div>
      <div class="f"><span>Stato, Regioni e Comuni. Gratis, senza registrazione.</span><b>spiccibonus.it</b></div>`;
  });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(RADICE, 'condividi.png') });
  await c.close();

  if (process.argv[3] === 'schermate') {
    const t = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'it-IT', serviceWorkers: 'block', reducedMotion: 'reduce' });
    await t.addInitScript((x) => { try { localStorage.setItem('contochiaro-profilo-v3', JSON.stringify(x)); } catch (e) {} }, PROFILO);
    const q = await t.newPage();
    for (const [file, pagina] of [['1-per-te', ''], ['2-tutti', '?v=tutti'], ['3-regioni', '?v=regioni']]) {
      await q.goto(SITO + pagina);
      await q.evaluate(() => document.fonts.ready);
      await q.evaluate(() => document.querySelectorAll('dialog').forEach((d) => d.remove()));
      await q.waitForTimeout(600);
      await q.screenshot({ path: path.join(RADICE, 'screenshots', file + '.png') });
    }
  }
  await b.close();
  console.log('Immagini aggiornate');
})();

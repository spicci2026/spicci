// Rifà condividi.png (l'immagine dei link condivisi, 1200×630) e le tre schermate del manifest (screenshots/, 1080×1920).
// Serve solo quando cambia la grafica. Vuole Playwright con Chrome e il sito aperto in locale:
//   python3 -m http.server 8101      (dalla cartella del sito)
//   CHROME=/usr/bin/google-chrome node strumenti/immagini.cjs http://127.0.0.1:8101/
// Poi, per alleggerirle: pngquant --ext .png --force condividi.png screenshots/*.png
const path = require('path');
const { chromium } = require('playwright');

const SITO = process.argv[2] || 'http://127.0.0.1:8101/';
const RADICE = path.join(__dirname, '..');
// profilo inventato, solo per la schermata "Per te"
const PROFILO = { eta: '34', genere: '', regione: 'Emilia-Romagna', provincia: '', lavoro: 'dipendente', nucleo: '3', figli: '1', isee: '', iseeFascia: '15001-25000', comune: 'Rimini', affitto: true, under3: true, mezzi: true };
const COLORI = ['famiglia', 'casa', 'impresa', 'reddito', 'salute', 'lavoro', 'mobilita', 'studio', 'giovani'];

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });

  const c = await b.newContext({ viewport: { width: 1200, height: 630 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const p = await c.newPage();
  await p.goto(SITO);
  await p.evaluate((colori) => {
    const monete = ['Toscana', 'Lazio', 'Sicilia'].map((r) => [...document.querySelectorAll('#filaRegioni a')].find((a) => a.textContent.trim() === r).querySelector('.moneta').outerHTML);
    const logo = document.querySelector('.mast .logo').outerHTML;
    document.body.className = '';
    document.body.innerHTML = `<style>
      body{width:1200px;height:630px;overflow:hidden;position:relative}
      .l{position:absolute;left:64px;top:48px;transform:scale(2);transform-origin:0 0}
      h1{position:absolute;left:62px;top:180px;font:650 114px/1.05 var(--testo);letter-spacing:-.032em}
      .m{position:absolute;right:64px;top:64px;display:grid;gap:22px}
      .m .moneta{width:142px;height:142px;box-shadow:-4px 4px 0 var(--oro-scuro)}
      .m .moneta::after{box-shadow:inset 0 0 0 9px var(--oro),inset 0 0 0 12px var(--oro-chiaro)}
      .b{position:absolute;left:0;right:0;bottom:0;height:46px;display:grid;grid-template-columns:repeat(9,1fr);gap:5px}
      .b i{background:var(--c)}</style>
      <div class="l">${logo}</div><h1>Trova i bonus<br>che fanno<br>per te.</h1><div class="m">${monete.join('')}</div>
      <div class="b">${colori.map((x) => `<i class="c-${x}"></i>`).join('')}</div>`;
  }, COLORI);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(RADICE, 'condividi.png') });
  await c.close();

  const t = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'it-IT', serviceWorkers: 'block', reducedMotion: 'reduce' });
  await t.addInitScript((x) => { try { localStorage.setItem('contochiaro-profilo-v3', JSON.stringify(x)); } catch (e) {} }, PROFILO);
  const q = await t.newPage();
  for (const [file, pagina, vai] of [['1-per-te', '', ''], ['2-tutti', '?v=tutti', '#v-tutti .capo'], ['3-regioni', '?v=regioni', '']]) {
    await q.goto(SITO + pagina);
    await q.evaluate(() => document.fonts.ready);
    await q.evaluate(() => document.querySelectorAll('dialog').forEach((d) => d.remove()));
    if (vai) await q.evaluate((s) => window.scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY + 8), vai);
    await q.waitForTimeout(600);
    await q.screenshot({ path: path.join(RADICE, 'screenshots', file + '.png') });
  }
  await b.close();
  console.log('condividi.png e screenshots/ aggiornate');
})();

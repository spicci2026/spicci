// Immagini del sito: quella dei link condivisi (condividi.png, 1200×630), le anteprime di Regioni, temi e pagine delle campagne
// (immagini/anteprime/, 1200×630) e le tre schermate del manifest (screenshots/, 1080×1920).
// Serve solo quando cambia la grafica o quando nascono pagine nuove in aiuti/, temi/ o regioni/. Vuole Playwright con Chrome e il sito aperto in locale:
//   python3 -m http.server 8101      (dalla cartella del sito)
//   CHROME=/usr/bin/google-chrome node strumenti/immagini.cjs http://127.0.0.1:8101/             → condividi.png
//   CHROME=/usr/bin/google-chrome node strumenti/immagini.cjs http://127.0.0.1:8101/ schermate   → anche screenshots/
//   CHROME=/usr/bin/google-chrome node strumenti/immagini.cjs http://127.0.0.1:8101/ anteprime   → solo immagini/anteprime/ (aggiungi "nuove" per fare solo quelle che mancano)
// Dopo le anteprime esegui di nuovo `node strumenti/genera-pagine.mjs`: ogni pagina prende la sua. Se una manca, la pagina usa quella della Regione, del tema o condividi.png.
// Le anteprime non contengono numeri o date: restano giuste anche quando il catalogo cambia. I file si alleggeriscono da soli se c'è il modulo sharp.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let sharp = null; try { sharp = require('sharp'); } catch (e) {}

const SITO = process.argv[2] || 'http://127.0.0.1:8101/', MODO = process.argv[3] || '', SOLO_NUOVE = process.argv[4] === 'nuove';
const RADICE = path.join(__dirname, '..');
// profilo inventato, solo per la schermata "Per te"
const PROFILO = { eta: '34', genere: '', regione: 'Emilia-Romagna', provincia: '', lavoro: 'dipendente', nucleo: '3', figli: '1', isee: '', iseeFascia: '15001-25000', comune: 'Rimini', bisogno: 'famiglia', affitto: true, under3: true, mezzi: true };
async function salva(buf, file) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, sharp ? await sharp(buf).png({ palette: true, colours: 128, effort: 10 }).toBuffer() : buf); }

// Il titolo dell'anteprima è quello del link condiviso (og:title), fino ai due punti. La Regione si riconosce dal nome del file.
function elenco() {
  const regioni = fs.readdirSync(path.join(RADICE, 'immagini', 'regioni')).map((f) => f.slice(0, -4)), L = [];
  const titolo = (f) => /<meta property="og:title" content="([^"]*)"/.exec(fs.readFileSync(path.join(RADICE, f), 'utf8'))[1].split(':')[0].replace(/&#39;|&#x27;/g, '\'').replace(/&amp;/g, '&');
  const pagine = (d) => fs.readdirSync(path.join(RADICE, d)).filter((f) => f.endsWith('.html') && f !== 'index.html');
  for (const f of pagine('regioni')) L.push(['regione-' + f.slice(0, -5), titolo('regioni/' + f), f.slice(0, -5)]);
  for (const f of pagine('temi')) L.push(['tema-' + f.slice(0, -5), titolo('temi/' + f), '']);
  for (const f of pagine('aiuti')) L.push(['aiuti-' + f.slice(0, -5), titolo('aiuti/' + f), regioni.find((r) => f.slice(0, -5).endsWith('-' + r)) || '']);
  L.push(['regioni', titolo('regioni/index.html'), ''], ['scadenze', titolo('scadenze.html'), '']);
  for (const f of fs.readdirSync(RADICE)) if (/^bonus-20\d\d\.html$/.test(f) && !/http-equiv="refresh"/.test(fs.readFileSync(path.join(RADICE, f), 'utf8'))) L.push([f.slice(0, -5), titolo(f), '']);
  return L;
}
// Punto del disegno da tenere in vista: dove sta il monumento (0 = sinistra, 100 = destra).
const FUOCO = { veneto: 0, campania: 20, liguria: 46, calabria: 100, marche: 75, 'friuli-venezia-giulia': 100, lazio: 25, sardegna: 75, sicilia: 40, toscana: 40 };

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const c = await b.newContext({ viewport: { width: 1200, height: 630 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const p = await c.newPage();
  await p.goto(SITO);

  if (MODO === 'anteprime') {
    await p.evaluate(() => {
      const logo = document.querySelector('.mast .logo').outerHTML;
      document.body.className = 'app';
      document.body.innerHTML = `<style>
        body{width:1200px;height:630px;overflow:hidden;position:relative;background:#064947;margin:0}
        .d{position:absolute;right:0;top:0;width:556px;height:630px;object-fit:cover}
        .s{position:absolute;left:0;top:0;width:644px;height:630px;box-sizing:border-box;padding:52px 30px 50px 60px;background:#064947;color:#fff;display:flex;flex-direction:column;justify-content:space-between}
        .l{height:58px}.l .logo{display:flex;align-items:center;gap:9px;text-decoration:none;color:#fff;letter-spacing:-1.55px;font:700 30px DM,sans-serif;transform:scale(1.55);transform-origin:0 0;width:max-content}
        h1{margin:0;font:700 70px/1.06 DM,sans-serif;letter-spacing:-.045em;text-wrap:balance}
        .f{margin:0;font:400 29px/1.3 DM,sans-serif;color:#d7ebe4}.f b{display:block;color:#ffd877;font-weight:700}</style>
        <img class="d" alt=""><div class="s"><div class="l">${logo}</div><h1></h1><p class="f"><b>Vedi quali fanno per te</b>Gratis, senza registrazione</p></div>`;
    });
    await p.evaluate(() => document.fonts.ready);
    let fatte = 0;
    for (const [nome, titolo, reg] of elenco()) {
      const file = path.join(RADICE, 'immagini', 'anteprime', nome + '.png');
      if (SOLO_NUOVE && fs.existsSync(file)) continue;
      await p.evaluate(async ([t, src, x]) => {
        const h = document.querySelector('h1'), d = document.querySelector('.d');
        h.textContent = t; d.style.objectPosition = x + '% 50%';
        if (d.getAttribute('src') !== src) { d.src = src; await d.decode(); }
        for (let n = 78; n > 44; n -= 2) { h.style.fontSize = n + 'px'; if (h.offsetHeight <= 300 && h.scrollWidth <= h.clientWidth) break; }
      }, [titolo, SITO + (reg ? `immagini/regioni/${reg}.svg` : 'riviera.svg'), reg ? FUOCO[reg] ?? 50 : 82]);
      await salva(await p.screenshot(), file); fatte++;
    }
    await b.close(); console.log(`Anteprime: ${fatte}`); return;
  }

  await p.evaluate(() => {
    // logo, moneta e titolo sono quelli della prima schermata, solo più grandi
    const logo = document.querySelector('.mast .logo').outerHTML, moneta = document.querySelector('.mast .coin').outerHTML;
    document.body.className = 'app';
    document.body.innerHTML = `<style>
      body{width:1200px;height:630px;overflow:hidden;position:relative;background:var(--bg)}
      .l{position:absolute;left:72px;top:46px;transform:scale(1.8);transform-origin:0 0}
      .l .logo{display:flex;align-items:center;gap:9px;text-decoration:none;color:var(--ink);letter-spacing:-1.55px;font-weight:700;font-size:30px}
      .intro{position:absolute;left:70px;top:152px;padding:0}
      .intro h1{font-size:94px;line-height:1.06}
      .intro h1 span:after{height:13px;border-top-width:8px;bottom:-7px;width:52%}
      .m{position:absolute;right:90px;top:104px;width:300px;height:300px}
      .m .coin{transform:rotate(-13deg) scale(8.6);transform-origin:50% 50%;position:absolute;left:133px;top:133px}
      .f{position:absolute;left:0;right:0;bottom:0;height:128px;background:linear-gradient(125deg,#064947,#00826b);color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 72px;font:600 31px/1.25 DM,sans-serif;letter-spacing:-.02em}
      .f b{font-size:36px}</style>
      <div class="l">${logo}</div><div class="intro"><h1>Quanti aiuti<br>stai lasciando<br><span>sul tavolo?</span></h1></div><div class="m">${moneta}</div>
      <div class="f"><span>Stato, Regioni e Comuni. Gratis, senza registrazione.</span><b>spiccibonus.it</b></div>`;
  });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
  await salva(await p.screenshot(), path.join(RADICE, 'condividi.png'));
  await c.close();

  if (MODO === 'schermate') {
    const t = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'it-IT', serviceWorkers: 'block', reducedMotion: 'reduce' });
    await t.addInitScript((x) => { try { localStorage.setItem('contochiaro-profilo-v3', JSON.stringify(x)); } catch (e) {} }, PROFILO);
    const q = await t.newPage();
    for (const [file, pagina] of [['1-per-te', ''], ['2-tutti', '?v=tutti'], ['3-regioni', '?v=regioni']]) {
      await q.goto(SITO + pagina);
      await q.evaluate(() => document.fonts.ready);
      await q.evaluate(() => document.querySelectorAll('dialog').forEach((d) => d.remove()));
      await q.waitForTimeout(600);
      await salva(await q.screenshot(), path.join(RADICE, 'screenshots', file + '.png'));
    }
  }
  await b.close();
  console.log('Immagini aggiornate');
})();

// Prova del consenso e delle statistiche (Google Analytics 4) di sito.js, senza rete. Dalla radice del progetto.
// Controlla che: niente parta prima del consenso; mai nell'app, nella schermata del profilo, nelle pagine informative,
// con GPC o in un frame; nessun parametro dell'indirizzo arrivi a Google; la revoca fermi gli invii e cancelli i cookie.
// Il conteggio anonimo degli ingressi (punto 4b) ha le sue regole: conta tutti, ma non scrive niente e non manda dati privati.
// I passi fatti (punto 4c, dal 2/1/2027) partono solo con il consenso, senza parametri, mai dalle parti riservate; dall'app passano dal ponte.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const sorgente = fs.readFileSync('sito.js', 'utf8');
const host = 'https://spiccibonus.it';
const GA = 'G-PF66EELP9N';
const chiave = 'spicci-consenso';
function prova({ url = host + '/bonus/prova.html?privato=segreto#segreto', id = GA, v = 'ga1', gpc = false, app = false, embedded = false, errore = false,
  mem = new Map(), blocco = false, sessioneBloccata = false, sponsor = null, pagina = 'sito', cookie = '', striscia = false,
  conteggio = '', da = 'https://www.google.it/search?q=segreto', canonica = '', automa = false, nascosta = false, riservata = false, dentro = false } = {}) {
  const inviati = []; const segnali = {}; let tempo = Date.UTC(2026, 1, 1, 13); let biscotti = cookie;
  function listen(k, f) { segnali[k] = f; }
  let el = (tipo) => {
    const q = {};
    return { tipo, children: [], appendChild(n) { this.children.push(n); }, setAttribute() {}, addEventListener: listen,
      focus() {}, remove() { this.rimosso = true; }, querySelector(k) { return q[k] ||= el(k); } };
  };
  const main = el('main'), corpo = el('body'), classi = new Set();
  // Nei browser veri la prima richiesta è una striscia che non blocca la pagina (dialog.show): qui si prova a parte.
  if (striscia) { const crea = el; el = (tipo) => { const n = crea(tipo); if (tipo === 'dialog') { n.show = () => { n.aperta = 'striscia'; }; n.showModal = () => { n.aperta = 'finestra'; }; n.contains = () => false; } return n; };
    corpo.prepend = (n) => { corpo.children = [n, ...corpo.children.filter((c) => c !== n)]; }; corpo.classList = { add: (c) => classi.add(c), remove: (c) => classi.delete(c) }; }
  const testa = el('head'), ris = { hidden: false }, avviso = el('p'), revoca = el('button'), esci = el('button'); esci.hidden = true;
  // Il riquadro nascosto del ponte: qui si annota quello che l'app gli passa.
  const crea = (tipo) => { const n = el(tipo); if (tipo === 'iframe') { n.posta = []; n.contentWindow = { postMessage: (m, o) => n.posta.push([JSON.parse(JSON.stringify(m)), o]) }; } return n; };
  // La pagina che contiene il ponte: l'app (stessa origine) oppure un altro sito, che non si lascia leggere.
  const genitore = { posta: [], postMessage(m, o) { this.posta.push([m, o]); } };
  Object.defineProperty(genitore, 'location', { get() { if (dentro === 'altro') throw Error('altra origine'); return { origin: host }; } });
  const documento = { currentScript: { src: host + '/sito.js', getAttribute() { return pagina; } }, referrer: da, hidden: nascosta,
    title: 'Titolo | Spicci', readyState: 'complete', body: corpo, head: testa, createElement: crea,
    querySelector(q) { return q === 'meta[name="spicci-riservata"]' ? (riservata ? {} : null) : q === 'link[rel="canonical"]' ? (canonica ? { href: canonica } : null) : q === 'main' ? main : (errore && q === 'meta[name="robots"][content="noindex"]' ? {} : null); }, querySelectorAll() { return []; },
    getElementById(k) { return k === 'v-perte' ? ris : k === 'sp-stato-locale' ? avviso : k === 'sp-revoca' ? revoca : k === 'sp-nonconta' ? esci : null; }, addEventListener: listen };
  Object.defineProperty(documento, 'cookie', { get: () => biscotti, set: (s) => { const n = s.split('=')[0]; if (/expires=Thu, 01 Jan 1970/.test(s)) biscotti = biscotti.split(';').map((x) => x.trim()).filter((x) => x && x.split('=')[0] !== n).join('; '); } });
  const W = { Date: class extends Date { static now() { return tempo; } }, Intl, URL, navigator: { globalPrivacyControl: gpc, standalone: app, webdriver: automa },
    addEventListener: listen, location: new URL(url), setTimeout() { return 2; }, clearTimeout() {},
    SPICCI_CONFIG: { statistiche: id, criterio: v, conteggio, sponsor }, sessionStorage: { getItem() {}, setItem() { if (sessioneBloccata) throw Error(); } },
    localStorage: { getItem(k) { if (blocco) throw Error(); return mem.get(k) || null; }, removeItem(k) { mem.delete(k); },
      setItem(k, t) { if (blocco) throw Error(); mem.set(k, t); } },
    // Senza conteggio nessuna richiesta diretta è ammessa; con il conteggio si registrano indirizzo e opzioni.
    fetch(u, o) { if (!conteggio) throw Error('nessun invio diretto'); inviati.push([u, o]); return Promise.resolve(); }, document: documento };
  W.window = W; W.top = dentro ? genitore : embedded ? {} : W; W.parent = dentro ? genitore : W;
  vm.runInNewContext(sorgente, W);
  const dl = () => JSON.parse(JSON.stringify((W.dataLayer || []).map((a) => Array.from(a))));
  return {
    W, avviso, revoca, esci, mem, segnali, classi, inviati, documento, genitore, ponte: () => corpo.children.find((c) => c.tipo === 'iframe'),
    get richieste() { return dl().filter((a) => a[0] === 'event'); },
    get dataLayer() { return dl(); },
    get script() { return testa.children.filter((c) => c.tipo === 'script'); },
    get cookie() { return biscotti; },
    click({ type = 'click', button = 0, isTrusted = true, defaultPrevented = false,
      href = 'https://ente.example/segreto', ente = true, pro = false } = {}) {
      const a = new URL(href);
      a.matches = (selector) => (ente && selector === 'main a[data-sp-ente][target="_blank"]') ||
        (pro && selector === '.cta[href^="mailto:"]' && a.protocol === 'mailto:');
      segnali[type]({ type, button, isTrusted, defaultPrevented, target: { closest: (s) => s === 'a' ? a : null } });
    },
    form(valido = true) { ris.hidden = !valido; segnali.submit?.({ target: { id: 'form', value: 'segreto' }, isTrusted: true, defaultPrevented: true }); },
    dialogo() { return corpo.children.find((t) => t.tipo === 'dialog' && !t.rimosso); },
    bottoni() { return this.dialogo().querySelector('.sp-azioni').children; },
    spot: () => main.children.find((c) => !c.rimosso),
    check(i) { return this.dialogo().querySelector('.sp-elenco').children[i].children[1]; },
    avanza(x) { tempo += x; }, apri: () => W.spicciPreferenzeCookie(),
  };
}
// 1. Nessuna richiesta di consenso e nessun invio dove le statistiche non sono ammesse.
for (const opt of [{ id: '' }, { id: 'https://altro.invalid/' }, { id: 'UA-123' }, { v: 'sp1' }, { gpc: true }, { app: true }, { embedded: true },
  { url: 'http://spiccibonus.it/bonus/prova.html' }, { url: host + '/privacy.html' }, { url: host + '/', pagina: 'app' }, { url: host + '/?v=profilo', pagina: 'app' }]) {
  const t = prova(opt); assert(!t.dialogo(), JSON.stringify(opt)); t.click(); t.form();
  assert.equal(t.richieste.length, 0); assert.equal(t.script.length, 0);
}
// Nella schermata dell'app anche accettando dalle preferenze non parte nulla.
{ const a = prova({ url: host + '/', pagina: 'app' }); a.apri(); a.bottoni()[1].onclick(); a.form(); a.click();
  assert.equal(a.richieste.length, 0); assert.equal(a.script.length, 0); }
const spento = prova({ id: '' }); spento.apri(); assert.equal(spento.bottoni().length, 1); spento.bottoni()[0].onclick(); assert(!spento.dialogo());
// 2. Rifiuto o chiusura con la X: nessun invio, scelta ricordata.
for (const chiudi of ['X', 'Esc', 'Rifiuta']) {
  const t = prova(); t.click(); assert.equal(t.richieste.length, 0);
  if (chiudi === 'X') t.dialogo().querySelector('.sp-close').onclick();
  else if (chiudi === 'Esc') t.segnali.keydown({ key:'Escape', preventDefault() {} });
  else t.bottoni()[0].onclick();
  t.click(); assert.equal(t.richieste.length, 0); assert.equal(t.script.length, 0); assert.equal(JSON.parse(t.mem.get(chiave)).stat, false);
  assert(!prova({ mem: t.mem }).dialogo());
}
const bl = prova({ blocco: true }); bl.bottoni()[1].onclick(); bl.click(); assert(!bl.richieste.length);
// 3. Accettazione: Google Analytics caricato una volta, pubblicità negata, indirizzo senza parametri.
const t = prova();
assert.equal(t.bottoni()[0].textContent, 'Rifiuta'); assert.equal(t.bottoni()[1].textContent, 'Accetta statistiche');
t.bottoni()[1].onclick();
assert.equal(JSON.parse(t.mem.get(chiave)).info, '2027-01-02.1');
assert.equal(t.script.length, 1); assert.equal(t.script[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + GA);
assert.equal(t.script[0].referrerPolicy, 'no-referrer');
const consenso = t.dataLayer.find((a) => a[0] === 'consent' && a[1] === 'default');
assert.deepEqual(consenso[2], { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
const conf = t.dataLayer.find((a) => a[0] === 'config');
assert.equal(conf[1], GA); assert.equal(conf[2].allow_google_signals, false); assert.equal(conf[2].allow_ad_personalization_signals, false); assert.equal(conf[2].send_page_view, false);
assert.equal(conf[2].page_referrer, 'https://www.google.it/');
// La pagina di un bonus conta anche come "dettaglio aperto", senza parametri.
assert.equal(t.richieste.length, 2); assert.equal(t.richieste[0][1], 'page_view'); assert.deepEqual(t.richieste[1].slice(1), ['sp_apri_dettaglio', {}]);
assert.equal(t.richieste[0][2].page_location, host + '/bonus/prova.html'); assert.equal(t.inviati.length, 0);
t.segnali.visibilitychange(); t.segnali.pageshow({ persisted: true }); assert.equal(t.richieste.length, 2);
t.form();
for (const opt of [{ isTrusted:false }, { defaultPrevented:true }, { type:'auxclick', button:2 }, { ente:false },
  { href:host + '/bonus/altro.html' }, { href:'http://ente.example/' }, { href:'mailto:segreto@ente.example', pro:true }]) {
  t.click(opt);
  assert.equal(t.richieste.length, 2, 'Clic non valido registrato: ' + JSON.stringify(opt));
}
t.click(); t.click({ type:'auxclick', button:1 });
assert.deepEqual(t.richieste.slice(2), [['event', 'sp_apri_ente', {}], ['event', 'sp_apri_ente', {}]]);
assert.equal(t.dataLayer.filter((a) => a[0] === 'consent').length, 1);
for (const a of t.dataLayer) assert(!JSON.stringify(a).includes('segreto'), 'dato privato inviato a Google');
assert.equal(t.script.length, 1);
for (const percorso of ['/bonus/', '/bonus/index.html', '/scadenze.html', '/regioni/emilia-romagna.html', '/temi/bonus-famiglia.html']) {
  const p = prova({ mem: new Map(t.mem), url: host + percorso });
  p.click(); p.form();
  assert.deepEqual(p.richieste.map((a) => a[1]), ['page_view']);
}
for (const opt of [{ url:host + '/index.html' }, { url:host + '/' }, { app:true }, { gpc:true }, { embedded:true },
  { url:host + '/bonus/prova.html?source=app', sessioneBloccata:true }]) {
  const p = prova({ mem:new Map(t.mem), ...opt });
  p.click(); p.form();
  assert(!p.dialogo() && !p.richieste.length && !p.script.length);
}
const altra = prova({ mem: t.mem, url: host + '/pro.html' }); altra.click(); assert.equal(altra.richieste.length, 1);
altra.click({ pro:true, href:'mailto:segreto@ente.example' }); assert.deepEqual(altra.richieste.at(-1), ['event', 'sp_contatto_pro', {}]);
assert(!altra.dialogo());
// 3b. La striscia della prima visita: stesse scelte, stesso effetto, niente prima del consenso. Da "Preferenze cookie" si apre la finestra intera.
for (const scelta of ['X', 'Rifiuta', 'Accetta']) {
  const s = prova({ striscia: true }); assert.equal(s.dialogo().aperta, 'striscia'); assert(s.dialogo().className.includes('sp-striscia')); assert(s.classi.has('sp-con-striscia'));
  assert.deepEqual(Array.from(s.bottoni(), (b) => b.textContent), ['Rifiuta', 'Accetta statistiche']); assert.equal(s.richieste.length, 0); assert.equal(s.script.length, 0);
  assert(/Google Analytics/.test(s.dialogo().querySelector('#sp-cons-p').textContent) && /rifiuti/.test(s.dialogo().querySelector('#sp-cons-p').textContent));
  if (scelta === 'X') s.dialogo().querySelector('.sp-close').onclick(); else s.bottoni()[scelta === 'Rifiuta' ? 0 : 1].onclick();
  assert(!s.dialogo() && !s.classi.has('sp-con-striscia')); assert.equal(JSON.parse(s.mem.get(chiave)).stat, scelta === 'Accetta'); assert.equal(s.richieste.length, scelta === 'Accetta' ? 2 : 0);
  s.apri(); assert.equal(s.dialogo().aperta, 'finestra'); assert(!s.dialogo().className.includes('sp-striscia'));
}
// 4. Revoca: niente più invii, Google Analytics disattivato, cookie _ga cancellati.
const biscotti = '_ga=GA1.1.1; _ga_PF66EELP9N=GS1; altro=1';
const r = prova({ mem:new Map(t.mem), cookie:biscotti });
assert.equal(r.cookie, biscotti); const n = r.richieste.length; assert.equal(n, 2);
r.apri(); r.bottoni()[0].onclick(); r.click(); assert.equal(r.richieste.length, n);
assert.equal(r.W['ga-disable-' + GA], true); assert.equal(r.cookie, 'altro=1');
assert.equal(r.dataLayer.filter((a) => a[0] === 'consent' && a[1] === 'update' && a[2].analytics_storage === 'denied').length, 1);
// Riaccettazione dopo la revoca, sulla stessa pagina, senza una vista aggiuntiva.
r.apri(); r.bottoni()[1].onclick();
assert.equal(r.W['ga-disable-' + GA], false); assert.deepEqual(r.dataLayer.at(-1), ['consent', 'update', consenso[2]]);
r.click(); assert.equal(r.script.length, 1); assert.deepEqual(r.richieste.map((a) => a[1]), ['page_view', 'sp_apri_dettaglio', 'sp_apri_ente']);
// Memoria diventata di sola lettura dopo una scelta positiva. La revoca rimane efficace nella pagina.
const solaLettura = prova({ mem:new Map(t.mem), cookie:biscotti });
solaLettura.W.localStorage.setItem = solaLettura.W.localStorage.removeItem = () => { throw Error('blocco'); };
solaLettura.apri(); solaLettura.bottoni()[0].onclick(); solaLettura.segnali.visibilitychange(); solaLettura.click();
assert.equal(solaLettura.richieste.length, 2); assert.equal(solaLettura.cookie,'altro=1'); assert.equal(solaLettura.W['ga-disable-' + GA], true);
// Revoca dalla pagina cookie.
const gestione = prova({ mem: t.mem, url: host + '/cookie.html' });
assert.equal(gestione.revoca.hidden, false); assert.equal(gestione.richieste.length, 0);
gestione.revoca.onclick(); assert(gestione.revoca.hidden); assert(!JSON.parse(gestione.mem.get(chiave)).stat);
t.segnali.storage({ key:chiave }); t.click(); assert.equal(t.W['ga-disable-' + GA], true); assert.equal(t.richieste.length, 4);
gestione.apri(); gestione.bottoni()[1].onclick(); t.segnali.storage({ key:chiave }); t.click();
assert.equal(t.W['ga-disable-' + GA], false); assert.equal(t.richieste.length, 5); assert.equal(gestione.richieste.length, 0);
// 4b. Conteggio anonimo (dal 2/1/2027): conta tutti, prima e senza consenso, ma senza cookie, senza memoria e senza dati privati.
{
  const campagna = { conteggio: 'spicci', url: host + '/aiuti/affitto-e-bollette-lazio.html?comune=segreto&utm_source=meta#segreto', canonica: host + '/aiuti/affitto-e-bollette-lazio.html', da: 'https://l.instagram.com/?u=segreto' };
  const leggi = ([u, o]) => { const x = new URL(u); assert.equal(x.origin + x.pathname, 'https://spicci.goatcounter.com/count'); assert.deepEqual({ ...o }, { mode: 'no-cors', credentials: 'omit', cache: 'no-store', keepalive: true, referrerPolicy: 'no-referrer' }); return Object.fromEntries(x.searchParams); };
  const pulita = (t) => { for (const [u] of t.inviati) assert(!u.includes('segreto'), 'dato privato nel conteggio: ' + u); assert(![...t.mem.keys()].some((k) => /conta/.test(k)), 'il conteggio non scrive nel browser'); assert.equal(t.cookie, ''); };
  const t = prova(campagna); pulita(t);
  assert.deepEqual(t.inviati.map(leggi), [{ p: '/aiuti/affitto-e-bollette-lazio.html', t: 'Titolo', r: 'https://l.instagram.com' }, { p: 'ingressi', t: 'Ingressi nel sito', r: 'https://l.instagram.com', e: 'true' }]);
  assert.equal(t.richieste.length, 0); assert.equal(t.script.length, 0); // Google resta fermo finché non c'è il consenso
  // Tornare alla pagina, rispondere alla richiesta sui cookie o toccare i link non conta di nuovo.
  t.bottoni()[0].onclick(); t.segnali.visibilitychange(); t.segnali.pageshow({ persisted: true }); t.click(); assert.equal(t.inviati.length, 2); pulita(t);
  // Chi ha rifiutato e chi ha accettato contano allo stesso modo; da una pagina all'altra di Spicci l'ingresso non si ripete.
  for (const i of [0, 1]) { const a = prova(campagna); a.bottoni()[i].onclick(); const b = prova({ ...campagna, mem: a.mem, da: host + '/temi/' }); assert.deepEqual(b.inviati.map(leggi), [{ p: '/aiuti/affitto-e-bollette-lazio.html', t: 'Titolo', r: '' }]); assert.equal(b.richieste.length, i); }
  // La home conta, anche se lì Google Analytics non si attiva mai; niente parametri e niente dati del profilo.
  const home = prova({ conteggio: 'spicci', url: host + '/?v=perte&segreto=1', canonica: host + '/', pagina: 'app', da: '', mem: new Map([['contochiaro-profilo-v3', '{"comune":"segreto"}']]) });
  assert.deepEqual(home.inviati.map(leggi).map((x) => x.p), ['/', 'ingressi']); assert.equal(home.richieste.length, 0); pulita(home);
  // Chi apre un link da un'altra app Android (Gmail, Telegram) usa il browser: conta, e vede la richiesta sui cookie come tutti. L'app di Spicci invece no.
  const gmail = prova({ ...campagna, da: 'android-app://com.google.android.gm/segreto' }); pulita(gmail); assert(gmail.dialogo());
  assert.equal(leggi(gmail.inviati[0]).r, 'android-app://com.google.android.gm'); assert.equal(gmail.inviati.length, 2);
  for (const sua of ['android-app://it.spicci.app/', 'android-app://it.spicci.app']) { const x = prova({ ...campagna, da: sua }); assert(!x.dialogo()); assert.equal(x.inviati.length, 0); }
  // Un indirizzo inesistente non parte mai com'è stato scritto.
  assert.equal(leggi(prova({ conteggio: 'spicci', url: host + '/mario.rossi.segreto', da: '' }).inviati[0]).p, '/pagina-non-trovata');
  // Chi non va contato, e quando è spento o scritto male.
  for (const no of [{ app: true }, { url: host + '/aiuti/affitto-e-bollette-lazio.html?source=app' }, { embedded: true }, { gpc: true }, { automa: true }, { mem: new Map([['spicci-nonconta', '1']]) }, { conteggio: '' }, { conteggio: 'https://altro.invalid/' }, { conteggio: 'Spicci!' }, { url: 'http://spiccibonus.it/' }, { url: 'https://copia.example/' }]) assert.equal(prova({ ...campagna, ...no }).inviati.length, 0, JSON.stringify(no));
  // Una scheda aperta in secondo piano conta quando viene guardata, una volta sola.
  const dopo = prova({ ...campagna, nascosta: true }); assert.equal(dopo.inviati.length, 0); dopo.documento.hidden = false; dopo.segnali.visibilitychange(); dopo.segnali.visibilitychange(); assert.equal(dopo.inviati.length, 2);
  // Con il conteggio acceso la richiesta sui cookie dice che riguarda solo Google Analytics.
  const s = prova({ ...campagna, striscia: true }); assert(/Google Analytics/.test(s.dialogo().querySelector('#sp-cons-t').textContent) && /anonimo, senza cookie/.test(s.dialogo().querySelector('#sp-cons-p').textContent));
  s.bottoni()[0].onclick(); assert(/^Hai rifiutato Google Analytics\./.test(s.avviso.textContent)); s.apri(); s.bottoni()[1].onclick(); assert(/^Hai accettato Google Analytics\./.test(s.avviso.textContent));
  assert(/^Hai rifiutato le statistiche\./.test((() => { const a = prova(); a.bottoni()[0].onclick(); return a.avviso.textContent; })()));
  // "Non contare le mie visite" nella pagina sui cookie: vale subito, si può annullare, e senza conteggio il pulsante resta nascosto.
  const io = prova({ conteggio: 'spicci', url: host + '/cookie.html', canonica: host + '/cookie.html', da: host + '/' });
  assert.equal(io.inviati.length, 1); assert.equal(io.esci.hidden, false); assert.equal(io.esci.textContent, 'Non contare le mie visite');
  io.esci.onclick(); assert.equal(io.mem.get('spicci-nonconta'), '1'); assert.equal(io.esci.textContent, 'Torna a contare le mie visite'); assert.equal(prova({ ...campagna, mem: io.mem }).inviati.length, 0);
  io.esci.onclick(); assert(!io.mem.has('spicci-nonconta')); assert.equal(prova({ ...campagna, mem: io.mem }).inviati.length, 2);
  assert.equal(prova({ url: host + '/cookie.html' }).esci.hidden, true);
  const muro = prova({ conteggio: 'spicci', url: host + '/cookie.html', canonica: host + '/cookie.html', blocco: true }); muro.esci.onclick();
  assert(/^Impossibile salvare/.test(muro.avviso.textContent)); assert.equal(muro.esci.textContent, 'Non contare le mie visite');
}
console.log('Conteggio anonimo degli ingressi controllato: conta tutti una volta sola, senza cookie, senza memoria e senza dati privati.');
// 4c. Passi fatti (dal 2/1/2027, richiesta del titolare): zona, categoria, dettaglio, ente, salvataggio, promemoria, condivisione.
{
  const segno = (x, n, riservato) => x.segnali['spicci-passo']({ detail: n, target: { closest: (s) => (riservato && s === '[data-riservata]' ? {} : null) } });
  // Senza consenso non parte niente.
  const no = prova({ url: host + '/temi/bonus-affitto.html' }); segno(no, 'zona'); segno(no, 'dettaglio'); assert.equal(no.richieste.length, 0); assert.equal(no.script.length, 0);
  // Sulla stessa pagina le scelte precedenti al consenso non si recuperano e non consumano i limiti.
  for (const pagina of ['sito', 'app']) {
    const x = prova({ pagina, url: host + (pagina === 'app' ? '/' : '/temi/bonus-affitto.html'), striscia: true });
    segno(x, 'zona'); segno(x, 'categoria');
    for (let i = 0; i < 42; i++) segno(x, 'dettaglio');
    assert.equal(x.script.length, 0); assert(!x.ponte()); assert.equal(x.richieste.length, 0);
    if (pagina === 'app') x.apri();
    x.bottoni()[1].onclick();
    assert.deepEqual(x.richieste.map(a => a[1]), pagina === 'app' ? [] : ['page_view']);
    const scelte = ['sp_sceglie_zona', 'sp_sceglie_categoria'];
    for (const n of ['zona', 'zona', 'categoria', 'categoria']) segno(x, n);
    if (pagina === 'app') {
      const p = x.ponte(); assert(p); assert.deepEqual(p.posta, []);
      x.segnali.message({ origin: host, source: p.contentWindow, data: 'sp-pronto' });
      assert.deepEqual(p.posta, scelte.map(sp => [{ sp }, host]));
      assert.equal(x.script.length, 0);
    } else assert.deepEqual(x.richieste.slice(1), scelte.map(n => ['event', n, {}]));
    for (let i = 0; i < 42; i++) segno(x, 'dettaglio');
    assert.equal(pagina === 'app' ? x.ponte().posta.length : x.richieste.length - 1, 40);
  }
  // Se il consenso viene revocato prima che il ponte sia pronto, scartare i passi in attesa.
  const attesa = prova({ url: host + '/', pagina: 'app', mem: new Map(t.mem) });
  const ponteAttesa = attesa.ponte();
  segno(attesa, 'zona'); segno(attesa, 'categoria');
  attesa.mem.delete(chiave); attesa.segnali.storage({ key: chiave });
  segno(attesa, 'salva');
  attesa.mem.set(chiave, t.mem.get(chiave)); attesa.segnali.storage({ key: chiave });
  attesa.segnali.message({ origin: host, source: ponteAttesa.contentWindow, data: 'sp-pronto' });
  assert.deepEqual(ponteAttesa.posta, []);
  segno(attesa, 'categoria'); segno(attesa, 'categoria');
  assert.deepEqual(ponteAttesa.posta, [[{ sp: 'sp_sceglie_categoria' }, host]]);
  // Con il consenso: un evento per passo, senza parametri; zona e categoria una volta per pagina.
  const si = prova({ url: host + '/temi/bonus-affitto.html', mem: new Map(t.mem) });
  for (const n of ['zona', 'zona', 'categoria', 'categoria', 'dettaglio', 'dettaglio', 'salva', 'promemoria', 'condividi', 'ente']) segno(si, n);
  assert.deepEqual(si.richieste.map((a) => a[1]), ['page_view', 'sp_sceglie_zona', 'sp_sceglie_categoria', 'sp_apri_dettaglio', 'sp_apri_dettaglio', 'sp_salva', 'sp_promemoria', 'sp_condividi', 'sp_apri_ente']);
  for (const a of si.richieste.slice(1)) assert.deepEqual(a[2], {}, 'un passo non porta parametri');
  // Nomi sconosciuti e parti riservate (momenti difficili) non contano; una pagina non manda più di 40 passi.
  segno(si, 'altro'); segno(si, 'page_view'); segno(si, 'dettaglio', true); segno(si, 'salva', true); assert.equal(si.richieste.length, 9);
  for (let i = 0; i < 60; i++) segno(si, 'dettaglio'); assert.equal(si.richieste.length, 41);
  // Pagine dei momenti difficili: nessuna richiesta sui cookie e nessuna statistica, neanche accettando dalle preferenze.
  const ris = prova({ url: host + '/bonus/reddito-di-liberta.html', riservata: true }); assert(!ris.dialogo()); ris.apri(); ris.bottoni()[1].onclick(); segno(ris, 'dettaglio'); ris.click();
  assert.equal(ris.richieste.length, 0); assert.equal(ris.script.length, 0);
  const risSi = prova({ url: host + '/bonus/reddito-di-liberta.html', riservata: true, mem: new Map(t.mem) }); segno(risSi, 'salva'); assert.equal(risSi.richieste.length, 0); assert.equal(risSi.script.length, 0);
  // Il conteggio anonimo le conta tutte sotto lo stesso nome: quale pagina è stata aperta non parte.
  const cr = prova({ conteggio: 'spicci', url: host + '/bonus/reddito-di-liberta.html', canonica: host + '/bonus/reddito-di-liberta.html', riservata: true, da: '' });
  assert.deepEqual(cr.inviati.map(([u]) => new URL(u).searchParams.get('p')), ['/momenti-difficili', 'ingressi']); assert(!cr.inviati.some(([u]) => /liberta|Titolo/.test(u)));
  // Schermata dell'app: il programma di Google non si carica mai lì. Con il consenso i passi vanno al ponte, che riceve solo il nome del passo.
  const app = prova({ url: host + '/?v=perte', pagina: 'app', mem: new Map(t.mem), da: 'https://l.instagram.com/x?y=segreto' });
  assert.equal(app.script.length, 0); assert.equal(app.richieste.length, 0); assert(!app.dialogo());
  const riq = app.ponte(); assert(riq && riq.hidden === true); assert.equal(riq.src, host + '/misura.html#' + encodeURIComponent('https://l.instagram.com/'));
  segno(app, 'zona'); segno(app, 'zona'); segno(app, 'dettaglio'); segno(app, 'dettaglio', true); assert.equal(riq.posta.length, 0); // il ponte non è ancora pronto
  app.segnali.message({ origin: 'https://altro.example', source: riq.contentWindow, data: 'sp-pronto' }); app.segnali.message({ origin: host, source: {}, data: 'sp-pronto' }); assert.equal(riq.posta.length, 0);
  app.segnali.message({ origin: host, source: riq.contentWindow, data: 'sp-pronto' });
  assert.deepEqual(riq.posta, [[{ sp: 'sp_sceglie_zona' }, host], [{ sp: 'sp_apri_dettaglio' }, host]]);
  segno(app, 'salva'); assert.deepEqual(riq.posta[2], [{ sp: 'sp_salva' }, host]);
  assert.equal(app.script.length, 0); assert.equal(app.richieste.length, 0); assert(!JSON.stringify(riq.posta).includes('segreto')); assert.equal(app.cookie, '');
  // Senza consenso, nell'app installata, con Global Privacy Control o a statistiche spente il ponte non nasce.
  for (const o of [{ mem: new Map() }, { app: true }, { gpc: true }, { id: '' }, { embedded: true }]) { const x = prova({ url: host + '/', pagina: 'app', mem: new Map(t.mem), ...o }); segno(x, 'dettaglio'); assert(!x.ponte(), JSON.stringify(o)); assert.equal(x.script.length, 0); }
  // Il ponte: indirizzo della schermata dell'app, provenienza ridotta all'origine, solo eventi ammessi e solo dalla pagina che lo ha aperto.
  const P = prova({ url: host + '/misura.html#' + encodeURIComponent('https://l.instagram.com/'), pagina: 'ponte', dentro: true, mem: new Map(t.mem), da: host + '/?v=perte' });
  assert(!P.dialogo()); assert.deepEqual(P.genitore.posta, [['sp-pronto', host]]);
  assert.deepEqual(P.richieste.map((a) => a[1]), ['page_view']); assert.equal(P.richieste[0][2].page_location, host + '/');
  assert.equal(P.dataLayer.find((a) => a[0] === 'config')[2].page_referrer, 'https://l.instagram.com/'); assert.equal(P.dataLayer.find((a) => a[0] === 'config')[2].page_location, host + '/');
  const dice = (da, fonte, dati) => P.segnali.message({ origin: da, source: fonte, data: dati });
  dice(host, P.genitore, { sp: 'sp_apri_dettaglio' }); dice(host, P.genitore, { sp: 'page_view' }); dice(host, P.genitore, { sp: 'altro' }); dice(host, P.genitore, 'sp_salva');
  dice('https://altro.example', P.genitore, { sp: 'sp_salva' }); dice(host, {}, { sp: 'sp_salva' });
  assert.deepEqual(P.richieste.map((a) => a[1]), ['page_view', 'sp_apri_dettaglio']); assert.deepEqual(P.richieste[1][2], {});
  for (const a of P.dataLayer) assert(!JSON.stringify(a).includes('misura') && !JSON.stringify(a).includes('perte'), 'il ponte non manda il proprio indirizzo');
  // Dal ponte il segnale interno non vale, e una provenienza interna o scritta male resta vuota.
  P.segnali['spicci-passo']({ detail: 'salva', target: null }); assert.equal(P.richieste.length, 2);
  for (const h of ['', '#' + encodeURIComponent(host + '/aiuti/'), '#non-un-indirizzo', '#' + encodeURIComponent('javascript:alert(1)')]) assert.equal(prova({ url: host + '/misura.html' + h, pagina: 'ponte', dentro: true, mem: new Map(t.mem) }).dataLayer.find((a) => a[0] === 'config')[2].page_referrer, '');
  // Il ponte senza consenso, aperto da solo, dentro un altro sito o con Global Privacy Control non fa niente.
  for (const o of [{ mem: new Map() }, { dentro: false }, { dentro: 'altro' }, { gpc: true }, { app: true }]) { const x = prova({ url: host + '/misura.html', pagina: 'ponte', dentro: true, mem: new Map(t.mem), ...o });
    x.segnali.message({ origin: host, source: x.genitore, data: { sp: 'sp_salva' } }); assert.equal(x.richieste.length, 0, JSON.stringify(o)); assert.equal(x.script.length, 0); assert(!x.dialogo()); }
  // Revoca mentre l'app è aperta: il ponte smette di contare.
  const mem2 = new Map(t.mem), P2 = prova({ url: host + '/misura.html', pagina: 'ponte', dentro: true, mem: mem2 }); assert.equal(P2.richieste.length, 1);
  mem2.set(chiave, JSON.stringify({ ...JSON.parse(mem2.get(chiave)), stat: false })); P2.segnali.storage({ key: chiave }); P2.segnali.message({ origin: host, source: P2.genitore, data: { sp: 'sp_salva' } }); assert.equal(P2.richieste.length, 1);
}
console.log('Passi fatti controllati: solo con il consenso, senza parametri, mai dalle parti riservate; nella schermata dell\'app Google non si carica.');
// 5. Scadenza dopo sei mesi e informativa cambiata: si chiede di nuovo, nessun invio.
const sc = prova({ mem:new Map(t.mem), cookie:biscotti });
sc.avanza(Date.UTC(2026, 7, 1) - Date.UTC(2026, 1, 1) - 1); sc.click(); assert.equal(sc.richieste.length, 3);
sc.avanza(1); sc.click(); assert.equal(sc.richieste.length, 3); assert.equal(sc.cookie, 'altro=1');
sc.segnali.visibilitychange(); assert(!sc.mem.has(chiave)); assert.equal(sc.W['ga-disable-' + GA], true);
const old = new Map(t.mem); old.set(chiave, JSON.stringify({ ...JSON.parse(old.get(chiave)), stat: true, info: 'prima' }));
const obsoleta = prova({ mem: old }); assert(obsoleta.dialogo()); assert.equal(obsoleta.richieste.length, 0);
// Chi aveva accettato prima del 2/1/2027 (senza i passi fatti) viene richiesto di nuovo; chi aveva rifiutato non viene disturbato.
const vecchioSi = JSON.stringify({ ...JSON.parse(t.mem.get(chiave)), info: '2026-12-15.2' }), vecchioNo = JSON.stringify({ ...JSON.parse(vecchioSi), stat: false });
{ const x = prova({ mem: new Map([[chiave, vecchioSi]]) }); assert(x.dialogo()); assert.equal(x.richieste.length, 0); assert.equal(x.script.length, 0); assert(!x.mem.has(chiave));
  assert(!prova({ url: host + '/', pagina: 'app', mem: new Map([[chiave, vecchioSi]]) }).ponte()); assert(!prova({ mem: new Map([[chiave, vecchioNo]]) }).dialogo()); }
const vecchia = new Map(); vecchia.set(chiave, JSON.stringify({ v: 'sp1', t: Date.UTC(2026, 0, 20), stat: true, dest: 'https://stat.spiccibonus.it/v1/evento', info: '2026-12-15.1' }));
const sp1 = prova({ mem: vecchia }); assert(sp1.dialogo()); assert.equal(sp1.richieste.length, 0);
// 6. Pagine informative e di errore: mai statistiche, neanche accettando.
for (const opt of [{ url: host + '/privacy.html' }, { url: host + '/termini.html' }, { url: host + '/cookie.html' }, { url: host + '/404.html' },
  { url: host + '/percorso-inesistente', errore: true }, { url: host + '/cookie' }, { url: host + '/privacy/' }, { url: host + '/termini' }]) {
  const p = prova(opt); assert(!p.dialogo()); p.apri(); p.bottoni()[1].onclick(); p.click(); p.form();
  assert.equal(p.richieste.length, 0); assert.equal(p.script.length, 0);
}
console.log('Consenso e Google Analytics controllati: niente prima della scelta, mai nell\'app, revoca con cancellazione dei cookie.');
// 7. Sponsor contestuali (disattivati finché il titolare non approva una campagna).
const sponsor = { versione: 'abcdef0123456789abcd', tipo: 'contesto-1', nome: 'Prova', titolo: 'Titolo', testo: 'Testo',
  sito: 'https://example.org/', dal: Date.UTC(2026, 0, 1), fino: Date.UTC(2026, 2, 1), pagine: ['/scadenze.html', '/regioni/emilia-romagna.html'] };
const opz = { url: host + '/scadenze.html', pagina: 'sito', sponsor };
const pub = prova({ ...opz, id: '' });
assert(pub.dialogo() && !pub.spot());
pub.bottoni()[1].onclick(); assert.equal(pub.richieste.length, 0);
assert(!pub.mem.has(chiave)); assert(pub.mem.has('spicci-sponsor'));
assert.equal(pub.spot().children[3].rel, 'sponsored nofollow noopener noreferrer');
for (const opt of [{ app: true }, { gpc: true }, { embedded: true }, { pagina: 'app' }, { url: host + '/' }, { url: host + '/scadenze.html?q=prova' }, { url: host + '/privacy.html' }, { sponsor: { ...sponsor, fino: 0 } }]) {
  const s = prova({ ...opz, id: '', mem: new Map(pub.mem), ...opt }); assert(!s.spot() && !s.dialogo()); assert.equal(s.richieste.length, 0);
}
const doppio = prova(opz); doppio.check(2).checked = true; doppio.bottoni()[2].onclick(); assert.equal(doppio.richieste.length, 0); assert(doppio.spot());
doppio.apri(); doppio.check(1).checked = true; doppio.check(2).checked = false; doppio.bottoni()[2].onclick();
assert.equal(doppio.richieste.length, 1); assert(!doppio.spot());
console.log('Sponsor contestuali controllati.');
// 8. Configurazione generata coerente con sito.json.
const cfgSito = JSON.parse(fs.readFileSync('strumenti/sito.json', 'utf8'));
const c = { window: {} }; vm.runInNewContext(fs.readFileSync('sito-config.js', 'utf8'), c);
assert.equal(c.window.SPICCI_CONFIG.criterio, 'ga1'); assert.equal(c.window.SPICCI_CONFIG.statistiche, cfgSito.ga4 || ''); assert.equal(c.window.SPICCI_CONFIG.conteggio, cfgSito.conteggio || '');
const base = prova({ id: c.window.SPICCI_CONFIG.statistiche }); assert.equal(!!base.dialogo(), !!cfgSito.ga4); assert.equal(base.richieste.length, 0);
console.log('Configurazione delle statistiche coerente con strumenti/sito.json.');

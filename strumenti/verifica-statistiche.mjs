// Prova del consenso e delle statistiche (Google Analytics 4) di sito.js, senza rete. Dalla radice del progetto.
// Controlla che: niente parta prima del consenso; mai nell'app, nella schermata del profilo, nelle pagine informative,
// con GPC o in un frame; nessun parametro dell'indirizzo arrivi a Google; la revoca fermi gli invii e cancelli i cookie.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const sorgente = fs.readFileSync('sito.js', 'utf8');
const host = 'https://spiccibonus.it';
const GA = 'G-PF66EELP9N';
const chiave = 'spicci-consenso';
function prova({ url = host + '/bonus/prova.html?privato=segreto#segreto', id = GA, v = 'ga1', gpc = false, app = false, embedded = false, errore = false,
  mem = new Map(), blocco = false, sessioneBloccata = false, sponsor = null, pagina = 'sito', cookie = '', striscia = false } = {}) {
  const segnali = {}; let tempo = Date.UTC(2026, 1, 1, 13); let biscotti = cookie;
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
  const testa = el('head'), ris = { hidden: false }, avviso = el('p'), revoca = el('button');
  const documento = { currentScript: { src: host + '/sito.js', getAttribute() { return pagina; } }, referrer: 'https://www.google.it/search?q=segreto',
    title: 'Titolo', readyState: 'complete', body: corpo, head: testa, createElement: (tipo) => el(tipo),
    querySelector(q) { return q === 'main' ? main : (errore && q === 'meta[name="robots"][content="noindex"]' ? {} : null); }, querySelectorAll() { return []; },
    getElementById(k) { return k === 'v-perte' ? ris : k === 'sp-stato-locale' ? avviso : k === 'sp-revoca' ? revoca : null; }, addEventListener: listen };
  Object.defineProperty(documento, 'cookie', { get: () => biscotti, set: (s) => { const n = s.split('=')[0]; if (/expires=Thu, 01 Jan 1970/.test(s)) biscotti = biscotti.split(';').map((x) => x.trim()).filter((x) => x && x.split('=')[0] !== n).join('; '); } });
  const W = { Date: class extends Date { static now() { return tempo; } }, Intl, URL, navigator: { globalPrivacyControl: gpc, standalone: app },
    addEventListener: listen, location: new URL(url), setTimeout() { return 2; }, clearTimeout() {},
    SPICCI_CONFIG: { statistiche: id, criterio: v, sponsor }, sessionStorage: { getItem() {}, setItem() { if (sessioneBloccata) throw Error(); } },
    localStorage: { getItem(k) { if (blocco) throw Error(); return mem.get(k) || null; }, removeItem(k) { mem.delete(k); },
      setItem(k, t) { if (blocco) throw Error(); mem.set(k, t); } },
    fetch() { throw Error('nessun invio diretto'); }, document: documento };
  W.window = W; W.top = embedded ? {} : W;
  vm.runInNewContext(sorgente, W);
  const dl = () => JSON.parse(JSON.stringify((W.dataLayer || []).map((a) => Array.from(a))));
  return {
    W, avviso, revoca, mem, segnali, classi,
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
assert.equal(JSON.parse(t.mem.get(chiave)).info, '2026-12-15.2');
assert.equal(t.script.length, 1); assert.equal(t.script[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + GA);
assert.equal(t.script[0].referrerPolicy, 'no-referrer');
const consenso = t.dataLayer.find((a) => a[0] === 'consent' && a[1] === 'default');
assert.deepEqual(consenso[2], { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
const conf = t.dataLayer.find((a) => a[0] === 'config');
assert.equal(conf[1], GA); assert.equal(conf[2].allow_google_signals, false); assert.equal(conf[2].allow_ad_personalization_signals, false); assert.equal(conf[2].send_page_view, false);
assert.equal(conf[2].page_referrer, 'https://www.google.it/');
assert.equal(t.richieste.length, 1); assert.equal(t.richieste[0][1], 'page_view');
assert.equal(t.richieste[0][2].page_location, host + '/bonus/prova.html');
t.segnali.visibilitychange(); t.segnali.pageshow({ persisted: true }); assert.equal(t.richieste.length, 1);
t.form();
for (const opt of [{ isTrusted:false }, { defaultPrevented:true }, { type:'auxclick', button:2 }, { ente:false },
  { href:host + '/bonus/altro.html' }, { href:'http://ente.example/' }, { href:'mailto:segreto@ente.example', pro:true }]) {
  t.click(opt);
  assert.equal(t.richieste.length, 1, 'Clic non valido registrato: ' + JSON.stringify(opt));
}
t.click(); t.click({ type:'auxclick', button:1 });
assert.deepEqual(t.richieste.slice(1), [['event', 'sp_apri_ente', {}], ['event', 'sp_apri_ente', {}]]);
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
  assert(!s.dialogo() && !s.classi.has('sp-con-striscia')); assert.equal(JSON.parse(s.mem.get(chiave)).stat, scelta === 'Accetta'); assert.equal(s.richieste.length, scelta === 'Accetta' ? 1 : 0);
  s.apri(); assert.equal(s.dialogo().aperta, 'finestra'); assert(!s.dialogo().className.includes('sp-striscia'));
}
// 4. Revoca: niente più invii, Google Analytics disattivato, cookie _ga cancellati.
const biscotti = '_ga=GA1.1.1; _ga_PF66EELP9N=GS1; altro=1';
const r = prova({ mem:new Map(t.mem), cookie:biscotti });
assert.equal(r.cookie, biscotti); const n = r.richieste.length; assert.equal(n, 1);
r.apri(); r.bottoni()[0].onclick(); r.click(); assert.equal(r.richieste.length, n);
assert.equal(r.W['ga-disable-' + GA], true); assert.equal(r.cookie, 'altro=1');
assert.equal(r.dataLayer.filter((a) => a[0] === 'consent' && a[1] === 'update' && a[2].analytics_storage === 'denied').length, 1);
// Riaccettazione dopo la revoca, sulla stessa pagina, senza una vista aggiuntiva.
r.apri(); r.bottoni()[1].onclick();
assert.equal(r.W['ga-disable-' + GA], false); assert.deepEqual(r.dataLayer.at(-1), ['consent', 'update', consenso[2]]);
r.click(); assert.equal(r.script.length, 1); assert.deepEqual(r.richieste.map((a) => a[1]), ['page_view', 'sp_apri_ente']);
// Memoria diventata di sola lettura dopo una scelta positiva. La revoca rimane efficace nella pagina.
const solaLettura = prova({ mem:new Map(t.mem), cookie:biscotti });
solaLettura.W.localStorage.setItem = solaLettura.W.localStorage.removeItem = () => { throw Error('blocco'); };
solaLettura.apri(); solaLettura.bottoni()[0].onclick(); solaLettura.segnali.visibilitychange(); solaLettura.click();
assert.equal(solaLettura.richieste.length, 1); assert.equal(solaLettura.cookie,'altro=1'); assert.equal(solaLettura.W['ga-disable-' + GA], true);
// Revoca dalla pagina cookie.
const gestione = prova({ mem: t.mem, url: host + '/cookie.html' });
assert.equal(gestione.revoca.hidden, false); assert.equal(gestione.richieste.length, 0);
gestione.revoca.onclick(); assert(gestione.revoca.hidden); assert(!JSON.parse(gestione.mem.get(chiave)).stat);
t.segnali.storage({ key:chiave }); t.click(); assert.equal(t.W['ga-disable-' + GA], true); assert.equal(t.richieste.length, 3);
gestione.apri(); gestione.bottoni()[1].onclick(); t.segnali.storage({ key:chiave }); t.click();
assert.equal(t.W['ga-disable-' + GA], false); assert.equal(t.richieste.length, 4); assert.equal(gestione.richieste.length, 0);
// 5. Scadenza dopo sei mesi e informativa cambiata: si chiede di nuovo, nessun invio.
const sc = prova({ mem:new Map(t.mem), cookie:biscotti });
sc.avanza(Date.UTC(2026, 7, 1) - Date.UTC(2026, 1, 1) - 1); sc.click(); assert.equal(sc.richieste.length, 2);
sc.avanza(1); sc.click(); assert.equal(sc.richieste.length, 2); assert.equal(sc.cookie, 'altro=1');
sc.segnali.visibilitychange(); assert(!sc.mem.has(chiave)); assert.equal(sc.W['ga-disable-' + GA], true);
const old = new Map(t.mem); old.set(chiave, JSON.stringify({ ...JSON.parse(old.get(chiave)), stat: true, info: 'prima' }));
const obsoleta = prova({ mem: old }); assert(obsoleta.dialogo()); assert.equal(obsoleta.richieste.length, 0);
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
assert.equal(c.window.SPICCI_CONFIG.criterio, 'ga1'); assert.equal(c.window.SPICCI_CONFIG.statistiche, cfgSito.ga4 || '');
const base = prova({ id: c.window.SPICCI_CONFIG.statistiche }); assert.equal(!!base.dialogo(), !!cfgSito.ga4); assert.equal(base.richieste.length, 0);
console.log('Configurazione delle statistiche coerente con strumenti/sito.json.');

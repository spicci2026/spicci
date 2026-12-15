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
  mem = new Map(), blocco = false, sponsor = null, pagina = 'sito', cookie = '' } = {}) {
  const segnali = {}; let tempo = Date.UTC(2026, 1, 1, 13); let biscotti = cookie;
  function listen(k, f) { segnali[k] = f; }
  function el(tipo) {
    const q = {};
    return { tipo, children: [], appendChild(n) { this.children.push(n); }, setAttribute() {}, addEventListener: listen,
      focus() {}, remove() { this.rimosso = true; }, querySelector(k) { return q[k] ||= el(k); } };
  }
  const main = el('main'), corpo = el('body'), testa = el('head'), ris = { hidden: false }, avviso = el('p'), revoca = el('button');
  const documento = { currentScript: { src: host + '/sito.js', getAttribute() { return pagina; } }, referrer: 'https://www.google.it/search?q=segreto',
    title: 'Titolo', readyState: 'complete', body: corpo, head: testa, createElement: el,
    querySelector(q) { return q === 'main' ? main : (errore && q === 'meta[name="robots"][content="noindex"]' ? {} : null); }, querySelectorAll() { return []; },
    getElementById(k) { return k === 'v-perte' ? ris : k === 'sp-stato-locale' ? avviso : k === 'sp-revoca' ? revoca : null; }, addEventListener: listen };
  Object.defineProperty(documento, 'cookie', { get: () => biscotti, set: (s) => { const n = s.split('=')[0]; if (/expires=Thu, 01 Jan 1970/.test(s)) biscotti = biscotti.split(';').map((x) => x.trim()).filter((x) => x && x.split('=')[0] !== n).join('; '); } });
  const W = { Date: class extends Date { static now() { return tempo; } }, Intl, URL, navigator: { globalPrivacyControl: gpc, standalone: app },
    addEventListener: listen, location: new URL(url), setTimeout() { return 2; }, clearTimeout() {},
    SPICCI_CONFIG: { statistiche: id, criterio: v, sponsor }, sessionStorage: { getItem() {}, setItem() {} },
    localStorage: { getItem(k) { if (blocco) throw Error(); return mem.get(k) || null; }, removeItem(k) { mem.delete(k); },
      setItem(k, t) { if (blocco) throw Error(); mem.set(k, t); } },
    fetch() { throw Error('nessun invio diretto'); }, document: documento };
  W.window = W; W.top = embedded ? {} : W;
  vm.runInNewContext(sorgente, W);
  const dl = () => JSON.parse(JSON.stringify((W.dataLayer || []).map((a) => Array.from(a))));
  return {
    W, avviso, revoca, mem, segnali,
    get richieste() { return dl().filter((a) => a[0] === 'event'); },
    get dataLayer() { return dl(); },
    get script() { return testa.children.filter((c) => c.tipo === 'script'); },
    get cookie() { return biscotti; },
    click() { segnali.click({ isTrusted: true, target: { closest: () => ({ protocol: 'https:', origin: 'https://ente.example', href: 'https://ente.example/segreto', matches: () => true }) } }); },
    form(valido = true) { ris.hidden = !valido; segnali.submit({ target: { id: 'form', value: 'segreto' }, isTrusted: true, defaultPrevented: true }); },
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
for (const chiudi of [true, false]) {
  const t = prova(); t.click(); assert.equal(t.richieste.length, 0);
  if (chiudi) t.dialogo().querySelector('.sp-close').onclick(); else t.bottoni()[0].onclick();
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
const consenso = t.dataLayer.find((a) => a[0] === 'consent' && a[1] === 'default');
assert.deepEqual(consenso[2], { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
const conf = t.dataLayer.find((a) => a[0] === 'config');
assert.equal(conf[1], GA); assert.equal(conf[2].allow_google_signals, false); assert.equal(conf[2].allow_ad_personalization_signals, false); assert.equal(conf[2].send_page_view, false);
assert.equal(t.richieste.length, 1); assert.equal(t.richieste[0][1], 'page_view');
assert.equal(t.richieste[0][2].page_location, host + '/bonus/prova.html');
t.segnali.visibilitychange(); t.segnali.pageshow({ persisted: true }); assert.equal(t.richieste.length, 1);
t.click(); assert.equal(t.richieste.at(-1)[1], 'sp_apri_ente'); assert.deepEqual(t.richieste.at(-1)[2], {});
for (const a of t.dataLayer) assert(!JSON.stringify(a).includes('segreto'), 'dato privato inviato a Google');
assert.equal(t.script.length, 1);
const altra = prova({ mem: t.mem, url: host + '/pro.html' }); altra.click(); assert.equal(altra.richieste.at(-1)[1], 'sp_contatto_pro');
assert(!altra.dialogo());
// 4. Revoca: niente più invii, Google Analytics disattivato, cookie _ga cancellati.
const r = prova({ cookie: '_ga=GA1.1.1; _ga_PF66EELP9N=GS1; altro=1' });
r.bottoni()[1].onclick(); const n = r.richieste.length; assert(n >= 1);
r.apri(); r.bottoni()[0].onclick(); r.click(); assert.equal(r.richieste.length, n);
assert.equal(r.W['ga-disable-' + GA], true); assert.equal(r.cookie, 'altro=1');
assert(r.dataLayer.some((a) => a[0] === 'consent' && a[1] === 'update' && a[2].analytics_storage === 'denied'));
// Revoca dalla pagina cookie.
const gestione = prova({ mem: t.mem, url: host + '/cookie.html' });
assert.equal(gestione.revoca.hidden, false); assert.equal(gestione.richieste.length, 0);
gestione.revoca.onclick(); assert(gestione.revoca.hidden); assert(!JSON.parse(gestione.mem.get(chiave)).stat);
// 5. Scadenza dopo sei mesi e informativa cambiata: si chiede di nuovo, nessun invio.
const sc = prova(); sc.bottoni()[1].onclick(); sc.avanza(190 * 86400000); sc.segnali.visibilitychange(); const k = sc.richieste.length; sc.click(); assert.equal(sc.richieste.length, k);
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

// Genera le pagine pubbliche del sito Spicci a partire dal catalogo (index.html) e dalla configurazione (strumenti/sito.json):
//   bonus/…            una pagina per ogni bonus + bonus/index.html
//   regioni/…          una pagina per Regione + regioni/index.html
//   comuni/…           una pagina per ogni Comune o area locale coperta
//   scadenze.html      bonus che chiudono nei prossimi 60 giorni
//   chi-siamo.html, contatti.html, privacy.html, cookie.html, termini.html, 404.html
//   sito-config.js     configurazione letta da sito.js (statistiche, pubblicità, consenso)
//   sitemap.xml, robots.txt, ads.txt (solo se AdSense è configurato)
// Uso:  node strumenti/genera-pagine.mjs             → scrive i file
//       node strumenti/genera-pagine.mjs --controlla → non scrive, esce con 1 se i file non sono aggiornati
// Non modificare a mano i file generati: cambia il catalogo, sito.json o questo script.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'strumenti', 'sito.json'), 'utf8'));
const BASE = CFG.base;
const CONTROLLA = process.argv.includes('--controlla');

// ---------- catalogo ----------
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const fine = js.lastIndexOf('})');
js = js.slice(0, fine) + "\n;globalThis.__S={ATTIVI,ARRIVO,LOC,REGIONI,serve:(typeof serve==='function'?serve:null)};\n" + js.slice(fine);
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub, construct: () => stub });
const ctx = { console, Intl, JSON, Math, Date, Number, String, Array, Object, RegExp, document: stub, window: stub, navigator: stub, location: stub,
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, setTimeout() {}, clearTimeout() {}, URLSearchParams,
  matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} };
ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(js, ctx);
const S = ctx.__S;

const V = (fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').match(/const V='spicci-(\d{4})-(\d{2})-(\d{2})/) || []);
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const DATA_ISO = V.length ? `${V[1]}-${V[2]}-${V[3]}` : '2026-01-01';
const ANNO = +DATA_ISO.slice(0, 4);
const DATA_IT = V.length ? `${+V[3]} ${MESI[+V[2] - 1]} ${V[1]}` : '';
const OGGI = Date.parse(DATA_ISO + 'T00:00:00Z');

// ---------- utilità ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[’'`]/g, '').replace(/€/g, 'euro').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
const pl = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
const taglia = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const nomeLuogo = (z) => z.replace(/^Comune (di |dell'|d')/, '');
const regioneDi = (z) => (S.LOC[z] ? S.LOC[z].reg : z);
function territorio(x) {
  if (!x.z) return { nome: 'Tutta Italia', gruppo: 'Nazionali', regione: null, comune: null };
  if (S.LOC[x.z]) { const reg = S.LOC[x.z].reg; return { nome: `${x.z}${reg ? ' (' + reg + ')' : ''}`, gruppo: 'Comuni', regione: reg || null, comune: x.z }; }
  return { nome: x.z, gruppo: 'Regioni', regione: x.z, comune: null };
}
// data di chiusura letta dal campo s ("entro il 30 novembre 2026"), come fa l'app
function chiusura(x) {
  const m = /(?:entro|fino|scade|oltre|\bal)\b.{0,30}?(\d{1,2})°? (gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?: (\d{4}))?/i.exec(x.s || '');
  if (!m) return null;
  const y = m[3] ? +m[3] : ANNO, mm = MESI.indexOf(m[2].toLowerCase()), d = +m[1];
  const t = Date.UTC(y, mm, d); if (isNaN(t)) return null;
  return { giorni: Math.round((t - OGGI) / 864e5), testo: `${d} ${MESI[mm]} ${y}`, iso: new Date(t).toISOString().slice(0, 10) };
}

// ---------- elenco misure con slug unico ----------
const misure = [];
const usati = new Set();
for (const [stato, L] of [['attivo', S.ATTIVI], ['arrivo', S.ARRIVO]]) {
  for (const x of L) {
    const ter = territorio(x);
    const luogo = x.z ? x.z.replace(/^Comune (di |dell'|d')/, '').replace(/^Unione /, '') : '';
    const norm = (s) => slugify(s).replace(/-/g, ' ');
    const nome = luogo && !norm(x.t).includes(norm(luogo)) ? `${x.t} – ${luogo}` : x.t;
    let slug = slugify(nome) || 'bonus';
    if (usati.has(slug)) slug = slugify(nome + ' ' + (x.z || 'italia'));
    let n = 2; const base = slug; while (usati.has(slug)) slug = `${base}-${n++}`;
    usati.add(slug);
    misure.push({ x, stato, ter, slug, nome });
  }
}
const attive = misure.filter((m) => m.stato === 'attivo'), inArrivo = misure.filter((m) => m.stato === 'arrivo');
const REG = [...S.REGIONI].sort((a, b) => a.localeCompare(b, 'it'));
const slugReg = (r) => slugify(r);
const COMUNI = Object.keys(S.LOC).sort((a, b) => nomeLuogo(a).localeCompare(nomeLuogo(b), 'it'));
const slugCom = (z) => slugify(nomeLuogo(z));
const diReg = (r) => misure.filter((m) => m.ter.regione === r);
const diCom = (z) => misure.filter((m) => m.ter.comune === z);

// ---------- pezzi comuni ----------
const CSS = `:root{--bg:#fff8ec;--card:#fff;--ink:#22252b;--muted:#666b73;--line:#f1e2c6;--a1:#f4511e;--a2:#c2410c;--ok:#e8f6ec;--warn:#fff4d6}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:760px;margin:0 auto;padding:16px 18px 60px}a{color:var(--a2)}h1{font-size:28px;line-height:1.2;margin:12px 0 8px}
h2{font-size:20px;margin:28px 0 8px}h3{font-size:17px;margin:20px 0 6px}.muted{color:var(--muted);font-size:14px}.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin:12px 0}
.top{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:10px;border-bottom:1px solid var(--line)}
.logo{font-weight:900;font-size:20px;text-decoration:none;color:var(--ink)}.logo small{display:block;font-weight:600;font-size:12px;color:var(--muted)}
.nav{display:flex;gap:14px;flex-wrap:wrap;font-weight:700;font-size:15px}.nav a{text-decoration:none}
.bc{font-size:13px;color:var(--muted);margin:10px 0 0}.bc a{color:var(--muted)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 6px}.chip{background:#fff;border:1px solid var(--line);border-radius:999px;padding:2px 10px;font-size:13px;font-weight:700}
.chip.on{background:var(--ok);border-color:#bfe5c9}.chip.wait{background:var(--warn);border-color:#f3dc9b}
.amount{font-size:22px;font-weight:800;color:var(--a2);margin:2px 0 8px}dl{margin:0}dt{font-weight:800;margin-top:10px}dd{margin:2px 0 0}
.btn{display:block;text-align:center;background:var(--a1);color:#fff;text-decoration:none;font-weight:800;border-radius:14px;padding:13px 16px;margin:14px 0 6px}
.btn.alt{background:#fff;color:var(--a2);border:2px solid var(--a1)}.note{background:var(--warn);border-radius:12px;padding:10px 12px;font-size:14px}
ul{padding-left:20px}li{margin:4px 0}.cols{columns:2 280px;column-gap:24px}.cols li{break-inside:avoid}
table{border-collapse:collapse;width:100%;font-size:15px}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid var(--line);vertical-align:top}
footer{margin-top:40px;padding-top:14px;border-top:1px solid var(--line);font-size:13px;color:var(--muted)}footer a{color:var(--muted)}
.linkbtn{background:none;border:0;padding:0;font:inherit;color:var(--muted);text-decoration:underline;cursor:pointer}`;

function pagina({ titolo, descr, canon, corpo, livello = 0, dati = [], briciole = null, tipo = 'website', assoluto = false, noindex = false }) {
  const su = assoluto ? BASE : (livello ? '../' : './');
  const bc = briciole ? `<nav class="bc" aria-label="Percorso">${briciole.map(([t, h]) => (h !== null ? `<a href="${esc(su + h)}">${esc(t)}</a>` : esc(t))).join(' › ')}</nav>` : '';
  const ldBc = briciole ? [ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: briciole.map(([t, h], i) => ({ '@type': 'ListItem', position: i + 1, name: t, ...(h !== null ? { item: BASE + h } : { item: canon }) })) })] : [];
  const ldPag = canon ? [ld({ '@context': 'https://schema.org', '@type': 'WebPage', name: titolo, description: descr, url: canon, inLanguage: 'it-IT', dateModified: DATA_ISO, isPartOf: { '@type': 'WebSite', name: CFG.nome, url: BASE }, publisher: { '@type': 'Organization', name: CFG.nome, url: BASE } })] : [];
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titolo)}</title><meta name="description" content="${esc(descr)}">${canon ? `<link rel="canonical" href="${esc(canon)}">` : ''}${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="${tipo}"><meta property="og:site_name" content="${esc(CFG.nome)}"><meta property="og:locale" content="it_IT"><meta property="og:title" content="${esc(titolo)}"><meta property="og:description" content="${esc(descr)}">${canon ? `<meta property="og:url" content="${esc(canon)}">` : ''}<meta property="og:image" content="${BASE}icons/icon-512.png"><meta name="twitter:card" content="summary">
<meta name="theme-color" content="#f4511e"><link rel="icon" href="${su}favicon.ico"><link rel="apple-touch-icon" href="${su}icons/apple-touch-icon.png">
<style>${CSS}</style>${[...ldPag, ...ldBc, ...dati].join('')}</head><body><div class="wrap">
<header class="top"><a class="logo" href="${su}">${esc(CFG.nome)}<small>${esc(CFG.slogan)}</small></a><nav class="nav" aria-label="Menu principale"><a href="${su}bonus/">Tutti i bonus</a><a href="${su}regioni/">Regioni e Comuni</a><a href="${su}scadenze.html">Scadenze</a></nav></header>
${bc}
<main>
${corpo}
</main>
<footer><p><b>${esc(CFG.nome)} non è un sito della Pubblica Amministrazione</b> e non rappresenta nessun ente pubblico: fa sempre fede il bando ufficiale dell'ente. Le informazioni possono cambiare; controlla sempre sulla pagina ufficiale prima di fare domanda. I link agli enti non sono mai a pagamento. Catalogo aggiornato al ${esc(DATA_IT)}.</p>
<p><a href="${su}">App Spicci</a> · <a href="${su}bonus/">Tutti i bonus</a> · <a href="${su}regioni/">Regioni e Comuni</a> · <a href="${su}scadenze.html">Scadenze</a> · <a href="${su}fonti.html">Fonti</a> · <a href="${su}chi-siamo.html">Chi siamo</a> · <a href="${su}contatti.html">Contatti</a> · <a href="${su}aiuto.html">Aiuto</a> · <a href="${su}pro.html">Per professionisti</a></p>
<p><a href="${su}privacy.html">Privacy</a> · <a href="${su}cookie.html">Cookie</a> · <a href="${su}termini.html">Termini</a> · <button type="button" class="linkbtn" data-preferenze-cookie>Preferenze cookie</button></p>
<p>© ${ANNO} ${esc(CFG.nome)} · ${esc(CFG.titolare)}${CFG.piva ? ' · P. IVA ' + esc(CFG.piva) : ''}</p></footer>
</div><script src="${su}sito-config.js"></script><script src="${su}sito.js" data-pagina="sito"></script></body></html>
`;
}
// Gli spazi restano esclusi finché non sarà adottato un controllo separato per gli annunci.
const adv = (nome) => (CFG.adsense && CFG.slot && CFG.slot[nome] ? `<aside class="adv" data-adv="${nome}" aria-label="Pubblicità"><span>Pubblicità</span></aside>` : '');
const cta = (su) => `<a class="btn alt" href="${su}">Scopri in un minuto quali bonus fanno per te</a><p class="muted">Spicci è gratuita e il tuo profilo resta sul tuo telefono.</p>`;
const voce = (m, su, conLuogo) => `<li><a href="${su}bonus/${m.slug}.html">${esc(m.x.t)}</a> <span class="muted">· ${esc(m.x.a)}${conLuogo && m.ter.comune ? ' · ' + esc(nomeLuogo(m.ter.comune)) : ''}</span></li>`;
const elenco = (L, su, conLuogo) => (L.length ? `<ul>${L.map((m) => voce(m, su, conLuogo)).join('')}</ul>` : '<p class="muted">Nessuna misura in questo momento.</p>');

// ---------- pagina di un bonus ----------
function paginaBonus(m) {
  const { x, stato, ter, slug, nome } = m;
  const aperto = stato === 'attivo';
  const titolo = `${nome}: requisiti, importo e come fare domanda | ${CFG.nome}`;
  const descr = taglia(`${nome} (${ter.nome}). ${x.a}. ${x.r}`.replace(/\s+/g, ' '), 158);
  let ts = null; try { ts = S.serve ? S.serve(x) : null; } catch { ts = null; }
  const righe = [];
  righe.push(`<dt>Per chi</dt><dd>${esc(x.r)}</dd>`);
  if (aperto && x.todo) righe.push(`<dt>Come si fa</dt><dd>${esc(x.todo)}</dd>`);
  if (ts) righe.push(`<dt>Ti serve</dt><dd>${esc(ts)}</dd>`);
  righe.push(aperto ? `<dt>Scadenza</dt><dd>${esc(x.s)}</dd>` : `<dt>Quando</dt><dd>${esc(x.w)}</dd>`);
  if (x.e) righe.push(`<dt>Ente</dt><dd>${esc(x.e)}</dd>`);
  const simili = misure.filter((o) => o !== m && o.x.c === x.c && (o.ter.regione === ter.regione) && o.stato === 'attivo').slice(0, 6);
  const briciole = [[CFG.nome, ''], ['Tutti i bonus', 'bonus/']];
  if (ter.regione) briciole.push([ter.regione, `regioni/${slugReg(ter.regione)}.html`]);
  if (ter.comune) briciole.push([nomeLuogo(ter.comune), `comuni/${slugCom(ter.comune)}.html`]);
  briciole.push([nome, null]);
  const altri = ter.comune ? `<p>Vedi anche <a href="../comuni/${slugCom(ter.comune)}.html">tutti i bonus di ${esc(nomeLuogo(ter.comune))}</a> e <a href="../regioni/${slugReg(ter.regione)}.html">della Regione ${esc(ter.regione)}</a>.</p>`
    : ter.regione ? `<p>Vedi anche <a href="../regioni/${slugReg(ter.regione)}.html">tutti i bonus della Regione ${esc(ter.regione)}</a>.</p>` : '';
  const corpo = `<div class="chips"><span class="chip ${aperto ? 'on' : 'wait'}">${aperto ? 'Aperto' : 'In arrivo'}</span><span class="chip">${esc(x.c)}</span><span class="chip">${esc(ter.nome)}</span></div>
<h1>${x.i ? esc(x.i) + ' ' : ''}${esc(nome)}</h1>
<div class="card"><div class="amount">${esc(x.a)}</div><dl>${righe.join('')}</dl>
${x.dub ? '<p class="note">Le fonti non sono del tutto concordi su alcuni dettagli: controlla sulla pagina ufficiale.</p>' : ''}
${x.u ? `<a class="btn" href="${esc(x.u)}" target="_blank" rel="noopener">Vai alla pagina ufficiale del bonus →</a>` : '<p class="muted">La pagina ufficiale della prossima edizione non è ancora disponibile.</p>'}
${cta('../')}</div>
${adv('sotto-scheda')}
${altri}
${simili.length ? `<h2>Altri bonus simili</h2><ul>${simili.map((o) => `<li><a href="${o.slug}.html">${esc(o.x.t)}</a> <span class="muted">· ${esc(o.x.a)}</span></li>`).join('')}</ul>` : ''}
${adv('fondo-pagina')}`;
  return pagina({ titolo, descr, canon: `${BASE}bonus/${slug}.html`, corpo, livello: 1, briciole, tipo: 'article' });
}

// ---------- elenco di tutti i bonus ----------
function paginaIndice() {
  const perGruppo = (L) => {
    const naz = L.filter((m) => m.ter.gruppo === 'Nazionali');
    const cat = [...new Set(naz.map((m) => m.x.c))].sort((a, b) => a.localeCompare(b, 'it'));
    let h = `<h3>In tutta Italia</h3>` + cat.map((c) => `<h4>${esc(c)}</h4>${elenco(naz.filter((m) => m.x.c === c), '../')}`).join('');
    const reg = [...new Set(L.filter((m) => m.ter.regione).map((m) => m.ter.regione))].sort((a, b) => a.localeCompare(b, 'it'));
    h += reg.map((r) => `<h3><a href="../regioni/${slugReg(r)}.html">${esc(r)}</a></h3>${elenco(L.filter((m) => m.ter.regione === r), '../', true)}`).join('');
    return h;
  };
  const corpo = `<h1>Tutti i bonus: Stato, Regioni e Comuni</h1>
<p>L'elenco completo dei bonus, contributi e agevolazioni che ${esc(CFG.nome)} controlla: <b>${attive.length} aperti ora</b> e ${inArrivo.length} in arrivo, con il link alla pagina ufficiale di ognuno. Cerchi quelli del tuo territorio? Vai a <a href="../regioni/">Regioni e Comuni</a>. Per sapere quali fanno per te, <a href="../">compila il profilo nell'app</a>.</p>
${adv('sotto-scheda')}
<h2>Aperti ora</h2>${perGruppo(attive)}<h2>In arrivo</h2>${perGruppo(inArrivo)}`;
  return pagina({ titolo: `Tutti i bonus ${ANNO} di Stato, Regioni e Comuni | ${CFG.nome}`, descr: `Elenco dei bonus e contributi aperti e in arrivo in Italia: ${attive.length} aperti ora, con requisiti, importi e link alla pagina ufficiale.`, canon: `${BASE}bonus/`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Tutti i bonus', null]] });
}

// ---------- Regioni e Comuni ----------
function paginaRegioni() {
  const righe = REG.map((r) => {
    const L = diReg(r), a = L.filter((m) => m.stato === 'attivo').length, w = L.length - a;
    const com = COMUNI.filter((z) => S.LOC[z].reg === r);
    return `<tr><td><a href="${slugReg(r)}.html"><b>${esc(r)}</b></a>${com.length ? `<br><span class="muted">${com.map((z) => `<a href="../comuni/${slugCom(z)}.html">${esc(nomeLuogo(z))}</a>`).join(', ')}</span>` : ''}</td><td>${a}</td><td>${w}</td></tr>`;
  }).join('');
  const corpo = `<h1>Bonus per Regione e per Comune</h1>
<p>Oltre ai bonus nazionali, ogni Regione e molti Comuni hanno contributi propri per affitto, figli, studio, trasporti e lavoro. ${esc(CFG.nome)} ne segue ${REG.length} Regioni e ${COMUNI.length} Comuni e aree locali, e li aggiorna tre volte a settimana.</p>
${adv('sotto-scheda')}
<table><thead><tr><th>Regione e Comuni coperti</th><th>Aperti</th><th>In arrivo</th></tr></thead><tbody>${righe}</tbody></table>
<p class="muted">I numeri contano le misure regionali e comunali; a queste si aggiungono i ${attive.filter((m) => !m.x.z).length} bonus nazionali aperti, validi in tutta Italia.</p>`;
  return pagina({ titolo: `Bonus regionali e comunali ${ANNO}: tutte le Regioni e i Comuni | ${CFG.nome}`, descr: `Bonus e contributi di ${REG.length} Regioni e ${COMUNI.length} Comuni italiani, aperti e in arrivo, con link alla pagina ufficiale.`, canon: `${BASE}regioni/`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Regioni e Comuni', null]] });
}
function paginaRegione(r) {
  const L = diReg(r), reg = L.filter((m) => !m.ter.comune), com = COMUNI.filter((z) => S.LOC[z].reg === r);
  const a = L.filter((m) => m.stato === 'attivo');
  const blocchiCom = com.map((z) => {
    const M = diCom(z).filter((m) => m.stato === 'attivo');
    return `<h3><a href="../comuni/${slugCom(z)}.html">${esc(nomeLuogo(z))}</a></h3>${elenco(M, '../')}`;
  }).join('');
  const corpo = `<h1>Bonus e contributi in ${esc(r)}</h1>
<p>In ${esc(r)} ${esc(CFG.nome)} segue <b>${pl(a.length, 'misura aperta', 'misure aperte')}</b> tra Regione e Comuni, più i bonus nazionali. Ogni scheda ha importo, requisiti, scadenza e il link alla pagina ufficiale.</p>
${cta('../')}
<h2>Della Regione ${esc(r)}: aperti ora</h2>${elenco(reg.filter((m) => m.stato === 'attivo'), '../')}
${adv('sotto-scheda')}
${com.length ? `<h2>Dei Comuni: aperti ora</h2>${blocchiCom}` : ''}
<h2>In arrivo in ${esc(r)}</h2>${elenco(L.filter((m) => m.stato === 'arrivo'), '../', true)}
<p>Valgono anche qui i <a href="../bonus/">bonus nazionali</a> per tutta Italia.</p>
${adv('fondo-pagina')}`;
  return pagina({ titolo: `Bonus ${r} ${ANNO}: contributi aperti e in arrivo | ${CFG.nome}`, descr: taglia(`Bonus e contributi della Regione ${r} e dei suoi Comuni: ${a.length} aperti ora, con importi, requisiti, scadenze e link ufficiali.`, 158), canon: `${BASE}regioni/${slugReg(r)}.html`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Regioni e Comuni', 'regioni/'], [r, null]] });
}
function paginaComune(z) {
  const r = S.LOC[z].reg, n = nomeLuogo(z), L = diCom(z);
  const a = L.filter((m) => m.stato === 'attivo'), w = L.filter((m) => m.stato === 'arrivo');
  const regA = diReg(r).filter((m) => !m.ter.comune && m.stato === 'attivo');
  const unione = z === 'Rubicone e Mare', luogo = (unione ? 'nell’Unione ' : 'a ') + esc(n);
  const corpo = `<h1>Bonus e contributi ${luogo}</h1>
<p>Le misure per chi vive ${luogo}: ${unione ? 'dall’Unione' : 'dal Comune'} <b>${pl(a.length, 'misura aperta', 'misure aperte')}</b> e ${pl(w.length, 'in arrivo', 'in arrivo')}, più ${pl(regA.length, 'misura aperta', 'misure aperte')} della Regione ${esc(r)} e i bonus nazionali.</p>
${unione ? '<p>Ne fanno parte Borghi, Cesenatico, Gambettola, Gatteo, Longiano, Roncofreddo, San Mauro Pascoli, Savignano sul Rubicone e Sogliano al Rubicone. Controlla nel singolo bando quali Comuni partecipano.</p> ' : ''}${cta('../')}
<h2>${unione ? 'Dell’Unione' : 'Del Comune'}: aperti ora</h2>${elenco(a, '../')}
${adv('sotto-scheda')}
<h2>${unione ? 'Dell’Unione' : 'Del Comune'}: in arrivo</h2>${elenco(w, '../')}
<h2>Della Regione ${esc(r)}: aperti ora</h2>${elenco(regA, '../')}
<p>Vedi anche <a href="../regioni/${slugReg(r)}.html">tutti i bonus in ${esc(r)}</a> e i <a href="../bonus/">bonus nazionali</a>.</p>
${adv('fondo-pagina')}`;
  return pagina({ titolo: `Bonus ${n} ${ANNO}: contributi ${unione ? 'dell’Unione' : 'del Comune'} aperti e in arrivo | ${CFG.nome}`, descr: taglia(`Bonus e contributi per chi vive ${unione ? "nell’Unione " : "a "}${n}: ${a.length} aperti ora ${unione ? 'dall’Unione' : 'dal Comune'}, più quelli della Regione ${r}. Importi, requisiti, scadenze e link ufficiali.`, 158), canon: `${BASE}comuni/${slugCom(z)}.html`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Regioni e Comuni', 'regioni/'], [r, `regioni/${slugReg(r)}.html`], [n, null]] });
}

// ---------- scadenze ----------
function tipoTermine(x) {
  const s = x.s || '';
  const tipo = [/^Primo acquisto/i, /^Acquist[oi]/i, /^Spese/i, /^Primo lotto/i, /assunzioni/i, /voli fino/i, /^Domand[ae]/i, /^Valida/i].findIndex((r) => r.test(s));
  const voce = ['Primo acquisto', 'Acquisto', 'Spese', 'Primo lotto', 'Assunzioni', 'Voli', 'Domanda', 'Validità'][tipo] || 'Termine';
  const ora = /(?:ore|alle) (\d{1,2})(?::(\d{2}))?/i.exec(s);
  return voce + (ora ? ' · ' + ora[1].padStart(2, '0') + ':' + (ora[2] || '00') : '');
}
function paginaScadenze() {
  const L = attive.map((m) => ({ m, c: chiusura(m.x) })).filter((o) => o.c && o.c.giorni >= 0 && o.c.giorni <= 60).sort((a, b) => a.c.giorni - b.c.giorni || a.m.x.t.localeCompare(b.m.x.t, 'it'));
  const righe = L.map(({ m, c }) => `<tr><td><time datetime="${c.iso}">${esc(c.testo)}</time><br><span class="muted">${esc(tipoTermine(m.x))}</span></td><td><a href="bonus/${m.slug}.html">${esc(m.x.t)}</a><br><span class="muted">${esc(m.ter.gruppo === 'Nazionali' ? 'Tutta Italia' : (m.ter.comune ? nomeLuogo(m.ter.comune) : m.ter.regione))} · ${esc(m.x.a)}</span></td></tr>`).join('');
  const corpo = `<h1>Bonus in scadenza nei prossimi 60 giorni</h1>
<p>${L.length === 1 ? 'Una scadenza' : L.length + ' scadenze'} nei 60 giorni dal ${esc(DATA_IT)}. Controlla se la data riguarda la domanda, un acquisto o un altro requisito. Verifica sempre i termini sul sito dell’ente.</p>
${adv('sotto-scheda')}
${L.length ? `<div class="filtro-date" hidden><label for="cercaScadenza">Cerca per bonus, luogo o data</label><input id="cercaScadenza" type="search" placeholder="Es. Rimini, affitto, gennaio" autocomplete="off"><span id="numeroScadenze" role="status"></span></div>
<table id="calendario"><thead><tr><th scope="col">Data e azione</th><th scope="col">Bonus</th></tr></thead><tbody>${righe}</tbody></table>` : '<p class="muted">Nessuna scadenza nei prossimi 60 giorni.</p>'}
${cta('./')}
${adv('fondo-pagina')}`;
  return pagina({ titolo: `Bonus in scadenza: le date dei prossimi 60 giorni | ${CFG.nome}`, descr: `Calendario dei bonus e contributi che chiudono nei prossimi 60 giorni, con la data di scadenza e il link alla pagina ufficiale.`, canon: `${BASE}scadenze.html`, corpo, livello: 0, briciole: [[CFG.nome, ''], ['Scadenze', null]] });
}

// ---------- pagine istituzionali e legali ----------
const MAIL = `<a href="mailto:${esc(CFG.email)}">${esc(CFG.email)}</a>`;
function paginaChiSiamo() {
  const corpo = `<h1>Chi siamo</h1>
<p><b>${esc(CFG.nome)}</b> è un servizio indipendente e gratuito che raccoglie in un solo posto i bonus, i contributi e le agevolazioni di Stato, Regioni e Comuni, e aiuta ognuno a capire quali potrebbero riguardarlo. È gestito da ${esc(CFG.titolare)}.</p>
<h2>Cosa facciamo</h2>
<ul><li>Seguiamo ${attive.length} misure aperte e ${inArrivo.length} in arrivo, in ${REG.length} Regioni e ${COMUNI.length} Comuni e aree locali.</li>
<li>Per ogni misura scriviamo in parole semplici importo, requisiti, scadenza e cosa fare, con il link alla pagina ufficiale precisa.</li>
<li>Nell'app, il profilo di ognuno resta sul suo telefono: non chiediamo registrazione.</li></ul>
<h2>Come lavoriamo</h2>
<ul><li><b>Solo fonti ufficiali</b>: INPS, Agenzia delle Entrate, ministeri, Gazzetta Ufficiale, Regioni, Comuni, portali dell'Unione europea. I siti di notizie servono solo come segnale. L'elenco è nella pagina <a href="fonti.html">Fonti</a>.</li>
<li><b>Aggiornamento tre volte a settimana</b>: controlliamo scadenze, nuove misure e bandi chiusi. Il catalogo è aggiornato con l'aiuto di strumenti automatici, anche di intelligenza artificiale; ogni modifica viene registrata con la fonte ufficiale.</li>
<li><b>Controllo dei link ogni settimana</b>: un controllo automatico apre tutti i link agli enti e segnala quelli da correggere.</li>
<li><b>Linguaggio prudente</b>: scriviamo "potresti averne diritto", mai "ti spetta". La conferma la danno solo l'ente, un CAF o un patronato.</li>
<li><b>Correzioni</b>: se trovi un errore scrivici a ${MAIL}. Lo correggiamo il prima possibile.</li></ul>
<h2>Indipendenza</h2>
<p>${esc(CFG.nome)} non è un sito della Pubblica Amministrazione e non agisce per conto di nessun ente. Stiamo preparando <a href="pro.html">Spicci Pro</a> per professionisti e raccogliamo <a href="pubblicita.html">proposte di sponsorizzazione</a>. Chi finanzia uno spazio non può cambiare requisiti e risultati. I link agli enti ufficiali non sono mai a pagamento e nessun inserzionista decide quali bonus pubblicare.</p>
${cta('./')}`;
  const org = ld({ '@context': 'https://schema.org', '@type': 'Organization', name: CFG.nome, url: BASE, logo: BASE + 'icons/icon-512.png', slogan: CFG.slogan, email: CFG.email, founder: { '@type': 'Person', name: CFG.titolare }, ...(CFG.piva ? { vatID: 'IT' + CFG.piva } : {}) });
  return pagina({ titolo: `Chi siamo e come lavoriamo | ${CFG.nome}`, descr: `${CFG.nome} raccoglie bonus e contributi di Stato, Regioni e Comuni da fonti ufficiali, aggiornati tre volte a settimana. Chi siamo, metodo e indipendenza.`, canon: `${BASE}chi-siamo.html`, corpo, dati: [org], briciole: [[CFG.nome, ''], ['Chi siamo', null]] });
}
function paginaContatti() {
  const corpo = `<h1>Contatti</h1>
<p>Scrivici a ${MAIL}. Rispondiamo di solito entro pochi giorni lavorativi.</p>
<div class="card"><h2>Hai trovato un errore o manca un bonus?</h2><p>Indica il nome del bonus e, se puoi, il link alla pagina ufficiale dell'ente. Controlliamo e correggiamo il catalogo.</p></div>
<div class="card"><h2>Sei un CAF, un patronato o uno studio professionale?</h2><p>Scopri <a href="pro.html">Spicci Pro</a>, lo strumento per seguire i bandi dei tuoi clienti.</p></div>
<div class="card"><h2>Vuoi diventare sponsor?</h2><p>Scopri <a href="pubblicita.html">come proporre una sponsorizzazione</a> su una pagina pubblica di Spicci.</p></div>
<div class="card"><h2>Enti, aziende e collaborazioni</h2><p>Per Comuni che vogliono segnalare un bando, aziende di welfare, banche, stampa e partnership scrivi con oggetto "Collaborazione".</p></div>
<p class="muted">${esc(CFG.nome)} non può presentare domande per tuo conto né dirti se un bonus ti spetta: per questo rivolgiti all'ente indicato nella scheda, a un CAF o a un patronato.</p>`;
  return pagina({ titolo: `Contatti | ${CFG.nome}`, descr: `Come contattare ${CFG.nome}: segnalazioni di errori, nuovi bonus, professionisti, enti e collaborazioni.`, canon: `${BASE}contatti.html`, corpo, briciole: [[CFG.nome, ''], ['Contatti', null]] });
}
// L'attivazione esplicita richiede prima il collaudo del server. Vedi misurazione.md.
const versioneConsenso = 'sp1';
const endpoint = 'https://stat.spiccibonus.it/v1/evento';
const abilita = CFG.statisticheApprovate === versioneConsenso;
if (CFG.ga4 || CFG.adsense || CFG.cmp !== 'spicci' || (abilita && BASE !== 'https://spiccibonus.it/')) {
  throw new Error('Configurazione non compatibile con le statistiche di Spicci.');
}
const statoStat = abilita ? 'facoltative' : 'disattivate';
// I dati dell'inserzionista provengono esclusivamente da un accordo approvato dal titolare.
// Il file non deve contenere dati dei lettori o recapiti privati.
function leggiSponsor() {
  const camp = JSON.parse(fs.readFileSync(path.join(ROOT, 'strumenti', 'sponsor.json'), 'utf8'));
  if (!camp || camp.attiva !== true) return null;
  const pagine = new Set(['/bonus/', '/regioni/', '/scadenze.html', ...REG.map(r => '/regioni/'+slugReg(r)+'.html')]);
  const requisiti = {nome:60,titolo:85,testo:180};
  const testoOK = Object.entries(requisiti).every(([k,n]) =>
    typeof camp[k] === 'string' && camp[k].trim().length > 1 && camp[k].length <= n && !/[<>\x00-\x1f]/.test(camp[k]));
  const data = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().replace('.000Z','Z') === s;
  if (BASE !== 'https://spiccibonus.it/' || camp.tipo !== 'contesto-1' || !testoOK ||
      !data(camp.dal) || !data(camp.fino) || Date.parse(camp.dal) >= Date.parse(camp.fino) ||
      !Array.isArray(camp.pagine) || !camp.pagine.length || !camp.pagine.every(k=>pagine.has(k)) ||
      typeof camp.sito !== 'string' || !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:\/[a-zA-Z0-9._~/-]*)?$/.test(camp.sito) ||
      new URL(camp.sito).origin === new URL(BASE).origin || Object.keys(camp).sort().join()!=='attiva,dal,fino,nome,pagine,sito,testo,tipo,titolo') {
    throw Error('Sponsorizzazione non valida. Verificare date UTC, pagine, testo e indirizzo HTTPS privo di parametri.');
  }
  return {versione:createHash('sha256').update(JSON.stringify(camp)).digest('hex').slice(0,20),tipo:camp.tipo,nome:camp.nome,titolo:camp.titolo,testo:camp.testo,sito:camp.sito,
          dal:Date.parse(camp.dal),fino:Date.parse(camp.fino),pagine:camp.pagine};
}
const sponsor = leggiSponsor();
const statoSponsor = sponsor ? 'Sponsor facoltativi sulle pagine interessate.' : 'Nessuna campagna pubblicitaria attiva.';
const infoSponsor = sponsor ? `<p>Nel periodo della campagna di <b>${esc(sponsor.nome)}</b> puoi scegliere di vedere un messaggio pubblicitario in alcune pagine pubbliche. Spicci lo mostra in base alla pagina, con il tuo consenso. La scelta è indipendente dalle statistiche. Nessuno script o pixel dell’inserzionista viene caricato. I dati del profilo non vengono usati per selezionare la pubblicità. Se apri volontariamente il suo sito, il destinatario riceve dati tecnici di connessione secondo la propria informativa. Non trasmettiamo la pagina di provenienza.</p>` : '<p>Non sono attivi messaggi degli sponsor e non raccogliamo consensi per campagne future.</p>';
function paginaPubblicita() {
  const corpo=`<h1>Diventa sponsor di Spicci</h1>
<p>Aiuta a mantenere gratuita la ricerca dei bonus. Puoi proporre una sponsorizzazione a durata definita su una pagina pubblica di Spicci.</p>
<div class="card"><h2>Dove può comparire il tuo messaggio</h2>
<p>Puoi scegliere il <a href="scadenze.html">calendario delle scadenze</a>, l’<a href="bonus/">indice dei bonus</a> o una <a href="regioni/">pagina regionale</a>. Chi apre la stessa pagina e sceglie di vedere gli sponsor trova lo stesso messaggio, indipendentemente da dove vive.</p>
<p>Un solo spazio in fondo alla pagina, separato dai bandi, con la dicitura <b>Pubblicità</b>, il nome dello sponsor, un testo breve e il collegamento al suo sito.</p></div>
<h2>Cosa resta indipendente</h2>
<ul><li>I risultati personali, il questionario e le schede dei bonus restano senza annunci.</li>
<li>Chi sponsorizza una pagina non può cambiare requisiti, scadenze, ordine dei risultati o link agli enti.</li>
<li>Non cediamo contatti, ricerche, ISEE o profili dei cittadini. Nei messaggi non accettiamo pixel, moduli o strumenti di tracciamento del partner.</li></ul>
<h2>Proponi una collaborazione</h2>
<p>Indica la tua organizzazione, il servizio, la pagina e il periodo che ti interessano. Valutiamo ogni proposta prima di concordare contenuto, durata e compenso. Non garantiamo un numero di visualizzazioni o di contatti.</p>
<a class="btn" href="mailto:${esc(CFG.email)}?subject=${encodeURIComponent('Sponsorizzazione su Spicci')}&amp;body=${encodeURIComponent('Organizzazione\n\nServizio proposto\n\nPagina di interesse\n\nPeriodo desiderato\n\nSito web\n')}" rel="noreferrer">Scrivi a Spicci</a>
<p class="muted">Si apre la tua app di posta. Usa solo dati di lavoro, senza inviare informazioni o documenti di chi cerca un bonus. Leggi l’<a href="privacy.html">informativa privacy</a>.</p>
<h2>Se usi Spicci per cercare un bonus</h2>
<p>${statoSponsor} Il servizio resta gratuito qualunque sia la tua scelta. Puoi controllare le opzioni da <button type="button" class="linkbtn" data-preferenze-cookie>Preferenze cookie</button>.</p>`;
  return pagina({titolo:'Diventa sponsor di Spicci',descr:'Proponi una sponsorizzazione sulle pagine pubbliche di Spicci. Il catalogo resta indipendente e i profili dei cittadini restano privati.',corpo,canon:BASE+'pubblicita.html',briciole:[[CFG.nome,''],['Sponsorizzazioni',null]]});
}

function paginaPrivacy() {
  const corpo = `<h1>Informativa privacy</h1>
<p class="muted">Versione del 14 dicembre 2026 · Regolamento UE 2016/679, articoli 13 e 14.</p>
<p>Puoi consultare Spicci senza creare un account. Le risposte per suggerire i bonus restano nel browser. <b>Statistiche ${statoStat}. ${statoSponsor}</b></p>
<h2>Titolare del trattamento</h2><p>${esc(CFG.titolare)}${CFG.piva ? ', P. IVA ' + esc(CFG.piva) : ''}. Contatto: ${MAIL}.</p>
<h2>1. Ricerca e profilo</h2><p>Puoi sfogliare il catalogo senza compilare il profilo. Se chiedi suggerimenti, il browser confronta le misure con età e territorio ed eventualmente con lavoro, famiglia, ISEE e situazioni personali che scegli di indicare. Le risposte, i preferiti e le attività spuntate sono conservati nel browser per ritrovarli quando torni.</p>
<p>Per eliminarli apri <a href="./?v=profilo">Profilo</a> e premi “Cancella i dati salvati”. Se il dispositivo è condiviso, elimina il profilo dopo l’uso. Puoi omettere le informazioni sulla salute. Non inviare certificati, documenti o credenziali.</p>
<h2>2. Statistiche web · ${statoStat}</h2>
${abilita ? `<p>Solo col consenso (art. 6.1.a GDPR) usiamo la memoria del browser e il server di Spicci in Germania per misurare l’uso, migliorare il servizio e documentarne i risultati. Stimiamo browser per mese, visite, ritorni e canali generali di provenienza. Contiamo pagine viste, ricerche completate e clic verso enti e contatto Pro.</p>
<p>Il contatore riceve eventi prestabiliti e indicatori sì/no. Non gli inviamo URL delle schede, destinazioni, risposte, parole cercate o identificativi dei visitatori. Il server riceve anche dati di rete e browser. Per sicurezza limita le richieste usando in memoria un codice derivato dall’IP per finestre di un minuto. L’archivio statistico conserva solo totali giornalieri per il mese corrente e i 35 precedenti. Le copie di sicurezza possono persistere fino alla loro rotazione.</p>
<p>Rifiutare non limita il servizio. Puoi revocare il consenso da “Preferenze cookie” in qualsiasi momento. La revoca interrompe le nuove misure su questo browser e non modifica la liceità dei trattamenti precedenti né i totali già elaborati. Vedi la <a href="cookie.html">cookie policy</a>.</p>` : '<p>Le statistiche facoltative sono disattivate. Il sito non invia eventi al contatore e non usa strumenti di profilazione pubblicitaria.</p>'}
<h2>3. Pubblicità e vendita di dati</h2>${infoSponsor}<p>Non vendiamo profili, risposte, preferiti, identificativi dei visitatori o elenchi di contatti. L’eventuale presentazione dei risultati del progetto a potenziali partner o acquirenti è limitata a riepiloghi anonimi che non consentano di identificare persone.</p>
<h2>4. Contatti via email</h2><p>Se ci scrivi, usiamo il tuo indirizzo e il contenuto del messaggio solo per risponderti. Base giuridica: risposta a una tua richiesta (art. 6.1.b GDPR). Conserviamo i messaggi per il tempo necessario a gestire la richiesta, e comunque non oltre 24 mesi.</p>
<h2>5. Dati tecnici dell'hosting</h2><p>Il servizio che ospita il sito (GitHub Pages, di GitHub Inc.) può registrare per sicurezza dati tecnici come indirizzo IP, data e browser. Base giuridica: legittimo interesse alla sicurezza del servizio (art. 6.1.f GDPR).</p>
<p>Il gestore dell’hosting riceve la richiesta della pagina che apri. I siti degli enti che visiti tramite i link di Spicci trattano i dati in base alle loro informative.</p>
<h2>Destinatari e trasferimenti</h2><p>Per le rispettive attività possono intervenire il fornitore di hosting, il gestore della posta in caso di contatto${abilita ? ' e Hetzner Online GmbH per l’infrastruttura delle statistiche autorizzate' : ''}. Alcuni servizi possono comportare trattamenti fuori dallo Spazio economico europeo. Consulta le <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" rel="noreferrer">informazioni sui trasferimenti di GitHub</a>. Puoi chiedere al titolare dettagli sulle garanzie applicabili e una copia delle misure pertinenti.</p>
<h2>I tuoi diritti</h2><p>Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilità e opposizione, e revocare il consenso in ogni momento da "Preferenze cookie", senza conseguenze sull'uso del sito. Scrivi a ${MAIL}. Puoi anche presentare reclamo al Garante per la protezione dei dati personali (<a href="https://www.garanteprivacy.it" rel="noopener">garanteprivacy.it</a>).</p>
<h2>Minori</h2><p>Il servizio è pensato per persone maggiorenni.</p>
<h2>Modifiche</h2><p>Le nuove versioni di questa informativa sono pubblicate in questa pagina con la data di aggiornamento. Dettagli sui cookie nella <a href="cookie.html">cookie policy</a>.</p>`;
  return pagina({ titolo: `Informativa privacy | ${CFG.nome}`, descr: 'Come funziona il profilo locale, le preferenze, i servizi tecnici e i diritti di chi visita Spicci.', canon: `${BASE}privacy.html`, corpo, briciole: [[CFG.nome, ''], ['Privacy', null]] });
}
function paginaCookie() {
  const corpo = `<h1>Cookie e memoria del browser</h1>
<p class="muted">Versione del 14 dicembre 2026</p>
<p><b>Statistiche ${statoStat}. ${statoSponsor}</b> Puoi usare la ricerca e aprire i bandi anche senza accettare strumenti facoltativi.</p>
<h2>Funzioni tecniche</h2>
<p>Le seguenti funzioni usano la memoria locale del dispositivo per erogare le funzioni che richiedi. Da un browser condiviso altre persone potrebbero ritrovare le tue scelte.</p>
<table><thead><tr><th>Nome</th><th>Scopo</th><th>Durata</th></tr></thead><tbody>
<tr><td style="overflow-wrap:anywhere">contochiaro-profilo-v3<br>spicci-miei-v1</td><td>Risposte, preferiti e passi completati</td><td>Fino a quando li cancelli</td></tr>
<tr><td>cc_ioshint</td><td>Ricorda la chiusura del consiglio di installazione</td><td>Fino alla cancellazione</td></tr>
<tr><td>spicci-app</td><td>Riconosce l’avvio come app</td><td>Sessione della scheda</td></tr>
<tr><td>spicci-*</td><td>Cache del sito per l’utilizzo senza connessione</td><td>Fino all’aggiornamento o alla cancellazione</td></tr>
${abilita ? '<tr><td>spicci-consenso</td><td>Memorizza scelta, orario, versione e servizio locale</td><td>6 mesi di validità</td></tr>' : ''}
</tbody></table>
<h2>Statistiche facoltative</h2>
${abilita ? `<p>Dopo l’accettazione, <b>spicci-misura</b> nella memoria locale conserva mese, istante dell’ultima attività e indicatori di ricerca e clic. Non contiene un codice personale. La visita termina dopo 30 minuti di inattività o a fine mese. Il ritorno considera al massimo i 30 giorni precedenti. La validità termina con il consenso, la pulizia avviene alla revoca o alla prima apertura dopo la scadenza.</p>
<p>Al contatore di Spicci in Germania inviamo eventi senza indirizzo della pagina, risposte o nomi dei bonus. I dati servono a stimare browser mensili, visite e canali, contare ricerche completate e clic verso enti o sul contatto Pro. Non impostiamo cookie pubblicitari.</p>
<p>Accetta o rifiuta nel banner. La X alla prima richiesta equivale a rifiutare. Puoi cambiare scelta dal pulsante qui sotto o in fondo alle pagine. La revoca blocca le nuove statistiche su questo browser e cancella la memoria facoltativa. I totali già elaborati restano aggregati. Nell’app installata la misurazione è disabilitata.</p>` : '<p>Le statistiche non sono attive. Non impostiamo cookie statistici o pubblicitari. Puoi controllare lo stato da “Preferenze cookie”.</p>'}
<h2>Sponsorizzazioni</h2>${infoSponsor}
${sponsor ? '<p>La voce <b>spicci-sponsor</b> nella memoria locale ricorda per sei mesi la tua scelta, la data e la versione. L’accettazione vale per questa campagna. Puoi rifiutare, accettare o revocare da “Preferenze cookie”. Alla prima richiesta la X lascia spente le nuove opzioni. Nessuna pubblicità nell’app installata, nei profili o nei risultati personali. Il rifiuto non modifica il catalogo.</p>' : ''}
<p><a href="pubblicita.html">Come funzionano le sponsorizzazioni</a></p>
<p><button class="btn" type="button" data-preferenze-cookie>Preferenze cookie</button></p>
<p>Puoi cancellare profilo e preferiti dalla sezione Profilo. Le impostazioni del browser permettono di rimuovere tutti i dati del sito, comprese le copie offline. Leggi anche l’<a href="privacy.html">informativa privacy</a>.</p>`;
  return pagina({ titolo: `Cookie policy | ${CFG.nome}`, descr: 'Come gestire le preferenze statistiche, il profilo e i dati salvati nel browser da Spicci.', canon: `${BASE}cookie.html`, corpo, briciole: [[CFG.nome, ''], ['Cookie', null]] });
}
function paginaTermini() {
  const corpo = `<h1>Termini d'uso e avvertenze</h1>
<p class="muted">Ultimo aggiornamento: ${esc(DATA_IT)}.</p>
<p><b>${esc(CFG.nome)} non è un sito della Pubblica Amministrazione</b> e non rappresenta, non è autorizzato da e non agisce per conto di alcun ente pubblico (Unione europea, Stato, INPS, Agenzia delle Entrate, Regioni, Comuni o altri). Non fornisce servizi pubblici e non presenta domande al posto tuo.</p>
<h2>Che cosa fa</h2><p>${esc(CFG.nome)} raccoglie in un unico posto informazioni pubbliche su bonus, contributi e agevolazioni, le riassume in parole semplici e indica per ognuna l'ente responsabile e la pagina ufficiale. In base ai dati che inserisci sul tuo dispositivo, segnala le misure che potrebbero riguardarti.</p>
<h2>Nessuna garanzia</h2><p>"Potresti averne diritto" e "Da verificare" sono indicazioni, non conferme. Requisiti, importi e scadenze sono decisi dagli enti e cambiano spesso: fa fede solo il bando o la pagina ufficiale. Prima di fare domanda verifica sempre sul sito dell'ente, con un CAF o con un patronato. Le date delle misure "In arrivo" sono stime.</p>
<h2>Responsabilità</h2><p>Aggiorniamo il catalogo con cura, ma possono esserci errori o ritardi. ${esc(CFG.nome)} non è responsabile di decisioni prese solo sulla base delle informazioni del sito o dell'app, né di domande non presentate o respinte. Se trovi un errore scrivi a ${MAIL}: lo correggiamo il prima possibile.</p>
<h2>Pubblicità e partner</h2><p>${statoSponsor} Le <a href="pubblicita.html">sponsorizzazioni</a> non modificano i risultati. I link agli enti sono gratuiti. Le informazioni sulle misure si basano sui requisiti dei bandi.</p>
<h2>Uso del servizio</h2><p>Il servizio è gratuito e non richiede registrazione. Puoi usarlo per scopi personali. Non è consentito copiare i contenuti in modo massivo, anche con programmi automatici, per ripubblicarli o rivenderli. Per usi professionali c'è <a href="pro.html">Spicci Pro</a>.</p>
<h2>Contenuti e licenze</h2><p>I diritti sui materiali originali di Spicci sono riservati ai rispettivi titolari. Le informazioni pubbliche, il materiale degli enti e i componenti di terzi restano soggetti alle rispettive condizioni. Consulta la <a href="dm-sans-license.txt">licenza del carattere DM Sans</a>.</p>
<h2>Legge applicabile</h2><p>Questi termini sono regolati dalla legge italiana. Restano salvi i diritti che ti riconosce la normativa a tutela dei consumatori.</p>`;
  return pagina({ titolo: `Termini d'uso e avvertenze | ${CFG.nome}`, descr: `Termini d'uso di ${CFG.nome}: cosa fa il servizio, limiti, pubblicità e partner, uso dei contenuti.`, canon: `${BASE}termini.html`, corpo, briciole: [[CFG.nome, ''], ['Termini', null]] });
}
function pagina404() {
  const corpo = `<h1>Pagina non trovata</h1><p>La pagina che cerchi non esiste più o è stata spostata. Il bando potrebbe essere stato chiuso o aver cambiato nome.</p>
<ul><li><a href="${BASE}bonus/">Tutti i bonus aperti e in arrivo</a></li><li><a href="${BASE}regioni/">Bonus per Regione e Comune</a></li><li><a href="${BASE}scadenze.html">Bonus in scadenza</a></li><li><a href="${BASE}">Apri l'app Spicci</a></li></ul>`;
  return pagina({ titolo: `Pagina non trovata | ${CFG.nome}`, descr: 'Pagina non trovata.', canon: null, corpo, assoluto: true, noindex: true });
}

// ---------- file tecnici ----------
const sitoConfig = () => `/* Generato da strumenti/genera-pagine.mjs a partire da strumenti/sito.json: non modificare a mano. */\nwindow.SPICCI_CONFIG=${JSON.stringify({ aggiornato: DATA_IT, base: BASE, statistiche: abilita ? endpoint : '', criterio: versioneConsenso, sponsor })};\n`;
const robots = () => `User-agent: *\nAllow: /\n\nSitemap: ${BASE}sitemap.xml\n`;
const adsTxt = () => `google.com, ${CFG.adsense.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`;

function sitemap() {
  const u = (p, f, pr) => `  <url><loc>${BASE}${p}</loc><lastmod>${DATA_ISO}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority></url>`;
  const righe = [u('', 'daily', '1.0'), u('bonus/', 'daily', '0.9'), u('regioni/', 'daily', '0.9'), u('scadenze.html', 'daily', '0.8'),
    u('fonti.html', 'weekly', '0.5'), u('chi-siamo.html', 'monthly', '0.5'), u('contatti.html', 'yearly', '0.4'), u('aiuto.html', 'monthly', '0.4'), u('pro.html', 'monthly', '0.5'),
    u('pubblicita.html', 'monthly', '0.4'), u('privacy.html', 'yearly', '0.2'), u('cookie.html', 'yearly', '0.2'), u('termini.html', 'yearly', '0.2')];
  for (const r of REG) righe.push(u(`regioni/${slugReg(r)}.html`, 'weekly', '0.8'));
  for (const z of COMUNI) righe.push(u(`comuni/${slugCom(z)}.html`, 'weekly', '0.8'));
  for (const m of misure) righe.push(u(`bonus/${m.slug}.html`, 'weekly', m.stato === 'attivo' ? '0.7' : '0.5'));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${righe.join('\n')}\n</urlset>\n`;
}

// ---------- scrittura o controllo ----------
const atteso = new Map();
const P = (...a) => path.join(ROOT, ...a);
for (const m of misure) atteso.set(P('bonus', m.slug + '.html'), paginaBonus(m));
atteso.set(P('bonus', 'index.html'), paginaIndice());
atteso.set(P('regioni', 'index.html'), paginaRegioni());
for (const r of REG) atteso.set(P('regioni', slugReg(r) + '.html'), paginaRegione(r));
const visti = new Set();
for (const z of COMUNI) { const f = P('comuni', slugCom(z) + '.html'); if (visti.has(f)) throw new Error('Due Comuni con lo stesso nome di pagina: ' + z); visti.add(f); atteso.set(f, paginaComune(z)); }
atteso.set(P('scadenze.html'), paginaScadenze());
atteso.set(P('chi-siamo.html'), paginaChiSiamo());
atteso.set(P('contatti.html'), paginaContatti());
atteso.set(P('pubblicita.html'), paginaPubblicita());
atteso.set(P('privacy.html'), paginaPrivacy());
atteso.set(P('cookie.html'), paginaCookie());
atteso.set(P('termini.html'), paginaTermini());
atteso.set(P('404.html'), pagina404());
atteso.set(P('sito-config.js'), sitoConfig());
atteso.set(P('robots.txt'), robots());
atteso.set(P('sitemap.xml'), sitemap());
if (CFG.adsense) atteso.set(P('ads.txt'), adsTxt());

const cartelle = ['bonus', 'regioni', 'comuni'];
const presenti = cartelle.flatMap((d) => (fs.existsSync(P(d)) ? fs.readdirSync(P(d)).filter((f) => f.endsWith('.html')).map((f) => P(d, f)) : []));
if (!CFG.adsense && fs.existsSync(P('ads.txt'))) presenti.push(P('ads.txt'));
const daTogliere = presenti.filter((f) => !atteso.has(f));
const diversi = [...atteso].filter(([f, c]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== c).map(([f]) => f);

if (CONTROLLA) {
  if (diversi.length || daTogliere.length) {
    console.log(`Pagine del sito non aggiornate: ${diversi.length} da riscrivere, ${daTogliere.length} da togliere (es. ${path.relative(ROOT, diversi[0] || daTogliere[0])}). Esegui: node strumenti/genera-pagine.mjs`);
    process.exit(1);
  }
  console.log(`Pagine del sito aggiornate (${misure.length} bonus, ${REG.length} Regioni, ${COMUNI.length} Comuni).`);
} else {
  for (const d of cartelle) fs.mkdirSync(P(d), { recursive: true });
  for (const f of diversi) fs.writeFileSync(f, atteso.get(f));
  for (const f of daTogliere) fs.unlinkSync(f);
  console.log(`Pagine del sito: ${misure.length} bonus, ${REG.length} Regioni, ${COMUNI.length} Comuni, scadenze e pagine istituzionali (${diversi.length} scritte, ${daTogliere.length} tolte); sitemap e configurazione aggiornate.`);
}

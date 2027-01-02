// Genera le pagine pubbliche del sito Spicci a partire dal catalogo (index.html) e dalla configurazione (strumenti/sito.json):
//   bonus/…            una pagina per ogni bonus + bonus/index.html
//   regioni/…          una pagina per Regione + regioni/index.html
//   comuni/…           una pagina per ogni Comune o area locale coperta
//   temi/…             una pagina per tema (famiglia, casa, affitto, giovani…) + nuovi bonus + temi/index.html
//   guide/…            una guida per ogni momento della vita ("Cosa fare quando…") + guide/index.html
//   aiuti/…            pagine per le campagne: un tema in una Regione (es. affitto-e-bollette-emilia-romagna.html), senza menu, con una sola cosa da fare
//   promemoria/…       un evento di calendario (.ics) per ogni bonus con una data di chiusura, più quello del controllo lampo
//   immagini/regioni/… i disegni delle Regioni dell'app, usati da pagine, anteprime e storie
//   bonus-<anno>.html  cosa vale, cosa arriva e cosa scade con il nuovo anno (campo an:<anno> nel catalogo, strumenti/manovra.json)
//   scadenze.html      bonus che chiudono nei prossimi 60 giorni
//   come-verifichiamo.html, chi-siamo.html, contatti.html, aiuto.html, fonti.html, pro.html, pubblicita.html, privacy.html, cookie.html, termini.html, 404.html
//   sito-config.js     configurazione letta da sito.js (statistiche, pubblicità, consenso)
//   sitemap.xml, robots.txt, <chiave>.txt per IndexNow, ads.txt (solo se AdSense è configurato)
//   strumenti/impronte.json  impronta del contenuto di ogni pagina e giorno in cui è cambiato davvero (sitemap e avviso ai motori)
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
// Profili social ufficiali (sito.json → social): link nel piè di pagina e sameAs nei dati strutturati.
const SOCIAL = Object.entries(CFG.social || {}).filter(([, u]) => /^https:\/\//.test(u));
const NOMI_SOCIAL = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube', linkedin: 'LinkedIn' };
// Stato della legge di bilancio e anno della pagina bonus-<anno>.html.
const MAN = JSON.parse(fs.readFileSync(path.join(ROOT, 'strumenti', 'manovra.json'), 'utf8'));
const AP = MAN.anno, PAG_ANNO = `bonus-${AP}.html`;
const CONTROLLA = process.argv.includes('--controlla');

// ---------- catalogo ----------
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const fine = js.lastIndexOf('})');
js = js.slice(0, fine) + "\n;globalThis.__S={ATTIVI,ARRIVO,LOC,REGIONI,SITI,serve,serveL,passi,breve,cifra,gruppoDi,fondiLimitati,graduatoria,avvisi,BISOGNI,GLOSS,SC,host,riservata};\n" + js.slice(fine);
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
// Da novembre la gente cerca già i bonus dell'anno nuovo: i titoli portano tutti e due gli anni.
const ANNI = +DATA_ISO.slice(5, 7) >= 11 ? `${ANNO}-${ANNO + 1}` : `${ANNO}`;
const DATA_IT = V.length ? `${+V[3] === 1 ? '1°' : +V[3]} ${MESI[+V[2] - 1]} ${V[1]}` : '';
const OGGI = Date.parse(DATA_ISO + 'T00:00:00Z');

// ---------- utilità ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[’'`]/g, '').replace(/€/g, 'euro').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
const pl = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
const taglia = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const senzaComune = (z) => z.replace(/^Comune (di |dell'|d')/, '');
const nomeLuogo = (z) => (z === "Comune dell'Aquila" ? "L'Aquila" : senzaComune(z));
const regioneDi = (z) => (S.LOC[z] ? S.LOC[z].reg : z);
function territorio(x) {
  if (!x.z) return { nome: 'Tutta Italia', gruppo: 'Nazionali', regione: null, comune: null };
  if (S.LOC[x.z]) { const reg = S.LOC[x.z].reg; return { nome: `${x.z}${reg ? ' (' + reg + ')' : ''}`, gruppo: 'Comuni', regione: reg || null, comune: x.z }; }
  return { nome: x.z, gruppo: 'Regioni', regione: x.z, comune: null };
}
// data di chiusura letta dal campo s ("entro il 30 novembre 2026"), come fa l'app: se le date sono più di una vale la prima non ancora passata
function chiusura(x) {
  let prima = null;
  for (const m of String(x.s || '').matchAll(/(?:entro|fino|scade|oltre|\bal)\b.{0,30}?(\d{1,2})°? (gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(?: (\d{4}))?/gi)) {
    const y = m[3] ? +m[3] : ANNO, mm = MESI.indexOf(m[2].toLowerCase()), d = +m[1], t = Date.UTC(y, mm, d); if (isNaN(t)) continue;
    const c = { giorni: Math.round((t - OGGI) / 864e5), testo: `${d === 1 ? '1°' : d} ${MESI[mm]} ${y}`, iso: new Date(t).toISOString().slice(0, 10) };
    if (c.giorni >= 0) return c; if (!prima) prima = c;
  }
  return prima;
}
const dataIt = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${+m[3] === 1 ? '1°' : +m[3]} ${MESI[+m[2] - 1]} ${m[1]}` : ''; };
const inReg = (r) => ({ Lazio: 'nel Lazio', Marche: 'nelle Marche' }[r] || `in ${r}`);
const delReg = (r) => ({ Lazio: 'del Lazio', Marche: 'delle Marche', Abruzzo: 'dell’Abruzzo', Umbria: 'dell’Umbria', 'Emilia-Romagna': 'dell’Emilia-Romagna', Piemonte: 'del Piemonte', Veneto: 'del Veneto', Molise: 'del Molise', 'Friuli-Venezia Giulia': 'del Friuli-Venezia Giulia', 'Trentino-Alto Adige': 'del Trentino-Alto Adige' }[r] || `della ${r}`);
const elencoIt = (L) => (L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' e ' + L[L.length - 1]);
const maiu = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// Come nell'app, ma senza l'orologio: le pagine devono venire uguali in qualunque giorno si rigenerino.
const PESO_C = { Famiglia: 9, Casa: 9, Reddito: 9, Salute: 6, Lavoro: 5, 'Mobilità': 5, Studio: 4, Europa: -8, Impresa: -8 };
const peso = (x) => (/€/.test(x.a) ? 12 : 0) + (x.top ? 200 - x.top : 0) + (PESO_C[x.c] || 0) - (S.gruppoDi(x) === 'tutele' ? 30 : 0);
const ordina = (L) => [...L].map((m, i) => [m, i]).sort((a, b) => peso(b[0].x) - peso(a[0].x) || a[1] - b[1]).map(([m]) => m);
function gettone(a) {
  const c = S.cifra(a); if (c.n === undefined) return null;
  const corto = c.pre && c.pre.length <= 18, u = /^(al mese|al giorno|l['’]anno|all['’]anno|una tantum|a figlio|a studente)\b/i.exec(c.post);
  return { pre: corto ? '' : c.pre, h: `<span class="gettone">${corto ? `<small>${esc(c.pre)} </small>` : ''}<b>${esc(c.n)}</b>${u ? `<small> ${esc(u[0])}</small>` : ''}</span>`, post: u ? c.post.slice(u[0].length).replace(/^[,:;]? ?/, '') : c.post };
}
const impatto = (a) => { const g = gettone(a); return g ? `<p class="impatto">${g.pre ? `<span class="pre">${esc(g.pre)}</span> ` : ''}${g.h}${g.post ? ` <span class="post${/^[\d(]/.test(g.post) || g.post.length > 34 ? ' sotto' : g.post.length < 20 ? ' corta' : ''}">${esc(g.post)}</span>` : ''}</p>` : `<p class="impatto parole">${esc(a)}</p>`; };
// ANTEPRIMA DEL LINK CONDIVISO (WhatsApp, Instagram, Facebook): titolo corto con la cifra, poi quando si chiede, per chi è e dove vale.
// WhatsApp mostra circa due righe di titolo e due di testo: quello che conta sta all'inizio.
const cifraBreve = (a) => { const c = S.cifra(a); if (c.n === undefined) return ''; const u = /^(al mese|al giorno|l['’]anno|all['’]anno|una tantum|a figlio|a studente)\b/i.exec(c.post);
  return ((c.pre && c.pre.length <= 18 ? c.pre + ' ' : '') + c.n + (u ? ' ' + u[0] : '')).replace(/\u00a0/g, ' ').replace(/^[a-zà]/, (l) => l.toUpperCase()); };
const ogBonus = (m) => { const x = m.x, n = cifraBreve(x.a), q = quando(m).t, dove = m.ter.regione ? m.ter.nome : 'Tutta Italia';
  const titolo = n && (x.t + ': ' + n).length <= 70 ? x.t + ': ' + n : taglia(x.t, 70);
  const quandoT = m.stato !== 'attivo' ? 'In arrivo' : /^(Aperto|Sempre attivo|Automatico|Ogni anno)$/.test(q) ? '' : q;
  const b = S.breve(x).replace(/\.$/, '');
  return { ogT: titolo, ogD: taglia([quandoT && quandoT + '.', b + (b.endsWith('…') ? '' : '.'), dove + '.'].filter(Boolean).join(' '), 150) }; };
// Quando, senza conto alla rovescia: i giorni li aggiunge il browser (azioni.js, data-fine).
function quando(m) {
  const x = m.x; if (m.stato !== 'attivo') return { t: /chius|esaurit|scadut|termin/i.test(x.w) ? 'Chiuso per ora' : 'Non ancora aperto', c: 'b-soon' };
  if (x.c === 'Scadenze') return { t: /^(Scade ogni anno|Regola fissa)/.test(x.s) ? x.s : 'Ogni anno', c: 'b-quando' };
  const c = chiusura(x); if (c && c.giorni < 0) return { t: 'Data da controllare', c: 'b-quando' };
  let s = String(x.s || ''); if (s.length > 44) { if (c) s = 'Fino al ' + c.testo; else { const k = s.search(/[,(:;]/); if (k > 11) s = s.slice(0, k); } }
  return { t: maiu(s), c: 'b-quando', fine: c ? c.iso : '' };
}
// "Fino a esaurimento fondi" dice già tutto: una pillola sola, in arancio. Nella scheda "Aperto" non si ripete.
const quandoFondi = (m, scheda) => { const q = quando(m), ef = /esauriment/i.test(q.t); return `${scheda && q.t === 'Aperto' ? '' : pillola(ef ? { ...q, c: 'b-fondi' } : q)}${m.stato === 'attivo' && S.fondiLimitati(m.x) && !ef ? '<span class="pill b-fondi">I fondi possono finire</span>' : ''}`; };
const pillola = (q) => `<span class="pill ${q.c}"${q.fine ? ` data-fine="${q.fine}"` : ''}>${esc(q.t)}</span>`;
const IC = { calendario: 'M7 2v5m10-5v5M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zM12 13v5m-2.5-2.5h5', condividi: 'M12 15V4m-4 4 4-4 4 4M6 12v7q0 1 1 1h10q1 0 1-1v-7', scudo: 'M12 2q3 3 8 3v6q0 7-8 11-8-4-8-11V5q5 0 8-3zM8 12l3 3 5-6', freccia: 'M3 12h17m-7-7 7 7-7 7' };
const ic = (n) => `<svg class="pic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[n]}"/></svg>`;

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
// MOMENTI DIFFICILI (dal 2/1/2027, richiesta del titolare) — le misure per debiti, avvocato e violenza hanno una pagina a parte (momenti-difficili.html).
// Negli elenchi generali non compaiono: `attive` e `inArrivo` sono gli elenchi generali, `tutteAttive` serve a scheda, promemoria e numeri del catalogo.
const ris = (m) => S.riservata(m.x);
const tutteAttive = misure.filter((m) => m.stato === 'attivo'), riservate = misure.filter(ris);
const attive = tutteAttive.filter((m) => !ris(m)), inArrivo = misure.filter((m) => m.stato === 'arrivo' && !ris(m));
const chiaviRis = (x) => String(x.k || '').split('|').filter((k) => ['debiti', 'legale', 'violenza'].includes(k));
const REG = [...S.REGIONI].sort((a, b) => a.localeCompare(b, 'it'));
const slugReg = (r) => slugify(r);
const COMUNI = Object.keys(S.LOC).sort((a, b) => nomeLuogo(a).localeCompare(nomeLuogo(b), 'it'));
const slugCom = (z) => slugify(senzaComune(z));
const diReg = (r) => misure.filter((m) => m.ter.regione === r && !ris(m));
const diCom = (z) => misure.filter((m) => m.ter.comune === z && !ris(m));

// Il codice dei promemoria, lo stesso del sito, con l'orologio fermo al giorno del catalogo: dice quali misure hanno una data di chiusura utile.
const PROM = (() => { const c = { document: { querySelectorAll: () => [] }, Date: class extends Date { static now() { return OGGI; } }, Intl, TextEncoder, URL }; c.window = c; vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'promemoria.js'), 'utf8'), c); return c.SpicciPromemoria; })();
for (const m of tutteAttive) m.ics = !m.x.dub && !!PROM.termine(m.x.s || '');

// ---------- pezzi comuni ----------
// Impronta dei file nei link agli script: dopo ogni pubblicazione il browser e la cache offline prendono subito la versione nuova.
const impronta = (t) => createHash('sha256').update(t).digest('hex').slice(0, 10);
const VER_AZIONI = impronta(fs.readFileSync(path.join(ROOT, 'azioni.js'), 'utf8'));
// Filtri e promemoria si caricano solo dove servono.
const script = (su, corpo = '') => `${corpo.includes('data-filtro-elenco') ? `<script src="${su}filtri.js?v=${VER_FILTRI}"></script>` : ''}<script src="${su}azioni.js?v=${VER_AZIONI}"></script><script src="${su}sito-config.js?v=${VER_CONFIG}"></script><script src="${su}sito.js?v=${VER_SITO}" data-pagina="sito"></script>${corpo.includes('data-promemoria') ? `<script src="${su}promemoria.js?v=${VER_PROM}"></script>` : ''}`;
const VER_SITO = impronta(fs.readFileSync(path.join(ROOT, 'sito.js'), 'utf8'));
const VER_PROM = impronta(fs.readFileSync(path.join(ROOT, 'promemoria.js'), 'utf8'));
const VER_FILTRI = impronta(fs.readFileSync(path.join(ROOT, 'filtri.js'), 'utf8'));
let VER_CONFIG = '';
const VER_CSS = impronta(fs.readFileSync(path.join(ROOT, 'spicci.css'), 'utf8'));
// Stile di base delle pagine pubbliche; colori, caratteri e spazi definitivi vengono da spicci.css, che si carica subito dopo.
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
.linkbtn{background:none;border:0;padding:0;font:inherit;color:var(--muted);text-decoration:underline;cursor:pointer}summary{cursor:pointer}`;

// Immagine mostrata quando si condivide una pagina: una per Regione, per tema e per ogni pagina delle campagne (strumenti/immagini.cjs anteprime).
// Se quella precisa non c'è ancora si usa la prima disponibile, e in ultimo condividi.png.
const anteprima = (...nomi) => { for (const n of nomi) if (n && fs.existsSync(path.join(ROOT, 'immagini', 'anteprime', n + '.png'))) return `immagini/anteprime/${n}.png`; return 'condividi.png'; };
// Parte alta di ogni pagina: titolo, descrizione, dati per i motori di ricerca e stile. ogT e ogD sono il titolo e il testo del link condiviso.
function testa({ titolo, descr, canon, su, css = CSS, dati = [], briciole = null, tipo = 'website', noindex = false, img = 'condividi.png', ogT = '', ogD = '', riservata = false }) {
  const ldBc = briciole ? [ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: briciole.map(([t, h], i) => ({ '@type': 'ListItem', position: i + 1, name: t, ...(h !== null ? { item: BASE + h } : { item: canon }) })) })] : [];
  const ldPag = canon ? [ld({ '@context': 'https://schema.org', '@type': 'WebPage', name: titolo, description: descr, url: canon, inLanguage: 'it-IT', dateModified: '@@MODIFICATA@@', isPartOf: { '@type': 'WebSite', name: CFG.nome, url: BASE }, publisher: { '@type': 'Organization', name: CFG.nome, url: BASE } })] : [];
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titolo)}</title><meta name="description" content="${esc(descr)}">${canon ? `<link rel="canonical" href="${esc(canon)}">` : ''}${noindex ? `<meta name="robots" content="${noindex === true ? 'noindex' : noindex}">` : ''}${riservata ? '<meta name="spicci-riservata" content="1">' : ''}
<meta property="og:type" content="${tipo}"><meta property="og:site_name" content="${esc(CFG.nome)}"><meta property="og:locale" content="it_IT"><meta property="og:title" content="${esc(ogT || titolo.replace(/ \| [^|]*$/, ''))}"><meta property="og:description" content="${esc(ogD || descr)}">${canon ? `<meta property="og:url" content="${esc(canon)}">` : ''}<meta property="og:image" content="${BASE}${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f6f9f6"><link rel="icon" href="${su}favicon.ico"><link rel="apple-touch-icon" href="${su}icons/apple-touch-icon.png">
<style>${css}</style><link rel="stylesheet" href="${su}spicci.css?v=${VER_CSS}">${[...ldPag, ...ldBc, ...dati].join('')}</head>`;
}
function pagina({ titolo, descr, canon, corpo, livello = 0, dati = [], briciole = null, tipo = 'website', assoluto = false, noindex = false, img, ogT, ogD, riservata = false }) {
  const su = assoluto ? BASE : (livello ? '../' : './');
  const bc = briciole ? `<nav class="bc" aria-label="Percorso">${briciole.map(([t, h, corto]) => (h !== null ? `<a href="${esc(su + h)}">${esc(t)}</a>` : esc(corto || t))).join(' › ')}</nav>` : '';
  return `${testa({ titolo, descr, canon, su, dati, briciole, tipo, noindex, img, ogT, ogD, riservata })}<body><div class="wrap">
<header class="top"><a class="logo" href="${su}">${esc(CFG.nome)}<small>${esc(CFG.slogan)}</small></a><nav class="nav" aria-label="Menu principale"><a href="${su}bonus/">Tutti i bonus</a><a href="${su}temi/">Per categoria</a><a href="${su}guide/">Guide</a><a href="${su}regioni/">Regioni e Comuni</a><a href="${su}scadenze.html">Scadenze</a></nav></header>
${bc}
<main>
${corpo}
</main>
<footer><p><b>${esc(CFG.nome)} non è un sito della Pubblica Amministrazione</b> e non rappresenta nessun ente pubblico: fa sempre fede il bando ufficiale dell'ente. Le informazioni possono cambiare; controlla sempre sulla pagina ufficiale prima di fare domanda. I link agli enti non sono mai a pagamento. Catalogo aggiornato al ${esc(DATA_IT)}.</p>
<p><a href="${su}">App Spicci</a> · <a href="${su}bonus/">Tutti i bonus</a> · <a href="${su}${PAG_ANNO}">Bonus ${AP}</a> · <a href="${su}${PAG_MANOVRA}">Manovra governo ${AP}</a> · <a href="${su}temi/">Bonus per tema</a> · <a href="${su}temi/nuovi-bonus.html">Nuovi bonus</a> · <a href="${su}guide/">Guide: cosa fare quando</a> · <a href="${su}momenti-difficili.html">Momenti difficili</a> · <a href="${su}strumenti-utili.html">Strumenti utili</a> · <a href="${su}regioni/">Regioni e Comuni</a> · <a href="${su}scadenze.html">Scadenze</a> · <a href="${su}come-verifichiamo.html">Come verifichiamo</a> · <a href="${su}fonti.html">Fonti</a> · <a href="${su}chi-siamo.html">Chi siamo</a> · <a href="${su}contatti.html">Contatti</a> · <a href="${su}aiuto.html">Aiuto</a> · <a href="${su}pro.html">Per professionisti</a>${SOCIAL.map(([k, u]) => ` · <a href="${esc(u)}" rel="me noopener">${esc(NOMI_SOCIAL[k] || k)}</a>`).join('')}</p>
<p><a href="${su}privacy.html">Privacy</a> · <a href="${su}cookie.html">Cookie</a> · <a href="${su}termini.html">Termini</a> · <button type="button" class="linkbtn" data-preferenze-cookie>Preferenze cookie</button></p>
<p>© ${ANNO} ${esc(CFG.nome)} · ${esc(CFG.titolare)}${CFG.piva ? ' · P. IVA ' + esc(CFG.piva) : ''}</p></footer>
</div>${script(su, corpo)}</body></html>
`;
}
// Gli spazi restano esclusi finché non sarà adottato un controllo separato per gli annunci.
const adv = (nome) => (CFG.adsense && CFG.slot && CFG.slot[nome] ? `<aside class="adv" data-adv="${nome}" aria-label="Pubblicità"><span>Pubblicità</span></aside>` : '');
// L'invito alla ricerca porta con sé Regione, Comune e tema della pagina: nell'app il primo passo è già compilato (azioni.js, data-inizia).
// Il modulo chiede solo il Comune (dal 2/1/2027): chi lo scrive vede subito i risultati, l'età si può dire dopo.
const contesto = ({ regione, comune, bisogno } = {}) => `${regione ? ` data-regione="${esc(regione)}"` : ''}${comune ? ` data-comune="${esc(comune)}"` : ''}${bisogno && bisogno !== 'tutto' ? ` data-bisogno="${bisogno}"` : ''}`;
const cta = (su, c) => `<a class="btn alt" href="${su}" data-inizia${contesto(c)}>Scopri in un minuto quali aiuti fanno per te</a><p class="muted">Spicci è gratuita, senza registrazione. Le tue risposte restano sul telefono.</p>`;
const avvio = (su, c, titolo) => `<form class="avvio" action="${su}" method="get" data-inizia${contesto(c)} novalidate>
<b class="t">${esc(titolo)}</b>
<div><label for="avCom">Il tuo Comune</label><input id="avCom" name="comune" type="search" list="avComuni" autocomplete="off" placeholder="Es. ${esc(c && c.esempio || 'Rimini')}"${c && c.comune ? ` value="${esc(c.comune)}"` : ''}><datalist id="avComuni"></datalist></div>
<p class="err" role="alert" hidden></p>
<button class="cta" type="submit">Vedi i miei aiuti ${ic('freccia')}</button>
<p class="trust">Gratis e senza registrazione. Le risposte restano sul tuo dispositivo.</p></form>`;
const bisognoDi = (x) => ({ Casa: 'casa', Famiglia: 'famiglia', Lavoro: 'lavoro', Studio: 'studio', Giovani: 'studio', Europa: 'studio', Salute: 'salute', Impresa: 'impresa', 'Mobilità': 'mezzi' }[x.c] || (x.pens ? 'pensione' : 'tutto'));
// Una misura in breve: importo, due righe, quando. L'intera tessera è il link alla scheda.
const tessera = (m, su, campo) => `<li${campo ? ` data-voci="${voci(m, campo)}"` : ''}><a href="${su}bonus/${m.slug}.html" class="tess"><b class="t">${esc(m.x.t)}</b>${impatto(m.x.a)}<span class="s">${esc(S.breve(m.x))}</span><span class="segni">${quandoFondi(m)}${m.ter.comune ? `<span class="pill b-check">${esc(nomeLuogo(m.ter.comune))}</span>` : ''}</span></a></li>`;
const tessere = (L, su, campo) => `<ul class="tessere">${L.map((m) => tessera(m, su, campo)).join('')}</ul>`;
// Filtro incrociato (filtri.js): nelle pagine delle Regioni si sceglie la categoria, in quelle dei temi la Regione. data-voci dice a quali scelte
// appartiene una riga ("*" = vale ovunque). Senza JavaScript si legge tutto l'elenco.
const voci = (m, campo) => (campo === 'categoria' ? TEMI.filter((T) => T.f(m.x)).map((T) => T.slug).join(' ') : m.ter.regione ? slugReg(m.ter.regione) : '*');
const righe = (L, su, campo, luogo) => `<ul class="righe">${L.map((m) => `<li data-voci="${voci(m, campo)}"><a href="${su}bonus/${m.slug}.html">${esc(m.x.t)}</a> <span class="muted">${esc(m.x.a)}${luogo && m.ter.comune ? '. ' + esc(nomeLuogo(m.ter.comune)) : luogo && campo === 'categoria' && !m.x.z ? '. Tutta Italia' : ''}</span></li>`).join('')}</ul>`;
const num = (n) => ` <span class="num" data-numero>${n}</span>`;
const scegli = (campo, opzioni) => `<div class="scegli" hidden><label for="incrocio">${campo === 'categoria' ? 'Cosa ti serve?' : 'Dove vivi?'}</label><select id="incrocio"><option value="">${campo === 'categoria' ? 'Tutte le categorie' : 'Tutte le Regioni'}</option>${opzioni.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select></div>`;
// Il link apre il file già pronto con tutti gli avvisi; con JavaScript promemoria.js lascia scegliere l'avviso. C'è solo per le date di chiusura precise.
const promemoria = (m, su, testo = 'Ricordamelo nel calendario', classe = 'ricorda') => (m.ics ? `<a class="${classe}" href="${su}promemoria/${m.slug}.ics" data-promemoria="${esc(m.x.s)}" data-titolo="${esc(m.x.t)}" data-ente="${esc(m.x.u)}">${classe === 'ricorda' ? ic('calendario') : ''}${testo}</a>` : '');
// RIQUADRO DI VERIFICA (dal 2/1/2027) — quando abbiamo riletto la fonte (campo v; se manca, la data del catalogo), qual è il sito ufficiale,
// chi gestisce il bando, e se ci sono graduatorie o fondi che finiscono. Il link all'ente resta uno solo, quello del pulsante (data-sp-ente).
const verificato = (x, aperto = true, su = '../') => { const h = S.host(x.u), d = /^20\d\d-\d\d-\d\d$/.test(x.v || '') ? x.v : '', t = (iso) => `<time datetime="${iso}">${dataIt(iso)}</time>`, A = aperto ? S.avvisi(x) : [];
  return `<div class="verifica-box"><b class="vt">Verifica</b><ul><li><span class="k">Ultima revisione</span><span class="v">${d ? t(d) : `Catalogo del ${t(DATA_ISO)}`}</span></li>${h ? `<li><span class="k">Fonte ufficiale</span><span class="v">${esc(h)}</span></li>` : ''}<li><span class="k">Gestore del bando</span><span class="v">${esc(x.e || 'Indicato sulla pagina ufficiale')}</span></li></ul>${A.map(([a, b]) => `<div class="avvertenza"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}<a class="come" href="${su}come-verifichiamo.html">Come verifichiamo i bandi</a></div>`; };
const faqLd = (D) => ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: D.map(([d, r]) => ({ '@type': 'Question', name: d, acceptedAnswer: { '@type': 'Answer', text: r } })) });
const faqH = (D) => `<div class="domanda"><h2>Domande frequenti</h2>${D.map(([d, r]) => `<h3>${esc(d)}</h3><p>${esc(r)}</p>`).join('')}</div>`;
const notaVerifica = (su) => `<div class="aggiornata"><p><b>Catalogo aggiornato al ${esc(DATA_IT)}.</b> Controlliamo scadenze e bandi tre volte a settimana, sulle pagine ufficiali degli enti, e riapriamo i link ogni notte.</p><p><a href="${su}come-verifichiamo.html">Come verifichiamo i bandi</a></p></div>`;
// Documenti che tornano più spesso in un gruppo di misure, con la spiegazione semplice.
function documenti(L, su) {
  const N = new Map(); for (const m of L) for (const d of S.serveL(m.x)) N.set(d, (N.get(d) || 0) + 1);
  const D = [...N].sort((a, b) => b[1] - a[1]); if (!D.length) return '';
  return `<ul class="documenti">${D.slice(0, 7).map(([d]) => voceDoc(d)).join('')}</ul>`;
}
const voceDoc = (d) => { const g = S.GLOSS[d]; return g ? `<li><details><summary>${esc(maiu(d))}</summary><div class="aiuto"><p>${esc(g.p)}</p>${g.l.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</div></details></li>` : `<li><span>${esc(maiu(d))}</span></li>`; };
const voce = (m, su, conLuogo) => `<li><a href="${su}bonus/${m.slug}.html">${esc(m.x.t)}</a> <span class="muted">${esc(m.x.a)}${conLuogo && m.ter.comune ? '. ' + esc(nomeLuogo(m.ter.comune)) : ''}</span></li>`;
const elenco = (L, su, conLuogo) => (L.length ? `<ul class="righe">${L.map((m) => voce(m, su, conLuogo)).join('')}</ul>` : '<p class="muted">Nessuna misura in questo momento.</p>');

// ---------- pagina di un bonus ----------
// La stessa misura in due edizioni ("Bonus mamme 2026" e "Bonus mamme 2027"): ognuna rimanda all'altra.
const radice = (t) => slugify(t).replace(/-20\d\d.*$/, '');
const inizia = (a, b) => b.length >= 10 && (a === b || a.startsWith(b + '-'));
const altreEdizioni = (m) => misure.filter((o) => o !== m && o.x.z === m.x.z && o.stato !== m.stato && (inizia(radice(o.x.t), radice(m.x.t)) || inizia(radice(m.x.t), radice(o.x.t))));
// La pagina risponde alle domande che la gente si fa, in ordine. Tutto viene dai campi della scheda: niente testi da tenere aggiornati a mano.
function paginaBonus(m) {
  const { x, stato, ter, slug, nome } = m;
  const aperto = stato === 'attivo', c = aperto ? chiusura(x) : null;
  const titolo = `${nome}: requisiti, importo e come fare domanda | ${CFG.nome}`;
  const descr = taglia(`${nome} (${ter.nome}). ${x.a}.${aperto && x.s ? ' ' + x.s + '.' : ''} ${x.r}`.replace(/\s+/g, ' ').replace(/\.\./g, '.'), 158);
  const docs = S.serveL(x), P = aperto ? S.passi(x.todo) : [], A = aperto ? S.avvisi(x) : [], h = S.host(x.u), vd = dataIt(x.v);
  const R = ris(m), KR = chiaviRis(x);
  const simili = ordina(misure.filter((o) => o !== m && o.stato === 'attivo' && (R ? ris(o) && chiaviRis(o.x).some((k) => KR.includes(k)) && (!o.ter.regione || o.ter.regione === ter.regione) : !ris(o) && o.x.c === x.c && o.ter.regione === ter.regione))).slice(0, 6);
  const briciole = R ? [[CFG.nome, ''], ['Momenti difficili', 'momenti-difficili.html']] : [[CFG.nome, ''], ['Tutti i bonus', 'bonus/']];
  if (ter.regione && !R) briciole.push([ter.regione, `regioni/${slugReg(ter.regione)}.html`]);
  if (ter.comune && !R) briciole.push([nomeLuogo(ter.comune), `comuni/${slugCom(ter.comune)}.html`]);
  briciole.push([nome, null, 'Scheda']);
  const ediz = altreEdizioni(m), tema = temaDi(x), camp = ter.regione ? CAMPAGNE.find((C) => C.f(x) && C.reg[ter.regione]) : null;
  const vedi = [];
  if (R) vedi.push('<a href="../momenti-difficili.html">Momenti difficili: debiti, avvocato, violenza</a>');
  if (camp) vedi.push(`<a href="../aiuti/${camp.slug}-${slugReg(ter.regione)}.html">${esc(camp.nome)} ${esc(inReg(ter.regione))}</a>`);
  if (ter.comune) vedi.push(`<a href="../comuni/${slugCom(ter.comune)}.html">Tutti i bonus di ${esc(nomeLuogo(ter.comune))}</a>`);
  if (ter.regione) vedi.push(`<a href="../regioni/${slugReg(ter.regione)}.html">Tutti i bonus ${esc(inReg(ter.regione))}</a>`);
  if (tema) vedi.push(`<a href="../temi/${tema.slug}.html">${esc(tema.nome)}</a>`);
  for (const o of ediz) vedi.push(`<a href="${o.slug}.html">${esc(o.x.t)} (${o.stato === 'attivo' ? 'aperto' : 'in arrivo'})</a>`);
  if (x.an === AP) vedi.push(`<a href="../${PAG_ANNO}">Tutte le novità ${AP}</a>`);
  const inAttesa = x.an === AP && !aperto ? `<p class="note"><b>${esc(MAN.titolo)}</b> ${esc(MAN.testo)} La fonte è il <a href="${esc(MAN.link)}" target="_blank" rel="noopener">${esc(MAN.fonte)}</a>.</p>` : '';
  const fonte = `${x.e ? `Lo gestisce ${x.e}. ` : ''}${x.u ? `Le informazioni vengono dalla pagina ufficiale${h ? ' su ' + h : ''}.` : ''}${vd ? ` Ultima verifica: ${vd}.` : ''} Se qualcosa è cambiato, fa fede il sito dell’ente.`.trim();
  const D = [
    [`Chi può chiedere ${aperto ? 'questo aiuto' : 'questo aiuto, quando apre'}?`, x.r, `<p>${esc(x.r)}</p>`],
    ...(P.length ? [['Come si chiede?', P.join(' '), `<p class="muted">Spunta i passi già fatti: li ritrovi nell’app, in “I miei bonus”.</p><div class="todo" data-passi="${esc(x.t + '|' + (x.z || ''))}">${P.map((p) => `<label class="passo"><input type="checkbox"><span>${esc(p)}</span></label>`).join('')}</div>`]] : []),
    ...(docs.length ? [['Quali documenti servono?', `Di solito: ${docs.join(', ')}. L’elenco completo è nel bando.`, `<ul class="documenti">${docs.map(voceDoc).join('')}</ul><p class="muted">È la base di partenza: l’elenco completo è nel bando.</p>`]] : []),
    [aperto ? 'Entro quando?' : 'Quando apre?', (aperto ? x.s : x.w) + '.', `<p>${x.s === 'Aperto' && aperto ? 'È aperto adesso' : esc(aperto ? x.s : x.w)}.</p>${aperto && !c ? '<p class="muted">Non c’è una data di chiusura precisa: prima di preparare i documenti controlla sul sito dell’ente che si possa ancora chiedere.</p>' : ''}`],
    ...(A.length ? [['I soldi possono finire prima?', A.map(([t, p]) => `${t}. ${p}`).join(' '), A.map(([t, p]) => `<div class="avvertenza"><b>${esc(t)}</b><span>${esc(p)}</span></div>`).join('')]] : []),
    ['Da dove vengono queste informazioni?', fonte, `<p>${esc(fonte)} <a href="../come-verifichiamo.html">Come verifichiamo i bandi</a>.</p>`],
  ];
  const cond = { titolo: x.t, importo: x.a, breve: S.breve(x), quando: aperto ? quando(m).t : x.w, luogo: ter.comune ? nomeLuogo(ter.comune) : ter.regione || 'In tutta Italia', regione: ter.regione || '', url: `${BASE}bonus/${slug}.html` };
  const corpo = `<div class="chips"><span class="chip ${aperto ? 'on' : 'wait'}">${aperto ? 'Aperto' : 'In arrivo'}</span><span class="chip">${esc(x.c)}</span><span class="chip">${esc(ter.nome)}</span></div>
<h1>${esc(nome)}</h1>
${KR.includes('violenza') ? '<div class="sos"><p><b>Se sei in pericolo adesso, chiama il <a href="tel:112">112</a>.</b> Per parlare con qualcuno c’è il <a href="tel:1522">1522</a>: gratuito, anonimo, attivo 24 ore su 24.</p><p><button type="button" class="esci" data-esci>Esci subito da questa pagina</button></p></div>' : ''}
<div class="card scheda">${impatto(x.a)}<p class="sunto">${esc(S.breve(x))}</p>
<div class="segni">${quandoFondi(m, true)}${aperto && S.graduatoria(x) ? '<span class="pill b-fondi">Con graduatoria</span>' : ''}</div>
${inAttesa}
${x.u ? `<a class="btn" data-sp-ente href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">Vai al sito ufficiale</a>` : `<p class="muted">${x.an === AP ? 'La pagina dell’ente non c’è ancora: arriverà quando si potrà fare domanda. ' : ''}La pagina ufficiale della prossima edizione non è ancora disponibile.</p>`}
<div class="riga-az">${aperto ? promemoria(m, '../', 'Ricordamelo') : ''}<button type="button" class="bt" hidden data-condividi="${esc(JSON.stringify(cond))}">${ic('condividi')}Condividi</button></div>
${verificato(x, aperto)}</div>
${adv('sotto-scheda')}
<div class="domanda">${D.map(([d, , hh]) => `<h2>${esc(d)}</h2>${hh}`).join('\n')}</div>
${avvio('../', { regione: ter.regione, comune: ter.comune && ter.comune !== 'Rubicone e Mare' ? nomeLuogo(ter.comune).replace('Roma Capitale', 'Roma') : '', bisogno: bisognoDi(x) }, 'Quali altri aiuti potrebbero fare per te?')}
${simili.length ? `<h2>Aiuti simili${ter.regione ? ' ' + esc(inReg(ter.regione)) : ''}</h2><ul>${simili.map((o) => `<li><a href="${o.slug}.html">${esc(o.x.t)}</a> <span class="muted">${esc(o.x.a)}</span></li>`).join('')}</ul>` : ''}
${vedi.length ? `<h2>Continua da qui</h2><ul class="scelte">${vedi.map((v) => `<li>${v}</li>`).join('')}</ul>` : ''}
${adv('fondo-pagina')}`;
  return pagina({ titolo, descr, canon: `${BASE}bonus/${slug}.html`, corpo, livello: 1, briciole, tipo: 'article', dati: [faqLd([[`Quanto vale ${nome}?`, x.a + '.'], ...D.map(([d, r]) => [d, r])])],
    img: anteprima(camp && `aiuti-${camp.slug}-${slugReg(ter.regione)}`, ter.regione && `regione-${slugReg(ter.regione)}`, tema && `tema-${tema.slug}`), ...ogBonus(m), riservata: R });
}

// ---------- momenti difficili: debiti, avvocato, violenza ----------
// Una pagina a parte, con tono calmo: i numeri utili in alto, l'uscita rapida, niente statistiche (segno spicci-riservata, letto da sito.js).
function paginaDifficili() {
  const A = riservate.filter((m) => m.stato === 'attivo'), W = riservate.filter((m) => m.stato === 'arrivo'); let resto = A;
  const blocco = (k, titolo, sotto) => { const L = resto.filter((m) => chiaviRis(m.x).includes(k)); resto = resto.filter((m) => !L.includes(m)); const naz = ordina(L.filter((m) => !m.x.z)), loc = L.filter((m) => m.x.z).sort((a, b) => a.ter.nome.localeCompare(b.ter.nome, 'it'));
    return L.length ? `<h2>${titolo}</h2><p class="muted">${sotto}</p>${naz.length ? tessere(naz, '') : ''}${loc.length ? `<h3>In alcune Regioni e Comuni</h3>${elenco(loc, '', true)}` : ''}` : ''; };
  const corpo = `<h1>Momenti difficili: debiti, avvocato, violenza</h1>
<p class="sunto">Gli aiuti pensati per questi casi, in una pagina a parte. Non serve rispondere a niente, e quello che apri qui non entra nelle statistiche.</p>
<div class="sos"><p><b>Se sei in pericolo adesso, chiama il <a href="tel:112">112</a>.</b> Per parlare con qualcuno c’è il <a href="tel:1522">1522</a>: gratuito, anonimo, attivo 24 ore su 24.</p><p><button type="button" class="esci" data-esci>Esci subito da questa pagina</button></p></div>
${blocco('debiti', 'Se hai debiti che non riesci a pagare', 'Rate, accordi e procedure per ripartire.')}
${blocco('legale', 'Se ti serve un avvocato', 'Assistenza legale gratuita o pagata dallo Stato.')}
${blocco('violenza', 'Se stai uscendo da una situazione di violenza', 'Il 1522 risponde a ogni ora: è gratuito e anonimo.')}
${W.length ? `<h2>In arrivo</h2>${elenco(W, '', true)}` : ''}
<h2>Per capire da dove partire</h2><ul class="scelte"><li><a href="guide/hai-debiti-o-serve-un-avvocato.html">Guida: hai debiti o ti serve un avvocato</a></li></ul>
${notaVerifica('./')}`;
  return pagina({ titolo: `Momenti difficili: aiuti per debiti, avvocato e violenza | ${CFG.nome}`, descr: 'Gli aiuti per chi ha debiti che non riesce a pagare, ha bisogno di un avvocato o sta uscendo da una situazione di violenza. Con i numeri utili e i link ufficiali.', canon: `${BASE}momenti-difficili.html`, corpo, livello: 0, briciole: [[CFG.nome, ''], ['Momenti difficili', null]], riservata: true });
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
<p>L'elenco completo dei bonus, contributi e agevolazioni che ${esc(CFG.nome)} controlla: <b>${attive.length} aperti ora</b> e ${inArrivo.length} in arrivo, con il link alla pagina ufficiale di ognuno. Cerchi quelli del tuo territorio? Vai a <a href="../regioni/">Regioni e Comuni</a>. Per sapere quali fanno per te, <a href="../">compila il profilo nell'app</a>. Gli aiuti per debiti, avvocato e violenza sono in una pagina a parte: <a href="../momenti-difficili.html">Momenti difficili</a>.</p>
${adv('sotto-scheda')}
<h2>Aperti ora</h2>${perGruppo(attive)}<h2>In arrivo</h2>${perGruppo(inArrivo)}`;
  return pagina({ titolo: `Tutti i bonus ${ANNI} di Stato, Regioni e Comuni | ${CFG.nome}`, descr: `Elenco dei bonus e contributi aperti e in arrivo in Italia: ${attive.length} aperti ora, con requisiti, importi e link alla pagina ufficiale.`, canon: `${BASE}bonus/`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Tutti i bonus', null]] });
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
  return pagina({ titolo: `Bonus regionali e comunali ${ANNI}: tutte le Regioni e i Comuni | ${CFG.nome}`, descr: `Bonus e contributi di ${REG.length} Regioni e ${COMUNI.length} Comuni italiani, aperti e in arrivo, con link alla pagina ufficiale.`, canon: `${BASE}regioni/`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Regioni e Comuni', null]], img: anteprima('regioni'), ogT: 'Bonus della tua Regione e del tuo Comune' });
}
function paginaRegione(r) {
  const L = diReg(r), reg = L.filter((m) => !m.ter.comune), com = COMUNI.filter((z) => S.LOC[z].reg === r), campo = 'categoria';
  const a = L.filter((m) => m.stato === 'attivo'), regA = ordina(reg.filter((m) => m.stato === 'attivo')), w = ordina(L.filter((m) => m.stato === 'arrivo')), naz = ordina(attive.filter((m) => !m.x.z)), attesi = [...w, ...ordina(inArrivo.filter((m) => !m.x.z))];
  const camp = CAMPAGNE.filter((C) => C.reg[r]), conBandi = com.filter((z) => diCom(z).some((m) => m.stato === 'attivo'));
  const scad = a.map((m) => [m, chiusura(m.x)]).filter(([, c]) => c && c.giorni >= 0 && c.giorni <= 60).sort((p, q) => p[1].giorni - q[1].giorni);
  const D = [
    [`Quanti bonus ci sono ${inReg(r)}?`, `Oggi ne seguiamo ${a.length} aperti tra Regione e Comuni e ${w.length} in arrivo o attesi di nuovo. A questi si aggiungono ${naz.length} aiuti validi in tutta Italia.`],
    ...(scad.length ? [[`Quali scadono prima?`, scad.slice(0, 4).map(([m, c]) => `${m.x.t}: ${c.testo}`).join('. ') + '.']] : []),
    [com.length ? 'Il mio Comune è nell’elenco?' : 'Seguite anche i Comuni?', com.length ? `Seguiamo i bandi di ${elencoIt(com.map(nomeLuogo))}. Per gli altri Comuni valgono le misure regionali e nazionali: per i bandi locali guarda anche il sito del tuo Comune.` : `Non seguiamo ancora singoli Comuni ${inReg(r)}: valgono le misure regionali e nazionali.`],
    ['Come capisco quali fanno per me?', 'Scrivi il tuo Comune, scegli cosa ti serve e vedi subito le misure che potrebbero riguardarti. Età, famiglia e ISEE li aggiungi dopo, se vuoi. È gratis, senza registrazione, e le risposte restano sul tuo dispositivo.'],
  ];
  const corpo = `<h1>Bonus e contributi ${esc(inReg(r))}</h1>
<p class="sunto">${a.length ? `Oggi sono aperte <b>${pl(a.length, 'misura', 'misure')}</b> tra Regione e Comuni` : 'Oggi non ci sono misure locali aperte'}, più ${naz.length} valide in tutta Italia. Per ognuna trovi importo, requisiti, scadenza e pagina ufficiale.</p>
${avvio('../', { regione: r, esempio: conBandi[0] ? nomeLuogo(conBandi[0]) : nomeLuogo(com[0] || 'Rimini') }, 'Vedi solo quelli che fanno per te')}
<div class="raccolta" data-filtro-elenco="${campo}">
<h2>Tutti gli aiuti ${esc(inReg(r))}</h2>
${scegli(campo, TEMI.map((T) => [T.slug, T.breve]))}
<p class="totali" role="status" aria-atomic="true">${pl(a.length + naz.length, 'aiuto aperto', 'aiuti aperti')} e ${attesi.length} in arrivo</p>
${regA.length ? `<div data-gruppo="principale"><h3>Della Regione${num(regA.length)}</h3>${tessere(regA, '../', campo)}</div>` : ''}
${conBandi.length ? `<div data-contiene><h3>Dei Comuni</h3>${conBandi.map((z) => { const M = diCom(z).filter((m) => m.stato === 'attivo'); return `<div data-gruppo="comune"><h4><a href="../comuni/${slugCom(z)}.html">${esc(nomeLuogo(z))}</a>${num(M.length)}</h4>${righe(M, '../', campo)}</div>`; }).join('')}</div>` : ''}
<details data-gruppo="nazionali"><summary>In tutta Italia${num(naz.length)}</summary>${righe(naz, '../', campo)}</details>
${attesi.length ? `<details data-gruppo="arrivo"><summary>In arrivo o attesi di nuovo${num(attesi.length)}</summary>${righe(attesi, '../', campo, true)}</details>` : ''}
</div>
${adv('sotto-scheda')}
${com.length ? `<h2>Scegli il Comune</h2><ul class="scelte">${com.map((z) => `<li><a href="../comuni/${slugCom(z)}.html">${esc(nomeLuogo(z))}</a></li>`).join('')}</ul>` : ''}
${camp.length ? `<h2>Una pagina per ogni bisogno</h2><p class="muted">Insieme gli aiuti locali e quelli nazionali, con scadenze e documenti.</p><ul class="scelte">${camp.map((C) => `<li><a href="../aiuti/${C.slug}-${slugReg(r)}.html">${esc(C.breve)}</a></li>`).join('')}</ul>` : ''}
${faqH(D)}
${riservate.some((m) => m.ter.regione === r) ? '<p class="muted">Gli aiuti per debiti, avvocato e violenza, anche di questa zona, sono in una pagina a parte: <a href="../momenti-difficili.html">Momenti difficili</a>.</p>' : ''}
${notaVerifica('../')}
${adv('fondo-pagina')}`;
  return pagina({ titolo: `Bonus ${r} ${ANNI}: contributi aperti e in arrivo | ${CFG.nome}`, descr: taglia(`Bonus e contributi della Regione ${r} e dei suoi Comuni: ${a.length} aperti ora, con importi, requisiti, scadenze e link ufficiali.`, 158), canon: `${BASE}regioni/${slugReg(r)}.html`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Regioni e Comuni', 'regioni/'], [r, null]], dati: [faqLd(D)],
    img: anteprima(`regione-${slugReg(r)}`), ogT: `Bonus ${inReg(r)}: quali puoi chiedere oggi`, ogD: `${a.length} aiuti aperti tra Regione e Comuni, più quelli nazionali. Vedi in un minuto quali fanno per te.` });
}
function paginaComune(z) {
  const r = S.LOC[z].reg, n = nomeLuogo(z), L = diCom(z);
  const a = L.filter((m) => m.stato === 'attivo'), w = L.filter((m) => m.stato === 'arrivo');
  const regA = diReg(r).filter((m) => !m.ter.comune && m.stato === 'attivo');
  const unione = z === 'Rubicone e Mare', luogo = (unione ? 'nell’Unione ' : 'a ') + esc(n);
  const corpo = `<h1>Bonus e contributi ${luogo}</h1>
<p>Le misure per chi vive ${luogo}: ${unione ? 'dall’Unione' : 'dal Comune'} <b>${a.length ? pl(a.length, 'misura aperta', 'misure aperte') : 'nessuna misura aperta'}</b> e ${pl(w.length, 'in arrivo', 'in arrivo')}, più ${pl(regA.length, 'misura aperta', 'misure aperte')} della Regione ${esc(r)} e i bonus nazionali.</p>
${unione ? '<p>Ne fanno parte Borghi, Cesenatico, Gambettola, Gatteo, Longiano, Roncofreddo, San Mauro Pascoli, Savignano sul Rubicone e Sogliano al Rubicone. Controlla nel singolo bando quali Comuni partecipano.</p> ' : ''}${avvio('../', { regione: r, comune: unione ? '' : n.replace('Roma Capitale', 'Roma'), esempio: unione ? 'Savignano sul Rubicone' : n }, `Vedi quali fanno per te`)}
<h2>${unione ? 'Dell’Unione' : 'Del Comune'}, aperti adesso</h2>${a.length ? tessere(ordina(a), '../') : '<p class="muted">Nessuna misura aperta in questo momento.</p>'}
${adv('sotto-scheda')}
<h2>${unione ? 'Dell’Unione' : 'Del Comune'}, in arrivo</h2>${elenco(w, '../')}
<h2>Della Regione ${esc(r)}, aperti adesso</h2>${elenco(regA, '../')}
${notaVerifica('../')}
<p>Vedi anche <a href="../regioni/${slugReg(r)}.html">tutti i bonus in ${esc(r)}</a> e i <a href="../bonus/">bonus nazionali</a>.</p>
${adv('fondo-pagina')}`;
  return pagina({ titolo: `Bonus ${n} ${ANNI}: contributi ${unione ? 'dell’Unione' : 'del Comune'} aperti e in arrivo | ${CFG.nome}`, descr: taglia(`Bonus e contributi per chi vive ${unione ? "nell’Unione " : "a "}${n}: ${a.length} aperti ora ${unione ? 'dall’Unione' : 'dal Comune'}, più quelli della Regione ${r}. Importi, requisiti, scadenze e link ufficiali.`, 158), canon: `${BASE}comuni/${slugCom(z)}.html`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Regioni e Comuni', 'regioni/'], [r, `regioni/${slugReg(r)}.html`], [n, null]], img: anteprima(`regione-${slugReg(r)}`), ogT: `Bonus ${unione ? 'nell’Unione ' : 'a '}${n}: quali puoi chiedere oggi`, ogD: `Gli aiuti ${unione ? 'dell’Unione' : 'del Comune'}, della Regione ${r} e quelli nazionali, con importi e scadenze.` });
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
  const righe = L.map(({ m, c }) => `<tr><td><time datetime="${c.iso}">${esc(c.testo)}</time><br><span class="muted">${esc(tipoTermine(m.x))}</span></td><td><a href="bonus/${m.slug}.html">${esc(m.x.t)}</a><br><span class="muted">${esc(m.ter.gruppo === 'Nazionali' ? 'Tutta Italia' : (m.ter.comune ? nomeLuogo(m.ter.comune) : m.ter.regione))} · ${esc(m.x.a)}</span>${m.ics ? `<br>${promemoria(m, '', 'Ricordamelo')}` : ''}</td></tr>`).join('');
  const corpo = `<h1>Bonus in scadenza nei prossimi 60 giorni</h1>
<p>${L.length === 1 ? 'Una scadenza' : L.length + ' scadenze'} nei 60 giorni dal ${esc(DATA_IT)}. Controlla se la data riguarda la domanda, un acquisto o un altro requisito. Verifica sempre i termini sul sito dell’ente. Se la data è precisa, con “Ricordamelo” finisce nel calendario del telefono.</p>
${adv('sotto-scheda')}
${L.length ? `<div class="filtro-date" hidden><label for="cercaScadenza">Cerca per bonus, luogo o data</label><input id="cercaScadenza" type="search" placeholder="Es. Rimini, affitto, gennaio" autocomplete="off"><span id="numeroScadenze" role="status"></span></div>
<table id="calendario"><thead><tr><th scope="col">Data e azione</th><th scope="col">Bonus</th></tr></thead><tbody>${righe}</tbody></table>` : '<p class="muted">Nessuna scadenza nei prossimi 60 giorni.</p>'}
${cta('./')}
${adv('fondo-pagina')}`;
  return pagina({ titolo: `Bonus in scadenza: le date dei prossimi 60 giorni | ${CFG.nome}`, descr: `Calendario dei bonus e contributi che chiudono nei prossimi 60 giorni, con la data di scadenza e il link alla pagina ufficiale.`, canon: `${BASE}scadenze.html`, corpo, livello: 0, briciole: [[CFG.nome, ''], ['Scadenze', null]], img: anteprima('scadenze'), ogT: 'Bonus in scadenza: controlla prima che chiudano', ogD: `${L.length} scadenze nei prossimi 60 giorni, con il promemoria per il calendario.` });
}

// ---------- pagine per tema (temi/…) ----------
// Raggruppano i bonus come li cerca la gente su Google ("bonus famiglia", "bonus affitto"…).
// Si aggiornano da sole dal catalogo: una misura entra in un tema per categoria (c), caselle (k), pens/imp o parole del titolo.
const haK = (x, ...v) => String(x.k || '').split('|').some((s) => v.includes(s));
const parole = (x, re) => re.test(`${x.t} ${x.r || ''}`);
const TEMI = [
  { slug: 'bonus-famiglia-figli', nome: 'Bonus famiglia e figli', breve: 'Famiglia e figli', intro: 'assegni, bonus per nascite e nidi, contributi per libri, mense, sport e centri estivi, aiuti per i genitori soli', f: (x) => x.c === 'Famiglia' || haK(x, 'attesa', 'nato', 'under3', 'scuola', 'sport', 'solo') },
  { slug: 'bonus-casa', nome: 'Bonus casa', breve: 'Casa', intro: 'contributi per affitto e mutuo, prima casa, lavori, efficienza energetica, bollette e morosità', f: (x) => x.c === 'Casa' || haK(x, 'affitto', 'sfratto', 'compra', 'mutuo', 'lavori', 'caldaia') },
  { slug: 'bonus-affitto', nome: 'Bonus affitto', breve: 'Affitto', intro: 'contributi per pagare l’affitto, fondi per la morosità incolpevole, aiuti per giovani e studenti in affitto', f: (x) => haK(x, 'affitto', 'sfratto') || parole(x, /affitt|locazion|morosit|sfratt/i) },
  { slug: 'bonus-prima-casa-mutuo', nome: 'Bonus prima casa e mutuo', breve: 'Prima casa e mutuo', intro: 'garanzie sul mutuo, contributi per comprare la prima casa, aiuti per chi ha già un mutuo', f: (x) => haK(x, 'compra', 'mutuo') || parole(x, /prima casa|mutu/i) },
  { slug: 'bonus-ristrutturazione-energia', nome: 'Bonus ristrutturazione, caldaie e risparmio energetico', breve: 'Lavori ed energia', intro: 'detrazioni per i lavori in casa, contributi per caldaie, pannelli e impianti, sismabonus', f: (x) => haK(x, 'lavori', 'caldaia') || parole(x, /ristruttur|caldai|fotovolt|pannell|sismabonus|ecobonus|conto termico|efficien/i) },
  { slug: 'bonus-giovani', nome: 'Bonus giovani', breve: 'Giovani', intro: 'aiuti per under 30 e under 36: casa, lavoro, studio, cultura, viaggi e nuove attività', f: (x) => x.c === 'Giovani' || parole(x, /giovan|under ?3[0-9]|under ?2[0-9]/i) },
  { slug: 'bonus-studenti-universita', nome: 'Bonus studenti, scuola e università', breve: 'Studio', intro: 'borse di studio, contributi per libri e trasporti, alloggi universitari, master e prestiti per studiare', f: (x) => x.c === 'Studio' || haK(x, 'uni', 'scuola', 'estero') },
  { slug: 'bonus-lavoro-disoccupati', nome: 'Bonus lavoro e disoccupati', breve: 'Lavoro', intro: 'indennità per chi perde il lavoro, corsi gratuiti, incentivi per chi assume, aiuti per lavoratori dipendenti e autonomi', f: (x) => x.c === 'Lavoro' || haK(x, 'corso', 'assumo') },
  { slug: 'bonus-imprese-partite-iva', nome: 'Bonus imprese e partite IVA', breve: 'Imprese e partite IVA', intro: 'contributi a fondo perduto, prestiti agevolati, garanzie, voucher per professionisti e incentivi per aprire un’attività', f: (x) => x.c === 'Impresa' || !!x.imp || haK(x, 'impresa', 'assumo', 'agri') },
  { slug: 'bonus-reddito-isee-basso', nome: 'Aiuti per chi ha un reddito basso', breve: 'Reddito basso', intro: 'assegni e sostegni al reddito, bonus sociali e altre misure con ISEE basso', f: (x) => x.c === 'Reddito' },
  { slug: 'bonus-pensionati-anziani', nome: 'Bonus pensionati e over 65', breve: 'Pensionati e anziani', intro: 'aiuti per pensionati, assistenza agli anziani, sconti e agevolazioni per gli over 65', f: (x) => !!x.pens },
  { slug: 'bonus-disabilita-caregiver', nome: 'Bonus disabilità e caregiver', breve: 'Disabilità e caregiver', intro: 'contributi per persone con disabilità, per chi assiste un familiare non autosufficiente e per le famiglie', f: (x) => haK(x, 'disab', 'cura') || parole(x, /disabil|caregiver|non autosufficien/i) },
  { slug: 'bonus-salute', nome: 'Bonus salute', breve: 'Salute', intro: 'bonus psicologo, detrazioni per spese mediche, aiuti per malattie croniche e rare, contributi per cure', f: (x) => x.c === 'Salute' || haK(x, 'psico', 'malattia') },
  { slug: 'esenzioni-sconti-servizi-gratuiti', nome: 'Esenzioni, sconti e servizi gratuiti', breve: 'Esenzioni e sconti', intro: 'diritti che non passano da un bando: esenzioni dal ticket, bollette e telefono scontati, conto gratuito, certificati online, conciliazioni gratuite, screening, e le scadenze da ricordare come il rinnovo dell’ISEE', f: (x) => !!x.dir },
  { slug: 'bonus-trasporti-auto', nome: 'Bonus trasporti, auto e mobilità', breve: 'Trasporti e auto', intro: 'abbonamenti gratuiti o scontati a bus e treni, incentivi per auto, moto, bici elettriche e colonnine di ricarica', f: (x) => x.c === 'Mobilità' || haK(x, 'mezzi', 'auto', 'elettrico') },
  { slug: 'bonus-animali', nome: 'Bonus animali e spese veterinarie', breve: 'Animali', intro: 'detrazioni per le spese veterinarie e aiuti per gli animali domestici', f: (x) => x.c === 'Animali' || haK(x,'animale') },
  { slug: 'bonus-associazioni', nome: 'Contributi per associazioni ed enti', breve: 'Associazioni', intro: 'contributi per progetti di associazioni ed enti del territorio', f: (x) => x.c === 'Associazioni' },
  { slug: 'bonus-estero', nome: 'Borse e opportunità all’estero', breve: 'Estero', intro: 'studio, tirocini, volontariato e formazione all’estero', f: (x) => x.c === 'Europa' || haK(x,'estero') },
];
for (const T of TEMI) { T.att = attive.filter((m) => T.f(m.x)); T.arr = inArrivo.filter((m) => T.f(m.x)); }
const recenti = attive.filter((m) => m.x.n && (OGGI - Date.parse(m.x.n + 'T00:00:00Z')) / 864e5 <= 30)
  .sort((a, b) => String(b.x.n).localeCompare(String(a.x.n)) || a.x.t.localeCompare(b.x.t, 'it'));
const temaDi = (x) => TEMI.find((T) => T.f(x));
// Da quale bisogno parte la ricerca quando si arriva da un tema.
const BISOGNO_TEMA = { 'bonus-estero': 'studio', 'bonus-associazioni': 'impresa', 'bonus-famiglia-figli': 'famiglia', 'bonus-casa': 'casa', 'bonus-affitto': 'casa', 'bonus-prima-casa-mutuo': 'casa', 'bonus-ristrutturazione-energia': 'casa', 'bonus-giovani': 'studio', 'bonus-studenti-universita': 'studio', 'bonus-lavoro-disoccupati': 'lavoro', 'bonus-imprese-partite-iva': 'impresa', 'bonus-pensionati-anziani': 'pensione', 'bonus-disabilita-caregiver': 'salute', 'bonus-salute': 'salute', 'bonus-trasporti-auto': 'mezzi' };
const altriTemi = (escluso) => `<h2>Altri bonus per tema</h2><ul class="cols">${TEMI.filter((T) => T !== escluso).map((T) => `<li><a href="${T.slug}.html">${esc(T.nome)}</a> <span class="muted">${T.att.length ? pl(T.att.length, 'aperto', 'aperti') : T.arr.length + ' in arrivo'}</span></li>`).join('')}<li><a href="nuovi-bonus.html">Nuovi bonus</a> <span class="muted">${recenti.length} negli ultimi 30 giorni</span></li></ul>`;
const itemList = (L, nome) => ld({ '@context': 'https://schema.org', '@type': 'ItemList', name: nome, numberOfItems: L.length, itemListElement: L.slice(0, 100).map((m, i) => ({ '@type': 'ListItem', position: i + 1, url: `${BASE}bonus/${m.slug}.html`, name: m.x.t })) });
function paginaTema(T) {
  const nazA = ordina(T.att.filter((m) => !m.x.z)), locA = ordina(T.att.filter((m) => m.x.z)), naz = nazA.length, loc = locA.length, camp = CAMPAGNE.find((C) => C.tema === T.slug), b = BISOGNO_TEMA[T.slug], campo = 'regione', arr = ordina(T.arr);
  const scad = T.att.map((m) => [m, chiusura(m.x)]).filter(([, c]) => c && c.giorni >= 0 && c.giorni <= 60).sort((p, q) => p[1].giorni - q[1].giorni), fondi = T.att.filter((m) => S.fondiLimitati(m.x)).length;
  const regioni = [...new Set(locA.map((m) => m.ter.regione))].sort((x, y) => x.localeCompare(y, 'it'));
  const D = [
    [`Quali sono i principali ${T.nome.charAt(0).toLowerCase() + T.nome.slice(1)} del ${ANNI}?`, nazA.length ? `In tutta Italia: ${nazA.slice(0, 5).map((m) => `${m.x.t} (${m.x.a})`).join('; ')}.` : `Oggi sono tutti regionali o comunali: ${locA.slice(0, 5).map((m) => `${m.x.t} (${m.x.a})`).join('; ')}.`],
    ...(scad.length ? [['Quali scadono prima?', scad.slice(0, 4).map(([m, c]) => `${m.x.t}: ${c.testo}`).join('. ') + '.']] : []),
    ['I fondi possono finire?', fondi ? `Per ${pl(fondi, 'misura', 'misure')} di questo tema sì: le domande si possono chiudere prima della data indicata. La scheda lo dice sempre.` : 'Nessuna delle misure aperte di questo tema indica fondi a esaurimento. Controlla comunque il bando.'],
  ];
  const corpo = `<h1>${esc(T.nome)} ${ANNI}: quelli aperti ora</h1>
<p class="sunto">${esc(maiu(T.intro))}. Oggi ne seguiamo <b>${pl(T.att.length, 'aperto', 'aperti')}</b>: ${naz} in tutta Italia e ${loc} di Regioni e Comuni. Altri ${arr.length} sono in arrivo.</p>
${avvio('../', { bisogno: b }, 'Vedi solo quelli che fanno per te')}
<div class="raccolta" data-filtro-elenco="${campo}">
<h2>Tutti gli aiuti di questa categoria</h2>
${scegli(campo, REG.map((r) => [slugReg(r), r]))}
<p class="totali" role="status" aria-atomic="true">${pl(T.att.length, 'aiuto aperto', 'aiuti aperti')} e ${arr.length} in arrivo</p>
${naz ? `<div data-gruppo="principale"><h3>In tutta Italia${num(naz)}</h3>${tessere(nazA, '../', campo)}</div>` : ''}
${loc ? `<div data-contiene><h3>Di Regioni e Comuni</h3>${regioni.map((r) => { const M = locA.filter((m) => m.ter.regione === r); return `<div data-gruppo="regione"><h4><a href="../regioni/${slugReg(r)}.html">${esc(r)}</a>${num(M.length)}</h4>${righe(M, '../', campo, true)}</div>`; }).join('')}</div>` : ''}
${arr.length ? `<details data-gruppo="arrivo"><summary>In arrivo o attesi di nuovo${num(arr.length)}</summary>${righe(arr, '../', campo, true)}</details>` : ''}
</div>
${adv('sotto-scheda')}
${camp ? `<h2>Nella tua Regione</h2><p class="muted">Insieme gli aiuti locali e quelli nazionali, con scadenze e documenti.</p><ul class="scelte">${REG.filter((r) => camp.reg[r]).map((r) => `<li><a href="../aiuti/${camp.slug}-${slugReg(r)}.html">${esc(r)}</a></li>`).join('')}</ul>` : ''}
${faqH(D)}
${notaVerifica('../')}
${altriTemi(T)}
${adv('fondo-pagina')}`;
  return pagina({ titolo: `${T.nome} ${ANNI}: elenco aggiornato | ${CFG.nome}`, descr: taglia(`${T.nome} ${ANNI}: ${T.att.length} aperti ora tra Stato, Regioni e Comuni. Requisiti, importi, scadenze e link alle pagine ufficiali, aggiornati tre volte a settimana.`, 158), canon: `${BASE}temi/${T.slug}.html`, corpo, livello: 1, dati: [itemList(T.att, T.nome), faqLd(D)], briciole: [[CFG.nome, ''], ['Bonus per tema', 'temi/'], [T.breve, null]],
    img: anteprima(`tema-${T.slug}`), ogT: `${T.nome}: quali puoi chiedere nel ${ANNI}`, ogD: `${T.att.length} aiuti aperti tra Stato, Regioni e Comuni. Vedi in un minuto quali fanno per te.` });
}

// ---------- pagine per le campagne (aiuti/…, dall'1/1/2027, richiesta del titolare) ----------
// Un tema in una Regione: l'angolo dell'annuncio nel titolo, una sola cosa da fare (scrivere il Comune), niente menu. Servono agli annunci e a Google.
// Una pagina nasce quando in quella Regione il tema ha almeno MIN_LOCALI misure tra aperte e attese; da lì in poi non si toglie più,
// perché un annuncio o un risultato di ricerca può ancora puntarci. Quelle nazionali (senza Regione) servono solo agli annunci: noindex, così non fanno concorrenza a temi/.
const MIN_LOCALI = 5;
const CAMPAGNE = [
  { slug: 'affitto-e-bollette', nome: 'Bonus affitto e bollette', breve: 'Affitto e bollette', cosa: 'per pagare affitto, bollette e tassa rifiuti', bis: 'casa', tema: 'bonus-affitto', f: (x) => haK(x, 'affitto', 'sfratto') || /affitt|locazion|morosit|sfratt|bollett|\bTARI\b|tassa rifiuti|utenze|canone TV|inquilin|emergenza abitativa/i.test(x.t) },
  { slug: 'famiglia-e-figli', nome: 'Bonus famiglia e figli', breve: 'Famiglia e figli', cosa: 'per nascite, nido, scuola, sport e centri estivi', bis: 'famiglia', tema: 'bonus-famiglia-figli', f: (x) => x.c === 'Famiglia' || haK(x, 'attesa', 'nato', 'under3', 'scuola', 'sport', 'solo') },
  { slug: 'scuola-e-universita', nome: 'Bonus scuola e università', breve: 'Scuola e università', cosa: 'per libri, trasporti, borse di studio, alloggi e master', bis: 'studio', tema: 'bonus-studenti-universita', f: (x) => x.c === 'Studio' || haK(x, 'uni', 'scuola', 'estero') },
  { slug: 'lavoro-e-disoccupati', nome: 'Bonus lavoro e disoccupati', breve: 'Lavoro', cosa: 'per chi cerca lavoro, si forma o ha perso il posto', bis: 'lavoro', tema: 'bonus-lavoro-disoccupati', f: (x) => x.c === 'Lavoro' || haK(x, 'corso') },
  { slug: 'salute-e-assistenza', nome: 'Aiuti per salute e assistenza', breve: 'Salute e assistenza', cosa: 'per cure, disabilità e chi assiste un familiare', bis: 'salute', tema: 'bonus-disabilita-caregiver', f: (x) => x.c === 'Salute' || haK(x, 'disab', 'cura', 'psico', 'malattia') },
  { slug: 'pensionati-e-over-65', nome: 'Bonus pensionati e over 65', breve: 'Pensionati e over 65', cosa: 'per pensione, salute, trasporti e casa dopo i 65 anni', bis: 'pensione', tema: 'bonus-pensionati-anziani', f: (x) => !!x.pens },
  { slug: 'partite-iva-e-imprese', nome: 'Bonus partite IVA e imprese', breve: 'Partite IVA e imprese', cosa: 'per aprire, far crescere o finanziare un’attività e per assumere', bis: 'impresa', tema: 'bonus-imprese-partite-iva', f: (x) => x.c === 'Impresa' || !!x.imp || haK(x, 'impresa', 'assumo', 'agri') },
  { slug: 'auto-e-trasporti', nome: 'Bonus auto e trasporti', breve: 'Auto e trasporti', cosa: 'per abbonamenti a bus e treni, auto, moto e bici', bis: 'mezzi', tema: 'bonus-trasporti-auto', f: (x) => x.c === 'Mobilità' || haK(x, 'mezzi', 'auto', 'elettrico') },
  { slug: 'prima-casa-e-lavori', nome: 'Bonus prima casa e lavori', breve: 'Prima casa e lavori', cosa: 'per comprare casa, ristrutturare e risparmiare energia', bis: 'casa', tema: 'bonus-casa', f: (x) => haK(x, 'compra', 'mutuo', 'lavori', 'caldaia') || /prima casa|mutu|ristruttur|caldai|fotovolt|pannell|sismabonus|ecobonus|efficien/i.test(x.t) },
];
for (const C of CAMPAGNE) {
  C.naz = ordina(attive.filter((m) => !m.x.z && C.f(m.x))); C.reg = {};
  for (const r of REG) {
    const L = misure.filter((m) => m.ter.regione === r && C.f(m.x) && !ris(m));
    if (L.length >= MIN_LOCALI || fs.existsSync(path.join(ROOT, 'aiuti', `${C.slug}-${slugReg(r)}.html`))) C.reg[r] = { att: ordina(L.filter((m) => m.stato === 'attivo')), arr: L.filter((m) => m.stato === 'arrivo') };
  }
}
function paginaCampagna(C, r) {
  const su = '../', qui = r ? inReg(r) : 'in tutta Italia', A = r ? C.reg[r].att : [], W = r ? C.reg[r].arr : ordina(inArrivo.filter((m) => !m.x.z && C.f(m.x))), N = C.naz, tutte = [...A, ...N];
  const scad = tutte.map((m) => [m, chiusura(m.x)]).filter(([, c]) => c && c.giorni >= 0).sort((p, q) => p[1].giorni - q[1].giorni), isee = tutte.filter((m) => S.serveL(m.x).includes('ISEE valido')).length, fondi = tutte.filter((m) => S.fondiLimitati(m.x)), docs = [...new Set(tutte.flatMap((m) => S.serveL(m.x)))].slice(0, 5);
  const nomi = (L, n) => L.slice(0, n).map((m) => `${m.x.t} (${m.x.a})`).join('; ');
  const D = [
    [`Quali ${C.nome.charAt(0).toLowerCase() + C.nome.slice(1)} ci sono ${qui} nel ${ANNI}?`, r ? `${A.length ? `Aperti adesso da Regione e Comuni: ${nomi(A, 5)}.` : `Oggi nessun bando locale è aperto: ${W.length} sono attesi di nuovo.`}${N.length ? ` Valgono anche ${N.length} aiuti nazionali, tra cui ${nomi(N, 3)}.` : ''}` : `Aperti adesso in tutta Italia: ${nomi(N, 6)}.`],
    ['Quali scadono prima?', scad.length ? scad.slice(0, 5).map(([m, c]) => `${m.x.t}: ${c.testo}`).join('. ') + '.' : 'Nessuno di quelli aperti indica una data di chiusura. Controlla comunque il bando: i fondi possono finire.'],
    ['Serve l’ISEE?', isee ? `Lo chiedono ${isee} di questi ${tutte.length} aiuti. L’attestazione vale fino al 31 dicembre dell’anno in cui la fai: a gennaio va rifatta.` : 'Nessuno di quelli aperti lo chiede nella scheda. Controlla comunque il bando.'],
    ...(fondi.length ? [['I soldi possono finire?', `Sì, per ${pl(fondi.length, 'aiuto', 'aiuti')}: ${elencoIt(fondi.slice(0, 4).map((m) => m.x.t))}${fondi.length > 4 ? ' e altri' : ''}. Conviene controllare presto.`]] : []),
    ['Spicci è un sito pubblico?', 'No. Spicci è un servizio indipendente e gratuito: raccoglie i bandi dalle pagine ufficiali e ti porta a quella giusta. La domanda si fa sempre sul sito dell’ente, e chi la valuta è l’ente.'],
  ];
  const titolo = `${C.nome} ${r ? inReg(r) : ''}`.trim(), altre = r ? CAMPAGNE.filter((o) => o !== C && o.reg[r]) : [];
  const corpo = `<div class="apre"><img class="quadro" src="${su}${r ? `immagini/regioni/${slugReg(r)}.svg` : 'riviera.svg'}" alt="" width="400" height="300">
<div class="apre-testo"><h1>${esc(titolo)}</h1>
<p>${A.length || !r ? `${pl(tutte.length, 'aiuto aperto', 'aiuti aperti')} oggi` : `${pl(N.length, 'aiuto aperto', 'aiuti aperti')} oggi e ${W.length} attesi di nuovo`} ${esc(C.cosa)}.</p>
${avvio(su, { regione: r || '', bisogno: C.bis, esempio: r ? nomeLuogo(COMUNI.find((z) => S.LOC[z].reg === r) || 'Rimini') : 'Rimini' }, 'Quali fanno per te?')}</div></div>
${r ? `<h2>Aperti adesso ${esc(qui)}</h2>${A.length ? tessere(A, su) : '<p>Oggi nessun bando di Regione o Comuni è aperto su questo tema. Qui sotto trovi quelli nazionali, che valgono anche per te, e quelli attesi di nuovo.</p>'}` : ''}
${N.length ? `<h2>${r ? 'Valgono anche per te: gli aiuti nazionali' : 'Aperti adesso in tutta Italia'}</h2>${tessere(N.slice(0, r ? 8 : 12), su)}${N.length > (r ? 8 : 12) ? `<p><a href="${su}temi/${C.tema}.html">Vedi tutti quelli nazionali</a></p>` : ''}` : ''}
${W.length ? `<h2>In arrivo o attesi di nuovo</h2>${elenco(W.slice(0, 14), su, true)}` : ''}
${docs.length ? `<h2>I documenti da preparare</h2><p>Sono quelli chiesti più spesso da questi aiuti. Tocca un nome per sapere cos’è.</p>${documenti(tutte, su)}` : ''}
${faqH(D)}
${notaVerifica(su)}
<a class="btn" href="${su}" data-inizia${contesto({ regione: r, bisogno: C.bis })}>Vedi quali fanno per te</a>
${r ? `${altre.length ? `<h2>Altri aiuti ${esc(qui)}</h2><ul class="scelte">${altre.map((o) => `<li><a href="${o.slug}-${slugReg(r)}.html">${esc(o.breve)}</a></li>`).join('')}<li><a href="${su}regioni/${slugReg(r)}.html">Tutti quelli ${esc(qui)}</a></li></ul>` : `<p><a href="${su}regioni/${slugReg(r)}.html">Tutti gli aiuti ${esc(qui)}</a></p>`}` : `<h2>Nella tua Regione</h2><ul class="scelte">${REG.filter((q) => C.reg[q]).map((q) => `<li><a href="${C.slug}-${slugReg(q)}.html">${esc(q)}</a></li>`).join('')}</ul>`}`;
  const file = `aiuti/${C.slug}${r ? '-' + slugReg(r) : ''}.html`;
  const descr = taglia(`${titolo}: ${r ? `${A.length} aperti ora da Regione e Comuni, ${N.length} nazionali e ${W.length} in arrivo` : `${N.length} aperti ora in tutta Italia`}. Importi, requisiti, scadenze, documenti e pagine ufficiali.`, 158);
  const img = anteprima(`aiuti-${C.slug}${r ? '-' + slugReg(r) : ''}`, r && `regione-${slugReg(r)}`, `tema-${C.tema}`);
  return `${testa({ titolo: `${titolo} ${ANNI}: quali puoi chiedere | ${CFG.nome}`, descr, canon: BASE + file, su, dati: [itemList([...A, ...(r ? [] : N)], titolo), faqLd(D)], briciole: r ? [[CFG.nome, ''], ['Aiuti per tema e Regione', 'aiuti/'], [titolo, null]] : null, img, ogT: `${titolo}: quali puoi chiedere oggi`, ogD: 'Importi, scadenze e pagina ufficiale. Scopri in un minuto quali fanno per te: gratis, senza registrazione.', noindex: r ? false : 'noindex, follow' })}<body class="atterra"><div class="wrap">
<header class="top"><a class="logo" href="${su}" data-inizia${contesto({ regione: r, bisogno: C.bis })}>${esc(CFG.nome)}<small>${esc(CFG.slogan)}</small></a></header>
<main>
${corpo}
</main>
<footer><p><b>${esc(CFG.nome)} non è un sito della Pubblica Amministrazione</b> e non rappresenta nessun ente pubblico: fa sempre fede il bando ufficiale. I link agli enti non sono mai a pagamento. Catalogo aggiornato al ${esc(DATA_IT)}.</p>
<p><a href="${su}come-verifichiamo.html">Come verifichiamo</a> · <a href="${su}chi-siamo.html">Chi siamo</a> · <a href="${su}contatti.html">Contatti</a> · <a href="${su}privacy.html">Privacy</a> · <a href="${su}cookie.html">Cookie</a> · <a href="${su}termini.html">Termini</a> · <button type="button" class="linkbtn" data-preferenze-cookie>Preferenze cookie</button></p>
<p>© ${ANNO} ${esc(CFG.nome)}, ${esc(CFG.titolare)}${CFG.piva ? ', P. IVA ' + esc(CFG.piva) : ''}</p></footer>
</div>${script(su)}</body></html>
`;
}
function paginaCampagne() {
  const corpo = `<h1>Aiuti per tema e Regione</h1>
<p class="sunto">Scegli cosa ti serve e dove vivi: trovi insieme gli aiuti di Regione e Comuni, quelli nazionali che valgono anche lì, le scadenze e i documenti da preparare.</p>
${avvio('../', {}, 'Quali fanno per te?')}
${CAMPAGNE.map((C) => `<h2>${esc(C.nome)}</h2><ul class="scelte">${REG.filter((r) => C.reg[r]).map((r) => `<li><a href="${C.slug}-${slugReg(r)}.html">${esc(r)} <span>${C.reg[r].att.length + C.reg[r].arr.length}</span></a></li>`).join('')}<li><a href="../temi/${C.tema}.html">Tutta Italia</a></li></ul>`).join('\n')}
<p class="muted">Il numero conta gli aiuti locali aperti e quelli attesi di nuovo. Se la tua Regione non c’è, su quel tema seguiamo ancora pochi bandi locali: guarda la <a href="../regioni/">pagina della Regione</a>.</p>`;
  return pagina({ titolo: `Bonus per tema in ogni Regione ${ANNI} | ${CFG.nome}`, descr: taglia(`Bonus affitto, famiglia, scuola, salute, pensionati, imprese e trasporti Regione per Regione: aiuti aperti, in arrivo, scadenze e documenti.`, 158), canon: `${BASE}aiuti/`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Aiuti per tema e Regione', null]] });
}

// ---------- come verifichiamo (dall'1/1/2027, richiesta del titolare) ----------
// I numeri vengono dal catalogo e dal controllo notturno dei link (strumenti/link-controllati.md): non si scrivono a mano.
// Quelli tra <!--notte--> e <!--/notte--> cambiano ogni notte: la verifica non li confronta e non contano come aggiornamento della pagina.
function paginaVerifica() {
  const M = /Ultimo controllo: ([^.]+)\. Link controllati: (\d+)\. Funzionanti: (\d+)\. Rotti: (\d+)\. Da ricontrollare: (\d+)/.exec(fs.readFileSync(path.join(ROOT, 'strumenti', 'link-controllati.md'), 'utf8')) || [];
  const conV = attive.filter((m) => m.x.v), recenti30 = conV.filter((m) => (OGGI - Date.parse(m.x.v + 'T00:00:00Z')) / 864e5 <= 30).length, fondi = attive.filter((m) => S.fondiLimitati(m.x)).length, grad = attive.filter((m) => S.graduatoria(m.x)).length;
  const D = [
    ['Da dove prendete le informazioni?', `Solo dai siti degli enti: INPS, Agenzia delle Entrate, ministeri, Gazzetta Ufficiale, Regioni, Comuni, aziende sanitarie e portali dell’Unione europea. In tutto ${S.SITI.length} siti. I giornali ci servono come segnale per andare a cercare la pagina ufficiale, mai come fonte.`],
    ['Ogni quanto aggiornate?', `Tre volte a settimana, il lunedì, il mercoledì e il venerdì. L’ultimo aggiornamento è del ${DATA_IT}. In più, ogni notte un controllo automatico riapre le pagine ufficiali.`],
    ['Cosa succede quando un bando chiude?', 'La scheda passa in “In arrivo”, con la data di chiusura e, se si ripete di solito, quando è attesa la prossima edizione. Se non torna più, la togliamo.'],
    ['Come so se ci sono ancora fondi?', `Le schede con fondi limitati lo dicono con un avviso: oggi sono ${fondi}. Il numero esatto di soldi rimasti lo sa solo l’ente, quindi prima di preparare i documenti controlla la pagina ufficiale.`],
    ['Se ho i requisiti, il contributo è sicuro?', `No. Per ${grad} misure c’è una graduatoria e per molte conta l’ordine di arrivo. Per questo scriviamo “potresti averne diritto”: la conferma la dà solo l’ente, un CAF o un patronato.`],
    ['Chi può farvi cambiare una scheda?', 'Solo la fonte ufficiale. Nessuno paga per comparire tra i bonus, per salire nei risultati o per cambiare un link. Se un giorno ci sarà uno sponsor, sarà in uno spazio separato con scritto “Pubblicità”.'],
  ];
  const corpo = `<h1>Come verifichiamo i bandi</h1>
<p class="sunto">Quando si parla di soldi è giusto diffidare. Ecco cosa facciamo prima di pubblicare una scheda, e cosa devi controllare tu prima di fare domanda.</p>
<div class="card"><h2 style="margin-top:0">I numeri di oggi</h2>
<div class="fatti"><div><b>Aiuti aperti</b>${tutteAttive.length}, e altri ${misure.length - tutteAttive.length} in arrivo</div><div><b>Ultimo aggiornamento</b>${esc(DATA_IT)}</div><div><b>Con il link alla pagina precisa</b>${attive.filter((m) => m.x.u).length} su ${attive.length}</div><div><b>Riaperti sulla fonte negli ultimi 30 giorni</b>${recenti30} su ${attive.length}</div>${M.length ? `<!--notte--><div><b>Link riaperti nell’ultimo controllo notturno</b>${M[2]} (${esc(M[1].replace(/^1 /, '1° '))})</div><div><b>Link da sistemare</b>${M[4]} da correggere, ${M[5]} che il sito dell’ente non lascia controllare in automatico</div><!--/notte-->` : ''}</div></div>
<h2>Prima di pubblicare</h2>
<ol><li><b>Cerchiamo la pagina ufficiale.</b> Non basta il sito dell’ente: serve la pagina di quel bonus. Se non c’è, la scheda non entra tra gli aiuti aperti.</li>
<li><b>Copiamo importi, soglie e date dalla fonte.</b> Poi li riscriviamo con parole semplici, senza cambiare i numeri.</li>
<li><b>Segniamo il giorno della verifica.</b> Lo leggi in fondo alla scheda, insieme al sito da cui viene. Se manca, vale la data del catalogo.</li>
<li><b>Segnaliamo ciò che può andare storto.</b> Fondi che possono finire, graduatorie, fonti che non concordano.</li>
<li><b>Annotiamo ogni modifica.</b> Data, cosa è cambiato e pagina ufficiale finiscono in un registro.</li></ol>
<p>Ci aiutano strumenti automatici, anche di intelligenza artificiale, per cercare i bandi e controllare le pagine. La regola resta la stessa: senza fonte ufficiale non si pubblica.</p>
<h2>Prima di fare domanda</h2>
<ul><li>Apri il <b>sito ufficiale</b> dal pulsante della scheda e leggi il bando.</li><li>Controlla che lo <b>sportello sia ancora aperto</b> e che ci siano fondi.</li><li>Se hai dubbi sui requisiti, chiedi a un <b>CAF o a un patronato</b>: molti servizi sono gratuiti.</li><li><b>Diffida</b> di chi chiede soldi, password o codici per “sbloccare” un bonus. Spicci non li chiede mai.</li></ul>
${faqH(D)}
<h2>Hai trovato un errore?</h2><p>Scrivici a ${MAIL} con il nome del bonus: controlliamo sulla fonte e correggiamo. Chi c’è dietro il progetto è scritto in <a href="chi-siamo.html">Chi siamo</a>, i siti che usiamo sono in <a href="fonti.html">Fonti</a>.</p>
${cta('./')}`;
  return pagina({ titolo: `Come verifichiamo i bandi | ${CFG.nome}`, descr: taglia(`Solo fonti ufficiali, tre aggiornamenti a settimana, link ricontrollati ogni notte: ecco come ${CFG.nome} verifica bonus e bandi, e cosa controllare prima di fare domanda.`, 158), canon: `${BASE}come-verifichiamo.html`, corpo, dati: [faqLd(D)], briciole: [[CFG.nome, ''], ['Come verifichiamo', null]] });
}

// ---------- promemoria per il calendario ----------
// File .ics già pronti: su iPhone aprono subito "Aggiungi evento", su Android passano al calendario. Li scrive lo stesso codice del sito (promemoria.js):
// un file nasce solo se la data di chiusura è completa e univoca e le fonti concordano (niente `dub`).
const fileIcs = (m) => { const t = PROM.termine(m.x.s); return PROM.evento({ ...t, titolo: m.x.t, testo: m.x.s, nota: `${m.x.a}${m.x.todo ? '\nCosa fare: ' + m.x.todo : ''}\nScheda: ${BASE}bonus/${m.slug}.html`, url: m.x.u }, PROM.anticipi(t, OGGI).map((n) => PROM.istante(t.giorno - n * 864e5, 9, 0)), OGGI); };
// Il controllo lampo torna ogni tre mesi, il 10 di gennaio, aprile, luglio e ottobre, con l'avviso alle 10.
const icsLampo = () => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Spicci//Promemoria//IT', 'BEGIN:VEVENT', 'UID:controllo-lampo@spiccibonus.it', 'DTSTAMP:20270101T080000Z', 'DTSTART;VALUE=DATE:20270410', 'DTEND;VALUE=DATE:20270411', 'RRULE:FREQ=YEARLY;BYMONTH=1,4,7,10;BYMONTHDAY=10', 'SUMMARY:Controllo lampo dei bonus', 'DESCRIPTION:Due minuti su Spicci per vedere novità\\, scadenze e ISEE.', `URL:${BASE}?v=lampo`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'TRIGGER:PT10H', 'ACTION:DISPLAY', 'DESCRIPTION:Controllo lampo dei bonus su Spicci', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';

function paginaNuovi() {
  const corpo = `<h1>Nuovi bonus: aperti o aggiornati negli ultimi 30 giorni</h1>
<p>Le misure entrate nel catalogo di ${esc(CFG.nome)}, riaperte o con importi e scadenze cambiati dal ${esc(DATA_IT)} indietro di 30 giorni: <b>${recenti.length}</b>. Il catalogo si aggiorna tre volte a settimana.</p>
${cta('../')}
${recenti.length ? `<ul>${recenti.map((m) => `<li><a href="../bonus/${m.slug}.html">${esc(m.x.t)}</a> <span class="muted">· ${esc(m.ter.gruppo === 'Nazionali' ? 'Tutta Italia' : (m.ter.comune ? nomeLuogo(m.ter.comune) : m.ter.regione))} · ${esc(m.x.a)}</span></li>`).join('')}</ul>` : '<p class="muted">Nessuna novità negli ultimi 30 giorni.</p>'}
${adv('sotto-scheda')}
${altriTemi(null)}`;
  return pagina({ titolo: `Nuovi bonus ${ANNI}: le ultime novità | ${CFG.nome}`, descr: taglia(`I bonus e contributi aperti o aggiornati negli ultimi 30 giorni: ${recenti.length} novità tra Stato, Regioni e Comuni, con link alle pagine ufficiali.`, 158), canon: `${BASE}temi/nuovi-bonus.html`, corpo, livello: 1, dati: [itemList(recenti, 'Nuovi bonus')], briciole: [[CFG.nome, ''], ['Bonus per tema', 'temi/'], ['Nuovi bonus', null]] });
}
function paginaTemi() {
  const naz = attive.filter((m) => !m.x.z).length;
  const domande = [
    ['Quali bonus ci sono oggi?', `${CFG.nome} ne segue ${attive.length} aperti ora: ${naz} nazionali e ${attive.length - naz} di Regioni e Comuni, più ${inArrivo.length} in arrivo. Li trovi qui divisi per tema, oppure per territorio nella pagina Regioni e Comuni.`],
    ['Come faccio a sapere quali bonus fanno per me?', `Nell’app ${CFG.nome} scrivi il tuo Comune e scegli cosa ti serve: vedi subito gli aiuti aperti. Poi, se vuoi, aggiungi età, famiglia, lavoro e ISEE. In un minuto vedi le misure che potrebbero riguardarti. È gratuita, senza registrazione, e le risposte restano sul tuo dispositivo.`],
    ['Le informazioni sono ufficiali?', `${CFG.nome} non è un sito della Pubblica Amministrazione. Ogni scheda riporta l’ente e il link alla pagina ufficiale del bando: prima di fare domanda controlla sempre lì, perché fa fede solo il bando.`],
  ];
  const corpo = `<h1>Bonus ${ANNI} per categoria</h1>
<p>Bonus per famiglie, casa, giovani, studenti, lavoratori, imprese e pensionati: <b>${attive.length} aperti ora</b> e ${inArrivo.length} in arrivo, con importi, requisiti, scadenze e link alle pagine ufficiali. Scegli un tema oppure <a href="../">scopri in un minuto quali fanno per te</a>.</p>
<table><thead><tr><th>Categoria</th><th>Aperti</th><th>In arrivo</th></tr></thead><tbody><tr><td><a href="../${PAG_ANNO}"><b>Bonus ${AP}</b></a><br><span class="muted">${MAN.legge ? 'Cosa è cambiato con il nuovo anno' : 'Cosa vale già e cosa aspetta la manovra'}</span></td><td>${attive.filter((m) => m.x.an === AP).length}</td><td>${inArrivo.filter((m) => m.x.an === AP).length}</td></tr>${TEMI.map((T) => `<tr><td><a href="${T.slug}.html"><b>${esc(T.nome)}</b></a></td><td>${T.att.length}</td><td>${T.arr.length}</td></tr>`).join('')}<tr><td><a href="nuovi-bonus.html"><b>Nuovi bonus degli ultimi 30 giorni</b></a></td><td>${recenti.length}</td><td></td></tr></tbody></table>
<p class="muted">Un bonus può comparire in più temi. Cerchi quelli del tuo territorio? Guarda gli <a href="../aiuti/">aiuti per tema e Regione</a>, vai a <a href="../regioni/">Regioni e Comuni</a> o al <a href="../scadenze.html">calendario delle scadenze</a>.</p>
${adv('sotto-scheda')}
<h2>Domande frequenti</h2>${domande.map(([d, r]) => `<h3>${esc(d)}</h3><p>${esc(r)}</p>`).join('')}
${cta('../')}`;
  const faq = ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: domande.map(([d, r]) => ({ '@type': 'Question', name: d, acceptedAnswer: { '@type': 'Answer', text: r } })) });
  return pagina({ titolo: `Bonus ${ANNI}: tutti gli aiuti per tema | ${CFG.nome}`, descr: taglia(`Tutti i bonus ${ANNI} di Stato, Regioni e Comuni divisi per tema: famiglia, casa, affitto, giovani, studenti, lavoro, imprese, pensionati. ${attive.length} aperti ora.`, 158), canon: `${BASE}temi/`, corpo, livello: 1, dati: [faq], briciole: [[CFG.nome, ''], ['Bonus per tema', null]] });
}

// ---------- pagina "Manovra governo <anno>" (manovra-governo-2027.html, dal 31/12/2026, richiesta del titolare) ----------
// Spiega la legge di bilancio con parole semplici: chi l'ha proposta, cosa ha aggiunto il Parlamento, cosa è rimasto fuori.
// Importi e requisiti vengono dalle schede con an:<anno> (regex sul titolo): per cambiarli cambia le schede. Le righe senza scheda sono
// in MANOVRA_ALTRO e vanno rilette sulla fonte quando cambia la legge. La divisione Governo/Parlamento viene dalla tavola di raffronto
// del dossier della Camera (ID0016e): con la manovra dell'anno dopo vanno riscritte le tre liste e le tappe.
const PAG_MANOVRA = `manovra-governo-${AP}.html`;
const MANOVRA_GOVERNO = [/^Niente bollo/, /^Bonus bollo auto famiglie/, /^Bonus mamme/, /^Fondo nuovi nati/, /^Congedo parentale all/, /^Voucher babysitter/, /^Bonus casa e mobili/, /^Bonus elettrodomestici/, /^Fringe benefit/, /^Meno IRPEF sul primo contratto/, /^Sgravi per chi assume/, /^APE sociale anche/, /^Contributo Salute 75/, /^Contributo per chi frequenta le scuole paritarie/];
const MANOVRA_PARLAMENTO = [/^Pensione anticipata a 64/, /^Spese del veterinario/, /^Bonus strumenti musicali/];
const MANOVRA_ALTRE = [/^Prestazione universale anziani con/];
const MANOVRA_ALTRO = {
  governo: ['Aumenti di stipendio dopo il rinnovo del contratto: tassati al 5% invece dell’IRPEF normale, per i dipendenti privati con un reddito 2026 fino a 33.000 €.', 'Ritocchi alle aliquote IRPEF e alle regole per le partite IVA a forfait.', 'Nuove regole per la cedolare secca, la tassa fissa sugli affitti.', 'Garanzia dello Stato sui mutui per la prima casa.', 'Più soldi alla sanità pubblica (fondo sanitario).'],
  parlamento: ['Il fondo per i nuovi nati vale anche per i bambini adottati o presi in affido.', 'I soldi che l’azienda dà per baby-sitter e cura dei figli non sono tassati.', 'Un modo agevolato per chiudere le cause aperte con il fisco.', 'Un fondo per chi ha debiti e non ha i mezzi per pagarli.', 'Esenzione dal ticket per chi ha l’endometriosi.', 'Sostegno psicologico per gli studenti e un fondo contro l’abbandono della scuola.', 'Altri soldi alla sanità e al fondo per le persone non autosufficienti.'],
};
function paginaManovra() {
  const su = './', trova = (re) => misure.find((m) => m.x.an === AP && !m.x.z && re.test(m.x.t));
  const riga = (m) => `<li><a href="${su}bonus/${m.slug}.html">${esc(m.x.t)}</a>: ${esc(m.x.a)}. <span class="muted">${esc(m.stato === 'attivo' ? 'Già in vigore.' : m.x.w + '.')}</span></li>`;
  const lista = (L, altro) => `<ul>${L.map(trova).filter(Boolean).map(riga).join('')}${(altro || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const parole = [['Manovra o legge di bilancio', 'La legge con cui ogni anno lo Stato decide quanto spende e quanto incassa l’anno dopo. Dentro ci sono anche bonus, tasse e pensioni.'], ['Governo', 'Il Presidente del Consiglio e i ministri. Scrive la prima versione della manovra.'], ['Parlamento', 'Camera e Senato. Discute la manovra, può cambiarla e la deve approvare.'], ['Emendamento', 'Una proposta di modifica al testo. La può presentare un parlamentare, un gruppo, i relatori o il Governo stesso.'], ['Relatori', 'I parlamentari incaricati di seguire la legge e di spiegarla agli altri.'], ['Gazzetta Ufficiale', 'Il giornale dello Stato dove si pubblicano le leggi. Una legge vale solo dopo essere uscita lì.'], ['Decreto attuativo e istruzioni', 'Le regole pratiche che arrivano dopo la legge: dicono come e quando fare domanda. Finché mancano, molti bonus non si possono ancora chiedere.'], ['Detrazione', 'Uno sconto sulle tasse: una parte della spesa torna indietro con la dichiarazione dei redditi.']];
  const corpo = `<h1>Manovra governo ${AP}: cosa cambia, spiegato semplice</h1>
<p>La manovra è la legge con cui lo Stato decide spese, tasse e aiuti per il ${AP}. Qui trovi, con parole semplici, cosa ha proposto il Governo, cosa ha aggiunto il Parlamento e cosa cambia per te.</p>
<p class="note"><b>${esc(MAN.titolo)}</b> ${esc(MAN.testo)} La fonte è il <a href="${esc(MAN.link)}" target="_blank" rel="noopener">${esc(MAN.fonte)}</a>.</p>
<h2>Chi ha deciso cosa: le tappe</h2>
<ol><li><b>Il Governo propone.</b> A inizio novembre 2026 il Governo ha scritto la manovra e l’ha portata alla Camera.</li>
<li><b>La Camera discute e cambia.</b> I deputati hanno votato delle modifiche (gli emendamenti) e il 22 dicembre 2026 hanno approvato il testo.</li>
<li><b>Il Senato conferma.</b> Il 29 dicembre 2026 il Senato ha approvato lo stesso testo, senza cambiarlo.</li>
<li><b>La legge esce in Gazzetta Ufficiale.</b> Il 30 dicembre 2026 è diventata la legge n. 242 del 2026. Vale dal ${AP}.</li></ol>
<h2>Proposte dal Governo e diventate legge</h2>
<p>Queste misure erano già nel testo scritto dal Governo. Alcune sono state ritoccate in Parlamento. Tocca un titolo per importi, requisiti e cosa fare.</p>
${lista(MANOVRA_GOVERNO, MANOVRA_ALTRO.governo)}
<h2>Aggiunte dal Parlamento</h2>
<p>Queste misure non c’erano nel testo del Governo: sono entrate con gli emendamenti votati alla Camera.</p>
${lista(MANOVRA_PARLAMENTO, MANOVRA_ALTRO.parlamento)}
<p class="muted">I documenti ufficiali che abbiamo letto dicono quali misure sono entrate con un emendamento, ma non il nome di chi lo ha firmato: per questo non indichiamo partiti o persone.</p>
${MANOVRA_ALTRE.map(trova).filter(Boolean).length ? `<h2>Altre misure della legge</h2>${lista(MANOVRA_ALTRE)}` : ''}
${cta(su)}
<h2>Proposte che non sono entrate nella legge</h2>
<p>Durante l’esame sono state presentate molte altre proposte di modifica, dalla maggioranza e dall’opposizione. Quelle non approvate non valgono. Al Senato il testo non è stato cambiato: nessuna delle modifiche proposte lì è entrata nella legge.</p>
<p>Su Spicci trovi solo ciò che è scritto nella legge pubblicata, non le proposte rimaste fuori.</p>
<h2>Cosa puoi fare adesso</h2>
<ul><li>Alcune novità valgono da subito e senza domanda, come lo stop al bollo per un’auto fino a 80 kW.</li>
<li>Per molti bonus servono ancora le istruzioni di INPS, Agenzia delle Entrate o ministeri: nelle schede c’è scritto cosa si aspetta.</li>
<li>Se un bonus chiede l’ISEE, da gennaio serve quello nuovo.</li>
<li>Nella pagina <a href="${su}${PAG_ANNO}">Bonus ${AP}</a> c’è l’elenco completo, con quello che continua e quello che chiude.</li></ul>
${adv('sotto-scheda')}
<h2>Le parole difficili</h2>
${parole.map(([d, r]) => `<h3>${esc(d)}</h3><p>${esc(r)}</p>`).join('')}
<h2>Fonti</h2>
<ul><li><a href="${esc(MAN.link)}" target="_blank" rel="noopener">Legge 30 dicembre 2026, n. 242, in Gazzetta Ufficiale</a></li>
<li><a href="https://documenti.camera.it/leg19/dossier/pdf/ID0016e.pdf" target="_blank" rel="noopener">Dossier della Camera con il confronto tra testo del Governo ed emendamenti approvati</a></li>
<li><a href="https://www.lavoro.gov.it/notizie/pagine/manovra-2027-le-principali-misure-lavoratori-imprese-e-famiglie" target="_blank" rel="noopener">Ministero del lavoro: le principali misure per lavoratori, imprese e famiglie</a></li></ul>
${adv('fondo-pagina')}`;
  const faq = ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: parole.map(([d, r]) => ({ '@type': 'Question', name: `Che cosa vuol dire: ${d}?`, acceptedAnswer: { '@type': 'Answer', text: r } })) });
  return pagina({ titolo: `Manovra governo ${AP}: cosa cambia, spiegato semplice | ${CFG.nome}`, descr: taglia(`La manovra ${AP} con parole semplici: cosa ha proposto il Governo, cosa ha aggiunto il Parlamento, cosa cambia per famiglie, lavoro, casa e pensioni. Con le fonti ufficiali.`, 158), canon: `${BASE}${PAG_MANOVRA}`, corpo, livello: 0, dati: [faq], briciole: [[CFG.nome, ''], [`Manovra governo ${AP}`, null]] });
}

// ---------- pagina dell'anno (bonus-2027.html) ----------
// Cosa vale già, cosa aspetta la legge di bilancio, cosa chiude e cosa continua con il nuovo anno.
// Le novità sono le misure con an:<anno>; lo stato della legge sta in strumenti/manovra.json. Il resto si ricava dalle date del catalogo.
function paginaAnno() {
  const su = './', naz = (L) => L.filter((m) => !m.x.z), capodanno = Date.UTC(AP, 0, 1), prima = OGGI < capodanno;
  const chiude = (m) => { const c = chiusura(m.x); return c ? Date.parse(c.iso + 'T00:00:00Z') : null; };
  const gia = naz(attive).filter((m) => m.x.an === AP), attesa = naz(inArrivo).filter((m) => m.x.an === AP);
  const scade = naz(attive).filter((m) => m.x.an !== AP && chiude(m) !== null && chiude(m) >= OGGI && chiude(m) < capodanno);
  const resta = naz(attive).filter((m) => m.x.an !== AP && !m.x.dir && !scade.includes(m) && (chiude(m) === null || chiude(m) >= capodanno));
  const diritti = naz(attive).filter((m) => m.x.dir && m.x.an !== AP).length;
  const torna = naz(inArrivo).filter((m) => m.x.an !== AP && String(m.x.w).includes(String(AP)));
  const quante = (c) => resta.filter((m) => m.x.c === c).length, cat = [...new Set(resta.map((m) => m.x.c))].sort((a, b) => quante(b) - quante(a) || a.localeCompare(b, 'it'));
  // domande frequenti: le risposte vengono dalle schede, così restano giuste quando le schede cambiano
  const una = (re) => misure.find((m) => m.x.an === AP && !m.x.z && re.test(m.x.t));
  const frase = (m, si) => (si === true ? (MAN.legge || m.stato === 'attivo' ? 'Sì. ' : 'Sì, se la manovra passa. ') : `${si || m.x.a}. `) + m.x.r + (m.stato === 'attivo' || MAN.legge ? '' : ' ' + MAN.breve);
  const domande = [
    [`La manovra ${AP} è già legge?`, `${MAN.titolo} ${MAN.testo}`],
    ...[[`Nel ${AP} si paga il bollo auto?`, /^Niente bollo/, 'Per un veicolo a persona, no'], [`Quanto vale il bonus mamme ${AP}?`, /^Bonus mamme/], [`Il bonus ristrutturazioni resta al 50% nel ${AP}?`, /^Bonus casa e mobili/, true], ['Chi prende i 300 € per gli over 75?', /^Contributo Salute 75/], [`Il bonus elettrodomestici c’è anche nel ${AP}?`, /^Bonus elettrodomestici/, true]]
      .map(([d, re, si]) => [d, una(re), si]).filter(([, m]) => m).map(([d, m, si]) => [d, frase(m, si)]),
    ...misure.filter((m) => m.stato === 'attivo' && !m.x.z && m.x.c === 'Scadenze' && /^ISEE/.test(m.x.t)).slice(0, 1).map((m) => [`Per i bonus ${AP} serve un nuovo ISEE?`, `Sì, se il bonus chiede l’ISEE. ${m.x.r}`]),
  ];
  const corpo = `<h1>Bonus ${AP}: quali sono, importi e da quando</h1>
<p>${prima ? 'Cosa vale già, cosa prevede la manovra e cosa conviene fare prima del 31 dicembre.' : 'Cosa è cambiato con il nuovo anno, cosa si può chiedere adesso e cosa sta per arrivare.'} Ogni scheda ha importi, requisiti e la fonte ufficiale.</p>
<p class="note"><b>${esc(MAN.titolo)}</b> ${esc(MAN.testo)} La fonte è il <a href="${esc(MAN.link)}" target="_blank" rel="noopener">${esc(MAN.fonte)}</a>. Chi l’ha proposta e cosa è cambiato in Parlamento: <a href="${PAG_MANOVRA}">Manovra governo ${AP}, spiegata semplice</a>.</p>
${gia.length ? `<h2>Novità già in vigore</h2>${elenco(gia, su)}` : ''}
${attesa.length ? `<h2>${MAN.legge ? 'Novità in attesa delle istruzioni' : 'Previsti dalla manovra, manca un voto'}</h2>${elenco(attesa, su)}` : ''}
${cta(su)}
${scade.length ? `<h2>Chiudono il 31 dicembre</h2><p>Per questi conta la data della spesa, della domanda o del requisito: controllala nella scheda.</p>${elenco(scade, su)}` : ''}
<h2>${prima ? `Continuano anche nel ${AP}` : 'Si possono chiedere adesso'}</h2><p>Sono ${resta.length} misure in tutta Italia. Importi e soglie possono essere aggiornati a inizio anno. Tocca un argomento per aprirlo.</p>
${cat.map((c) => `<details class="card gruppo-anno"><summary><b>${esc(c)}</b> <span class="muted">· ${quante(c)}</span></summary>${elenco(resta.filter((m) => m.x.c === c), su)}</details>`).join('\n')}
<p>In più ci sono <a href="temi/esenzioni-sconti-servizi-gratuiti.html">${diritti} esenzioni, sconti e servizi gratuiti</a> che valgono sempre.</p>
${adv('sotto-scheda')}
${torna.length ? `<h2>Attesi di nuovo nel ${AP}</h2>${elenco(torna, su)}` : ''}
<h2>Bonus ${AP} di Regioni e Comuni</h2><p>Ogni Regione e molti Comuni hanno i propri bandi: ${REG.map((r) => `<a href="regioni/${slugReg(r)}.html">${esc(r)}</a>`).join(', ')}.</p>
<h2>Domande frequenti</h2>${domande.map(([d, r]) => `<h3>${esc(d)}</h3><p>${esc(r)}</p>`).join('')}
${adv('fondo-pagina')}`;
  const faq = ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: domande.map(([d, r]) => ({ '@type': 'Question', name: d, acceptedAnswer: { '@type': 'Answer', text: r } })) });
  return pagina({ titolo: `Bonus ${AP}: quali sono, importi e da quando | ${CFG.nome}`, descr: taglia(`Tutti i bonus ${AP} in una pagina: quelli già in vigore, le novità della manovra con importi e requisiti, le scadenze di fine anno. Con le fonti ufficiali.`, 158), canon: `${BASE}${PAG_ANNO}`, corpo, livello: 0, dati: [itemList([...gia, ...attesa, ...scade, ...torna, ...resta], `Bonus ${AP}`), faq], briciole: [[CFG.nome, ''], [`Bonus ${AP}`, null]], img: anteprima(`bonus-${AP}`), ogT: `Bonus ${AP}: cosa puoi chiedere adesso` });
}
// gli indirizzi degli anni passati portano alla pagina dell'anno in corso
const rimandoAnno = (y) => `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Bonus ${y} | ${esc(CFG.nome)}</title><link rel="canonical" href="${BASE}${PAG_ANNO}"><meta http-equiv="refresh" content="0; url=${PAG_ANNO}"></head><body><p><a href="${PAG_ANNO}">Bonus ${AP}</a></p></body></html>\n`;

// ---------- guide "Cosa fare quando…" (guide/…) ----------
// Una pagina per ogni momento della vita: mette in fila le misure del catalogo che servono in quel momento, con i passi da fare (campo todo).
// Si aggiornano da sole dal catalogo. Una nuova guida si aggiunge qui e nell'elenco dei link di v-guide in index.html.
const GUIDE = [
  { slug: 'aspetti-un-bambino', ic: '🤰', nome: 'Aspetti un bambino', intro: 'Dalla gravidanza al parto: congedi, assegni e aiuti da chiedere, e quando chiederli.', f: (x) => haK(x, 'attesa') },
  { slug: 'e-nato-un-figlio', ic: '👶', nome: 'È nato un figlio', intro: 'Assegni, nido, congedi e detrazioni per i primi anni del bambino.', f: (x) => haK(x, 'nato', 'under3') || (!x.z && parole(x, /nido|nuovi nati|Assegno unico|Congedo parentale|paternit|Riposi giornalieri|malattia del figlio/i)) },
  { slug: 'hai-perso-il-lavoro', ic: '🧾', nome: 'Hai perso il lavoro', intro: 'Indennità di disoccupazione, percorsi gratuiti per ritrovare lavoro e aiuti al reddito.', f: (x) => haK(x, 'corso') || /NASpI|DIS-COLL|ISCRO|Programma GOL|Assegno di inclusione|Supporto per la formazione|TFR/i.test(x.t) },
  { slug: 'vai-a-vivere-in-affitto', ic: '🔑', nome: 'Vai a vivere in affitto', intro: 'Detrazioni, contributi per il canone e aiuti per chi fa fatica a pagare.', f: (x) => haK(x, 'affitto', 'sfratto') },
  { slug: 'compri-la-prima-casa', ic: '🏠', nome: 'Compri la prima casa', intro: 'Garanzie sul mutuo, imposte ridotte, contributi e detrazioni per chi compra.', f: (x) => haK(x, 'compra', 'mutuo') || /prima casa/i.test(x.t) },
  { slug: 'vai-all-universita', ic: '🎓', nome: "Vai all'università", intro: 'Borse di studio, esonero dalle tasse, alloggi, affitto e trasporti per chi studia.', f: (x) => haK(x, 'uni') },
  { slug: 'apri-una-partita-iva', ic: '💼', nome: 'Apri una partita IVA', intro: 'Incentivi per avviare un’attività, prestiti agevolati e tutele per chi lavora in proprio.', f: (x) => haK(x, 'impresa') || !!x.imp || (x.c === 'Impresa' && parole(x, /aprir|apri |nuov|start|avvi|Autoimpiego|Resto al Sud|Microcredito|mettersi in proprio/i)) || /Gestione separata|lavoratrici autonome|ISCRO|NASpI anticipata/i.test(x.t) },
  { slug: 'assisti-un-familiare', ic: '🤝', nome: 'Assisti un familiare', intro: 'Permessi dal lavoro, contributi e servizi per chi si prende cura di una persona anziana o con disabilità.', f: (x) => haK(x, 'cura', 'disab') },
  { slug: 'vai-in-pensione', ic: '🧓', nome: 'Vai in pensione', intro: 'Aumenti, integrazioni, esenzioni e sconti per pensionati e over 65.', f: (x) => !!x.pens },
  { slug: 'hai-debiti-o-serve-un-avvocato', ris: true, ic: '⚖️', nome: 'Hai debiti o ti serve un avvocato', intro: 'Rateizzazioni, procedure per uscire dai debiti, avvocato pagato dallo Stato e conciliazioni gratuite.', f: (x) => haK(x, 'debiti', 'legale') || /oncilia/.test(x.t) },
];
// La guida su debiti e avvocato è essa stessa una pagina dei momenti difficili (ris): lì le misure riservate compaiono.
for (const G of GUIDE) { G.att = (G.ris ? tutteAttive : attive).filter((m) => G.f(m.x)); G.arr = (G.ris ? misure.filter((m) => m.stato === 'arrivo') : inArrivo).filter((m) => G.f(m.x)); }
function schedaGuida(m) {
  const x = m.x, P = S.passi(x.todo), ts = S.serve(x);
  return `<div class="card"><h3 style="margin-top:0">${x.i ? esc(x.i) + ' ' : ''}<a href="../bonus/${m.slug}.html">${esc(x.t)}</a></h3>
<div class="amount" style="font-size:19px">${esc(x.a)}</div><p>${esc(x.r)}</p>
${P.length ? `<ol>${P.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
<p class="muted">${ts ? 'Ti serve: ' + esc(ts) + ' · ' : ''}${esc(x.s)}${x.e ? ' · ' + esc(x.e) : ''}</p></div>`;
}
function paginaGuida(G) {
  const naz = G.att.filter((m) => !m.x.z), loc = G.att.filter((m) => m.x.z);
  const reg = [...new Set(loc.map((m) => m.ter.regione))].sort((a, b) => a.localeCompare(b, 'it'));
  const corpo = `<h1>${esc(G.ic)} ${esc(G.nome)}: cosa fare e quali aiuti chiedere</h1>
<p>${esc(G.intro)} Qui trovi <b>${pl(naz.length, 'misura valida', 'misure valide')} in tutta Italia</b>, con i passi da fare, e ${pl(loc.length, 'misura', 'misure')} di Regioni e Comuni. Ogni scheda porta alla pagina ufficiale.</p>
${cta('../')}
<h2>In tutta Italia: cosa puoi chiedere</h2>
${naz.length ? naz.map(schedaGuida).join('\n') : '<p class="muted">Nessuna misura nazionale in questo momento.</p>'}
${adv('sotto-scheda')}
${reg.length ? `<h2>Nella tua Regione e nel tuo Comune</h2>${reg.map((r) => `<h3><a href="../regioni/${slugReg(r)}.html">${esc(r)}</a></h3>${elenco(loc.filter((m) => m.ter.regione === r), '../', true)}`).join('')}` : ''}
${G.arr.length ? `<h2>In arrivo</h2>${elenco(G.arr, '../', true)}` : ''}
<h2>Altre guide</h2><ul class="cols">${GUIDE.filter((o) => o !== G).map((o) => `<li><a href="${o.slug}.html">${esc(o.nome)}</a></li>`).join('')}</ul>
<p class="note">Le indicazioni sono generali: requisiti e scadenze si verificano sempre sulla pagina ufficiale di ogni misura, oppure con un CAF o un patronato.</p>
${adv('fondo-pagina')}`;
  const howto = ld({ '@context': 'https://schema.org', '@type': 'ItemList', name: G.nome, numberOfItems: naz.length, itemListElement: naz.map((m, i) => ({ '@type': 'ListItem', position: i + 1, url: `${BASE}bonus/${m.slug}.html`, name: m.x.t })) });
  return pagina({ titolo: `${G.nome}: cosa fare e quali aiuti chiedere (${ANNI}) | ${CFG.nome}`, descr: taglia(`${G.nome}: ${G.intro} ${G.att.length} misure aperte, con i passi da fare e i link ufficiali.`, 158), canon: `${BASE}guide/${G.slug}.html`, corpo, livello: 1, dati: [howto], briciole: [[CFG.nome, ''], ['Guide', 'guide/'], [G.nome, null]], riservata: !!G.ris });
}
function paginaGuide() {
  const corpo = `<h1>Cosa fare quando…: le guide di ${esc(CFG.nome)}</h1>
<p>Per ogni momento della vita, gli aiuti che puoi chiedere e i passi da fare, in ordine e con il link alla pagina ufficiale. Le guide si aggiornano insieme al catalogo, tre volte a settimana.</p>
<table><thead><tr><th>Guida</th><th>Misure aperte</th></tr></thead><tbody>${GUIDE.map((G) => `<tr><td>${esc(G.ic)} <a href="${G.slug}.html"><b>${esc(G.nome)}</b></a><br><span class="muted">${esc(G.intro)}</span></td><td>${G.att.length}</td></tr>`).join('')}</tbody></table>
${adv('sotto-scheda')}
<p>Cerchi per argomento? Vai ai <a href="../temi/">bonus per tema</a>. Per sapere cosa fa per te, ${`<a href="../">compila il profilo nell'app</a>`}.</p>
${cta('../')}`;
  return pagina({ titolo: `Cosa fare quando…: guide pratiche su bonus e aiuti | ${CFG.nome}`, descr: 'Guide pratiche per i momenti della vita: nascita di un figlio, perdita del lavoro, affitto, prima casa, università, partita IVA, pensione. Con i passi da fare e i link ufficiali.', canon: `${BASE}guide/`, corpo, livello: 1, briciole: [[CFG.nome, ''], ['Guide', null]] });
}

// ---------- strumenti utili: rata del mutuo e lettere pronte ----------
// Il calcolo avviene nel browser: i numeri scritti non vengono inviati a nessuno.
const LETTERE = [
  { t: 'Reclamo per una bolletta sbagliata', quando: 'Da mandare al fornitore di luce, gas o acqua prima di chiedere la conciliazione gratuita.', testo: `Oggetto: reclamo per la fattura n. [numero] del [data] – cliente [codice cliente]\n\nBuongiorno,\nsono [nome e cognome], intestatario della fornitura in [indirizzo], codice POD/PDR [codice].\nContesto la fattura in oggetto per questo motivo: [spiega il problema: consumi non reali, doppia fatturazione, importo non dovuto].\nChiedo la verifica dei dati, la rettifica della fattura e, se ho già pagato, il rimborso della somma non dovuta.\nAllego copia della fattura e [foto del contatore / altri documenti].\nResto in attesa di una risposta scritta entro i termini previsti.\n\n[luogo e data]\n[firma]\n[telefono ed email]` },
  { t: 'Reclamo all’operatore di telefono o internet', quando: 'Da mandare all’operatore prima di aprire una pratica su ConciliaWeb.', testo: `Oggetto: reclamo – linea [numero di telefono], contratto [codice]\n\nBuongiorno,\nsono [nome e cognome], titolare della linea in oggetto.\nSegnalo questo problema: [addebiti non richiesti / servizio non funzionante dal … / mancata disattivazione / altro].\nChiedo [lo storno degli addebiti / il ripristino del servizio / la chiusura del contratto senza costi] e gli indennizzi previsti dalla vostra Carta dei servizi.\nAllego [fatture, schermate, comunicazioni precedenti].\nIn assenza di risposta mi rivolgerò alla procedura di conciliazione.\n\n[luogo e data]\n[firma]\n[telefono ed email]` },
  { t: 'Richiesta di pagare a rate', quando: 'Per chiedere a un fornitore o a un ente di dividere un importo in più rate.', testo: `Oggetto: richiesta di rateizzazione – [fattura / avviso] n. [numero] del [data]\n\nBuongiorno,\nsono [nome e cognome], codice fiscale [codice], codice cliente [codice].\nIn questo periodo non riesco a pagare in un’unica soluzione l’importo di € [importo].\nChiedo di poterlo pagare in [numero] rate mensili, a partire dal [data].\nResto a disposizione per i documenti necessari e chiedo una risposta scritta.\n\n[luogo e data]\n[firma]\n[telefono ed email]` },
];
function paginaStrumenti() {
  const corpo = `<h1>Strumenti utili: rata del mutuo e lettere pronte</h1>
<p>Due aiuti pratici, gratuiti. Il calcolo avviene sul tuo dispositivo: i numeri che scrivi non vengono inviati a nessuno.</p>
<h2>Calcola la rata del mutuo</h2>
<div class="card"><p><label>Importo del mutuo (€)<br><input id="mImp" type="number" inputmode="decimal" min="1000" step="1000" value="120000" style="width:100%;padding:10px;font:inherit;border:1px solid var(--line);border-radius:10px"></label></p>
<p><label>Tasso annuo (%)<br><input id="mTas" type="number" inputmode="decimal" min="0" step="0.05" value="3.5" style="width:100%;padding:10px;font:inherit;border:1px solid var(--line);border-radius:10px"></label></p>
<p><label>Durata (anni)<br><input id="mAnn" type="number" inputmode="numeric" min="1" max="40" step="1" value="25" style="width:100%;padding:10px;font:inherit;border:1px solid var(--line);border-radius:10px"></label></p>
<div class="amount" id="mRata" role="status">—</div><p class="muted" id="mTot"></p>
<noscript><p class="muted">Per il calcolo serve JavaScript.</p></noscript></div>
<p class="muted">Calcolo indicativo a rata costante e tasso fisso, senza spese, assicurazioni e imposte. La rata vera la comunica la banca.</p>
<p>Stai comprando casa? Guarda la guida <a href="guide/compri-la-prima-casa.html">Compri la prima casa</a>.</p>
${adv('sotto-scheda')}
<h2>Lettere pronte da copiare</h2>
<p>Sostituisci le parti tra parentesi quadre con i tuoi dati. Invia la lettera in modo da avere una prova: PEC, raccomandata o il modulo online del fornitore.</p>
${LETTERE.map((l) => `<h3>${esc(l.t)}</h3><p class="muted">${esc(l.quando)}</p><pre class="card" style="white-space:pre-wrap;font:inherit;font-size:15px">${esc(l.testo)}</pre>`).join('')}
<p>Se il reclamo non basta, ci sono le conciliazioni gratuite: le trovi tra <a href="temi/esenzioni-sconti-servizi-gratuiti.html">esenzioni, sconti e servizi gratuiti</a>.</p>
<p class="note">I modelli sono esempi generali e non sostituiscono il parere di un professionista o di un’associazione di consumatori.</p>
${cta('./')}
<script>(function(){var g=function(i){return document.getElementById(i)};function f(n){return n.toLocaleString('it-IT',{style:'currency',currency:'EUR',maximumFractionDigits:0})}
function c(){var P=+g('mImp').value,t=+g('mTas').value/100/12,n=Math.round(+g('mAnn').value*12);if(!(P>0)||!(n>0)||t<0){g('mRata').textContent='—';g('mTot').textContent='';return}
var r=t===0?P/n:P*t/(1-Math.pow(1+t,-n));g('mRata').textContent=f(r)+' al mese';g('mTot').textContent='In '+n+' rate restituisci in tutto '+f(r*n)+', di cui '+f(r*n-P)+' di interessi.'}
['mImp','mTas','mAnn'].forEach(function(i){g(i).addEventListener('input',c)});c()})();</script>`;
  return pagina({ titolo: `Calcolo rata mutuo e lettere di reclamo pronte | ${CFG.nome}`, descr: 'Calcola la rata del mutuo in un attimo e copia le lettere pronte per reclami su bollette, telefono e richieste di rateizzazione. Gratis, senza registrazione.', canon: `${BASE}strumenti-utili.html`, corpo, briciole: [[CFG.nome, ''], ['Strumenti utili', null]] });
}

// ---------- pagine istituzionali e legali ----------
const MAIL = `<a href="mailto:${esc(CFG.email)}">${esc(CFG.email)}</a>`;
function paginaChiSiamo() {
  const corpo = `<h1>Chi siamo</h1>
<p><b>${esc(CFG.nome)}</b> è un servizio indipendente e gratuito che raccoglie in un solo posto i bonus, i contributi e le agevolazioni di Stato, Regioni e Comuni, e aiuta ognuno a capire quali potrebbero riguardarlo. È gestito da ${esc(CFG.titolare)}.</p>
<h2>Cosa facciamo</h2>
<ul><li>Seguiamo ${tutteAttive.length} misure aperte e ${misure.length - tutteAttive.length} in arrivo, in ${REG.length} Regioni e ${COMUNI.length} Comuni e aree locali.</li>
<li>Per ogni misura scriviamo in parole semplici importo, requisiti, scadenza e cosa fare, con il link alla pagina ufficiale precisa.</li>
<li>Nell'app, il profilo di ognuno resta sul suo telefono: non chiediamo registrazione.</li></ul>
<h2>Come lavoriamo</h2>
<ul><li><b>Solo fonti ufficiali</b>: INPS, Agenzia delle Entrate, ministeri, Gazzetta Ufficiale, Regioni, Comuni, portali dell'Unione europea. I siti di notizie servono solo come segnale. L'elenco è nella pagina <a href="fonti.html">Fonti</a>.</li>
<li><b>Aggiornamento tre volte a settimana</b>: controlliamo scadenze, nuove misure e bandi chiusi. Il catalogo è aggiornato con l'aiuto di strumenti automatici, anche di intelligenza artificiale; ogni modifica viene registrata con la fonte ufficiale.</li>
<li><b>Controllo dei link ogni notte</b>: un controllo automatico apre tutti i link agli enti e segnala quelli da correggere e le pagine che sono cambiate.</li>
<li><b>Linguaggio prudente</b>: scriviamo "potresti averne diritto", mai "ti spetta". La conferma la danno solo l'ente, un CAF o un patronato.</li>
<li><b>Il metodo per esteso</b>: fonti, controlli, fondi e graduatorie sono spiegati in <a href="come-verifichiamo.html">Come verifichiamo i bandi</a>.</li>
<li><b>Correzioni</b>: se trovi un errore scrivici a ${MAIL}. Lo correggiamo il prima possibile.</li></ul>
<h2>Indipendenza</h2>
<p>${esc(CFG.nome)} non è un sito della Pubblica Amministrazione e non agisce per conto di nessun ente. Stiamo preparando <a href="pro.html">Spicci Pro</a> per professionisti e raccogliamo <a href="pubblicita.html">proposte di sponsorizzazione</a>. Chi finanzia uno spazio non può cambiare requisiti e risultati. I link agli enti ufficiali non sono mai a pagamento e nessun inserzionista decide quali bonus pubblicare.</p>
${cta('./')}`;
  const org = ld({ '@context': 'https://schema.org', '@type': 'Organization', name: CFG.nome, url: BASE, logo: BASE + 'icons/icon-512.png', slogan: CFG.slogan, email: CFG.email, ...(SOCIAL.length ? { sameAs: SOCIAL.map(([, u]) => u) } : {}), founder: { '@type': 'Person', name: CFG.titolare }, ...(CFG.piva ? { vatID: 'IT' + CFG.piva } : {}) });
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
// Statistiche: Google Analytics 4, solo con il consenso (sito.js). Si attivano mettendo l'ID G-… nel campo ga4 di sito.json.
const versioneConsenso = 'ga1';
if (CFG.ga4 && !/^G-[A-Z0-9]{4,15}$/.test(CFG.ga4)) throw new Error('sito.json: ga4 deve essere un ID di misurazione G-…');
const endpoint = CFG.ga4 || '';
const abilita = !!endpoint && BASE === 'https://spiccibonus.it/';
// Conteggio anonimo di chi entra (sito.js, GoatCounter): senza cookie e senza consenso. Vuoto = spento, e le informative non ne parlano.
const conteggio = /^[a-z0-9][a-z0-9-]{1,48}$/.test(CFG.conteggio || '') && BASE === 'https://spiccibonus.it/' ? CFG.conteggio : '';
// AdSense resta spento finché il titolare non lo approva e non è pronta la gestione del consenso pubblicitario.
if (CFG.adsense || CFG.cmp !== 'spicci') throw new Error('Configurazione non compatibile: AdSense non ancora previsto.');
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
  const dopo = conteggio ? 1 : 0; // con il conteggio acceso c'è una sezione in più
  const corpo = `<h1>Informativa privacy</h1>
<p class="muted">Versione del 2 gennaio 2027 · Regolamento UE 2016/679, articoli 13 e 14.</p>
<p>Puoi consultare Spicci senza creare un account. Le risposte per suggerire i bonus restano nel browser. <b>${conteggio ? 'Ingressi contati in modo anonimo, senza cookie. Google Analytics solo col consenso' : 'Statistiche ' + statoStat}. ${statoSponsor}</b></p>
<h2>Titolare del trattamento</h2><p>${esc(CFG.titolare)}${CFG.piva ? ', P. IVA ' + esc(CFG.piva) : ''}. Puoi scriverci a ${MAIL}.</p>
<h2>1. Ricerca e profilo</h2><p>Puoi sfogliare il catalogo senza compilare il profilo. Se chiedi suggerimenti, il browser confronta le misure con età e territorio ed eventualmente con lavoro, famiglia, ISEE e situazioni personali che scegli di indicare. Le risposte, i preferiti e le attività spuntate sono conservati nel browser per ritrovarli quando torni. Fa eccezione la risposta su una situazione di violenza: non viene salvata e sparisce quando chiudi la pagina. Questa funzione serve a fornire il servizio che chiedi. Le indicazioni sono orientative e non decidono l’accesso ad alcuna prestazione.</p>
<p>Per eliminarli apri <a href="./?v=profilo">Profilo</a> e premi “Cancella i dati salvati”. Se il dispositivo è condiviso, elimina il profilo dopo l’uso. Puoi omettere le informazioni sulla salute. Non inviare certificati, documenti o credenziali.</p>
<h2>2. Statistiche web · ${statoStat}</h2>
${abilita ? `<p>Solo col consenso (art. 6.1.a GDPR) usiamo <b>Google Analytics 4</b>, servizio di Google Ireland Limited, per contare visite e pagine viste e per capire quali passi della ricerca funzionano, così da migliorare il servizio. Google agisce come responsabile del trattamento per nostro conto.</p>
<p>Inviamo l’indirizzo della pagina senza parametri, il titolo della pagina e alcuni eventi prestabiliti, senza altri dati: pagina vista, zona scelta, categoria scelta, dettagli di un bonus aperti, clic verso un ente, bonus salvato, promemoria creato, condivisione, contatto Pro. L’evento dice solo che il passo è avvenuto: non quale zona o categoria hai scelto. Non inviamo le risposte del profilo, l’ISEE, il Comune, l’età o le parole cercate. Google Analytics 4 non registra né conserva gli indirizzi IP; Google Signals e la personalizzazione degli annunci sono disattivati.</p>
<p>Nella schermata dell’app dove compili il profilo il programma di Google non viene caricato: i passi fatti lì passano da una pagina vuota e separata, che riceve solo il nome del passo. Nessuna statistica nell’app installata, né nelle pagine sui <a href="momenti-difficili.html">momenti difficili</a> (debiti, avvocato, violenza).</p>
<p>I dati sugli eventi sono conservati da Google fino a 14 mesi. Google può trattare dati negli Stati Uniti; per questi trasferimenti si basa sull’EU-U.S. Data Privacy Framework e sulle clausole contrattuali tipo. Il browser conserva la tua scelta per sei mesi.</p>
<p>Rifiutare non limita il servizio. Puoi revocare il consenso da “Preferenze cookie” in qualsiasi momento: la revoca blocca i nuovi invii e cancella i cookie di Google Analytics da questo browser, senza modificare la liceità dei trattamenti precedenti. Dettagli nella <a href="cookie.html">cookie policy</a> e nelle <a href="https://policies.google.com/technologies/partner-sites?hl=it" rel="noreferrer">informazioni di Google sull’uso dei dati</a>.</p><p><button class="btn" type="button" data-preferenze-cookie>Gestisci le preferenze</button></p>` : '<p>Le statistiche facoltative sono disattivate. Il sito non usa strumenti di statistica né di profilazione pubblicitaria.</p>'}
${conteggio ? `<h2>3. Conteggio anonimo degli ingressi</h2>
<p>Contiamo quante volte si entra nel sito e quali pagine si aprono. Vale per tutti, anche per chi rifiuta le statistiche, perché non usa cookie, non scrive niente nel browser e non riconosce nessuno. Dalla pagina partono solo il suo indirizzo pubblico, il titolo e il dominio del sito da cui arrivi (per esempio google.com). Mai le risposte del profilo, mai dall’app installata.</p>
<p>Il servizio è <b>GoatCounter</b> (Martin Tournoij, Irlanda), con dati in Finlandia e in Germania. Come ogni sito che il browser contatta, riceve il tuo indirizzo IP e il tipo di browser. Li tiene solo in memoria, per circa 8 ore, per non contare due volte la stessa visita. Ne ricava Paese, browser e sistema operativo, e non li salva. Restano solo totali per pagina, per ora e per giorno, che non si possono collegare a una persona (<a href="https://www.goatcounter.com/help/privacy" rel="noreferrer">informativa di GoatCounter</a>, in inglese).</p>
<p>La base giuridica è il nostro legittimo interesse a sapere quante persone usano il servizio (art. 6.1.f GDPR). Puoi opporti quando vuoi, senza spiegazioni: nella <a href="cookie.html#titolo-scelte">pagina sui cookie</a> tocca “Non contare le mie visite”, oppure attiva Global Privacy Control nel browser.</p>
` : ''}<h2>${3 + dopo}. Pubblicità e vendita di dati</h2>${infoSponsor}<p>Non vendiamo profili, risposte, preferiti, identificativi dei visitatori o elenchi di contatti. L’eventuale presentazione dei risultati del progetto a potenziali partner o acquirenti è limitata a riepiloghi anonimi che non consentano di identificare persone.</p>
<h2>${4 + dopo}. Contatti via email</h2><p>Se ci scrivi, usiamo il tuo indirizzo e il contenuto del messaggio solo per risponderti. Per le richieste precontrattuali rispondiamo su tua iniziativa (art. 6.1.b GDPR). Per le altre comunicazioni valutiamo il nostro legittimo interesse a rispondere (art. 6.1.f GDPR). Conserviamo i messaggi per il tempo necessario a gestire la richiesta, e comunque non oltre 24 mesi.</p>
<h2>${5 + dopo}. Dati tecnici dell'hosting</h2><p>GitHub Pages ospita il sito e registra l’indirizzo IP per sicurezza anche se rifiuti le statistiche. Per la sicurezza del servizio la base giuridica è il legittimo interesse (art. 6.1.f GDPR).</p>
<p>Il gestore dell’hosting riceve la richiesta della pagina che apri. I siti degli enti che visiti tramite i link di Spicci trattano i dati in base alle loro informative.</p>
<h2>Destinatari e trasferimenti</h2><p>Per le rispettive attività possono intervenire il fornitore di hosting, il gestore della posta in caso di contatto${abilita ? ' e Google Ireland Limited per le statistiche, solo con il consenso' : ''}${conteggio ? ', oltre a GoatCounter per il conteggio anonimo degli ingressi' : ''}. Alcuni servizi possono comportare trattamenti fuori dallo Spazio economico europeo. Consulta le <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" rel="noreferrer">informazioni sui trasferimenti di GitHub</a>. Puoi chiedere al titolare dettagli sulle garanzie applicabili e una copia delle misure pertinenti.</p>
<h2>I tuoi diritti</h2><p>Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilità e opposizione, e revocare il consenso in ogni momento da "Preferenze cookie", senza conseguenze sull'uso del sito. Scrivi a ${MAIL}. Puoi anche presentare reclamo al Garante per la protezione dei dati personali (<a href="https://www.garanteprivacy.it" rel="noopener">garanteprivacy.it</a>).</p>
<h2>Minori</h2><p>Il servizio è pensato per persone maggiorenni.</p>
<h2>Modifiche</h2><p>Le nuove versioni di questa informativa sono pubblicate in questa pagina con la data di aggiornamento. Dettagli sui cookie nella <a href="cookie.html">cookie policy</a>.</p>`;
  return pagina({ titolo: `Informativa privacy | ${CFG.nome}`, descr: 'Come funziona il profilo locale, le preferenze, i servizi tecnici e i diritti di chi visita Spicci.', canon: `${BASE}privacy.html`, corpo, briciole: [[CFG.nome, ''], ['Privacy', null]] });
}
function paginaCookie() {
  const corpo = `<article class="sp-policy-page">
<style>
.sp-policy-page{overflow-wrap:anywhere;line-height:1.55}.sp-policy-page .sp-kicker{display:flex;align-items:center;gap:8px;font-size:.79rem;letter-spacing:.055em;font-weight:720;color:#11624f;text-transform:uppercase;margin:0 0 10px}
.sp-policy-page h1{margin-top:0;letter-spacing:-.04em}.sp-policy-page h2{margin-top:30px;font-size:1.38rem;line-height:1.18}
.sp-policy-page .sp-panel{margin:23px 0 28px;background:#ecf7f1;border-radius:20px;border:1px solid #c6e4d7;padding:clamp(16px,4vw,25px);color:#163d34}
.sp-policy-page .sp-panel h2{margin:0 0 8px}.sp-policy-page .sp-panel p{margin:7px 0 14px}.sp-policy-page .sp-panel button{cursor:pointer;min-height:44px;border:1px solid #006858;border-radius:11px;padding:10px 16px;font:inherit;font-weight:700;color:white;background:#006858}
.sp-policy-page .sp-panel button+button{background:white;color:#006858}.sp-policy-page .sp-panel button:focus-visible{outline:3px solid #ce8b20;outline-offset:3px}
.sp-policy-page .sp-panel [hidden]{display:none!important}.sp-policy-page .sp-controls{display:flex;gap:10px;flex-wrap:wrap}
.sp-policy-page dl{margin:16px 0 22px}.sp-policy-page dl>div{border-top:1px solid #d5e4de;padding:13px 0;display:grid;grid-template-columns: minmax(0,32%) 1fr;gap:16px}
.sp-policy-page dt{font-weight:690;color:#11463e}.sp-policy-page dd{margin:0}.sp-policy-page code{font-size:.92em;overflow-wrap:anywhere}.sp-policy-page .sp-note{font-size:.93rem;color:#476464}
@media(max-width:570px){.sp-policy-page dl>div{grid-template-columns:1fr;gap:4px}.sp-policy-page .sp-controls button{width:100%}}
</style>
<p class="sp-kicker">Spicci · 2 gennaio 2027</p>
<h1>Cookie e preferenze</h1>
<p>Puoi cercare i bonus, salvarli e aprire i bandi anche se rifiuti le statistiche. Le risposte al questionario, compresi l’ISEE e il Comune, restano nel browser. ${statoSponsor}</p>
<section class="sp-panel" aria-labelledby="titolo-scelte">
<h2 id="titolo-scelte">La tua scelta su questo dispositivo</h2>
<p id="sp-stato-locale" role="status">${conteggio?(abilita?'Google Analytics richiede la tua autorizzazione.':'Google Analytics è disattivato.'):abilita?'Le statistiche richiedono la tua autorizzazione.':'Le statistiche sono disattivate.'}</p>
<div class="sp-controls"><button type="button" data-preferenze-cookie>Gestisci le preferenze</button><button type="button" id="sp-revoca" hidden>Revoca le statistiche</button>${conteggio ? '<button type="button" id="sp-nonconta" hidden>Non contare le mie visite</button>' : ''}</div>
<noscript><p>JavaScript è disattivato. In questa pagina non vengono inviati eventi statistici. Puoi eliminare i dati del sito dal browser.</p></noscript>
</section>
<h2>Che cosa misuriamo</h2>
${conteggio ? `<p><b>Gli ingressi, per tutti e senza cookie.</b> Contiamo quante volte si entra nel sito e quali pagine si aprono, con il servizio GoatCounter (dati in Finlandia e in Germania). Non scriviamo niente nel browser e non riconosciamo chi torna. Se non vuoi essere contato, usa il pulsante qui sopra. Tutti i dettagli sono nell’<a href="privacy.html">informativa privacy</a>.</p>
` : ''}${abilita?`<p>Se accetti, usiamo <b>Google Analytics 4</b> (Google Ireland Limited) per sapere quante persone usano il sito, quali pagine aprono e fin dove arrivano nella ricerca. Ci serve per migliorare Spicci.</p>
<dl><div><dt>Pagine viste</dt><dd>L’indirizzo e il titolo della pagina pubblica che apri, senza parametri. Della schermata dell’app parte solo il fatto che è stata aperta.</dd></div>
<div><dt>Passi fatti</dt><dd>Un evento senza altri dati quando scegli una zona o una categoria, apri i dettagli di un bonus, vai al sito ufficiale, salvi un bonus, crei un promemoria o condividi, e “contatto Pro” quando apri l’email di Spicci Pro. Dice solo che il passo è avvenuto: mai quale zona o categoria, mai le tue risposte.</dd></div>
<div><dt>Misurazione automatica di Google</dt><dd>Google Analytics può registrare anche scorrimento della pagina e clic verso altri siti. Provenienza della visita (per esempio un motore di ricerca), tipo di dispositivo e browser, Paese e città approssimativi.</dd></div></dl>
<p>Google Signals e la personalizzazione degli annunci sono disattivati, e Google Analytics 4 non conserva gli indirizzi IP. ${conteggio ? 'Google Analytics non si attiva mai' : 'Nessuna statistica'} nell’app installata, nelle pagine su cookie, privacy e termini, nelle pagine sui momenti difficili (debiti, avvocato, violenza) o nella pagina di errore. Nella schermata del profilo il programma di Google non viene caricato: i passi fatti lì passano da una pagina vuota e separata.</p>`:conteggio?'':'<p>Il sito non usa strumenti di statistica. Le statistiche sono disattivate.</p>'}
<h2>Che cosa rimane nel browser</h2>
<p>Spicci usa soprattutto la memoria locale del dispositivo e la cache. Questi strumenti, come i cookie, possono conservare informazioni tra una visita e l’altra. Puoi rimuoverle dalle impostazioni del browser.</p>
<dl>
<div><dt>Profilo e preferiti</dt><dd>Se li usi, <code>contochiaro-profilo-v3</code> e <code>spicci-miei-v1</code> conservano risposte, preferiti e passaggi spuntati fino alla cancellazione. La risposta su una situazione di violenza non viene salvata. Da <a href="./?v=profilo">Profilo</a> scegli “Cancella i dati salvati”.</dd></div>
<div><dt>Ricerca iniziata da una pagina</dt><dd>Se scrivi il tuo Comune in una pagina del sito, <code>spicci-inizio</code> lo passa all’app nella stessa scheda del browser. Si cancella appena l’app lo legge, e comunque quando chiudi la scheda. Non passa mai dall’indirizzo.</dd></div>
<div><dt>Controllo lampo</dt><dd><code>spicci-lampo</code> ricorda le voci che hai spuntato, fino al trimestre successivo.</dd></div>
<div><dt>Avvio e uso offline</dt><dd><code>spicci-app</code> riconosce l’app per la sessione della scheda. <code>spicci-ultima</code> ricorda il giorno dell’ultima visita, per mostrarti le novità arrivate nel frattempo. Se cerchi per un’altra persona, <code>contochiaro-profilo-v3-mio</code> tiene da parte il tuo profilo finché non torni al tuo. <code>cc_ioshint</code> ricorda che hai detto no all’invito a installare l’app, fino alla cancellazione. La cache <code>spicci-*</code> conserva le risorse del sito fino all’aggiornamento o alla rimozione.</dd></div>
${abilita?`<div><dt>Scelta tecnica</dt><dd><code>spicci-consenso</code> ricorda accettazione o rifiuto, data, versione dell’informativa e servizio per sei mesi su questo browser. Alla prima richiesta, chiudere con la X o con Esc lascia disattivate le opzioni ancora da scegliere.</dd></div>
<div><dt>Google Analytics (statistiche facoltative)</dt><dd>Solo dopo il consenso, i cookie <code>_ga</code> e <code>_ga_*</code> di Google distinguono un browser dall’altro per contare le visite. Durano fino a 2 anni, ma li cancelliamo alla revoca o alla scadenza della tua scelta.</dd></div>`:''}
${conteggio?'<div><dt>Esclusione dal conteggio</dt><dd>Solo se tocchi “Non contare le mie visite”, <code>spicci-nonconta</code> lo ricorda su questo browser fino alla cancellazione.</dd></div>\n':''}${sponsor?'<div><dt>Sponsor facoltativi</dt><dd><code>spicci-sponsor</code> ricorda per sei mesi la scelta separata, la data e la versione della campagna. Puoi modificarla dalle preferenze.</dd></div>':''}
</dl>
<h2>Come cambiare idea</h2>
<p>Apri “Preferenze cookie” in fondo a qualsiasi pagina. Se revochi il consenso, interrompi i nuovi invii${conteggio ? ' a Google Analytics' : ''} da quel browser e cancelliamo i cookie di Google Analytics. Rimane il rifiuto per ricordare la scelta. La revoca non modifica i totali già elaborati e non incide sulla liceità dei trattamenti precedenti.</p>
<p>Se cancelli tutti i dati del sito, perdi anche il profilo e le preferenze. ${conteggio ? 'Se il browser segnala Global Privacy Control non contiamo e non misuriamo niente. Se impedisce di salvare la scelta, Google Analytics resta sospeso.' : 'Se il browser segnala Global Privacy Control o impedisce di salvare la scelta, la misurazione resta sospesa.'}</p>
<h2>Sponsor e siti esterni</h2>${infoSponsor}
<p>Non vendiamo profili, recapiti o ricerche individuali. Il consenso alle statistiche non autorizza pubblicità personalizzata. Quando segui un link si applica l’informativa del sito di destinazione.</p>
<p>Il sito è ospitato su GitHub Pages. GitHub registra l’indirizzo IP per la sicurezza del servizio anche quando rifiuti le statistiche di Spicci. <a href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection" rel="noreferrer">Informazioni sull’hosting</a>.</p>
<h2>Contatti e diritti</h2>
<p>Il titolare del trattamento è ${esc(CFG.titolare)}. Per domande o per esercitare i tuoi diritti scrivi a ${MAIL}. Per basi giuridiche, fornitori, trasferimenti e reclami consulta l’<a href="privacy.html">informativa privacy</a>.</p>
<p class="sp-note"><a href="https://www.garanteprivacy.it/faq/cookie" rel="noreferrer">Guida del Garante sui cookie</a> · <a href="pubblicita.html">Come funzionano gli sponsor</a></p>
</article>`;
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
// ---------- aiuto, fonti e Spicci Pro ----------
// Hanno l'intestazione breve: il logo e un solo link. L'elenco delle fonti viene da SITI (index.html) e resta allineato al catalogo.
const CSS_BREVE = `:root{--bg:#fff8ec;--card:#ffffff;--ink:#22252b;--muted:#666b73;--line:#f1e2c6;--a1:#f4511e;--a2:#c2410c}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:760px;margin:0 auto;padding:20px 18px 60px}a{color:var(--a2)}h1{font-size:28px;line-height:1.2;margin:10px 0 6px}
h2{font-size:19px;margin:26px 0 8px}.muted{color:var(--muted);font-size:14px}.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin:12px 0}
.top{display:flex;justify-content:space-between;align-items:center;font-weight:800}.top a{text-decoration:none}ul{padding-left:20px}li{margin:4px 0}
.cols{columns:2 280px;column-gap:24px}.cols li{break-inside:avoid}`;
const CSS_PRO = `.cta{display:inline-block;margin:10px 0;padding:13px 18px;border-radius:14px;font-weight:800;color:#fff;text-decoration:none;background:linear-gradient(90deg,#f4511e,#e91e63)}.tag{display:inline-block;font-size:12px;font-weight:800;border-radius:999px;padding:4px 10px;background:#fff0c2;color:#8a5a00}`;
function paginaBreve({ file, titolo, descr, corpo, css = CSS_BREVE, destra = '<a href="scadenze.html">Scadenze →</a>', avviso = 'Spicci non è un sito della Pubblica Amministrazione e non rappresenta enti pubblici. ·', stacco = ' style="margin-top:40px"' }) {
  return `${testa({ titolo, descr, canon: BASE + file, su: './', css })}<body><div class="wrap"><div class="top"><a class="logo" href="./" aria-label="Spicci, pagina iniziale">Spicci</a>${destra}</div>
<main>
${corpo}
</main>
<p class="muted"${stacco}>${avviso} <a href="come-verifichiamo.html">Come verifichiamo</a> · <a href="fonti.html">Fonti</a> · <a href="aiuto.html">Aiuto</a> · <a href="chi-siamo.html">Chi siamo</a> · <a href="contatti.html">Contatti</a> · <a href="privacy.html">Privacy</a> · <a href="cookie.html">Cookie</a> · <a href="termini.html">Termini</a> · <a href="#" data-preferenze-cookie>Preferenze cookie</a></p>
</div>${script('')}</body></html>
`;
}
function paginaAiuto() {
  const corpo = `<h1>Aiuto e contatti</h1>
<div class="card"><h2 style="margin-top:0">Da dove comincio?</h2>
<p>La <a href="./?v=profilo">ricerca</a> ha due passi. Nel primo scrivi il Comune (o solo la Regione) e scegli cosa ti serve di più, poi premi “Vedi i miei aiuti”: i risultati arrivano subito.</p>
<p>Il secondo, “Affina, se vuoi”, è facoltativo: età, situazioni, famiglia, ISEE e lavoro. Più rispondi, più l’elenco è preciso. Debiti, avvocato e violenza hanno una sezione a parte, <a href="momenti-difficili.html">Momenti difficili</a>: la apri solo se vuoi.</p>
<p>Per guardare senza rispondere apri <a href="./?v=tutti">Tutti gli aiuti aperti</a>: sono divisi in bonus e contributi, aiuti di Regioni e Comuni e tutele di base.</p></div>
<h2>Domande frequenti</h2>
<p><b>Serve un account?</b> No. Le risposte al profilo restano nel browser sul dispositivo. Consulta la <a href="privacy.html">pagina sulla privacy</a> per i dati tecnici e gli altri trattamenti.</p>
<p><b>Come salvo un bonus?</b> Tocca la stella sulla scheda: lo ritrovi in “Sezioni”, “I miei bonus”, con i passi già fatti.</p>
<p><b>Come trovo gli aiuti per la mia zona?</b> Seleziona una <a href="regioni/">Regione</a> e filtra per categoria. Puoi anche partire dalla <a href="temi/">categoria</a> e scegliere la Regione. Le misure nazionali restano visibili.</p>
<p><b>Come ricevo un promemoria?</b> Da <a href="scadenze.html">Scadenze</a> o dalla scheda tocca “Ricordamelo”, se c’è. Puoi tenere tutti gli avvisi (30, 15, 7 e 1 giorno prima) o sceglierne uno. Conferma nell’app Calendario e verifica che gli avvisi siano attivi. L’evento non si aggiorna se cambia il bando. Spicci non invia email o notifiche.</p>
<p><b>Cos’è il controllo lampo?</b> Una lista breve che cambia ogni tre mesi: ISEE, novità, scadenze. La trovi in <a href="./?v=lampo">Sezioni</a>.</p>
<p><b>Come elimino le risposte?</b> In fondo a “Profilo”, “Cancella i dati salvati” elimina il profilo e i preferiti da questo browser. La risposta sulla violenza non viene mai salvata. Le preferenze sui cookie si gestiscono separatamente.</p>
<p><b>Non trovo il mio Comune.</b> Scegli la tua Regione per vedere gli aiuti nazionali e regionali. Il catalogo copre solo una parte dei bandi comunali. Controlla anche il sito del tuo Comune.</p>
<p><b>Riceverò l’importo indicato?</b> Spicci suggerisce misure possibili. Controlla requisiti, scadenze ed eventuali limiti di fondi sul sito dell’ente, che valuta la domanda.</p>
<h2>Installare Spicci</h2>
<div class="card"><b>Android e computer</b><p>Apri Spicci in Chrome o Edge. Se è disponibile, premi “Installa” o usa l’opzione di installazione nel menu del browser.</p><b>iPhone e iPad</b><p>Apri Spicci in Safari. Tocca “Condividi”, poi “Aggiungi alla schermata Home”.</p></div>
<h2>Contatti</h2><p>Per segnalare un errore, suggerire un bonus o qualsiasi domanda scrivi a ${MAIL}. Rispondiamo entro pochi giorni.</p>`;
  return paginaBreve({ file: 'aiuto.html', titolo: `Aiuto e contatti | ${CFG.nome}`, descr: 'Come trovare e salvare un bonus, aggiornare il profilo, installare Spicci sul telefono e segnalare dati da correggere.', corpo });
}
function paginaFonti() {
  const RINOMINA = { 'Regioni e ACI': 'ACI' }, visti = new Set();
  const siti = S.SITI.map(([n, u]) => [RINOMINA[n] || n, u]).filter(([n]) => !/^Region[ei] .* e |^Regioni e /.test(n) && !visti.has(n) && visti.add(n)).sort((a, b) => a[0].localeCompare(b[0], 'it'));
  const reg = siti.filter(([n]) => /^(Regione|Provincia autonoma) /.test(n));
  const loc = siti.filter(([n]) => /^(Comune di|Roma Capitale|Milano Abitare|Trieste Educazione|Città metropolitana|Unione Rubicone)/.test(n));
  const altri = siti.filter((x) => !reg.includes(x) && !loc.includes(x));
  const lista = (L) => `<ul class="cols">${L.map(([n, u]) => `<li><a href="${esc(u)}" rel="noopener" target="_blank">${esc(n)}</a></li>`).join('')}</ul>`;
  const corpo = `<h1>Fonti ufficiali</h1>
<p>Le informazioni di Spicci vengono dai siti degli enti che gestiscono ogni misura: Unione europea, ministeri, INPS, Agenzia delle Entrate, Regioni, Province autonome e Comuni. Ogni scheda dell'app indica l'ente responsabile e, quando disponibile, il link alla sua pagina ufficiale. Fa sempre fede il bando pubblicato dall'ente.</p>
<div class="card"><b>Spicci non è un sito della Pubblica Amministrazione</b> e non rappresenta nessun ente pubblico.</div>
<h2>Enti, agenzie e portali di settore</h2>${lista(altri)}
<h2>Regioni e Province autonome</h2>${lista(reg)}
<h2>Comuni e agenzie locali</h2>${lista(loc)}
<p class="muted">Il link alla pagina precisa di ogni bonus si trova nella sua scheda. Per segnalare una fonte errata scrivi a ${MAIL}.</p>`;
  return paginaBreve({ file: 'fonti.html', titolo: `Fonti ufficiali | ${CFG.nome}`, descr: 'Consulta le fonti pubbliche delle schede Spicci, dagli enti nazionali ai bandi delle Regioni e dei Comuni.', corpo });
}
function paginaPro() {
  const corpo = `<h1>Spicci Pro</h1>
<p class="muted">Spicci è gratuita per i cittadini e si usa senza registrazione. Stiamo preparando Spicci Pro per chi consulta il catalogo per lavoro.</p>
<div class="card"><h2 style="margin-top:0">Funzioni previste per CAF, patronati e consulenti</h2><ul><li>Ricerca dei bonus per ogni cliente: inserisci il profilo e vedi cosa può chiedere, tra misure di Stato, Regioni e Comuni.</li><li>Avvisi quando apre o sta per chiudere un bando che riguarda i tuoi clienti.</li><li>Scheda da stampare o inviare al cliente, con il link alla pagina ufficiale e i documenti da preparare.</li><li>Sezione imprese e partite IVA: incentivi, bandi regionali e delle Camere di commercio.</li></ul></div>
<div class="card"><h2 style="margin-top:0">Funzioni previste per enti e aziende</h2><ul><li>Spicci con il vostro nome e i vostri colori, da offrire a cittadini, iscritti o dipendenti (welfare aziendale).</li><li>I bandi del vostro ente sempre in evidenza e aggiornati.</li><li>Nessun dato personale degli utenti raccolto o ceduto.</li></ul></div>
<div class="card"><h2 style="margin-top:0">Vuoi provarlo per primo?</h2><p>Il servizio è in preparazione: prezzi e data di partenza non sono ancora definiti. Scrivici chi sei e cosa ti servirebbe: ti contattiamo quando apre la prova.</p><a class="cta" href="mailto:${esc(CFG.email)}?subject=${encodeURIComponent('Spicci Pro - vorrei saperne di più')}">Scrivici per l'accesso anticipato</a><p class="muted">Usiamo la tua email solo per risponderti. Vedi l'<a href="privacy.html">informativa privacy</a>.</p></div>
<div class="card"><h2>Vuoi sostenere Spicci?</h2><p>Puoi <a href="pubblicita.html">proporre una sponsorizzazione</a> sulle pagine pubbliche del sito. Il catalogo resta indipendente.</p></div>`;
  return paginaBreve({ file: 'pro.html', titolo: `Spicci Pro per professionisti, enti e aziende | ${CFG.nome}`, descr: 'Spicci resta gratis per i cittadini. Spicci Pro è la versione per CAF, patronati, commercialisti, consulenti, Comuni e aziende.', corpo, css: CSS_BREVE + CSS_PRO, destra: '<span class="tag">In preparazione</span>', avviso: 'Spicci è un servizio indipendente: non è un sito della Pubblica Amministrazione e non rappresenta nessun ente pubblico.', stacco: '' });
}
function pagina404() {
  const corpo = `<h1>Pagina non trovata</h1><p>La pagina che cerchi non esiste più o è stata spostata. Il bando potrebbe essere stato chiuso o aver cambiato nome.</p>
<ul><li><a href="${BASE}bonus/">Tutti i bonus aperti e in arrivo</a></li><li><a href="${BASE}temi/">Bonus per tema</a></li><li><a href="${BASE}regioni/">Bonus per Regione e Comune</a></li><li><a href="${BASE}scadenze.html">Bonus in scadenza</a></li><li><a href="${BASE}">Apri l'app Spicci</a></li></ul>`;
  return pagina({ titolo: `Pagina non trovata | ${CFG.nome}`, descr: 'Pagina non trovata.', canon: null, corpo, assoluto: true, noindex: true });
}

// ---------- file tecnici ----------
const sitoConfig = () => `/* Generato da strumenti/genera-pagine.mjs a partire da strumenti/sito.json: non modificare a mano. */\nwindow.SPICCI_CONFIG=${JSON.stringify({ aggiornato: DATA_IT, base: BASE, statistiche: abilita ? endpoint : '', criterio: versioneConsenso, conteggio, sponsor })};\n`;
const robots = () => `User-agent: *\nAllow: /\n\nSitemap: ${BASE}sitemap.xml\n`;
const adsTxt = () => `google.com, ${CFG.adsense.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`;

function sitemap() {
  const u = (p, f, pr) => { if (!IMPRONTE[p]) throw new Error('Pagina della sitemap senza impronta: ' + p); return `  <url><loc>${BASE}${p}</loc><lastmod>${IMPRONTE[p][1]}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority></url>`; };
  const righe = [u('', 'daily', '1.0'), u('bonus/', 'daily', '0.9'), u(PAG_ANNO, 'daily', '1.0'), u(PAG_MANOVRA, 'weekly', '0.9'), u('regioni/', 'daily', '0.9'), u('scadenze.html', 'daily', '0.8'), u('temi/', 'daily', '0.9'), u('temi/nuovi-bonus.html', 'daily', '0.8'), u('guide/', 'weekly', '0.9'), u('strumenti-utili.html', 'monthly', '0.7'),
    u('aiuti/', 'weekly', '0.8'), u('momenti-difficili.html', 'weekly', '0.6'), u('come-verifichiamo.html', 'weekly', '0.6'), u('fonti.html', 'weekly', '0.5'), u('chi-siamo.html', 'monthly', '0.5'), u('contatti.html', 'yearly', '0.4'), u('aiuto.html', 'monthly', '0.4'), u('pro.html', 'monthly', '0.5'),
    u('pubblicita.html', 'monthly', '0.4'), u('privacy.html', 'yearly', '0.2'), u('cookie.html', 'yearly', '0.2'), u('termini.html', 'yearly', '0.2')];
  for (const G of GUIDE) righe.push(u(`guide/${G.slug}.html`, 'weekly', '0.9'));
  for (const T of TEMI) righe.push(u(`temi/${T.slug}.html`, 'daily', '0.9'));
  for (const C of CAMPAGNE) for (const r of REG) if (C.reg[r]) righe.push(u(`aiuti/${C.slug}-${slugReg(r)}.html`, 'weekly', '0.9'));
  for (const r of REG) righe.push(u(`regioni/${slugReg(r)}.html`, 'weekly', '0.8'));
  for (const z of COMUNI) righe.push(u(`comuni/${slugCom(z)}.html`, 'weekly', '0.8'));
  for (const m of misure) righe.push(u(`bonus/${m.slug}.html`, 'weekly', m.stato === 'attivo' ? '0.7' : '0.5'));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${righe.join('\n')}\n</urlset>\n`;
}

// ---------- scrittura o controllo ----------
VER_CONFIG = impronta(sitoConfig());
const atteso = new Map();
const P = (...a) => path.join(ROOT, ...a);
for (const m of misure) atteso.set(P('bonus', m.slug + '.html'), paginaBonus(m));
atteso.set(P('bonus', 'index.html'), paginaIndice());
atteso.set(P('regioni', 'index.html'), paginaRegioni());
for (const r of REG) atteso.set(P('regioni', slugReg(r) + '.html'), paginaRegione(r));
const visti = new Set();
for (const z of COMUNI) { const f = P('comuni', slugCom(z) + '.html'); if (visti.has(f)) throw new Error('Due Comuni con lo stesso nome di pagina: ' + z); visti.add(f); atteso.set(f, paginaComune(z)); }
atteso.set(P(PAG_ANNO), paginaAnno());
atteso.set(P(PAG_MANOVRA), paginaManovra());
for (let y = 2027; y < AP; y++) atteso.set(P(`bonus-${y}.html`), rimandoAnno(y));
atteso.set(P('scadenze.html'), paginaScadenze());
atteso.set(P('strumenti-utili.html'), paginaStrumenti());
atteso.set(P('temi', 'index.html'), paginaTemi());
atteso.set(P('guide', 'index.html'), paginaGuide());
for (const G of GUIDE) atteso.set(P('guide', G.slug + '.html'), paginaGuida(G));
atteso.set(P('temi', 'nuovi-bonus.html'), paginaNuovi());
for (const T of TEMI) atteso.set(P('temi', T.slug + '.html'), paginaTema(T));
for (const C of CAMPAGNE) { atteso.set(P('aiuti', C.slug + '.html'), paginaCampagna(C, null)); for (const r of REG) if (C.reg[r]) atteso.set(P('aiuti', `${C.slug}-${slugReg(r)}.html`), paginaCampagna(C, r)); }
atteso.set(P('aiuti', 'index.html'), paginaCampagne());
atteso.set(P('come-verifichiamo.html'), paginaVerifica());
atteso.set(P('momenti-difficili.html'), paginaDifficili());
// Il ponte: la pagina vuota che la schermata dell'app apre in un riquadro nascosto per contare i passi fatti, solo con il consenso (sito.js).
atteso.set(P('misura.html'), `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>${esc((html.match(/<title>([^<]*)<\/title>/) || [])[1] || CFG.nome)}</title></head><body><script src="sito-config.js?v=${VER_CONFIG}"></script><script src="sito.js?v=${VER_SITO}" data-pagina="ponte"></script></body></html>\n`);
for (const m of tutteAttive) if (m.ics) atteso.set(P('promemoria', m.slug + '.ics'), fileIcs(m));
atteso.set(P('promemoria', 'controllo-lampo.ics'), icsLampo());
// Gli identificativi dei disegni nell'app contano quante volte sono stati usati: qui si fissano, così il file non cambia da solo.
for (const r of REG) atteso.set(P('immagini', 'regioni', slugReg(r) + '.svg'), S.SC.svg(r).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" ').replace(/sc\d+/g, 'cielo').replace(' preserveAspectRatio="xMidYMid slice"', '').replace(' aria-hidden="true" focusable="false"', '') + '\n');
atteso.set(P('chi-siamo.html'), paginaChiSiamo());
atteso.set(P('contatti.html'), paginaContatti());
atteso.set(P('pubblicita.html'), paginaPubblicita());
atteso.set(P('privacy.html'), paginaPrivacy());
atteso.set(P('cookie.html'), paginaCookie());
atteso.set(P('termini.html'), paginaTermini());
atteso.set(P('404.html'), pagina404());
atteso.set(P('aiuto.html'), paginaAiuto());
atteso.set(P('fonti.html'), paginaFonti());
atteso.set(P('pro.html'), paginaPro());
atteso.set(P('sito-config.js'), sitoConfig());
atteso.set(P('robots.txt'), robots());
if (CFG.indexnow) atteso.set(P(CFG.indexnow + '.txt'), CFG.indexnow);
if (CFG.adsense) atteso.set(P('ads.txt'), adsTxt());
// L'impronta di spicci.css sta anche in index.html e in sw.js: se il foglio di stile cambia, si aggiorna qui da sola.
// Lo stesso per l'anno nei link "Bonus 2027" e "Manovra 2027" dell'app (piè di pagina e riquadro in "Sezioni").
for (const f of ['index.html', 'sw.js']) atteso.set(P(f), fs.readFileSync(P(f), 'utf8')
  .replace(/(<time[^>]* data-catalogo>)[^<]*/g, `$1${DATA_IT}`)
  .replace(/promemoria\.js(?:\?v=[a-f0-9]+)?"/g, `promemoria.js?v=${VER_PROM}"`).replace(/azioni\.js(?:\?v=[a-f0-9]+)?"/g, `azioni.js?v=${VER_AZIONI}"`)
  .replace(/spicci\.css\?v=[a-f0-9]+/g, `spicci.css?v=${VER_CSS}`).replace(/(href="bonus-)20\d\d(\.html"[^>]*>(?:<b>)?Bonus )20\d\d/g, `$1${AP}$2${AP}`).replace(/(href="manovra-governo-)20\d\d(\.html"[^>]*>(?:<i>[^<]*<\/i>)?Manovra (?:governo )?)20\d\d/g, `$1${AP}$2${AP}`));

// Giorno in cui ogni pagina è cambiata davvero: conta il contenuto (titolo, descrizione, testi e link di <main>), non il piè di pagina, le versioni dei file
// o la grafica (classi, stili, disegni): cambiare un carattere o un colore non è un aggiornamento.
// Google si fida di lastmod solo se è vero, e l'avviso ai motori (strumenti/avvisa-motori.mjs) manda solo gli indirizzi con l'impronta cambiata.
const F_IMPRONTE = P('strumenti', 'impronte.json');
const VECCHIE = fs.existsSync(F_IMPRONTE) ? JSON.parse(fs.readFileSync(F_IMPRONTE, 'utf8')) : {};
const senzaNotte = (t) => t.replace(/<!--notte-->[\s\S]*?<!--\/notte-->/g, '');
const sostanza = (f, h) => { const c = /<main>([\s\S]*?)<\/main>/.exec(h); return (c && f !== P('index.html') ? [/<title>([\s\S]*?)<\/title>/.exec(h)[1], (/<meta name="description" content="([^"]*)"/.exec(h) || [])[1], senzaNotte(c[1]).replace(/<p class="verifica">Catalogo aggiornato al <time[^>]*>[^<]*<\/time><\/p>/g, '').replace(/<div class="aggiornata">[\s\S]*?<\/div>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/ (?:class|style|aria-hidden)="[^"]*"/g, '').replace(/<\/?span>/g, '')].join('\n') : h).replace(/\?v=[a-f0-9]+/g, ''); };
const IMPRONTE = {};
for (const [f, h] of [...atteso].sort(([a], [b]) => (a < b ? -1 : 1))) {
  if (!f.endsWith('.html') || f === P('404.html') || /http-equiv="refresh"/.test(h)) continue;
  if (/<meta name="robots" content="noindex/.test(h)) { atteso.set(f, h.replace('@@MODIFICATA@@', DATA_ISO)); continue; }
  const p = path.relative(ROOT, f).split(path.sep).join('/').replace(/(^|\/)index\.html$/, '$1'), i = impronta(sostanza(f, h).replace(/(<time[^>]* data-catalogo>)[^<]*/g, '$1')), v = VECCHIE[p];
  IMPRONTE[p] = v && v[0] === i ? v : [i, DATA_ISO];
  atteso.set(f, h.replace('@@MODIFICATA@@', IMPRONTE[p][1]));
}
atteso.set(F_IMPRONTE, '{\n' + Object.entries(IMPRONTE).map(([p, v]) => `${JSON.stringify(p)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
atteso.set(P('sitemap.xml'), sitemap());

const cartelle = ['bonus', 'regioni', 'comuni', 'temi', 'guide', 'aiuti', 'promemoria', 'immagini/regioni'];
const presenti = cartelle.flatMap((d) => (fs.existsSync(P(d)) ? fs.readdirSync(P(d)).filter((f) => /\.(html|ics|svg)$/.test(f)).map((f) => P(d, f)) : []));
if (!CFG.adsense && fs.existsSync(P('ads.txt'))) presenti.push(P('ads.txt'));
presenti.push(...fs.readdirSync(ROOT).filter((f) => /^[a-f0-9]{32}\.txt$/.test(f)).map((f) => P(f)));
const daTogliere = presenti.filter((f) => !atteso.has(f));
const confronta = CONTROLLA ? senzaNotte : (t) => t;
const diversi = [...atteso].filter(([f, c]) => !fs.existsSync(f) || confronta(fs.readFileSync(f, 'utf8')) !== confronta(c)).map(([f]) => f);

if (CONTROLLA) {
  if (diversi.length || daTogliere.length) {
    console.log(`Pagine del sito non aggiornate: ${diversi.length} da riscrivere, ${daTogliere.length} da togliere (es. ${path.relative(ROOT, diversi[0] || daTogliere[0])}). Esegui: node strumenti/genera-pagine.mjs`);
    process.exit(1);
  }
  if (process.argv.includes('--edizioni')) for (const m of misure) for (const o of altreEdizioni(m)) console.log(`${m.nome} [${m.stato}] -> ${o.nome} [${o.stato}]`);
  console.log(`Pagine del sito aggiornate (${misure.length} bonus, ${REG.length} Regioni, ${COMUNI.length} Comuni).`);
} else {
  for (const d of cartelle) fs.mkdirSync(P(d), { recursive: true });
  for (const f of diversi) fs.writeFileSync(f, atteso.get(f));
  for (const f of daTogliere) fs.unlinkSync(f);
  console.log(`Pagine del sito: ${misure.length} bonus, ${REG.length} Regioni, ${COMUNI.length} Comuni, scadenze e pagine istituzionali (${diversi.length} scritte, ${daTogliere.length} tolte); sitemap e configurazione aggiornate.`);
}

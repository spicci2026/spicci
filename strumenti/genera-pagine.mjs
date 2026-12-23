// Genera le pagine pubbliche del sito Spicci a partire dal catalogo (index.html) e dalla configurazione (strumenti/sito.json):
//   bonus/…            una pagina per ogni bonus + bonus/index.html
//   regioni/…          una pagina per Regione + regioni/index.html
//   comuni/…           una pagina per ogni Comune o area locale coperta
//   temi/…             una pagina per tema (famiglia, casa, affitto, giovani…) + nuovi bonus + temi/index.html
//   guide/…            una guida per ogni momento della vita ("Cosa fare quando…") + guide/index.html
//   bonus-<anno>.html  cosa vale, cosa arriva e cosa scade con il nuovo anno (campo an:<anno> nel catalogo, strumenti/manovra.json)
//   scadenze.html      bonus che chiudono nei prossimi 60 giorni
//   chi-siamo.html, contatti.html, aiuto.html, fonti.html, pro.html, pubblicita.html, privacy.html, cookie.html, termini.html, 404.html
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
js = js.slice(0, fine) + "\n;globalThis.__S={ATTIVI,ARRIVO,LOC,REGIONI,serve,cifra,largo,classeC,SC,passi,SITI,requisiti,tipoDi,situazione,SIT,livello,verificata,dataIt,tipoScad};\n" + js.slice(fine);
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
// Impronta dei file nei link agli script: dopo ogni pubblicazione il browser e la cache offline prendono subito la versione nuova.
const impronta = (t) => createHash('sha256').update(t).digest('hex').slice(0, 10);
const VER_SITO = impronta(fs.readFileSync(path.join(ROOT, 'sito.js'), 'utf8'));
let VER_CONFIG = '';
const VER_CSS = impronta(fs.readFileSync(path.join(ROOT, 'spicci.css'), 'utf8'));

// ---------- la veste: vedi spicci.css (cerchio pieno = aperto, vuoto = non ancora, colore = categoria) ----------
const buco = (stato = '') => `<span class="buco${stato ? ' ' + stato : ''}" aria-hidden="true"></span>`;
const moneta = (r, grande) => `<span class="moneta${grande ? ' grande' : ''}" aria-hidden="true">${S.SC.svg(r, grande)}</span>`;
const col = (x) => S.classeC(x.c);
// numero in grande: i centesimi in piccolo, come sui cartellini, e la larghezza in em per tenerlo su una riga
function numero(n, tag, classe) {
  const m = /^([\d.]+)(,\d+)([^\d]*)$/.exec(n);
  const w = m ? S.largo(m[1] + m[3]) + S.largo(m[2]) * 0.55 : S.largo(n);
  return `<${tag}${classe ? ` class="${classe}"` : ''} style="--w:${Math.max(2.4, w).toFixed(2)}">${m ? `${esc(m[1])}<small>${m[2]}</small>${esc(m[3])}` : esc(n)}</${tag}>`;
}
function importo(a) {
  const c = S.cifra(a);
  return `<p class="cifra">${c.pre ? `<span class="pre">${esc(c.pre)}</span> ` : ''}${c.n !== undefined ? numero(c.n, 'span', 'n') : `<span class="n parole">${esc(c.parole)}</span>`}${c.post ? ` <span class="post">${esc(c.post)}</span>` : ''}</p>`;
}
// nel listino, quando non c'è una cifra, una parola dice che tipo di aiuto è
const TIPI = /^(Contribut[oi]|Scont[oi]|Rimborso|Voucher|Buon[oi]|Bors[ae]|Prestito|Assegno|Sussidio|Esenzione|Retta|Tariffa|Abbonamento|Servizio|Trasporto|Viaggi[o]?|Visite|Esami|Carta|Aiuto|Posto|Alloggio|Libri|Premio|Pass|Credito|Integrazione|Garanzia|Incentivi|Tirocinio|Copertura|Pasto|Affitto|Soggiorno|Riduzioni|Detrazione|Avvocato|Stipendio|Gratis|Mutuo|Indennità|Pensione)(?![a-zà-ù])/;
function etichetta(x) {
  const c = S.cifra(x.a);
  // un numero da solo non dice niente: "6 mesi", "10 giorni"
  if (c.n !== undefined) { const u = /^\d+$/.test(c.n) && /^(mesi|mese|giorni|giorno|anni|anno|ore|settimane)\b/.exec(c.post); return numero(u ? `${c.n} ${u[1]}` : c.n, 'b'); }
  const t = /\b(gratis|gratuit[oaie])\b/i.test(c.parole) && !/^(Retta|Libri|Sconti|Una|Mesi|Orientamento|Affitto)|in parte|semigrat|rimborso/i.test(c.parole) ? 'Gratis' : (TIPI.exec(c.parole) || [x.c === 'Scadenze' ? 'Da fare' : 'Aiuto'])[0];
  return `<b style="--w:${(t.length * 0.58).toFixed(2)};--max:19px">${t}</b>`;
}

function pagina({ titolo, descr, canon, corpo, livello = 0, dati = [], briciole = null, tipo = 'website', assoluto = false, noindex = false, qui = '' }) {
  const su = assoluto ? BASE : (livello ? '../' : './');
  const bc = briciole ? `<nav class="bc" aria-label="Percorso">${briciole.map(([t, h]) => (h !== null ? `<a href="${esc(su + h)}">${esc(t)}</a>` : esc(t))).join(' / ')}</nav>` : '';
  const ldBc = briciole ? [ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: briciole.map(([t, h], i) => ({ '@type': 'ListItem', position: i + 1, name: t, ...(h !== null ? { item: BASE + h } : { item: canon }) })) })] : [];
  const ldPag = canon ? [ld({ '@context': 'https://schema.org', '@type': 'WebPage', name: titolo, description: descr, url: canon, inLanguage: 'it-IT', dateModified: '@@MODIFICATA@@', isPartOf: { '@type': 'WebSite', name: CFG.nome, url: BASE }, publisher: { '@type': 'Organization', name: CFG.nome, url: BASE } })] : [];
  const voce = (k, h, t) => `<a href="${su}${h}"${qui === k ? ' aria-current="page"' : ''}>${t}</a>`;
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titolo)}</title><meta name="description" content="${esc(descr)}">${canon ? `<link rel="canonical" href="${esc(canon)}">` : ''}${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="${tipo}"><meta property="og:site_name" content="${esc(CFG.nome)}"><meta property="og:locale" content="it_IT"><meta property="og:title" content="${esc(titolo)}"><meta property="og:description" content="${esc(descr)}">${canon ? `<meta property="og:url" content="${esc(canon)}">` : ''}<meta property="og:image" content="${BASE}condividi.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff"><link rel="icon" href="${su}favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="${su}icons/favicon-32.png"><link rel="apple-touch-icon" href="${su}icons/apple-touch-icon.png">
<link rel="preload" href="${su}inter.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${su}spicci.css?v=${VER_CSS}">
${[...ldPag, ...ldBc, ...dati].join('')}</head><body>
<header class="mast"><div class="brand"><a class="logo" href="${su}" aria-label="${esc(CFG.nome)}, pagina iniziale"><span class="coin" aria-hidden="true">€</span>${esc(CFG.nome)}</a><nav aria-label="Menu principale"><div class="in">${voce('bonus', 'bonus/', 'Tutti<span class="esteso"> i bonus</span>')}${voce('temi', 'temi/', 'Temi')}${voce('guide', 'guide/', 'Guide')}${voce('regioni', 'regioni/', 'Regioni<span class="esteso"> e Comuni</span>')}${voce('scadenze', 'scadenze.html', 'Scadenze')}</div></nav></div></header>
${bc}
<main>
${corpo}
</main>
<footer class="piede"><p class="motto">${esc(CFG.slogan)}.</p><p><b>${esc(CFG.nome)} non è un sito della Pubblica Amministrazione</b> e non rappresenta nessun ente pubblico: fa sempre fede il bando ufficiale dell'ente. Le informazioni possono cambiare; controlla sempre sulla pagina ufficiale prima di fare domanda. I link agli enti non sono mai a pagamento. Catalogo aggiornato al ${esc(DATA_IT)}.</p>
<div class="voci"><a href="${su}">App Spicci</a><a href="${su}bonus/">Tutti i bonus</a><a href="${su}${PAG_ANNO}">Bonus ${AP}</a><a href="${su}temi/">Bonus per tema</a><a href="${su}temi/nuovi-bonus.html">Nuovi bonus</a><a href="${su}guide/">Guide: cosa fare quando</a><a href="${su}strumenti-utili.html">Strumenti utili</a><a href="${su}regioni/">Regioni e Comuni</a><a href="${su}scadenze.html">Scadenze</a><a href="${su}fonti.html">Fonti</a><a href="${su}chi-siamo.html">Chi siamo</a><a href="${su}contatti.html">Contatti</a><a href="${su}aiuto.html">Aiuto</a><a href="${su}pro.html">Per professionisti</a>${SOCIAL.map(([k, u]) => `<a href="${esc(u)}" rel="me noopener">${esc(NOMI_SOCIAL[k] || k)}</a>`).join('')}<a href="${su}privacy.html">Privacy</a><a href="${su}cookie.html">Cookie</a><a href="${su}termini.html">Termini</a><button type="button" class="linkbtn" data-preferenze-cookie>Preferenze cookie</button></div>
<p class="piccolo">© ${ANNO} ${esc(CFG.nome)}, ${esc(CFG.titolare)}${CFG.piva ? ', P. IVA ' + esc(CFG.piva) : ''}</p></footer>
<script src="${su}sito-config.js?v=${VER_CONFIG}"></script><script src="${su}sito.js?v=${VER_SITO}" data-pagina="sito"></script></body></html>
`;
}
// titolo di pagina: più è lungo, più è piccolo
// "2026-2027" resta sulla stessa riga
const h1 = (t, extra = '') => `<h1 class="titolone ${t.length > 46 ? 'lungo' : 'medio'}"${extra}>${esc(t).replace(/\d{4}-\d{4}/g, '<span class="nb">$&</span>')}</h1>`;
const testata = (t, testo = '', r = null) => `<div class="testata">${r ? `<div class="con-moneta">${h1(t)}${moneta(r, true)}</div>` : h1(t)}${testo ? `<p class="guida-testo">${testo}</p>` : ''}</div>`;
// Gli spazi restano esclusi finché non sarà adottato un controllo separato per gli annunci.
const adv = (nome) => (CFG.adsense && CFG.slot && CFG.slot[nome] ? `<aside class="adv" data-adv="${nome}" aria-label="Pubblicità"><span>Pubblicità</span></aside>` : '');
const cta = (su) => `<aside class="invita"><b>Quali bonus fanno per te?</b><p>Bastano il tuo Comune e la tua età. Spicci è gratuita e le risposte restano sul tuo dispositivo.</p><a class="bott grande" href="${su}">Scoprilo in un minuto</a></aside>`;
const ctaBreve = (su) => `<p><a class="bott" href="${su}">Scopri quali fanno per te</a></p>`;
const voce = (m, su, luogo) => `<li class="${col(m.x)}"><a href="${su}bonus/${m.slug}.html"><span class="l-n" aria-hidden="true">${etichetta(m.x)}</span><span class="l-t"><b>${esc(m.x.t)}</b> <span>${esc(m.x.a)}</span>${luogo && (typeof luogo === 'string' ? luogo : m.ter.comune) ? ` <span>${esc(typeof luogo === 'string' ? luogo : nomeLuogo(m.ter.comune))}</span>` : ''}</span></a></li>`;
const listino = (L, righe) => `<ul class="listino${L.length && L.every((m) => m.stato === 'arrivo') ? ' attesa' : ''}">${righe}</ul>`;
const elenco = (L, su, conLuogo) => (L.length ? listino(L, L.map((m) => voce(m, su, conLuogo)).join('')) : '<p>Nessuna misura in questo momento.</p>');
const doveVale = (m) => (m.ter.gruppo === 'Nazionali' ? 'Tutta Italia' : (m.ter.comune ? nomeLuogo(m.ter.comune) : m.ter.regione));

// ---------- pagina di un bonus ----------
// La stessa misura in due edizioni ("Bonus mamme 2026" e "Bonus mamme 2027"): ognuna rimanda all'altra.
const radice = (t) => slugify(t).replace(/-20\d\d.*$/, '');
const inizia = (a, b) => b.length >= 10 && (a === b || a.startsWith(b + '-'));
const altreEdizioni = (m) => misure.filter((o) => o !== m && o.x.z === m.x.z && o.stato !== m.stato && (inizia(radice(o.x.t), radice(m.x.t)) || inizia(radice(m.x.t), radice(o.x.t))));
function paginaBonus(m) {
  const { x, stato, ter, slug, nome } = m;
  const aperto = stato === 'attivo';
  const titolo = `${nome}: requisiti, importo e come fare domanda | ${CFG.nome}`;
  const descr = taglia(`${nome} (${ter.nome}). ${x.a}.${aperto && x.s ? ' ' + x.s + '.' : ''} ${x.r}`.replace(/\s+/g, ' ').replace(/\.\./g, '.'), 158);
  let ts = null; try { ts = S.serve ? S.serve(x) : null; } catch { ts = null; }
  const righe = [], voceS = (t, h) => righe.push(`<div><dt>${t}</dt><dd>${h}</dd></div>`);
  const R = S.requisiti(x), ul = (a, vuoto) => (a.length ? `<ul>${a.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : esc(vuoto));
  voceS('Requisiti obbligatori', ul(R.obbl, 'Leggi i requisiti sulla pagina ufficiale.'));
  voceS('Documenti necessari', ts ? esc(ts) : 'La scheda non indica documenti particolari: controlla sulla pagina ufficiale.');
  voceS('Per ottenere un importo maggiore', ul(R.piu, 'La scheda non indica maggiorazioni.'));
  voceS('Casi di esclusione', ul(R.escl, 'La scheda non indica esclusioni particolari: controlla sulla pagina ufficiale.'));
  if (aperto && x.todo) { const P = S.passi(x.todo); voceS('Cosa fare', P.length > 1 ? `<ol>${P.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : esc(x.todo)); }
  voceS(aperto ? 'Scadenza' : 'Quando', esc(aperto ? x.s : x.w));
  const sit = S.situazione(x, !aperto);
  voceS('Stato', esc(S.SIT[sit]));
  voceS('Tipo di agevolazione', esc(S.tipoDi(x)));
  voceS('Livello', esc(S.livello(x) + (x.z ? ', ' + x.z : ', tutta Italia')));
  if (x.e) voceS('Ente responsabile', esc(x.e));
  if (x.u) { let h = ''; try { h = new URL(x.u).hostname.replace(/^www\./, ''); } catch { h = x.u; } voceS('Fonte ufficiale', `<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(h)}</a>`); }
  const vd = S.verificata(x); if (vd) voceS('Ultima verifica', esc(S.dataIt(vd)));
  const SEG = ['Importo errato', 'Requisiti errati', 'Bonus scaduto', 'Collegamento non funzionante', 'Informazioni mancanti'];
  voceS('Segnala un’informazione sbagliata', SEG.map((k) => `<a href="mailto:${esc(CFG.email)}?subject=${encodeURIComponent('Spicci, ' + k.toLowerCase() + ': ' + x.t)}&amp;body=${encodeURIComponent('Bonus: ' + x.t + (x.z ? ' (' + x.z + ')' : '') + '\nPagina: ' + BASE + 'bonus/' + slug + '.html\nProblema: ' + k + '\n\nCosa hai notato:\n\n')}" rel="noreferrer">${esc(k)}</a>`).join(', '));
  const simili = misure.filter((o) => o !== m && o.x.c === x.c && (o.ter.regione === ter.regione) && o.stato === 'attivo').slice(0, 6);
  const briciole = [[CFG.nome, ''], ['Tutti i bonus', 'bonus/']];
  if (ter.regione) briciole.push([ter.regione, `regioni/${slugReg(ter.regione)}.html`]);
  if (ter.comune) briciole.push([nomeLuogo(ter.comune), `comuni/${slugCom(ter.comune)}.html`]);
  briciole.push([nome, null]);
  const altri = ter.comune ? `<p>Vedi anche <a href="../comuni/${slugCom(ter.comune)}.html">tutti i bonus di ${esc(nomeLuogo(ter.comune))}</a> e <a href="../regioni/${slugReg(ter.regione)}.html">della Regione ${esc(ter.regione)}</a>.</p>`
    : ter.regione ? `<p>Vedi anche <a href="../regioni/${slugReg(ter.regione)}.html">tutti i bonus della Regione ${esc(ter.regione)}</a>.</p>` : '';
  const tema = temaDi(x);
  const altriT = tema ? `<p>Altri bonus dello stesso tema: <a href="../temi/${tema.slug}.html">${esc(tema.nome)}</a>.</p>` : '';
  const ediz = altreEdizioni(m), edizioni = ediz.length ? `<p>Vedi anche ${ediz.map((o) => `<a href="${o.slug}.html">${esc(o.x.t)}</a> (${o.stato === 'attivo' ? 'aperto' : 'in arrivo'})`).join(', ')}.</p>` : '';
  const novita = x.an === AP ? `<p>Fa parte delle novità del ${AP}: vedi <a href="../${PAG_ANNO}">tutti i bonus ${AP}</a>.</p>` : '';
  const inAttesa = x.an === AP && !aperto ? `<p class="note"><b>${esc(MAN.titolo)}</b> ${esc(MAN.testo)} La fonte è il <a href="${esc(MAN.link)}" target="_blank" rel="noopener">${esc(MAN.fonte)}</a>.</p>` : '';
  const corpo = `<div class="testata ${aperto ? 'piena' : 'vuota'} ${col(x)}"><p class="etichette"><span>${buco(aperto ? 'pieno' : '')}${aperto ? 'Aperto' : 'In arrivo'}</span><span>${esc(x.c)}</span><span>${esc(ter.nome)}</span></p>
${ter.regione ? `<div class="con-moneta">${h1(nome)}${moneta(ter.regione, true)}</div>` : h1(nome)}
${importo(x.a)}</div>
<dl class="scheda">${righe.join('')}</dl>
${inAttesa}${x.dub ? '<p class="note">Le fonti non sono del tutto concordi su alcuni dettagli: controlla sulla pagina ufficiale.</p>' : ''}
<div class="azioni">${x.u ? `<a class="btn bott grande" href="${esc(x.u)}" target="_blank" rel="noopener">Vai alla pagina ufficiale</a>` : `<p>${x.an === AP ? 'La pagina dell’ente non c’è ancora: arriverà quando si potrà fare domanda.' : 'La pagina ufficiale della prossima edizione non è ancora disponibile.'}</p>`}</div>
${adv('sotto-scheda')}
<div class="corpo">${edizioni}${novita}${altri}${altriT}
${simili.length ? `<h2>Altri bonus simili</h2>${listino(simili, simili.map((o) => voce(o, '../', true)).join(''))}` : ''}</div>
${adv('fondo-pagina')}
${cta('../')}`;
  return pagina({ titolo, descr, canon: `${BASE}bonus/${slug}.html`, corpo, livello: 1, briciole, tipo: 'article', qui: 'bonus' });
}

// ---------- elenco di tutti i bonus ----------
function paginaIndice() {
  const perGruppo = (L, k) => {
    const naz = L.filter((m) => m.ter.gruppo === 'Nazionali');
    const quante = (c) => naz.filter((m) => m.x.c === c).length, cat = [...new Set(naz.map((m) => m.x.c))].sort((a, b) => quante(b) - quante(a));
    let h = cat.map((c) => `<h3 id="${k}-${slugify(c)}">${esc(c)}, in tutta Italia</h3>${elenco(naz.filter((m) => m.x.c === c), '../')}`).join('');
    const reg = [...new Set(L.filter((m) => m.ter.regione).map((m) => m.ter.regione))].sort((a, b) => a.localeCompare(b, 'it'));
    h += reg.map((r) => `<h3 id="${k}-${slugReg(r)}"><a href="../regioni/${slugReg(r)}.html">${esc(r)}</a></h3>${elenco(L.filter((m) => m.ter.regione === r), '../', true)}`).join('');
    return h;
  };
  const catA = [...new Set(attive.filter((m) => !m.x.z).map((m) => m.x.c))].map((c) => [c, attive.filter((m) => !m.x.z && m.x.c === c).length]).sort((a, b) => b[1] - a[1]);
  const corpo = `${testata('Tutti i bonus: Stato, Regioni e Comuni', `${esc(CFG.nome)} ne controlla <b>${attive.length} aperti ora</b> e ${inArrivo.length} in arrivo, ognuno con il link alla pagina ufficiale. Cerchi quelli del tuo territorio? Vai a <a href="../regioni/">Regioni e Comuni</a>.`)}
<nav class="chips" aria-label="Salta a una categoria">${catA.map(([c, n]) => `<a class="chip ${S.classeC(c)}" href="#ora-${slugify(c)}">${esc(c)}<span>${n}</span></a>`).join('')}</nav>
${adv('sotto-scheda')}
<div class="corpo"><h2>Aperti ora</h2>${perGruppo(attive, 'ora')}<h2>In arrivo</h2>${perGruppo(inArrivo, 'poi')}</div>
${cta('../')}`;
  return pagina({ titolo: `Tutti i bonus ${ANNI} di Stato, Regioni e Comuni | ${CFG.nome}`, descr: `Elenco dei bonus e contributi aperti e in arrivo in Italia: ${attive.length} aperti ora, con requisiti, importi e link alla pagina ufficiale.`, canon: `${BASE}bonus/`, corpo, livello: 1, qui: 'bonus', briciole: [[CFG.nome, ''], ['Tutti i bonus', null]] });
}

// ---------- Regioni e Comuni ----------
function paginaRegioni() {
  const monete = REG.map((r) => {
    const L = diReg(r), a = L.filter((m) => m.stato === 'attivo').length;
    return `<li><a class="reg" href="${slugReg(r)}.html">${moneta(r)}<span><b>${esc(r)}</b><small>${pl(a, 'aperto', 'aperti')}, ${L.length - a} in arrivo</small></span></a></li>`;
  }).join('');
  const comuni = REG.map((r) => { const com = COMUNI.filter((z) => S.LOC[z].reg === r);
    return com.length ? `<h3><a href="${slugReg(r)}.html">${esc(r)}</a></h3><ul class="comuni-lista">${com.map((z) => `<li><a href="../comuni/${slugCom(z)}.html">${esc(nomeLuogo(z))}</a></li>`).join('')}</ul>` : ''; }).join('');
  const corpo = `${testata('Bonus per Regione e per Comune', `Oltre ai bonus nazionali, ogni Regione e molti Comuni hanno contributi propri per affitto, figli, studio, trasporti e lavoro. ${esc(CFG.nome)} ne segue ${REG.length} Regioni e ${COMUNI.length} Comuni e aree locali, e li aggiorna tre volte a settimana.`)}
<ul class="monete">${monete}</ul>
${adv('sotto-scheda')}
<div class="corpo"><p>I numeri contano le misure regionali e comunali. A queste si aggiungono i ${attive.filter((m) => !m.x.z).length} bonus nazionali aperti, validi in tutta Italia.</p>
<h2>I Comuni seguiti da vicino</h2>${comuni}</div>
${cta('../')}`;
  return pagina({ titolo: `Bonus regionali e comunali ${ANNI}: tutte le Regioni e i Comuni | ${CFG.nome}`, descr: `Bonus e contributi di ${REG.length} Regioni e ${COMUNI.length} Comuni italiani, aperti e in arrivo, con link alla pagina ufficiale.`, canon: `${BASE}regioni/`, corpo, livello: 1, qui: 'regioni', briciole: [[CFG.nome, ''], ['Regioni e Comuni', null]] });
}
function paginaRegione(r) {
  const L = diReg(r), reg = L.filter((m) => !m.ter.comune), com = COMUNI.filter((z) => S.LOC[z].reg === r);
  const a = L.filter((m) => m.stato === 'attivo');
  const blocchiCom = com.map((z) => {
    const M = diCom(z).filter((m) => m.stato === 'attivo');
    return `<h3><a href="../comuni/${slugCom(z)}.html">${esc(nomeLuogo(z))}</a></h3>${elenco(M, '../')}`;
  }).join('');
  const corpo = `${testata(`Bonus e contributi in ${r}`, `Qui ${esc(CFG.nome)} segue <b>${pl(a.length, 'misura aperta', 'misure aperte')}</b> tra Regione e Comuni, più i bonus nazionali. Ogni scheda ha importo, requisiti, scadenza e il link alla pagina ufficiale.`, r)}
<div class="corpo">${ctaBreve('../')}
<h2>Dalla Regione, aperti ora</h2>${elenco(reg.filter((m) => m.stato === 'attivo'), '../')}
${adv('sotto-scheda')}
${com.length ? `<h2>Dai Comuni, aperti ora</h2>${blocchiCom}` : ''}
<h2>In arrivo in ${esc(r)}</h2>${elenco(L.filter((m) => m.stato === 'arrivo'), '../', true)}
<p>Valgono anche qui i <a href="../bonus/">bonus nazionali</a> per tutta Italia.</p></div>
${adv('fondo-pagina')}
${cta('../')}`;
  return pagina({ titolo: `Bonus ${r} ${ANNI}: contributi aperti e in arrivo | ${CFG.nome}`, descr: taglia(`Bonus e contributi della Regione ${r} e dei suoi Comuni: ${a.length} aperti ora, con importi, requisiti, scadenze e link ufficiali.`, 158), canon: `${BASE}regioni/${slugReg(r)}.html`, corpo, livello: 1, qui: 'regioni', briciole: [[CFG.nome, ''], ['Regioni e Comuni', 'regioni/'], [r, null]] });
}
function paginaComune(z) {
  const r = S.LOC[z].reg, n = nomeLuogo(z), L = diCom(z);
  const a = L.filter((m) => m.stato === 'attivo'), w = L.filter((m) => m.stato === 'arrivo');
  const regA = diReg(r).filter((m) => !m.ter.comune && m.stato === 'attivo');
  const unione = z === 'Rubicone e Mare', luogo = (unione ? 'nell’Unione ' : 'a ') + esc(n);
  const corpo = `${testata(`Bonus e contributi ${unione ? 'nell’Unione ' : 'a '}${n}`, `Le misure per chi vive ${luogo}: ${unione ? 'dall’Unione' : 'dal Comune'} <b>${a.length ? pl(a.length, 'misura aperta', 'misure aperte') : 'nessuna misura aperta'}</b> e ${pl(w.length, 'in arrivo', 'in arrivo')}, più ${pl(regA.length, 'misura aperta', 'misure aperte')} della Regione ${esc(r)} e i bonus nazionali.`, r)}
<div class="corpo">${unione ? '<p>Ne fanno parte Borghi, Cesenatico, Gambettola, Gatteo, Longiano, Roncofreddo, San Mauro Pascoli, Savignano sul Rubicone e Sogliano al Rubicone. Controlla nel singolo bando quali Comuni partecipano.</p> ' : ''}${ctaBreve('../')}
<h2>${unione ? 'Dall’Unione' : 'Dal Comune'}, aperti ora</h2>${elenco(a, '../')}
${adv('sotto-scheda')}
<h2>${unione ? 'Dall’Unione' : 'Dal Comune'}, in arrivo</h2>${elenco(w, '../')}
<h2>Dalla Regione ${esc(r)}, aperti ora</h2>${elenco(regA, '../')}
<p>Vedi anche <a href="../regioni/${slugReg(r)}.html">tutti i bonus in ${esc(r)}</a> e i <a href="../bonus/">bonus nazionali</a>.</p></div>
${adv('fondo-pagina')}
${cta('../')}`;
  return pagina({ titolo: `Bonus ${n} ${ANNI}: contributi ${unione ? 'dell’Unione' : 'del Comune'} aperti e in arrivo | ${CFG.nome}`, descr: taglia(`Bonus e contributi per chi vive ${unione ? "nell’Unione " : "a "}${n}: ${a.length} aperti ora ${unione ? 'dall’Unione' : 'dal Comune'}, più quelli della Regione ${r}. Importi, requisiti, scadenze e link ufficiali.`, 158), canon: `${BASE}comuni/${slugCom(z)}.html`, corpo, livello: 1, qui: 'regioni', briciole: [[CFG.nome, ''], ['Regioni e Comuni', 'regioni/'], [r, `regioni/${slugReg(r)}.html`], [n, null]] });
}

// ---------- scadenze ----------
function tipoTermine(x) {
  const s = x.s || '';
  const tipo = [/^Primo acquisto/i, /^Acquist[oi]/i, /^Spese/i, /^Primo lotto/i, /assunzioni/i, /voli fino/i, /^Domand[ae]/i, /^Valida/i].findIndex((r) => r.test(s));
  const voce = ['Primo acquisto', 'Acquisto', 'Spese', 'Primo lotto', 'Assunzioni', 'Voli', 'Domanda', 'Validità'][tipo] || 'Termine';
  const ora = /(?:ore|alle) (\d{1,2})(?::(\d{2}))?/i.exec(s);
  return voce + (ora ? ', ore ' + ora[1].padStart(2, '0') + ':' + (ora[2] || '00') : '');
}
function paginaScadenze() {
  const L = attive.map((m) => ({ m, c: chiusura(m.x) })).filter((o) => o.c && o.c.giorni >= 0 && o.c.giorni <= 60).sort((a, b) => a.c.giorni - b.c.giorni || a.m.x.t.localeCompare(b.m.x.t, 'it'));
  const giorni = [...new Set(L.map((o) => o.c.iso))].map((iso) => {
    const D = L.filter((o) => o.c.iso === iso), t = new Date(iso + 'T12:00:00Z');
    return `<section class="giorno"><time datetime="${iso}"><b>${t.getUTCDate()}</b> <span>${MESI[t.getUTCMonth()]} ${t.getUTCFullYear()}, ${t.toLocaleDateString('it-IT', { weekday: 'long', timeZone: 'UTC' })}</span></time><ul>${D.map(({ m }) => `<li><a href="bonus/${m.slug}.html">${esc(m.x.t)}</a><br><b>${esc(tipoTermine(m.x))}</b>, ${esc(doveVale(m))}<br>${esc(m.x.a)}</li>`).join('')}</ul></section>`;
  }).join('');
  const corpo = `${testata('Bonus in scadenza nei prossimi 60 giorni', `${L.length === 1 ? 'Una scadenza' : L.length + ' scadenze'} nei 60 giorni dal ${esc(DATA_IT)}. Controlla se la data riguarda la domanda, un acquisto o un altro requisito, e verifica sempre i termini sul sito dell’ente.`)}
${adv('sotto-scheda')}
${L.length ? `<div class="filtro-date" hidden><label for="cercaScadenza">Cerca per bonus, luogo o data</label><input class="campo" id="cercaScadenza" type="search" placeholder="Rimini, affitto, gennaio" autocomplete="off"><span id="numeroScadenze" role="status"></span></div>
<div id="calendario">${giorni}</div>` : '<p class="vuoto">Nessuna scadenza nei prossimi 60 giorni.</p>'}
${adv('fondo-pagina')}
${cta('./')}`;
  return pagina({ titolo: `Bonus in scadenza: le date dei prossimi 60 giorni | ${CFG.nome}`, descr: `Calendario dei bonus e contributi che chiudono nei prossimi 60 giorni, con la data di scadenza e il link alla pagina ufficiale.`, canon: `${BASE}scadenze.html`, corpo, livello: 0, qui: 'scadenze', briciole: [[CFG.nome, ''], ['Scadenze', null]] });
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
  { slug: 'bonus-reddito-isee-basso', nome: 'Aiuti per chi ha un reddito basso', breve: 'Reddito basso', intro: 'assegni e sostegni al reddito, bonus sociali, aiuti per debiti, avvocato gratuito e altre misure con ISEE basso', f: (x) => x.c === 'Reddito' || haK(x, 'debiti', 'legale') },
  { slug: 'bonus-pensionati-anziani', nome: 'Bonus pensionati e over 65', breve: 'Pensionati e anziani', intro: 'aiuti per pensionati, assistenza agli anziani, sconti e agevolazioni per gli over 65', f: (x) => !!x.pens },
  { slug: 'bonus-disabilita-caregiver', nome: 'Bonus disabilità e caregiver', breve: 'Disabilità e caregiver', intro: 'contributi per persone con disabilità, per chi assiste un familiare non autosufficiente e per le famiglie', f: (x) => haK(x, 'disab', 'cura') || parole(x, /disabil|caregiver|non autosufficien/i) },
  { slug: 'bonus-salute', nome: 'Bonus salute', breve: 'Salute', intro: 'bonus psicologo, detrazioni per spese mediche, aiuti per malattie croniche e rare, contributi per cure', f: (x) => x.c === 'Salute' || haK(x, 'psico', 'malattia') },
  { slug: 'esenzioni-sconti-servizi-gratuiti', nome: 'Esenzioni, sconti e servizi gratuiti', breve: 'Esenzioni e sconti', intro: 'diritti che non passano da un bando: esenzioni dal ticket, bollette e telefono scontati, conto gratuito, certificati online, conciliazioni gratuite, screening, e le scadenze da ricordare come il rinnovo dell’ISEE', f: (x) => !!x.dir },
  { slug: 'bonus-trasporti-auto', nome: 'Bonus trasporti, auto e mobilità', breve: 'Trasporti e auto', intro: 'abbonamenti gratuiti o scontati a bus e treni, incentivi per auto, moto, bici elettriche e colonnine di ricarica', f: (x) => x.c === 'Mobilità' || haK(x, 'mezzi', 'auto', 'elettrico') },
];
for (const T of TEMI) { T.att = attive.filter((m) => T.f(m.x)); T.arr = inArrivo.filter((m) => T.f(m.x)); }
const recenti = attive.filter((m) => m.x.n && (OGGI - Date.parse(m.x.n + 'T00:00:00Z')) / 864e5 <= 30)
  .sort((a, b) => String(b.x.n).localeCompare(String(a.x.n)) || a.x.t.localeCompare(b.x.t, 'it'));
const temaDi = (x) => TEMI.find((T) => T.f(x));
// il colore di un tema è quello della categoria a cui somiglia di più
const COL_TEMA = { 'bonus-famiglia-figli': 'famiglia', 'bonus-casa': 'casa', 'bonus-affitto': 'casa', 'bonus-prima-casa-mutuo': 'casa', 'bonus-ristrutturazione-energia': 'casa', 'bonus-giovani': 'giovani', 'bonus-studenti-universita': 'studio', 'bonus-lavoro-disoccupati': 'lavoro', 'bonus-imprese-partite-iva': 'impresa', 'bonus-reddito-isee-basso': 'reddito', 'bonus-pensionati-anziani': 'giovani', 'bonus-disabilita-caregiver': 'salute', 'bonus-salute': 'salute', 'esenzioni-sconti-servizi-gratuiti': 'servizi', 'bonus-trasporti-auto': 'mobilita' };
const altriTemi = (escluso) => `<h2>Altri bonus per tema</h2></div><div class="scelte">${TEMI.filter((T) => T !== escluso).map((T) => `<a class="scelta c-${COL_TEMA[T.slug] || 'servizi'}" href="${T.slug}.html"><b>${esc(T.breve)}</b><span>${T.att.length} aperti</span></a>`).join('')}<a class="scelta" style="--c:var(--oro)" href="nuovi-bonus.html"><b>Nuovi bonus</b><span>${recenti.length} negli ultimi 30 giorni</span></a></div><div class="corpo">`;
function blocchiTerritorio(L) {
  const naz = L.filter((m) => !m.x.z);
  const reg = [...new Set(L.filter((m) => m.ter.regione).map((m) => m.ter.regione))].sort((a, b) => a.localeCompare(b, 'it'));
  return `<h3>In tutta Italia</h3>${elenco(naz, '../')}` + reg.map((r) => `<h3><a href="../regioni/${slugReg(r)}.html">${esc(r)}</a></h3>${elenco(L.filter((m) => m.ter.regione === r), '../', true)}`).join('');
}
const itemList = (L, nome) => ld({ '@context': 'https://schema.org', '@type': 'ItemList', name: nome, numberOfItems: L.length, itemListElement: L.slice(0, 100).map((m, i) => ({ '@type': 'ListItem', position: i + 1, url: `${BASE}bonus/${m.slug}.html`, name: m.x.t })) });
function paginaTema(T) {
  const naz = T.att.filter((m) => !m.x.z).length, loc = T.att.length - naz;
  const corpo = `${testata(`${T.nome} ${ANNI}: quelli aperti ora`, `${esc(CFG.nome)} raccoglie i bonus di Stato, Regioni e Comuni dedicati a: ${esc(T.intro)}. Oggi ne segue <b>${pl(T.att.length, 'aperto', 'aperti')}</b> (${naz} in tutta Italia e ${loc} regionali o comunali) e ${pl(T.arr.length, 'in arrivo', 'in arrivo')}. Ogni scheda ha importo, requisiti, scadenza e il link alla pagina ufficiale dell’ente.`)}
<div class="corpo">${ctaBreve('../')}
<h2>Aperti ora</h2>${blocchiTerritorio(T.att)}
${adv('sotto-scheda')}
<h2>In arrivo, o chiusi con una nuova edizione attesa</h2>${blocchiTerritorio(T.arr)}
${altriTemi(T)}</div>
${adv('fondo-pagina')}
${cta('../')}`;
  return pagina({ titolo: `${T.nome} ${ANNI}: elenco aggiornato | ${CFG.nome}`, descr: taglia(`${T.nome} ${ANNI}: ${T.att.length} aperti ora tra Stato, Regioni e Comuni. Requisiti, importi, scadenze e link alle pagine ufficiali, aggiornati tre volte a settimana.`, 158), canon: `${BASE}temi/${T.slug}.html`, corpo, livello: 1, qui: 'temi', dati: [itemList(T.att, T.nome)], briciole: [[CFG.nome, ''], ['Bonus per tema', 'temi/'], [T.breve, null]] });
}
function paginaNuovi() {
  const corpo = `${testata('Nuovi bonus: aperti o aggiornati negli ultimi 30 giorni', `Le misure entrate nel catalogo di ${esc(CFG.nome)}, riaperte o con importi e scadenze cambiati nei 30 giorni prima del ${esc(DATA_IT)}: <b>${recenti.length}</b>. Il catalogo si aggiorna tre volte a settimana.`)}
<div class="corpo">${ctaBreve('../')}
${recenti.length ? listino(recenti, recenti.map((m) => voce(m, '../', doveVale(m))).join('')) : '<p>Nessuna novità negli ultimi 30 giorni.</p>'}
${adv('sotto-scheda')}
${altriTemi(null)}</div>
${cta('../')}`;
  return pagina({ titolo: `Nuovi bonus ${ANNI}: le ultime novità | ${CFG.nome}`, descr: taglia(`I bonus e contributi aperti o aggiornati negli ultimi 30 giorni: ${recenti.length} novità tra Stato, Regioni e Comuni, con link alle pagine ufficiali.`, 158), canon: `${BASE}temi/nuovi-bonus.html`, corpo, livello: 1, qui: 'temi', dati: [itemList(recenti, 'Nuovi bonus')], briciole: [[CFG.nome, ''], ['Bonus per tema', 'temi/'], ['Nuovi bonus', null]] });
}
function paginaTemi() {
  const naz = attive.filter((m) => !m.x.z).length;
  const domande = [
    ['Quali bonus ci sono oggi?', `${CFG.nome} ne segue ${attive.length} aperti ora: ${naz} nazionali e ${attive.length - naz} di Regioni e Comuni, più ${inArrivo.length} in arrivo. Li trovi qui divisi per tema, oppure per territorio nella pagina Regioni e Comuni.`],
    ['Come faccio a sapere quali bonus fanno per me?', `Nell’app ${CFG.nome} indichi Comune, età e qualche situazione (affitto, figli, lavoro, ISEE). In un minuto vedi le misure che potrebbero riguardarti. È gratuita, senza registrazione, e le risposte restano sul tuo dispositivo.`],
    ['Le informazioni sono ufficiali?', `${CFG.nome} non è un sito della Pubblica Amministrazione. Ogni scheda riporta l’ente e il link alla pagina ufficiale del bando: prima di fare domanda controlla sempre lì, perché fa fede solo il bando.`],
  ];
  const corpo = `${testata(`Bonus ${ANNI} per tema: tutti gli aiuti di Stato, Regioni e Comuni`, `Bonus per famiglie, casa, giovani, studenti, lavoratori, imprese e pensionati: <b>${attive.length} aperti ora</b> e ${inArrivo.length} in arrivo, con importi, requisiti, scadenze e link alle pagine ufficiali.`)}
<div class="scelte"><a class="scelta" style="--c:var(--oro)" href="../${PAG_ANNO}"><b>Bonus ${AP}</b><span>${MAN.legge ? 'Cosa è cambiato con il nuovo anno' : 'Cosa vale già e cosa aspetta la manovra'}</span></a>${TEMI.map((T) => `<a class="scelta c-${COL_TEMA[T.slug] || 'servizi'}" href="${T.slug}.html"><b>${esc(T.nome)}</b><span>${T.att.length} aperti, ${T.arr.length} in arrivo</span></a>`).join('')}<a class="scelta" style="--c:var(--oro)" href="nuovi-bonus.html"><b>Nuovi bonus</b><span>${recenti.length} negli ultimi 30 giorni</span></a></div>
<div class="corpo"><p style="margin-top:26px">Un bonus può comparire in più temi. Cerchi quelli del tuo territorio? Vai a <a href="../regioni/">Regioni e Comuni</a> o al <a href="../scadenze.html">calendario delle scadenze</a>.</p>
${adv('sotto-scheda')}
<h2>Domande frequenti</h2>${domande.map(([d, r]) => `<h3>${esc(d)}</h3><p>${esc(r)}</p>`).join('')}</div>
${cta('../')}`;
  const faq = ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: domande.map(([d, r]) => ({ '@type': 'Question', name: d, acceptedAnswer: { '@type': 'Answer', text: r } })) });
  return pagina({ titolo: `Bonus ${ANNI}: tutti gli aiuti per tema | ${CFG.nome}`, descr: taglia(`Tutti i bonus ${ANNI} di Stato, Regioni e Comuni divisi per tema: famiglia, casa, affitto, giovani, studenti, lavoro, imprese, pensionati. ${attive.length} aperti ora.`, 158), canon: `${BASE}temi/`, corpo, livello: 1, qui: 'temi', dati: [faq], briciole: [[CFG.nome, ''], ['Bonus per tema', null]] });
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
  const vuoto = (t) => `<h2 class="attesa">${esc(t)}</h2>`;
  // domande frequenti: le risposte vengono dalle schede, così restano giuste quando le schede cambiano
  const una = (re) => misure.find((m) => m.x.an === AP && !m.x.z && re.test(m.x.t));
  const frase = (m, si) => (si === true ? (MAN.legge || m.stato === 'attivo' ? 'Sì. ' : 'Sì, se la manovra passa. ') : `${si || m.x.a}. `) + m.x.r + (m.stato === 'attivo' || MAN.legge ? '' : ' ' + MAN.breve);
  const domande = [
    [`La manovra ${AP} è già legge?`, `${MAN.titolo} ${MAN.testo}`],
    ...[[`Nel ${AP} si paga il bollo auto?`, /^Niente bollo/, 'Per un veicolo a persona, no'], [`Quanto vale il bonus mamme ${AP}?`, /^Bonus mamme/], [`Il bonus ristrutturazioni resta al 50% nel ${AP}?`, /^Bonus casa e mobili/, true], ['Chi prende i 300 € per gli over 75?', /^Contributo Salute 75/], [`Il bonus elettrodomestici c’è anche nel ${AP}?`, /^Bonus elettrodomestici/, true]]
      .map(([d, re, si]) => [d, una(re), si]).filter(([, m]) => m).map(([d, m, si]) => [d, frase(m, si)]),
    ...misure.filter((m) => m.stato === 'attivo' && !m.x.z && m.x.c === 'Scadenze' && /^ISEE/.test(m.x.t)).slice(0, 1).map((m) => [`Per i bonus ${AP} serve un nuovo ISEE?`, `Sì, se il bonus chiede l’ISEE. ${m.x.r}`]),
  ];
  const corpo = `<div class="testata"><h1 class="titolone">Bonus ${AP}</h1><p class="guida-testo">${prima ? `Cosa vale già, cosa prevede la manovra e cosa conviene fare prima del 31 dicembre. Ogni scheda ha importi, requisiti e la fonte ufficiale.` : `Cosa è cambiato con il nuovo anno, cosa si può chiedere adesso e cosa sta per arrivare. Ogni scheda ha importi, requisiti e la fonte ufficiale.`}</p></div>
<div class="corpo"><p class="note"><b>${esc(MAN.titolo)}</b> ${esc(MAN.testo)} La fonte è il <a href="${esc(MAN.link)}" target="_blank" rel="noopener">${esc(MAN.fonte)}</a>.</p>
${gia.length ? `<h2>Novità già in vigore</h2>${elenco(gia, su)}` : ''}
${attesa.length ? `${vuoto(MAN.legge ? 'Novità in attesa delle istruzioni' : 'Previsti dalla manovra, manca un voto')}${elenco(attesa, su)}` : ''}
${ctaBreve(su)}
${scade.length ? `<h2>Chiudono il 31 dicembre</h2><p>Per questi conta la data della spesa, della domanda o del requisito: controllala nella scheda.</p>${elenco(scade, su)}` : ''}
<h2>${prima ? `Continuano anche nel ${AP}` : 'Si possono chiedere adesso'}</h2><p>Sono ${resta.length} misure in tutta Italia. Importi e soglie possono essere aggiornati a inizio anno.</p></div>
<div class="gruppi">${cat.map((c) => `<details class="${S.classeC(c)}"><summary><b>${esc(c)}</b><span>${quante(c)}</span></summary>${elenco(resta.filter((m) => m.x.c === c), su)}</details>`).join('\n')}</div>
<div class="corpo"><p style="margin-top:22px">In più ci sono <a href="temi/esenzioni-sconti-servizi-gratuiti.html">${diritti} esenzioni, sconti e servizi gratuiti</a> che valgono sempre.</p>
${adv('sotto-scheda')}
${torna.length ? `${vuoto(`Attesi di nuovo nel ${AP}`)}${elenco(torna, su)}` : ''}
<h2>Bonus ${AP} di Regioni e Comuni</h2><p>Ogni Regione e molti Comuni hanno i propri bandi: ${REG.map((r) => `<a href="regioni/${slugReg(r)}.html">${esc(r)}</a>`).join(', ')}.</p>
<h2>Domande frequenti</h2>${domande.map(([d, r]) => `<h3>${esc(d)}</h3><p>${esc(r)}</p>`).join('')}</div>
${adv('fondo-pagina')}
${cta(su)}`;
  const faq = ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: domande.map(([d, r]) => ({ '@type': 'Question', name: d, acceptedAnswer: { '@type': 'Answer', text: r } })) });
  return pagina({ titolo: `Bonus ${AP}: quali sono, importi e da quando | ${CFG.nome}`, descr: taglia(`Tutti i bonus ${AP} in una pagina: quelli già in vigore, le novità della manovra con importi e requisiti, le scadenze di fine anno. Con le fonti ufficiali.`, 158), canon: `${BASE}${PAG_ANNO}`, corpo, livello: 0, qui: 'anno', dati: [itemList([...gia, ...attesa, ...scade, ...torna, ...resta], `Bonus ${AP}`), faq], briciole: [[CFG.nome, ''], [`Bonus ${AP}`, null]] });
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
  { slug: 'hai-debiti-o-serve-un-avvocato', ic: '⚖️', nome: 'Hai debiti o ti serve un avvocato', intro: 'Rateizzazioni, procedure per uscire dai debiti, avvocato pagato dallo Stato e conciliazioni gratuite.', f: (x) => haK(x, 'debiti', 'legale') || /oncilia/.test(x.t) },
];
for (const G of GUIDE) { G.att = attive.filter((m) => G.f(m.x)); G.arr = inArrivo.filter((m) => G.f(m.x)); }
const COL_GUIDA = { 'aspetti-un-bambino': 'famiglia', 'e-nato-un-figlio': 'famiglia', 'hai-perso-il-lavoro': 'lavoro', 'vai-a-vivere-in-affitto': 'casa', 'compri-la-prima-casa': 'casa', 'vai-all-universita': 'studio', 'apri-una-partita-iva': 'impresa', 'assisti-un-familiare': 'salute', 'vai-in-pensione': 'giovani', 'hai-debiti-o-serve-un-avvocato': 'reddito' };
function schedaGuida(m) {
  const x = m.x, P = S.passi(x.todo);
  let ts = null; try { ts = S.serve(x); } catch { ts = null; }
  return `<article class="fascia guida-voce ${col(x)}">${importo(x.a)}<div><h3 class="f-tit"><a href="../bonus/${m.slug}.html">${esc(x.t)}</a></h3><p>${esc(x.r)}</p>
${P.length ? `<ol>${P.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
${ts ? `<p><b>Ti serve</b> ${esc(ts)}</p>` : ''}<p><b>Quando</b> ${esc(x.s)}</p>${x.e ? `<p><b>Ente</b> ${esc(x.e)}</p>` : ''}</div></article>`;
}
function paginaGuida(G) {
  const naz = G.att.filter((m) => !m.x.z), loc = G.att.filter((m) => m.x.z);
  const reg = [...new Set(loc.map((m) => m.ter.regione))].sort((a, b) => a.localeCompare(b, 'it'));
  const corpo = `${testata(`${G.nome}: cosa fare e quali aiuti chiedere`, `${esc(G.intro)} Qui trovi <b>${pl(naz.length, 'misura valida', 'misure valide')} in tutta Italia</b>, con i passi da fare, e ${pl(loc.length, 'misura', 'misure')} di Regioni e Comuni. Ogni scheda porta alla pagina ufficiale.`)}
<div class="corpo">${ctaBreve('../')}<h2>In tutta Italia: cosa puoi chiedere</h2></div>
${naz.length ? naz.map(schedaGuida).join('\n') : '<p class="vuoto">Nessuna misura nazionale in questo momento.</p>'}
${adv('sotto-scheda')}
<div class="corpo">${reg.length ? `<h2>Nella tua Regione e nel tuo Comune</h2>${reg.map((r) => `<h3><a href="../regioni/${slugReg(r)}.html">${esc(r)}</a></h3>${elenco(loc.filter((m) => m.ter.regione === r), '../', true)}`).join('')}` : ''}
${G.arr.length ? `<h2>In arrivo</h2>${elenco(G.arr, '../', true)}` : ''}
<p class="note">Le indicazioni sono generali: requisiti e scadenze si verificano sempre sulla pagina ufficiale di ogni misura, oppure con un CAF o un patronato.</p>
<h2>Altre guide</h2></div>
<div class="scelte">${GUIDE.filter((o) => o !== G).map((o) => `<a class="scelta c-${COL_GUIDA[o.slug] || 'servizi'}" href="${o.slug}.html"><b>${esc(o.nome)}</b></a>`).join('')}</div>
${adv('fondo-pagina')}
${cta('../')}`;
  const howto = ld({ '@context': 'https://schema.org', '@type': 'ItemList', name: G.nome, numberOfItems: naz.length, itemListElement: naz.map((m, i) => ({ '@type': 'ListItem', position: i + 1, url: `${BASE}bonus/${m.slug}.html`, name: m.x.t })) });
  return pagina({ titolo: `${G.nome}: cosa fare e quali aiuti chiedere (${ANNI}) | ${CFG.nome}`, descr: taglia(`${G.nome}: ${G.intro} ${G.att.length} misure aperte, con i passi da fare e i link ufficiali.`, 158), canon: `${BASE}guide/${G.slug}.html`, corpo, livello: 1, qui: 'guide', dati: [howto], briciole: [[CFG.nome, ''], ['Guide', 'guide/'], [G.nome, null]] });
}
function paginaGuide() {
  const corpo = `${testata('Cosa fare quando…', 'Per ogni momento della vita, gli aiuti che puoi chiedere e i passi da fare, in ordine e con il link alla pagina ufficiale. Le guide si aggiornano insieme al catalogo, tre volte a settimana.')}
<div class="scelte">${GUIDE.map((G) => `<a class="scelta c-${COL_GUIDA[G.slug] || 'servizi'}" href="${G.slug}.html"><b>${esc(G.nome)}</b><span>${esc(G.intro)} ${pl(G.att.length, 'misura aperta', 'misure aperte')}.</span></a>`).join('')}</div>
${adv('sotto-scheda')}
<div class="corpo"><p style="margin-top:26px">Cerchi per argomento? Vai ai <a href="../temi/">bonus per tema</a>.</p></div>
${cta('../')}`;
  return pagina({ titolo: `Cosa fare quando…: guide pratiche su bonus e aiuti | ${CFG.nome}`, descr: 'Guide pratiche per i momenti della vita: nascita di un figlio, perdita del lavoro, affitto, prima casa, università, partita IVA, pensione. Con i passi da fare e i link ufficiali.', canon: `${BASE}guide/`, corpo, livello: 1, qui: 'guide', briciole: [[CFG.nome, ''], ['Guide', null]] });
}

// ---------- strumenti utili: rata del mutuo e lettere pronte ----------
// Il calcolo avviene nel browser: i numeri scritti non vengono inviati a nessuno.
const LETTERE = [
  { t: 'Reclamo per una bolletta sbagliata', quando: 'Da mandare al fornitore di luce, gas o acqua prima di chiedere la conciliazione gratuita.', testo: `Oggetto: reclamo per la fattura n. [numero] del [data] – cliente [codice cliente]\n\nBuongiorno,\nsono [nome e cognome], intestatario della fornitura in [indirizzo], codice POD/PDR [codice].\nContesto la fattura in oggetto per questo motivo: [spiega il problema: consumi non reali, doppia fatturazione, importo non dovuto].\nChiedo la verifica dei dati, la rettifica della fattura e, se ho già pagato, il rimborso della somma non dovuta.\nAllego copia della fattura e [foto del contatore / altri documenti].\nResto in attesa di una risposta scritta entro i termini previsti.\n\n[luogo e data]\n[firma]\n[telefono ed email]` },
  { t: 'Reclamo all’operatore di telefono o internet', quando: 'Da mandare all’operatore prima di aprire una pratica su ConciliaWeb.', testo: `Oggetto: reclamo – linea [numero di telefono], contratto [codice]\n\nBuongiorno,\nsono [nome e cognome], titolare della linea in oggetto.\nSegnalo questo problema: [addebiti non richiesti / servizio non funzionante dal … / mancata disattivazione / altro].\nChiedo [lo storno degli addebiti / il ripristino del servizio / la chiusura del contratto senza costi] e gli indennizzi previsti dalla vostra Carta dei servizi.\nAllego [fatture, schermate, comunicazioni precedenti].\nIn assenza di risposta mi rivolgerò alla procedura di conciliazione.\n\n[luogo e data]\n[firma]\n[telefono ed email]` },
  { t: 'Richiesta di pagare a rate', quando: 'Per chiedere a un fornitore o a un ente di dividere un importo in più rate.', testo: `Oggetto: richiesta di rateizzazione – [fattura / avviso] n. [numero] del [data]\n\nBuongiorno,\nsono [nome e cognome], codice fiscale [codice], codice cliente [codice].\nIn questo periodo non riesco a pagare in un’unica soluzione l’importo di € [importo].\nChiedo di poterlo pagare in [numero] rate mensili, a partire dal [data].\nResto a disposizione per i documenti necessari e chiedo una risposta scritta.\n\n[luogo e data]\n[firma]\n[telefono ed email]` },
];
function paginaStrumenti() {
  const corpo = `${testata('Strumenti utili: rata del mutuo e lettere pronte', 'Due aiuti pratici, gratuiti. Il calcolo avviene sul tuo dispositivo: i numeri che scrivi non vengono inviati a nessuno.')}
<div class="corpo"><h2>Calcola la rata del mutuo</h2></div>
<div class="calcolo"><label>Importo del mutuo, in euro<input class="campo" id="mImp" type="number" inputmode="decimal" min="1000" step="1000" value="120000"></label>
<label>Tasso annuo, in percentuale<input class="campo" id="mTas" type="number" inputmode="decimal" min="0" step="0.05" value="3.5"></label>
<label>Durata, in anni<input class="campo" id="mAnn" type="number" inputmode="numeric" min="1" max="40" step="1" value="25"></label>
<div class="esito"><output id="mRata" role="status">—</output><p id="mTot"></p>
<noscript><p>Per il calcolo serve JavaScript.</p></noscript></div></div>
<div class="corpo"><p>Calcolo indicativo a rata costante e tasso fisso, senza spese, assicurazioni e imposte. La rata vera la comunica la banca.</p>
<p>Stai comprando casa? Guarda la guida <a href="guide/compri-la-prima-casa.html">Compri la prima casa</a>.</p>
${adv('sotto-scheda')}
<h2>Lettere pronte da copiare</h2>
<p>Sostituisci le parti tra parentesi quadre con i tuoi dati. Invia la lettera in modo da avere una prova: PEC, raccomandata o il modulo online del fornitore.</p>
${LETTERE.map((l) => `<h3>${esc(l.t)}</h3><p>${esc(l.quando)}</p><pre class="lettera">${esc(l.testo)}</pre>`).join('')}
<p>Se il reclamo non basta, ci sono le conciliazioni gratuite: le trovi tra <a href="temi/esenzioni-sconti-servizi-gratuiti.html">esenzioni, sconti e servizi gratuiti</a>.</p>
<p class="note">I modelli sono esempi generali e non sostituiscono il parere di un professionista o di un’associazione di consumatori.</p></div>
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
  const corpo = `${testata('Chi siamo')}
<div class="corpo"><p><b>${esc(CFG.nome)}</b> è un servizio indipendente e gratuito che raccoglie in un solo posto i bonus, i contributi e le agevolazioni di Stato, Regioni e Comuni, e aiuta ognuno a capire quali potrebbero riguardarlo. È gestito da ${esc(CFG.titolare)}.</p>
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
<p>${esc(CFG.nome)} non è un sito della Pubblica Amministrazione e non agisce per conto di nessun ente. Stiamo preparando <a href="pro.html">Spicci Pro</a> per professionisti e raccogliamo <a href="pubblicita.html">proposte di sponsorizzazione</a>. Chi finanzia uno spazio non può cambiare requisiti e risultati. I link agli enti ufficiali non sono mai a pagamento e nessun inserzionista decide quali bonus pubblicare.</p></div>
${cta('./')}`;
  const org = ld({ '@context': 'https://schema.org', '@type': 'Organization', name: CFG.nome, url: BASE, logo: BASE + 'icons/icon-512.png', slogan: CFG.slogan, email: CFG.email, ...(SOCIAL.length ? { sameAs: SOCIAL.map(([, u]) => u) } : {}), founder: { '@type': 'Person', name: CFG.titolare }, ...(CFG.piva ? { vatID: 'IT' + CFG.piva } : {}) });
  return pagina({ titolo: `Chi siamo e come lavoriamo | ${CFG.nome}`, descr: `${CFG.nome} raccoglie bonus e contributi di Stato, Regioni e Comuni da fonti ufficiali, aggiornati tre volte a settimana. Chi siamo, metodo e indipendenza.`, canon: `${BASE}chi-siamo.html`, corpo, dati: [org], briciole: [[CFG.nome, ''], ['Chi siamo', null]] });
}
function paginaContatti() {
  const corpo = `${testata('Contatti', `Scrivici a ${MAIL}. Rispondiamo di solito entro pochi giorni lavorativi.`)}
<div class="corpo">
<h2>Hai trovato un errore o manca un bonus?</h2><p>Indica il nome del bonus e, se puoi, il link alla pagina ufficiale dell'ente. Controlliamo e correggiamo il catalogo.</p>
<h2>Sei un CAF, un patronato o uno studio professionale?</h2><p>Scopri <a href="pro.html">Spicci Pro</a>, lo strumento per seguire i bandi dei tuoi clienti.</p>
<h2>Vuoi diventare sponsor?</h2><p>Scopri <a href="pubblicita.html">come proporre una sponsorizzazione</a> su una pagina pubblica di Spicci.</p>
<h2>Enti, aziende e collaborazioni</h2><p>Per Comuni che vogliono segnalare un bando, aziende di welfare, banche, stampa e partnership scrivi con oggetto "Collaborazione".</p>
<p class="note">${esc(CFG.nome)} non può presentare domande per tuo conto né dirti se un bonus ti spetta: per questo rivolgiti all'ente indicato nella scheda, a un CAF o a un patronato.</p></div>`;
  return pagina({ titolo: `Contatti | ${CFG.nome}`, descr: `Come contattare ${CFG.nome}: segnalazioni di errori, nuovi bonus, professionisti, enti e collaborazioni.`, canon: `${BASE}contatti.html`, corpo, briciole: [[CFG.nome, ''], ['Contatti', null]] });
}
// L'attivazione esplicita richiede prima il collaudo del server. Vedi misurazione.md.
// Statistiche: Google Analytics 4, solo con il consenso (sito.js). Si attivano mettendo l'ID G-… nel campo ga4 di sito.json.
const versioneConsenso = 'ga1';
if (CFG.ga4 && !/^G-[A-Z0-9]{4,15}$/.test(CFG.ga4)) throw new Error('sito.json: ga4 deve essere un ID di misurazione G-…');
const endpoint = CFG.ga4 || '';
const abilita = !!endpoint && BASE === 'https://spiccibonus.it/';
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
  const corpo=`${testata('Diventa sponsor di Spicci', 'Aiuta a mantenere gratuita la ricerca dei bonus. Puoi proporre una sponsorizzazione a durata definita su una pagina pubblica di Spicci.')}
<div class="corpo"><h2>Dove può comparire il tuo messaggio</h2>
<p>Puoi scegliere il <a href="scadenze.html">calendario delle scadenze</a>, l’<a href="bonus/">indice dei bonus</a> o una <a href="regioni/">pagina regionale</a>. Chi apre la stessa pagina e sceglie di vedere gli sponsor trova lo stesso messaggio, indipendentemente da dove vive.</p>
<p>Un solo spazio in fondo alla pagina, separato dai bandi, con la dicitura <b>Pubblicità</b>, il nome dello sponsor, un testo breve e il collegamento al suo sito.</p>
<h2>Cosa resta indipendente</h2>
<ul><li>I risultati personali, il questionario e le schede dei bonus restano senza annunci.</li>
<li>Chi sponsorizza una pagina non può cambiare requisiti, scadenze, ordine dei risultati o link agli enti.</li>
<li>Non cediamo contatti, ricerche, ISEE o profili dei cittadini. Nei messaggi non accettiamo pixel, moduli o strumenti di tracciamento del partner.</li></ul>
<h2>Proponi una collaborazione</h2>
<p>Indica la tua organizzazione, il servizio, la pagina e il periodo che ti interessano. Valutiamo ogni proposta prima di concordare contenuto, durata e compenso. Non garantiamo un numero di visualizzazioni o di contatti.</p>
<p><a class="btn bott grande" href="mailto:${esc(CFG.email)}?subject=${encodeURIComponent('Sponsorizzazione su Spicci')}&amp;body=${encodeURIComponent('Organizzazione\n\nServizio proposto\n\nPagina di interesse\n\nPeriodo desiderato\n\nSito web\n')}" rel="noreferrer">Scrivi a Spicci</a></p>
<p>Si apre la tua app di posta. Usa solo dati di lavoro, senza inviare informazioni o documenti di chi cerca un bonus. Leggi l’<a href="privacy.html">informativa privacy</a>.</p>
<h2>Se usi Spicci per cercare un bonus</h2>
<p>${statoSponsor} Il servizio resta gratuito qualunque sia la tua scelta. Puoi controllare le opzioni da <button type="button" class="linkbtn" data-preferenze-cookie>Preferenze cookie</button>.</p></div>`;
  return pagina({titolo:'Diventa sponsor di Spicci',descr:'Proponi una sponsorizzazione sulle pagine pubbliche di Spicci. Il catalogo resta indipendente e i profili dei cittadini restano privati.',corpo,canon:BASE+'pubblicita.html',briciole:[[CFG.nome,''],['Sponsorizzazioni',null]]});
}

function paginaPrivacy() {
  const corpo = `${testata('Informativa privacy', 'Versione del 15 dicembre 2026. Regolamento UE 2016/679, articoli 13 e 14.')}
<div class="corpo"><p>Puoi consultare Spicci senza creare un account. Le risposte per suggerire i bonus restano nel browser. <b>Statistiche ${statoStat}. ${statoSponsor}</b></p>
<h2>Titolare del trattamento</h2><p>${esc(CFG.titolare)}${CFG.piva ? ', P. IVA ' + esc(CFG.piva) : ''}. Puoi scriverci a ${MAIL}.</p>
<h2>1. Ricerca e profilo</h2><p>Puoi sfogliare il catalogo senza compilare il profilo. Se chiedi suggerimenti, il browser confronta le misure con età e territorio ed eventualmente con lavoro, famiglia, ISEE e situazioni personali che scegli di indicare. Le risposte, i preferiti e le attività spuntate sono conservati nel browser per ritrovarli quando torni. Questa funzione serve a fornire il servizio che chiedi. Le indicazioni sono orientative e non decidono l’accesso ad alcuna prestazione.</p>
<p>Per eliminarli apri <a href="./?v=profilo">Profilo</a> e premi “Cancella i dati salvati”. Se il dispositivo è condiviso, elimina il profilo dopo l’uso. Puoi omettere le informazioni sulla salute. Non inviare certificati, documenti o credenziali.</p>
<h2>2. Statistiche web: ${statoStat}</h2>
${abilita ? `<p>Solo col consenso (art. 6.1.a GDPR) usiamo <b>Google Analytics 4</b>, servizio di Google Ireland Limited, per contare visite, pagine viste e clic verso i siti degli enti, e capire come migliorare il servizio. Google agisce come responsabile del trattamento per nostro conto.</p>
<p>Google Analytics si attiva solo sulle pagine pubbliche del sito (schede dei bonus, Regioni, Comuni, temi, scadenze) e mai nella schermata dell’app dove compili il profilo, né nell’app installata. Inviamo l’indirizzo della pagina senza parametri, il titolo della pagina e alcuni eventi prestabiliti (pagina vista, clic verso un ente, contatto Pro). Non inviamo le risposte del profilo, l’ISEE, il Comune, l’età o le parole cercate. Google Analytics 4 non registra né conserva gli indirizzi IP; Google Signals e la personalizzazione degli annunci sono disattivati.</p>
<p>I dati sugli eventi sono conservati da Google fino a 14 mesi. Google può trattare dati negli Stati Uniti; per questi trasferimenti si basa sull’EU-U.S. Data Privacy Framework e sulle clausole contrattuali tipo. Il browser conserva la tua scelta per sei mesi.</p>
<p>Rifiutare non limita il servizio. Puoi revocare il consenso da “Preferenze cookie” in qualsiasi momento: la revoca blocca i nuovi invii e cancella i cookie di Google Analytics da questo browser, senza modificare la liceità dei trattamenti precedenti. Dettagli nella <a href="cookie.html">cookie policy</a> e nelle <a href="https://policies.google.com/technologies/partner-sites?hl=it" rel="noreferrer">informazioni di Google sull’uso dei dati</a>.</p><p><button class="bott" type="button" data-preferenze-cookie>Gestisci le preferenze</button></p>` : '<p>Le statistiche facoltative sono disattivate. Il sito non usa strumenti di statistica né di profilazione pubblicitaria.</p>'}
<h2>3. Pubblicità e vendita di dati</h2>${infoSponsor}<p>Non vendiamo profili, risposte, preferiti, identificativi dei visitatori o elenchi di contatti. L’eventuale presentazione dei risultati del progetto a potenziali partner o acquirenti è limitata a riepiloghi anonimi che non consentano di identificare persone.</p>
<h2>4. Contatti via email</h2><p>Se ci scrivi, usiamo il tuo indirizzo e il contenuto del messaggio solo per risponderti. Per le richieste precontrattuali rispondiamo su tua iniziativa (art. 6.1.b GDPR). Per le altre comunicazioni valutiamo il nostro legittimo interesse a rispondere (art. 6.1.f GDPR). Conserviamo i messaggi per il tempo necessario a gestire la richiesta, e comunque non oltre 24 mesi.</p>
<h2>5. Dati tecnici dell'hosting</h2><p>GitHub Pages ospita il sito e registra l’indirizzo IP per sicurezza anche se rifiuti le statistiche. Per la sicurezza del servizio la base giuridica è il legittimo interesse (art. 6.1.f GDPR).</p>
<p>Il gestore dell’hosting riceve la richiesta della pagina che apri. I siti degli enti che visiti tramite i link di Spicci trattano i dati in base alle loro informative.</p>
<h2>Destinatari e trasferimenti</h2><p>Per le rispettive attività possono intervenire il fornitore di hosting, il gestore della posta in caso di contatto${abilita ? ' e Google Ireland Limited per le statistiche, solo con il consenso' : ''}. Alcuni servizi possono comportare trattamenti fuori dallo Spazio economico europeo. Consulta le <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" rel="noreferrer">informazioni sui trasferimenti di GitHub</a>. Puoi chiedere al titolare dettagli sulle garanzie applicabili e una copia delle misure pertinenti.</p>
<h2>I tuoi diritti</h2><p>Puoi chiedere accesso, rettifica, cancellazione, limitazione, portabilità e opposizione, e revocare il consenso in ogni momento da "Preferenze cookie", senza conseguenze sull'uso del sito. Scrivi a ${MAIL}. Puoi anche presentare reclamo al Garante per la protezione dei dati personali (<a href="https://www.garanteprivacy.it" rel="noopener">garanteprivacy.it</a>).</p>
<h2>Minori</h2><p>Il servizio è pensato per persone maggiorenni.</p>
<h2>Modifiche</h2><p>Le nuove versioni di questa informativa sono pubblicate in questa pagina con la data di aggiornamento. Dettagli sui cookie nella <a href="cookie.html">cookie policy</a>.</p></div>`;
  return pagina({ titolo: `Informativa privacy | ${CFG.nome}`, descr: 'Come funziona il profilo locale, le preferenze, i servizi tecnici e i diritti di chi visita Spicci.', canon: `${BASE}privacy.html`, corpo, briciole: [[CFG.nome, ''], ['Privacy', null]] });
}
function paginaCookie() {
  const corpo = `${testata('Cookie e preferenze', 'Versione del 15 dicembre 2026.')}
<article class="corpo sp-policy-page">
<p>Puoi cercare i bonus, salvarli e aprire i bandi anche se rifiuti le statistiche. Le risposte al questionario, compresi l’ISEE e il Comune, restano nel browser. ${statoSponsor}</p>
<section class="pannello" aria-labelledby="titolo-scelte">
<h2 id="titolo-scelte">La tua scelta su questo dispositivo</h2>
<p id="sp-stato-locale" role="status">${abilita?'Le statistiche richiedono la tua autorizzazione.':'Le statistiche sono disattivate.'}</p>
<div class="f-azioni"><button type="button" class="bott" data-preferenze-cookie>Gestisci le preferenze</button><button type="button" class="bott chiaro" id="sp-revoca" hidden>Revoca le statistiche</button></div>
<noscript><p>JavaScript è disattivato. In questa pagina non vengono inviati eventi statistici. Puoi eliminare i dati del sito dal browser.</p></noscript>
</section>
<h2>Che cosa misuriamo</h2>
${abilita?`<p>Se accetti, usiamo <b>Google Analytics 4</b> (Google Ireland Limited) per sapere quante persone usano il sito, quali pagine aprono e quanti clic portano ai siti degli enti. Ci serve per migliorare Spicci.</p>
<dl class="voci-dl"><div><dt>Pagine viste</dt><dd>L’indirizzo e il titolo della pagina pubblica che apri, senza parametri. Mai la schermata del profilo nell’app.</dd></div>
<div><dt>Clic verso gli enti</dt><dd>Un evento “clic verso un ente” quando apri il sito ufficiale di un bonus da una scheda, e “contatto Pro” quando apri l’email di Spicci Pro. Senza il nome del bonus né la destinazione.</dd></div>
<div><dt>Misurazione automatica di Google</dt><dd>Google Analytics può registrare anche scorrimento della pagina e clic verso altri siti. Provenienza della visita (per esempio un motore di ricerca), tipo di dispositivo e browser, Paese e città approssimativi.</dd></div></dl>
<p>Google Signals e la personalizzazione degli annunci sono disattivati, e Google Analytics 4 non conserva gli indirizzi IP. Nessuna statistica nell’app installata, nella schermata del profilo, nelle pagine su cookie, privacy e termini o nella pagina di errore.</p>`:'<p>Il sito non usa strumenti di statistica. Le statistiche sono disattivate.</p>'}
<h2>Che cosa rimane nel browser</h2>
<p>Spicci usa soprattutto la memoria locale del dispositivo e la cache. Questi strumenti, come i cookie, possono conservare informazioni tra una visita e l’altra. Puoi rimuoverle dalle impostazioni del browser.</p>
<dl class="voci-dl">
<div><dt>Profilo e preferiti</dt><dd>Se li usi, <code>contochiaro-profilo-v3</code> e <code>spicci-miei-v1</code> conservano risposte, preferiti e passaggi spuntati fino alla cancellazione. Da <a href="./?v=profilo">Profilo</a> scegli “Cancella i dati salvati”.</dd></div>
<div><dt>Avvio e uso offline</dt><dd><code>spicci-app</code> riconosce l’app per la sessione della scheda. <code>spicci-ultima</code> ricorda il giorno dell’ultima visita, per mostrarti le novità arrivate nel frattempo. Se cerchi per un’altra persona, <code>contochiaro-profilo-v3-mio</code> tiene da parte il tuo profilo finché non torni al tuo. <code>cc_ioshint</code> ricorda che hai chiuso il suggerimento di installazione fino alla cancellazione. La cache <code>spicci-*</code> conserva le risorse del sito fino all’aggiornamento o alla rimozione.</dd></div>
${abilita?`<div><dt>Scelta tecnica</dt><dd><code>spicci-consenso</code> ricorda accettazione o rifiuto, data, versione dell’informativa e servizio per sei mesi su questo browser. Alla prima richiesta, chiudere con la X o con Esc lascia disattivate le opzioni ancora da scegliere.</dd></div>
<div><dt>Google Analytics (statistiche facoltative)</dt><dd>Solo dopo il consenso, i cookie <code>_ga</code> e <code>_ga_*</code> di Google distinguono un browser dall’altro per contare le visite. Durano fino a 2 anni, ma li cancelliamo alla revoca o alla scadenza della tua scelta.</dd></div>`:''}
${sponsor?'<div><dt>Sponsor facoltativi</dt><dd><code>spicci-sponsor</code> ricorda per sei mesi la scelta separata, la data e la versione della campagna. Puoi modificarla dalle preferenze.</dd></div>':''}
</dl>
<h2>Come cambiare idea</h2>
<p>Apri “Preferenze cookie” in fondo a qualsiasi pagina. Se revochi il consenso, interrompi i nuovi invii da quel browser e cancelliamo i cookie di Google Analytics. Rimane il rifiuto per ricordare la scelta. La revoca non modifica i totali già elaborati e non incide sulla liceità dei trattamenti precedenti.</p>
<p>Se cancelli tutti i dati del sito, perdi anche il profilo e le preferenze. Se il browser segnala Global Privacy Control o impedisce di salvare la scelta, la misurazione resta sospesa.</p>
<h2>Sponsor e siti esterni</h2>${infoSponsor}
<p>Non vendiamo profili, recapiti o ricerche individuali. Il consenso alle statistiche non autorizza pubblicità personalizzata. Quando segui un link si applica l’informativa del sito di destinazione.</p>
<p>Il sito è ospitato su GitHub Pages. GitHub registra l’indirizzo IP per la sicurezza del servizio anche quando rifiuti le statistiche di Spicci. <a href="https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection" rel="noreferrer">Informazioni sull’hosting</a>.</p>
<h2>Contatti e diritti</h2>
<p>Il titolare del trattamento è ${esc(CFG.titolare)}. Per domande o per esercitare i tuoi diritti scrivi a ${MAIL}. Per basi giuridiche, fornitori, trasferimenti e reclami consulta l’<a href="privacy.html">informativa privacy</a>.</p>
<p><a href="https://www.garanteprivacy.it/faq/cookie" rel="noreferrer">Guida del Garante sui cookie</a>, <a href="pubblicita.html">Come funzionano gli sponsor</a></p>
</article>`;
  return pagina({ titolo: `Cookie policy | ${CFG.nome}`, descr: 'Come gestire le preferenze statistiche, il profilo e i dati salvati nel browser da Spicci.', canon: `${BASE}cookie.html`, corpo, briciole: [[CFG.nome, ''], ['Cookie', null]] });
}
function paginaTermini() {
  const corpo = `${testata("Termini d'uso e avvertenze", `Ultimo aggiornamento: ${esc(DATA_IT)}.`)}
<div class="corpo"><p><b>${esc(CFG.nome)} non è un sito della Pubblica Amministrazione</b> e non rappresenta, non è autorizzato da e non agisce per conto di alcun ente pubblico (Unione europea, Stato, INPS, Agenzia delle Entrate, Regioni, Comuni o altri). Non fornisce servizi pubblici e non presenta domande al posto tuo.</p>
<h2>Che cosa fa</h2><p>${esc(CFG.nome)} raccoglie in un unico posto informazioni pubbliche su bonus, contributi e agevolazioni, le riassume in parole semplici e indica per ognuna l'ente responsabile e la pagina ufficiale. In base ai dati che inserisci sul tuo dispositivo, segnala le misure che potrebbero riguardarti.</p>
<h2>Nessuna garanzia</h2><p>"Potresti averne diritto" e "Da verificare" sono indicazioni, non conferme. Requisiti, importi e scadenze sono decisi dagli enti e cambiano spesso: fa fede solo il bando o la pagina ufficiale. Prima di fare domanda verifica sempre sul sito dell'ente, con un CAF o con un patronato. Le date delle misure "In arrivo" sono stime.</p>
<h2>Responsabilità</h2><p>Aggiorniamo il catalogo con cura, ma possono esserci errori o ritardi. ${esc(CFG.nome)} non è responsabile di decisioni prese solo sulla base delle informazioni del sito o dell'app, né di domande non presentate o respinte. Se trovi un errore scrivi a ${MAIL}: lo correggiamo il prima possibile.</p>
<h2>Pubblicità e partner</h2><p>${statoSponsor} Le <a href="pubblicita.html">sponsorizzazioni</a> non modificano i risultati. I link agli enti sono gratuiti. Le informazioni sulle misure si basano sui requisiti dei bandi.</p>
<h2>Uso del servizio</h2><p>Il servizio è gratuito e non richiede registrazione. Puoi usarlo per scopi personali. Non è consentito copiare i contenuti in modo massivo, anche con programmi automatici, per ripubblicarli o rivenderli. Per usi professionali c'è <a href="pro.html">Spicci Pro</a>.</p>
<h2>Contenuti e licenze</h2><p>I diritti sui materiali originali di Spicci sono riservati ai rispettivi titolari. Le informazioni pubbliche, il materiale degli enti e i componenti di terzi restano soggetti alle rispettive condizioni. I testi usano il carattere Inter, il logo DM Sans: ecco le licenze di <a href="inter-license.txt">Inter</a> e di <a href="dm-sans-license.txt">DM Sans</a>.</p>
<h2>Legge applicabile</h2><p>Questi termini sono regolati dalla legge italiana. Restano salvi i diritti che ti riconosce la normativa a tutela dei consumatori.</p></div>`;
  return pagina({ titolo: `Termini d'uso e avvertenze | ${CFG.nome}`, descr: `Termini d'uso di ${CFG.nome}: cosa fa il servizio, limiti, pubblicità e partner, uso dei contenuti.`, canon: `${BASE}termini.html`, corpo, briciole: [[CFG.nome, ''], ['Termini', null]] });
}
// Aiuto, Fonti e Spicci Pro: prima erano scritte a mano. L'elenco delle fonti viene da SITI (index.html) e resta allineato al catalogo.
function paginaAiuto() {
  const corpo = `${testata('Aiuto')}
<div class="corpo"><h2 style="margin-top:0">Da dove comincio?</h2>
<p>Per vedere le misure attive senza compilare il profilo, apri <a href="./?v=tutti">Tutti i bonus aperti</a>. Cerca per argomento, luogo o ente.</p>
<p>Per una <a href="./?v=profilo">ricerca personalizzata</a> scrivi Comune ed età. Se preferisci puoi indicare solo la Regione. Tocca le situazioni che ti riguardano e premi “Scopri i bonus per me”.</p>
<p>In “Affina la ricerca” puoi aggiungere lavoro, famiglia e ISEE. Puoi anche scegliere “Non lo conosco”.</p>
<h2>Come leggo una scheda?</h2>
<ul class="segni"><li>${buco('pieno')}<span><b>Buco pieno</b>: è aperto, oppure potresti averne diritto.</span></li><li>${buco('mezzo')}<span><b>Buco a metà</b>: da verificare. Manca un dato, di solito l’ISEE.</span></li><li>${buco()}<span><b>Buco vuoto</b>: in arrivo. La domanda non si può ancora fare.</span></li></ul>
<p>Il colore indica l’argomento: rosa per la famiglia, celeste per la casa, arancio per le imprese, e così via. La moneta dice di quale Regione è il bonus.</p>
<h2>Domande frequenti</h2>
<h3>Serve un account?</h3><p>No. Le risposte al profilo restano nel browser sul dispositivo. Consulta la <a href="privacy.html">pagina sulla privacy</a> per i dati tecnici e gli altri trattamenti.</p>
<h3>Come salvo un bonus?</h3><p>Tocca “Salva” sulla scheda. Lo ritrovi in “Sezioni”, alla voce “I miei bonus”, dove puoi anche spuntare le cose già fatte.</p>
<h3>Come elimino le risposte?</h3><p>In fondo a “Profilo”, “Cancella i dati salvati” elimina il profilo e i bonus salvati da questo browser. Le preferenze sui cookie si gestiscono separatamente.</p>
<h3>Non trovo il mio Comune</h3><p>Scegli la tua Regione per vedere gli aiuti nazionali e regionali. Il catalogo copre solo una parte dei bandi comunali. Controlla anche il sito del tuo Comune.</p>
<h3>Riceverò l’importo indicato?</h3><p>Spicci suggerisce misure possibili. Controlla requisiti, scadenze ed eventuali limiti di fondi sul sito dell’ente, che valuta la domanda.</p>
<h2>Installare Spicci</h2>
<h3>Android e computer</h3><p>Apri Spicci in Chrome o Edge. Se è disponibile, premi “Installa” o usa l’opzione di installazione nel menu del browser.</p>
<h3>iPhone e iPad</h3><p>Apri Spicci in Safari. Tocca “Condividi”, poi “Aggiungi alla schermata Home”.</p>
<h2>Contatti</h2><p>Per segnalare un errore, suggerire un bonus o qualsiasi domanda scrivi a ${MAIL}. Rispondiamo entro pochi giorni.</p></div>
${cta('./')}`;
  return pagina({ titolo: `Aiuto e contatti | ${CFG.nome}`, descr: 'Come trovare e salvare un bonus, aggiornare il profilo, installare Spicci sul telefono e segnalare dati da correggere.', canon: `${BASE}aiuto.html`, corpo, briciole: [[CFG.nome, ''], ['Aiuto', null]] });
}
function paginaFonti() {
  const RINOMINA = { 'Regioni e ACI': 'ACI' }, visti = new Set();
  const siti = S.SITI.map(([n, u]) => [RINOMINA[n] || n, u]).filter(([n]) => !/^Region[ei] .* e |^Regioni e /.test(n) && !visti.has(n) && visti.add(n)).sort((a, b) => a[0].localeCompare(b[0], 'it'));
  const reg = siti.filter(([n]) => /^(Regione|Provincia autonoma) /.test(n));
  const loc = siti.filter(([n]) => /^(Comune di|Roma Capitale|Milano Abitare|Trieste Educazione|Città metropolitana|Unione Rubicone)/.test(n));
  const altri = siti.filter((x) => !reg.includes(x) && !loc.includes(x));
  const lista = (L) => `<ul class="fonti-lista">${L.map(([n, u]) => `<li><a href="${esc(u)}" rel="noopener" target="_blank">${esc(n)}</a></li>`).join('')}</ul>`;
  const corpo = `${testata('Fonti ufficiali', "Le informazioni di Spicci vengono dai siti degli enti che gestiscono ogni misura: Unione europea, ministeri, INPS, Agenzia delle Entrate, Regioni, Province autonome e Comuni. Ogni scheda indica l'ente responsabile e, quando c'è, il link alla sua pagina ufficiale. Fa sempre fede il bando pubblicato dall'ente.")}
<div class="corpo"><p class="note"><b>Spicci non è un sito della Pubblica Amministrazione</b> e non rappresenta nessun ente pubblico.</p>
<h2>Enti, agenzie e portali di settore</h2>${lista(altri)}
<h2>Regioni e Province autonome</h2>${lista(reg)}
<h2>Comuni e agenzie locali</h2>${lista(loc)}
<p>Il link alla pagina precisa di ogni bonus si trova nella sua scheda. Per segnalare una fonte errata scrivi a ${MAIL}.</p></div>
${cta('./')}`;
  return pagina({ titolo: `Fonti ufficiali | ${CFG.nome}`, descr: 'Consulta le fonti pubbliche delle schede Spicci, dagli enti nazionali ai bandi delle Regioni e dei Comuni.', canon: `${BASE}fonti.html`, corpo, briciole: [[CFG.nome, ''], ['Fonti', null]] });
}
function paginaPro() {
  const corpo = `<div class="testata vuota"><p class="etichette"><span>${buco()}In preparazione</span></p>${h1('Spicci Pro')}<p class="guida-testo">Spicci è gratuita per i cittadini e si usa senza registrazione. Stiamo preparando Spicci Pro per chi consulta il catalogo per lavoro.</p></div>
<div class="corpo"><h2>Funzioni previste per CAF, patronati e consulenti</h2><ul><li>Ricerca dei bonus per ogni cliente: inserisci il profilo e vedi cosa può chiedere, tra misure di Stato, Regioni e Comuni.</li><li>Avvisi quando apre o sta per chiudere un bando che riguarda i tuoi clienti.</li><li>Scheda da stampare o inviare al cliente, con il link alla pagina ufficiale e i documenti da preparare.</li><li>Sezione imprese e partite IVA: incentivi, bandi regionali e delle Camere di commercio.</li></ul>
<h2>Funzioni previste per enti e aziende</h2><ul><li>Spicci con il vostro nome e i vostri colori, da offrire a cittadini, iscritti o dipendenti (welfare aziendale).</li><li>I bandi del vostro ente sempre in evidenza e aggiornati.</li><li>Nessun dato personale degli utenti raccolto o ceduto.</li></ul>
<h2>Vuoi provarlo per primo?</h2><p>Il servizio è in preparazione: prezzi e data di partenza non sono ancora definiti. Scrivici chi sei e cosa ti servirebbe: ti contattiamo quando apre la prova.</p>
<p><a class="cta bott grande" href="mailto:${esc(CFG.email)}?subject=${encodeURIComponent('Spicci Pro - vorrei saperne di più')}">Scrivici per l’accesso anticipato</a></p><p>Usiamo la tua email solo per risponderti. Vedi l'<a href="privacy.html">informativa privacy</a>.</p>
<h2>Vuoi sostenere Spicci?</h2><p>Puoi <a href="pubblicita.html">proporre una sponsorizzazione</a> sulle pagine pubbliche del sito. Il catalogo resta indipendente.</p></div>`;
  return pagina({ titolo: `Spicci Pro per professionisti, enti e aziende | ${CFG.nome}`, descr: 'Spicci resta gratis per i cittadini. Spicci Pro è la versione per CAF, patronati, commercialisti, consulenti, Comuni e aziende.', canon: `${BASE}pro.html`, corpo, briciole: [[CFG.nome, ''], ['Per professionisti', null]] });
}
function pagina404() {
  const corpo = `<div class="testata vuota"><h1 class="titolone">Pagina non trovata</h1><p class="guida-testo">Questa pagina non esiste più o è stata spostata. Il bando potrebbe essere stato chiuso o aver cambiato nome.</p></div>
<div class="scelte"><a class="scelta c-famiglia" href="${BASE}bonus/"><b>Tutti i bonus</b><span>Aperti e in arrivo</span></a><a class="scelta c-casa" href="${BASE}temi/"><b>Bonus per tema</b></a><a class="scelta c-salute" href="${BASE}regioni/"><b>Regioni e Comuni</b></a><a class="scelta c-impresa" href="${BASE}scadenze.html"><b>Bonus in scadenza</b></a><a class="scelta" style="--c:var(--oro)" href="${BASE}"><b>Trova quelli per te</b><span>Bastano il Comune e l’età</span></a></div>`;
  return pagina({ titolo: `Pagina non trovata | ${CFG.nome}`, descr: 'Pagina non trovata.', canon: null, corpo, assoluto: true, noindex: true });
}

// ---------- file tecnici ----------
const sitoConfig = () => `/* Generato da strumenti/genera-pagine.mjs a partire da strumenti/sito.json: non modificare a mano. */\nwindow.SPICCI_CONFIG=${JSON.stringify({ aggiornato: DATA_IT, base: BASE, statistiche: abilita ? endpoint : '', criterio: versioneConsenso, sponsor })};\n`;
const robots = () => `User-agent: *\nAllow: /\n\nSitemap: ${BASE}sitemap.xml\n`;
const adsTxt = () => `google.com, ${CFG.adsense.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`;

function sitemap() {
  const u = (p, f, pr) => { if (!IMPRONTE[p]) throw new Error('Pagina della sitemap senza impronta: ' + p); return `  <url><loc>${BASE}${p}</loc><lastmod>${IMPRONTE[p][1]}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority></url>`; };
  const righe = [u('', 'daily', '1.0'), u('bonus/', 'daily', '0.9'), u(PAG_ANNO, 'daily', '1.0'), u('regioni/', 'daily', '0.9'), u('scadenze.html', 'daily', '0.8'), u('temi/', 'daily', '0.9'), u('temi/nuovi-bonus.html', 'daily', '0.8'), u('guide/', 'weekly', '0.9'), u('strumenti-utili.html', 'monthly', '0.7'),
    u('fonti.html', 'weekly', '0.5'), u('chi-siamo.html', 'monthly', '0.5'), u('contatti.html', 'yearly', '0.4'), u('aiuto.html', 'monthly', '0.4'), u('pro.html', 'monthly', '0.5'),
    u('pubblicita.html', 'monthly', '0.4'), u('privacy.html', 'yearly', '0.2'), u('cookie.html', 'yearly', '0.2'), u('termini.html', 'yearly', '0.2')];
  for (const G of GUIDE) righe.push(u(`guide/${G.slug}.html`, 'weekly', '0.9'));
  for (const T of TEMI) righe.push(u(`temi/${T.slug}.html`, 'daily', '0.9'));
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
for (let y = 2027; y < AP; y++) atteso.set(P(`bonus-${y}.html`), rimandoAnno(y));
atteso.set(P('scadenze.html'), paginaScadenze());
atteso.set(P('strumenti-utili.html'), paginaStrumenti());
atteso.set(P('temi', 'index.html'), paginaTemi());
atteso.set(P('guide', 'index.html'), paginaGuide());
for (const G of GUIDE) atteso.set(P('guide', G.slug + '.html'), paginaGuida(G));
atteso.set(P('temi', 'nuovi-bonus.html'), paginaNuovi());
for (const T of TEMI) atteso.set(P('temi', T.slug + '.html'), paginaTema(T));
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
// Lo stesso per l'anno nei link "Bonus 2027" dell'app.
for (const f of ['index.html', 'sw.js']) atteso.set(P(f), fs.readFileSync(P(f), 'utf8').replace(/spicci\.css\?v=[a-f0-9]+/g, `spicci.css?v=${VER_CSS}`).replace(/(href="bonus-)20\d\d(\.html"[^>]*>(?:<b>)?Bonus )20\d\d/g, `$1${AP}$2${AP}`));

// Giorno in cui ogni pagina è cambiata davvero: conta il contenuto (titolo, descrizione, testi e link di <main>), non il piè di pagina, le versioni dei file
// o la grafica (classi, stili, disegni): cambiare un carattere o un colore non è un aggiornamento.
// Google si fida di lastmod solo se è vero, e l'avviso ai motori (strumenti/avvisa-motori.mjs) manda solo gli indirizzi con l'impronta cambiata.
const F_IMPRONTE = P('strumenti', 'impronte.json');
const VECCHIE = fs.existsSync(F_IMPRONTE) ? JSON.parse(fs.readFileSync(F_IMPRONTE, 'utf8')) : {};
const sostanza = (f, h) => { const c = /<main>([\s\S]*?)<\/main>/.exec(h); return (c && f !== P('index.html') ? [/<title>([\s\S]*?)<\/title>/.exec(h)[1], (/<meta name="description" content="([^"]*)"/.exec(h) || [])[1], c[1].replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/ (?:class|style|aria-hidden)="[^"]*"/g, '').replace(/<\/?span>/g, '')].join('\n') : h).replace(/\?v=[a-f0-9]+/g, ''); };
const IMPRONTE = {};
for (const [f, h] of [...atteso].sort(([a], [b]) => (a < b ? -1 : 1))) {
  if (!f.endsWith('.html') || f === P('404.html') || /http-equiv="refresh"/.test(h)) continue;
  const p = path.relative(ROOT, f).split(path.sep).join('/').replace(/(^|\/)index\.html$/, '$1'), i = impronta(sostanza(f, h)), v = VECCHIE[p];
  IMPRONTE[p] = v && v[0] === i ? v : [i, DATA_ISO];
  atteso.set(f, h.replace('@@MODIFICATA@@', IMPRONTE[p][1]));
}
atteso.set(F_IMPRONTE, '{\n' + Object.entries(IMPRONTE).map(([p, v]) => `${JSON.stringify(p)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n');
atteso.set(P('sitemap.xml'), sitemap());

const cartelle = ['bonus', 'regioni', 'comuni', 'temi', 'guide'];
const presenti = cartelle.flatMap((d) => (fs.existsSync(P(d)) ? fs.readdirSync(P(d)).filter((f) => f.endsWith('.html')).map((f) => P(d, f)) : []));
if (!CFG.adsense && fs.existsSync(P('ads.txt'))) presenti.push(P('ads.txt'));
presenti.push(...fs.readdirSync(ROOT).filter((f) => /^[a-f0-9]{32}\.txt$/.test(f)).map((f) => P(f)));
const daTogliere = presenti.filter((f) => !atteso.has(f));
const diversi = [...atteso].filter(([f, c]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== c).map(([f]) => f);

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

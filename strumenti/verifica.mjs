// Verifica automatica del catalogo di Spicci.
// Uso: node strumenti/verifica.mjs   (dalla cartella principale del repository)
// Esce con codice 1 se trova un errore: in quel caso NON si pubblica.
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

const MIN_ATTIVI = 110;   // soglie anti-cancellazione: alzale solo di proposito
const MIN_ARRIVO = 80;

const html = fs.readFileSync('index.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
const errori = [];
const avvisi = [];

if (/prototipo/i.test(html)) errori.push('La parola "prototipo" compare in index.html');
if (!/const V='spicci-\d{4}-\d{2}-\d{2}[a-z]?'/.test(sw)) errori.push("sw.js: versione V mancante o in formato errato (atteso spicci-AAAA-MM-GG + lettera)");

const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.error('Script principale non trovato'); process.exit(1); }
let js = m[1];
const fine = js.lastIndexOf('})');
const esporta = "\n;globalThis.__S={ATTIVI:ATTIVI,ARRIVO:ARRIVO,NEWS:NEWS,SITI:SITI,LOC:LOC,REGIONI:REGIONI,match:match,urlFor:urlFor,profilo:profilo,gruppoDi:gruppoDi,BISOGNI:BISOGNI,paginaDi:paginaDi,save:save,rileggi:function(){ return profilo=read(); },disegna:function(){ QUANTE=1e6; renderAll(); renderMiei(); REGIONI.forEach(function(r){ apriRegione(r); }); },apri:function(x){ return dettagli(x,match(x)); },riguarda:riguarda,riservata:riservata,generali:function(){ return {a:GEN_A,f:GEN_F}; },contaAiuti:function(){ return contaAiuti(read()); },CHECKS:CHECKS,apre:apre,valuta:valuta,leggi:function(){ return read(); }};\n";
js = js.slice(0, fine) + esporta + js.slice(fine);

function mk() {
  return { value: '', checked: false, hidden: false, textContent: '', children: [], className: '', style: {}, type: '', attrs: {}, dataset: {},
    appendChild(c) { this.children.push(c); return c; }, addEventListener() {}, removeEventListener() {}, setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k]; }, reset() {}, focus() {}, scrollIntoView() {}, querySelector() { return mk(); }, querySelectorAll() { return []; },
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } };
}

function carica(profilo) {
  const els = {}, scritti = {};
  const ctx = {
    console, Intl, JSON, Math, Date, Number, String, Array, Object, RegExp, setTimeout() {}, clearTimeout() {},
    document: { getElementById: (i) => els[i] || (els[i] = mk()), createElement: () => mk(), createTextNode: (t) => ({ textContent: t }),
      querySelectorAll: () => [], querySelector: () => mk(), addEventListener() {}, body: mk(), documentElement: mk() },
    window: { scrollTo() {}, addEventListener() {}, location: { search: '', hash: '' }, matchMedia: () => ({ matches: false, addEventListener() {} }) },
    location: { search: '', hash: '' },
    navigator: { userAgent: 'node' },
    localStorage: { getItem: () => (profilo ? JSON.stringify(profilo) : null), setItem(k, v) { scritti[k] = v; }, removeItem() {} },
    URLSearchParams,
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(js, ctx, { filename: 'index.html<script>' });
  ctx.__S.scritti = scritti; ctx.__S.campo = (i) => els[i];
  ctx.__S.testi = () => { const t = [], gira = (n) => { if (!n) return; if (n.textContent) t.push(String(n.textContent)); (n.children || []).forEach(gira); }; Object.values(els).forEach(gira); return t; };
  return ctx.__S;
}

let S;
try { S = carica(null); } catch (e) { console.error('ERRORE: lo script non si esegue:', e.message); process.exit(1); }

const regioni = new Set(S.REGIONI);
const territori = new Set([...S.REGIONI, ...Object.keys(S.LOC)]);
const chiavi = new Set();
const fuga = /===|!==|undefined|NaN|\$\{|\bp\.[a-z]+/;

function controllaVoce(x, i, lista, campi) {
  const id = `${lista}[${i}] "${x && x.t}"`;
  for (const c of campi) if (typeof x[c] !== 'string' || !x[c].trim()) errori.push(`${id}: campo "${c}" mancante o vuoto`);
  for (const c of campi) if (typeof x[c] === 'string' && fuga.test(x[c])) errori.push(`${id}: testo sospetto nel campo "${c}": ${x[c].slice(0, 80)}`);
  if (x.m !== undefined && typeof x.m !== 'function') errori.push(`${id}: m non è una funzione`);
  if (x.z !== undefined && !territori.has(x.z)) errori.push(`${id}: territorio z="${x.z}" sconosciuto (né Regione né Comune in LOC)`);
  if (x.u !== undefined && (typeof x.u !== 'string' || !/^https:\/\/[^\s"']+\.[a-z]{2,}\//i.test(x.u) )) errori.push(`${id}: link u non valido (serve https://… alla pagina precisa del bonus): ${x.u}`);
  if (typeof x.u === 'string') { try { const U = new URL(x.u); if (U.pathname.replace(/\//g, '').length < 3 && !U.search) errori.push(`${id}: il link u porta alla home dell'ente, serve la pagina precisa: ${x.u}`); } catch (e) { errori.push(`${id}: link u non leggibile: ${x.u}`); } }
  if (x.n !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(x.n))) errori.push(`${id}: campo n non valido (serve la data AAAA-MM-GG): ${x.n}`);
  if (x.v !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(x.v))) errori.push(`${id}: campo v non valido (serve la data AAAA-MM-GG dell'ultima verifica): ${x.v}`);
  if (x.k !== undefined && (typeof x.k !== 'string' || !/^[a-z0-9]+(\|[a-z0-9]+)*$/.test(x.k))) errori.push(`${id}: campo k non valido: ${x.k}`);
  const k = lista + '|' + x.t + '|' + (x.z || '');
  if (chiavi.has(k)) errori.push(`${id}: voce duplicata`); chiavi.add(k);
}

S.ATTIVI.forEach((x, i) => {
  controllaVoce(x, i, 'ATTIVI', ['t', 'c', 'a', 'r', 'todo', 'e', 's']);
  // Le voci locali (con z) devono avere un link ufficiale; quelle generiche ("Regioni e Comuni") possono non averlo.
  if (x.e && !S.urlFor(x.e)) (x.z ? errori : avvisi).push(`ATTIVI[${i}] "${x.t}": nessun link ufficiale per l'ente "${x.e}" (aggiungilo a SITI)`);
});
S.ARRIVO.forEach((x, i) => controllaVoce(x, i, 'ARRIVO', ['t', 'c', 'a', 'w', 'r']));
// Ordine, gruppi e riassunti (dall'1/1/2027): `tu` tutele di base, `top` posto in classifica, `b` riassunto di due righe scritto a mano.
{
  const posti = new Map(), cifre = (t) => (String(t).match(/\d[\d.,]*\d|\d/g) || []);
  for (const [lista, L] of [['ATTIVI', S.ATTIVI], ['ARRIVO', S.ARRIVO]]) L.forEach((x, i) => {
    const id = `${lista}[${i}] "${x.t}"`;
    if (x.tu !== undefined && x.tu !== 0 && x.tu !== 1) errori.push(`${id}: tu può essere solo 1 (tutela di base) o 0 (ha dir:1 ma è un aiuto da chiedere)`);
    if (x.tu === 0 && !x.dir) errori.push(`${id}: tu:0 serve solo insieme a dir:1`);
    if (x.tu === 1 && x.z) errori.push(`${id}: una misura locale sta tra gli aiuti di Regioni e Comuni, togli tu:1`);
    if (x.top !== undefined) { const g = S.gruppoDi(x), k = g + x.top; if (!Number.isInteger(x.top) || x.top < 1 || x.top > 30 || x.z) errori.push(`${id}: top non valido (numero da 1 a 30, solo misure nazionali)`); if (posti.has(k)) errori.push(`${id}: top:${x.top} è già di "${posti.get(k)}"`); posti.set(k, x.t); }
    if (x.b !== undefined) {
      if (typeof x.b !== 'string' || x.b.length < 20 || x.b.length > 125 || fuga.test(x.b)) errori.push(`${id}: riassunto b non valido (da 20 a 125 caratteri)`);
      // Un numero nel riassunto deve esserci anche nella scheda: se cambia un importo, il riassunto non resta indietro.
      const tutti = new Set(cifre([x.a, x.r, x.todo, x.s, x.w].join(' ')));
      for (const n of cifre(x.b)) if (!tutti.has(n)) errori.push(`${id}: il riassunto b cita ${n}, che non c'è nella scheda`);
    }
  });
  const G = S.ATTIVI.reduce((o, x) => { const g = S.gruppoDi(x); o[g] = (o[g] || 0) + 1; return o; }, {});
  for (const g of ['bonus', 'locali', 'tutele']) if (!G[g]) errori.push(`Nessuna misura attiva nel gruppo "${g}"`);
  console.log(`Gruppi: ${G.bonus} bonus e contributi, ${G.locali} di Regioni e Comuni, ${G.tutele} tutele di base.`);
}
S.NEWS.forEach((x, i) => {
  for (const c of ['d', 't', 'p', 'src']) if (typeof x[c] !== 'string' || !x[c].trim()) errori.push(`NEWS[${i}] "${x.t}": campo "${c}" mancante`);
  if (x.reg && !regioni.has(x.reg)) errori.push(`NEWS[${i}]: regione "${x.reg}" sconosciuta`);
});
// Novità dell'anno (dal 23/12/2026): campo an:<anno> nel catalogo e stato della legge di bilancio in strumenti/manovra.json, mostrati in bonus-<anno>.html.
let ANNO_NOVITA = 0;
{
  let man = null;
  try { man = JSON.parse(fs.readFileSync('strumenti/manovra.json', 'utf8')); } catch (e) { errori.push('strumenti/manovra.json mancante o non valido: ' + e.message); }
  if (man) {
    ANNO_NOVITA = man.anno;
    for (const c of ['titolo', 'testo', 'breve', 'fonte', 'link']) if (typeof man[c] !== 'string' || (c !== 'breve' && !man[c].trim())) errori.push(`manovra.json: campo "${c}" mancante`);
    if (!Number.isInteger(man.anno) || typeof man.legge !== 'boolean' || !/^https:\/\//.test(man.link || '')) errori.push('manovra.json: anno deve essere un numero, legge true o false, link un indirizzo https');
    const oggi = (sw.match(/spicci-(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
    if (!man.legge && oggi >= `${man.anno}-01-02` && /31 dicembre/.test(man.testo)) errori.push(`manovra.json dice che la manovra ${man.anno} non è ancora legge, ma siamo al ${oggi}: controlla la Gazzetta Ufficiale e segui il punto 2b della procedura in CLAUDE.md`);
    if (man.legge && /non è ancora legge/i.test(man.titolo)) errori.push('manovra.json: legge è true ma il titolo dice che non è ancora legge');
    S.ARRIVO.forEach((x, i) => {
      const seApprovato = /se approvat/i.test(x.w);
      if (man.legge && x.an === man.anno && seApprovato) errori.push(`ARRIVO[${i}] "${x.t}": la manovra è legge, "se approvato" non vale più (aggiorna w o sposta la misura in ATTIVI)`);
      if (!man.legge && x.an === man.anno && !seApprovato) errori.push(`ARRIVO[${i}] "${x.t}": finché la manovra non è legge, w deve dire "se approvato"`);
      if (seApprovato && x.an === undefined) avvisi.push(`ARRIVO[${i}] "${x.t}": dipende dalla manovra ma non ha il campo an: non compare in bonus-${man.anno}.html`);
    });
  }
  for (const [lista, L] of [['ATTIVI', S.ATTIVI], ['ARRIVO', S.ARRIVO]]) L.forEach((x, i) => { if (x.an !== undefined && !(Number.isInteger(x.an) && x.an >= 2027 && x.an < 2100)) errori.push(`${lista}[${i}] "${x.t}": campo an non valido (serve l'anno, es. an:2027): ${x.an}`); });
}
for (const [nome, url] of S.SITI) if (!/^https:\/\//.test(url)) errori.push(`SITI: link non https per "${nome}": ${url}`);

if (S.ATTIVI.length < MIN_ATTIVI) errori.push(`Solo ${S.ATTIVI.length} misure attive (minimo ${MIN_ATTIVI}): possibile cancellazione accidentale`);
if (S.ARRIVO.length < MIN_ARRIVO) errori.push(`Solo ${S.ARRIVO.length} misure in arrivo (minimo ${MIN_ARRIVO}): possibile cancellazione accidentale`);

// Profili di prova: ogni funzione di abbinamento deve girare senza errori e restituire un risultato valido.
const base = { eta: '30', genere: 'f', regione: 'Lombardia', lavoro: 'dipendente', nucleo: '3', figli: '1', isee: '15000', comune: '', affitto: true, compra: false, lavori: true, impresa: true, under3: true, nato: false, animale: false, elettrico: true };
const profili = [
  ['Giovane Savignano', { eta: '24', genere: 'm', regione: 'Emilia-Romagna', lavoro: 'dipendente', nucleo: '1', figli: '0', isee: '14000', comune: 'Savignano sul Rubicone', under3: false, impresa: false }],
  ['Famiglia Milano', { comune: 'Milano' }],
  ['Studente Roma senza ISEE', { eta: '20', regione: 'Lazio', lavoro: 'studente', nucleo: '4', figli: '0', isee: '', comune: 'Roma', affitto: true, under3: false }],
  ['Disoccupato Napoli', { eta: '28', genere: 'm', regione: 'Campania', lavoro: 'disoccupato', comune: 'Napoli', isee: '6000', impresa: true }],
  ['Neo mamma Palermo', { eta: '33', regione: 'Sicilia', lavoro: 'disoccupato', nato: true, comune: 'Palermo', isee: '9000' }],
  ['Pensionato Torino', { eta: '70', genere: 'm', regione: 'Piemonte', lavoro: 'pensionato', nucleo: '2', figli: '0', comune: 'Torino', isee: '20000', under3: false, impresa: false }],
  ['Autonomo Trento', { eta: '40', regione: 'Trentino-Alto Adige', lavoro: 'autonomo', comune: 'Trento', isee: '40000' }],
  ['Famiglia numerosa Bari', { regione: 'Puglia', nucleo: '7', figli: '5', comune: 'Bari', isee: '18000' }],
  ['Valle d\'Aosta senza comune', { regione: "Valle d'Aosta", isee: '' }],
  ['Sardegna Cagliari', { regione: 'Sardegna', comune: 'Cagliari', isee: '12000' }],
  ['Tutte le caselle Bologna', { regione: 'Emilia-Romagna', comune: 'Bologna', figli: '2', nucleo: '4', sfratto: true, mutuo: true, caldaia: true, attesa: true, nato: true, scuola: true, sport: true, solo: true, assumo: true, agri: true, corso: true, uni: true, estero: true, cura: true, disab: true, psico: true, mezzi: true, auto: true, animale: true, trasf: true, docente: true, malattia: true, debiti: true, legale: true, violenza: true, rientro: true }],
  ['Solo il primo passo, Rimini', { eta: '35', genere: '', regione: 'Emilia-Romagna', comune: 'Rimini', lavoro: '', nucleo: '1', figli: '0', isee: '', affitto: false, lavori: false, impresa: false, under3: false, elettrico: false, bisogno: 'casa' }],
  ['Solo Regione, famiglia, Abruzzo', { eta: '41', genere: '', regione: 'Abruzzo', lavoro: '', nucleo: '1', figli: '0', isee: '', affitto: false, lavori: false, impresa: false, under3: false, elettrico: false, bisogno: 'famiglia' }],
  // Dal 2/1/2027 l'età è facoltativa: questi profili si fermano al primo passo, senza dirla.
  ['Senza età, casa, Rimini', { eta: '', genere: '', regione: 'Emilia-Romagna', comune: 'Rimini', lavoro: '', nucleo: '1', figli: '0', isee: '', affitto: false, lavori: false, impresa: false, under3: false, elettrico: false, bisogno: 'casa' }],
  ['Senza età, studente e dipendente, Napoli', { eta: '', regione: 'Campania', comune: 'Napoli', lavoro: 'studente,dipendente', isee: '9000', nucleo: '4', figli: '0', under3: false, mezzi: true, uni: true }],
  ['Caregiver Palermo in attesa', { eta: '34', regione: 'Sicilia', comune: 'Palermo', lavoro: 'disoccupato', figli: '0', isee: '', attesa: true, cura: true, mezzi: true, impresa: false, lavori: false, affitto: false, under3: false }],
];
const sintesi = [];
for (const [nome, over] of profili) {
  let T;
  try { T = carica({ ...base, ...over }); } catch (e) { errori.push(`Profilo "${nome}": l'app va in errore all'avvio: ${e.message}`); continue; }
  let ok = 0, chk = 0, arr = 0;
  // La risposta sulla violenza non si salva mai, e quella rimasta da una versione vecchia si cancella all'apertura: chi guarda il telefono non deve trovarla.
  if (over.violenza) {
    const memoria = () => Object.entries(T.scritti).filter(([k]) => /profilo/.test(k)).map(([, v]) => v).join(' ');
    if (!/"violenza":false/.test(memoria()) || /"violenza":true/.test(memoria()) || T.profilo.violenza) errori.push('La risposta sulla violenza salvata da una versione vecchia resta nella memoria del telefono: va cancellata all\'apertura');
    T.campo('violenza').checked = true; T.save();
    if (/"violenza":true/.test(memoria())) errori.push('La risposta sulla violenza finisce nella memoria del telefono: deve restare solo nella pagina aperta');
    T.profilo = T.rileggi(); // da qui le misure per chi esce dalla violenza si provano come le altre
  }
  T.ATTIVI.forEach((x) => {
    let r; try { r = T.match(x); } catch (e) { errori.push(`Profilo "${nome}": "${x.t}" va in errore: ${e.message}`); return; }
    if (r === null || r === undefined || r === false) return;
    if (typeof r !== 'object' || !['ok', 'check'].includes(r.s) || typeof r.why !== 'string' || fuga.test(r.why)) { errori.push(`Profilo "${nome}": "${x.t}" restituisce un risultato non valido: ${JSON.stringify(r).slice(0, 120)}`); return; }
    r.s === 'ok' ? ok++ : chk++;
  });
  T.ARRIVO.forEach((x) => { if (!x.m) return; try { if (T.riguarda(x)) arr++; } catch (e) { errori.push(`Profilo "${nome}": in arrivo "${x.t}" va in errore: ${e.message}`); } });
  // Ogni sezione dell'app deve disegnarsi per ogni profilo, senza errori e senza parole rotte.
  try { T.disegna(); } catch (e) { errori.push(`Profilo "${nome}": l'app va in errore mentre disegna le sezioni: ${e.message}`); }
  // Anche i dettagli, che nell'app si disegnano solo quando si aprono.
  try { T.ATTIVI.forEach((x) => T.apri(x)); } catch (e) { errori.push(`Profilo "${nome}": l'app va in errore mentre apre i dettagli: ${e.message}`); }
  for (const t of T.testi()) if (/undefined|NaN|\[object/.test(t)) errori.push(`Profilo "${nome}": testo rotto nell'app: "${t.slice(0, 80)}"`);
  sintesi.push(`${nome}: ${ok} sì, ${chk} da verificare, ${arr} in arrivo${T.profilo && T.profilo.loc ? ' (' + T.profilo.loc + ')' : ''}`);
  if (ok + chk === 0) avvisi.push(`Profilo "${nome}": nessuna misura trovata`);
}

// ETÀ FACOLTATIVA (dal 2/1/2027): senza età una misura deve comparire se e solo se vale per almeno un'età tra 18 e 100 anni;
// se vale solo per alcune deve dirlo ("Dipende dall'età", da verificare) e non entrare nel conto degli aiuti sicuri.
for (const [nome, over] of [['Rimini, solo il primo passo', { regione: 'Emilia-Romagna', comune: 'Rimini', lavoro: '', nucleo: '1', figli: '0', isee: '', affitto: false, lavori: false, impresa: false, under3: false, elettrico: false }],
  ['Torino, tante caselle', { regione: 'Piemonte', comune: 'Torino', lavoro: 'studente,dipendente', figli: '2', nucleo: '4', isee: '9000', scuola: true, uni: true, cura: true, mezzi: true, corso: true, assumo: true, debiti: true, legale: true }],
  ['Solo Regione Sicilia, pensionato', { regione: 'Sicilia', comune: '', lavoro: 'pensionato', nucleo: '2', figli: '0', isee: '', impresa: false, under3: false, malattia: true }]]) {
  let T; try { T = carica({ ...base, ...over, eta: '' }); } catch (e) { errori.push(`Età facoltativa, "${nome}": l'app va in errore: ${e.message}`); continue; }
  if (!T.profilo && !T.rileggi()) { errori.push(`Età facoltativa, "${nome}": senza età il profilo non parte`); continue; }
  T.rileggi();
  const senza = T.ATTIVI.map((x) => T.match(x)), attese = T.ARRIVO.map((x) => T.riguarda(x)), conto = T.contaAiuti(), visto = T.ATTIVI.map(() => [0, 0]), sempre = T.ARRIVO.map(() => true);
  for (let e = 18; e <= 100; e++) { T.campo('eta').value = String(e); T.rileggi(); T.ATTIVI.forEach((x, i) => { visto[i][T.match(x) ? 0 : 1]++; }); T.ARRIVO.forEach((x, i) => { if (!T.riguarda(x)) sempre[i] = false; }); }
  let sicuri = 0, eta = 0;
  T.ATTIVI.forEach((x, i) => { const r = senza[i], [si, no] = visto[i];
    if (!r && si) errori.push(`Età facoltativa, "${nome}": "${x.t}" sparisce senza età ma vale per ${si} età`);
    if (r && !si) errori.push(`Età facoltativa, "${nome}": "${x.t}" compare senza età ma non vale a nessuna età`);
    if (r && !!r.eta !== (si > 0 && no > 0)) errori.push(`Età facoltativa, "${nome}": "${x.t}" non dice bene se dipende dall'età`);
    if (r && r.eta && (r.s !== 'check' || !/^Dipende dall’età: vale /.test(r.why))) errori.push(`Età facoltativa, "${nome}": "${x.t}" dipende dall'età ma non lo spiega`);
    if (r && !T.riservata(x)) r.eta ? eta++ : sicuri++; });
  T.ARRIVO.forEach((x, i) => { if (x.m && attese[i] !== sempre[i]) errori.push(`Età facoltativa, "${nome}": in arrivo "${x.t}" è segnata male senza età`); });
  if (conto.n !== sicuri || conto.e !== eta) errori.push(`Età facoltativa, "${nome}": il conto sul pulsante (${conto.n} + ${conto.e}) non torna con l'elenco (${sicuri} + ${eta})`);
  console.log(`  Senza età, ${nome}: ${sicuri} aiuti subito, altri ${eta} dipendono dall'età.`);
}
// MOMENTI DIFFICILI (dal 2/1/2027): debiti, avvocato e violenza stanno in una sezione a parte, mai negli elenchi generali.
{
  const R = S.ATTIVI.filter(S.riservata), g = S.generali();
  if (R.length < 5) errori.push(`Solo ${R.length} misure nella sezione dei momenti difficili: controlla le caselle k (debiti, legale, violenza)`);
  if (g.a.some(S.riservata) || g.f.some(S.riservata) || g.a.length + R.length !== S.ATTIVI.length) errori.push('Una misura dei momenti difficili è finita negli elenchi generali');
  for (const x of [...S.ATTIVI, ...S.ARRIVO]) if (S.riservata(x) && x.tutti) errori.push(`"${x.t}": una misura dei momenti difficili non può avere tutti:1`);
  try {
    const T = carica({ ...base, regione: 'Piemonte', comune: 'Torino', debiti: true, legale: true }); T.campo('violenza').checked = true; T.rileggi(); T.disegna();
    const testi = (n, out = []) => { if (!n) return out; if (n.textContent) out.push(String(n.textContent)); (n.children || []).forEach((c) => testi(c, out)); return out; };
    const titoli = R.map((x) => x.t), qui = R.filter((x) => !x.z || x.z === 'Piemonte' || x.z === 'Comune di Torino').map((x) => x.t);
    for (const id of ['listPerte', 'listTutti', 'listDiritti', 'listPensione', 'listImprese', 'listArrivo', 'regDetail', 'listLampo']) { const v = testi(T.campo(id)); for (const k of titoli) if (v.includes(k)) errori.push(`"${k}" compare in ${id}: le misure dei momenti difficili stanno solo nella loro sezione`); }
    const d = testi(T.campo('listDifficili')); for (const k of qui) if (!d.includes(k)) errori.push(`"${k}" manca nella sezione dei momenti difficili`);
    if (!testi(T.campo('listPerte')).includes('Per il momento che stai passando')) errori.push('Con una casella dei momenti difficili spuntata, "Per te" deve rimandare alla sezione a parte');
  } catch (e) { errori.push('Momenti difficili: l\'app va in errore: ' + e.message); }
}
// PRIMA SCHERMATA E RICERCA (piano del titolare del 2/1/2027): promessa, rassicurazione subito sotto, primo passo con zona e bisogno, secondo chiuso.
{
  const p1 = html.slice(html.indexOf('id="passo1"'), html.indexOf('id="passo2"')), h1 = html.indexOf('<h1>'), sic = html.indexOf('class="sicuro"'), modulo = html.indexOf('<form id="form"');
  if (!p1 || /id="eta"|type="number"/.test(p1) || !/id="comune"/.test(p1) || !/id="bisogni"/.test(p1) || !/id="apri2"/.test(p1)) errori.push('Primo passo della ricerca: solo Comune o Regione e un bisogno, con il secondo passo chiuso (apri2). L\'età sta nel secondo');
  if (!/<button type="submit" class="cta" id="go1">/.test(html)) errori.push('Primo passo della ricerca: il pulsante deve portare subito ai risultati');
  if (!/id="eta"[^>]*>/.test(html) || /id="eta"[^>]*required/.test(html)) errori.push('L\'età deve restare nel secondo passo, facoltativa');
  if (h1 < 0 || sic < h1 || modulo < sic || !/lasciando sul tavolo/.test(html.slice(h1, sic))) errori.push('Prima schermata: la promessa nel titolo e subito sotto la rassicurazione (gratis, risposte sul dispositivo), prima della ricerca');
  if (/Preferisco non dirlo|Non lo dico/.test(html)) errori.push('Etichetta grezza nel modulo: usa “Salta per ora”');
  if (!/<section id="v-difficili" data-riservata="1"/.test(html) || !/id="esci2"/.test(html)) errori.push('Manca la sezione a parte dei momenti difficili, con il segno data-riservata e l\'uscita rapida');
  if (!/if\(hits\.length&&\(utile\|\|mieiLista\(\)\.length\)\)\{ var ra=ricordaApp\(\)/.test(html)) errori.push('L\'invito a installare deve aspettare un bonus utile (dettaglio aperto, sito ufficiale o bonus salvato)');
}
// RICOMPENSA SUBITO (2/1/2027): dopo il primo passo "Per te" propone le situazioni del bisogno scelto e dice che cosa apre ognuna
// (il primo aiuto per nome e quanti sono). Il conto annunciato deve essere quello vero: le stesse misure che compaiono spuntando la casella.
{
  const delicate = ['sfratto', 'debiti', 'legale', 'violenza'];
  for (const [k, B] of Object.entries(S.BISOGNI)) for (const c of B.s) if (delicate.includes(c)) errori.push(`Bisogno "${k}": la casella ${c} è dei momenti difficili e non può stare tra le situazioni proposte`);
  const inv = html.slice(html.indexOf('function invito('), html.indexOf('// LA RICERCA IN DUE PASSI'));
  if (inv.length < 200 || /'(sfratto|debiti|legale|violenza)'/.test(inv)) errori.push('L\'invito a completare non deve proporre le caselle dei momenti difficili');
  if (!/inVetrina\(c,o\.A\)/.test(inv) || !/class="?sblocca|'sblocca'/.test(inv)) errori.push('L\'invito a completare deve dire che cosa apre ogni situazione (apre, inVetrina)');
  const solo1 = { lavoro: '', nucleo: '1', figli: '0', isee: '', affitto: false, lavori: false, impresa: false, under3: false, elettrico: false };
  for (const [nome, over] of [['Bari senza età', { eta: '', regione: 'Puglia', comune: 'Bari' }], ['Milano, 34 anni, ISEE 12.000', { eta: '34', regione: 'Lombardia', comune: 'Milano', isee: '12000' }], ['Solo Regione Veneto, pensionato senza età', { eta: '', regione: 'Veneto', lavoro: 'pensionato' }]]) {
    let T; try { T = carica({ ...base, ...solo1, ...over }); T.rileggi(); } catch (e) { errori.push(`Anteprima, "${nome}": l'app va in errore: ${e.message}`); continue; }
    const g = T.generali().a, prima = g.map((x) => T.match(x)); let aperti = 0;
    for (const c of T.CHECKS) { if (delicate.includes(c) || T.campo(c).checked) continue;
      const A = T.apre(c), nomi = new Set(A.map((a) => a.x.t));
      T.campo(c).checked = true; const q = T.leggi(); T.campo(c).checked = false;
      const veri = g.filter((x, i) => { const r0 = prima[i]; if (r0 && !r0.eta) return false; const r = T.valuta(x, q); return r && !(r.eta && r0); });
      if (veri.length !== A.length || veri.some((x) => !nomi.has(x.t))) errori.push(`Anteprima, "${nome}": per la casella ${c} l'invito annuncia ${A.length} aiuti, ma spuntandola ne compaiono ${veri.length}: una regola legge una risposta in un modo che le dipendenze (DIP) non vedono`);
      if (A.some((a) => T.riservata(a.x))) errori.push(`Anteprima, "${nome}": la casella ${c} annuncia una misura dei momenti difficili`);
      aperti += A.length; }
    if (!aperti) errori.push(`Anteprima, "${nome}": nessuna situazione apre aiuti, l'invito resterebbe vuoto`);
  }
  // Chi spunta una situazione che parla dei suoi figli ha almeno un figlio, anche se non ha detto quanti (il secondo passo è facoltativo).
  try { const T = carica({ ...base, ...solo1, eta: '', regione: 'Puglia', comune: 'Bari', under3: true }), p = T.rileggi(), au = T.ATTIVI.find((x) => x.t === 'Assegno unico universale');
    if (p.figli !== 1 || p.nucleo !== 2 || !au || !T.match(au)) errori.push('Con "Ho un figlio sotto i 3 anni" e nessun numero di figli il profilo deve contare un figlio, e l\'assegno unico deve comparire');
    const U = carica({ ...base, ...solo1, eta: '', regione: 'Puglia', comune: 'Bari' }), u = U.rileggi(); if (u.figli !== 0 || u.nucleo !== 1) errori.push('Senza situazioni che parlano dei figli il numero dei figli resta quello scritto');
  } catch (e) { errori.push('Figli dedotti dalle caselle: l\'app va in errore: ' + e.message); }
}
// Regola del titolare (18/11/2026): ogni misura attiva deve avere il link alla pagina precisa. Senza link, la misura non può stare in ATTIVI.
S.ATTIVI.forEach((x, i) => { if (!x.u) errori.push(`ATTIVI[${i}] "${x.t}": manca il link u alla pagina ufficiale precisa (trovalo, oppure sposta la misura in ARRIVO)`); });
const senzaLink = S.ATTIVI.filter((x) => !x.u).length;
console.log(`Link alla pagina precisa: ${S.ATTIVI.length - senzaLink} misure attive su ${S.ATTIVI.length} (mancano ${senzaLink}).`);
console.log(`Catalogo: ${S.ATTIVI.length} attive, ${S.ARRIVO.length} in arrivo, ${S.NEWS.length} novità, ${Object.keys(S.LOC).length} Comuni/aree locali, ${S.SITI.length} siti ufficiali.`);
sintesi.forEach((r) => console.log('  ' + r));
avvisi.forEach((a) => console.log('AVVISO: ' + a));
// Pagine dei bonus (cartella bonus/ e sitemap.xml) allineate al catalogo e alla versione di sw.js
{
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, [new URL('./genera-pagine.mjs', import.meta.url).pathname, '--controlla'], { encoding: 'utf8' });
  if (r.status !== 0) errori.push((r.stdout || r.stderr || 'Pagine dei bonus non aggiornate').trim());
  else console.log(r.stdout.trim());
}
// Elenco ufficiale ISTAT dei Comuni (comuni.json), usato dall'app per ricavare Regione e provincia
try { const cj = JSON.parse(fs.readFileSync('comuni.json', 'utf8')); if (!Array.isArray(cj.comuni) || cj.comuni.length < 7800 || cj.regioni.length !== 20) errori.push('comuni.json incompleto: servono tutti i Comuni ISTAT e le 20 Regioni'); else if (cj.regioni.some((r) => !S.REGIONI.includes(r))) errori.push('comuni.json: nomi di Regione diversi da REGIONI'); } catch (e) { errori.push('comuni.json mancante o non valido: ' + e.message); }
// Sito: configurazione, consenso, statistiche e pubblicità (regole del titolare del 14/12/2026)
{
  let cfg = null;
  try { cfg = JSON.parse(fs.readFileSync('strumenti/sito.json', 'utf8')); } catch (e) { errori.push('strumenti/sito.json mancante o non valido: ' + e.message); }
  if (cfg) {
    if (!/^https:\/\/[^\s]+\/$/.test(cfg.base || '')) errori.push('sito.json: "base" deve essere un indirizzo https che finisce con /');
    if (cfg.ga4 && !/^G-[A-Z0-9]{4,15}$/.test(cfg.ga4)) errori.push('sito.json: ga4 deve essere un ID di misurazione G-…');
    if (cfg.conteggio && !/^[a-z0-9][a-z0-9-]{1,48}$/.test(cfg.conteggio)) errori.push('sito.json: conteggio deve essere il nome dell\'account GoatCounter, solo lettere minuscole, numeri e trattini');
    { const pr = fs.readFileSync('privacy.html', 'utf8'), ck = fs.readFileSync('cookie.html', 'utf8'); if (!!cfg.conteggio !== (/GoatCounter/.test(pr) && /GoatCounter/.test(ck) && /id="sp-nonconta"/.test(ck))) errori.push('Il conteggio anonimo e le informative non vanno d\'accordo: privacy e cookie devono spiegarlo quando è acceso, e tacere quando è spento'); }
    if (cfg.indexnow && !/^[a-f0-9]{32}$/.test(cfg.indexnow)) errori.push('sito.json: indexnow deve essere una chiave di 32 caratteri esadecimali');
    if (cfg.adsense || cfg.cmp !== 'spicci') errori.push('sito.json: AdSense non ancora previsto');
    const config = {};
    vm.runInNewContext(fs.readFileSync('sito-config.js','utf8'), {window:config});
    if (config.SPICCI_CONFIG.criterio !== 'ga1' || config.SPICCI_CONFIG.statistiche !== (cfg.ga4 || '')) errori.push('Rigenerare sito-config.js e informative');
  }
  const terzi = /googletagmanager\.com|googlesyndication\.com|google-analytics\.com|doubleclick\.net|facebook\.net|connect\.facebook|hotjar|clarity\.ms|goatcounter\.com\/count|gc\.zgo\.at/;
  const pagineSito = [`bonus-${ANNO_NOVITA}.html`, `manovra-governo-${ANNO_NOVITA}.html`, 'chi-siamo.html', 'contatti.html', 'privacy.html', 'cookie.html', 'termini.html', 'scadenze.html', 'fonti.html', 'aiuto.html', 'pro.html', 'pubblicita.html', 'strumenti-utili.html', 'come-verifichiamo.html', 'momenti-difficili.html'];
  for (const d of ['bonus', 'regioni', 'comuni', 'temi', 'guide', 'aiuti']) if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) if (f.endsWith('.html')) pagineSito.push(d + '/' + f);
  let senzaScript = 0, senzaAvvertenza = 0;
  for (const f of pagineSito) {
    if (!fs.existsSync(f)) { errori.push(`Pagina mancante: ${f}`); continue; }
    const t = fs.readFileSync(f, 'utf8');
    if (terzi.test(t)) errori.push(`${f}: contiene uno script di terze parti scritto nella pagina (statistiche e pubblicità passano solo da sito.js)`);
    if (!/sito\.js(\?v=[a-f0-9]+)?"/.test(t) || !/sito-config\.js(\?v=[a-f0-9]+)?"/.test(t)) senzaScript++;
    if (!/non è un sito della Pubblica Amministrazione/.test(t) || !/privacy\.html/.test(t) || !/data-preferenze-cookie/.test(t)) senzaAvvertenza++;
  }
  if (senzaScript) errori.push(`${senzaScript} pagine senza sito.js/sito-config.js (banner dei cookie)`);
  if (senzaAvvertenza) errori.push(`${senzaAvvertenza} pagine senza avvertenza, link alla privacy o "Preferenze cookie"`);
  if (terzi.test(html)) errori.push('index.html: contiene script di terze parti (statistiche e pubblicità passano solo da sito.js)');
  if (!/<script src="sito\.js" data-pagina="app"><\/script>/.test(html)) errori.push('index.html: manca <script src="sito.js" data-pagina="app"> (banner e regole dell\'app)');
  // Gli altri script del sito lavorano solo sul dispositivo: niente invii, niente indirizzi esterni. azioni.js legge soltanto comuni.json.
  for (const f of ['azioni.js', 'promemoria.js', 'filtri.js']) {
    const t = fs.readFileSync(f, 'utf8');
    if (terzi.test(t) || /XMLHttpRequest|sendBeacon|WebSocket|EventSource|importScripts|import\(/.test(t) || (t.match(/\bfetch\(/g) || []).length !== (t.match(/\bfetch\([a-z]+ \+ 'comuni\.json'\)/g) || []).length) errori.push(`${f}: non deve inviare o chiedere dati ad altri indirizzi`);
    if (!new RegExp(`<script src="${f.replace('.', '\\.')}\\?v=[a-f0-9]+"`).test(html) && f !== 'filtri.js') errori.push(`index.html: manca ${f}`);
  }
  if (/class="adv"/.test(html)) errori.push('index.html: nell\'app non ci sono spazi pubblicitari');
  for (const f of pagineSito) { const n = (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').match(/class="adv"/g) || [] : []).length; if (n > 2) errori.push(`${f}: ${n} spazi pubblicitari (massimo 2)`); }
  const sj = fs.existsSync('sito.js') ? fs.readFileSync('sito.js', 'utf8') : '';
  // sito.js è l'unico file che può caricare Google Analytics, e solo dopo il consenso, mai nell'app.
  if (!sj.includes('inApp()') || !sj.includes("pagina === 'app'") || !sj.includes('!consentito()') ||
      !sj.includes("ad_storage:'denied'") || !sj.includes('allow_google_signals:false') || !sj.includes("closest('[data-riservata]')") || !sj.includes('spicci-riservata') ||
      /googlesyndication|doubleclick|facebook|hotjar|clarity/.test(sj)) errori.push('Controllare consenso, origine e riservatezza');
  execFileSync(process.execPath,['strumenti/verifica-statistiche.mjs'],{stdio:'inherit'});
  execFileSync(process.execPath,['strumenti/verifica-promemoria.mjs'],{stdio:'inherit'});
  execFileSync(process.execPath,['strumenti/verifica-percorsi.mjs'],{stdio:'inherit'});
}
// Ogni scheda dell'app porta a una pagina che esiste.
for (const x of [...S.ATTIVI, ...S.ARRIVO]) if (!fs.existsSync(S.paginaDi(x))) errori.push(`"${x.t}": la pagina ${S.paginaDi(x)} non esiste (nomiPagine nell'app e il generatore devono usare la stessa regola)`);
for (const g of html.match(/href="guide\/[a-z0-9-]+\.html"/g) || []) { const f = g.slice(6, -1); if (!fs.existsSync(f)) errori.push(`index.html: la guida ${f} non esiste (rigenera le pagine o correggi il link in v-guide)`); }
if (errori.length) { errori.forEach((e) => console.error('ERRORE: ' + e)); console.error(`\n${errori.length} errori: NON pubblicare.`); process.exit(1); }
console.log('Verifica superata.');

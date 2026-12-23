// Controlla tutti i link `u` del catalogo (ATTIVI e ARRIVO) e scrive il risultato in strumenti/link-controllati.md.
// Gira ogni giorno su GitHub (.github/workflows/controllo-link.yml); si può lanciare anche a mano: node strumenti/controlla-link.mjs
// Per le pagine HTML legge anche i "segni" che contano (importi in euro, date, soglie ISEE, parole come chiuso/prorogato/esaurito):
// se cambiano rispetto al controllo precedente, la pagina finisce tra le "Pagine cambiate" da verificare a mano prima di toccare la scheda.
// Le impronte stanno in strumenti/fonti-impronte.json, lo storico delle variazioni in strumenti/storico-fonti.md.
// Classi: "rotto" (404, 410, dominio inesistente) → da correggere subito; "da ricontrollare" (403, 429, 5xx, tempo scaduto):
// spesso sono siti pubblici che bloccano i controlli automatici, quindi vanno aperti a mano prima di toccare la scheda.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
let js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const fine = js.lastIndexOf('})');
js = js.slice(0, fine) + '\n;globalThis.__S={ATTIVI,ARRIVO};\n' + js.slice(fine);
const stub = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub), apply: () => stub, construct: () => stub });
const ctx = { console, Intl, JSON, Math, Date, Number, String, Array, Object, RegExp, document: stub, window: stub, navigator: stub, location: stub,
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, setTimeout() {}, clearTimeout() {}, URLSearchParams,
  matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} };
ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(js, ctx);
const S = ctx.__S;

const voci = [];
for (const [lista, L] of [['ATTIVI', S.ATTIVI], ['ARRIVO', S.ARRIVO]]) L.forEach((x) => { if (x.u) voci.push({ lista, t: x.t, z: x.z || '', u: x.u }); });

// I segni di una pagina: solo ciò che cambia quando cambia il bonus, non menu o date di stampa.
function segniDi(h) {
  const t = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>|<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&euro;/g, '€').replace(/\s+/g, ' ');
  const S = new Set();
  for (const m of t.matchAll(/(?:€\s?\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?\s?(?:€|euro\b))/gi)) S.add('importo ' + m[0].replace(/\s+/g, ' ').trim());
  for (const m of t.matchAll(/\b\d{1,2}°?\s(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s20\d\d\b|\b\d{1,2}\/\d{1,2}\/20\d\d\b/gi)) S.add('data ' + m[0].toLowerCase());
  for (const m of t.matchAll(/\b(?:chius[oa]|prorogat[oa]|riapert[oa]|sospes[oa]|esaurit[oi]|scadut[oa]|graduatoria)\b/gi)) S.add('parola ' + m[0].toLowerCase());
  return [...S].sort().slice(0, 300);
}
const hash = (a) => { let h = 2166136261; for (const c of a.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
async function prova(u) {
  for (let tentativo = 0; tentativo < 2; tentativo++) {
    const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 25000);
    try {
      const r = await fetch(u, { redirect: 'follow', signal: ac.signal, headers: { 'User-Agent': UA, 'Accept': 'text/html,application/pdf,*/*', 'Accept-Language': 'it-IT,it;q=0.9' } });
      clearTimeout(timer);
      let testo = '';
      if (r.ok && /text\/html/i.test(r.headers.get('content-type') || '')) { try { testo = (await r.text()).slice(0, 3000000); } catch { testo = ''; } }
      else { try { await r.body?.cancel(); } catch {} }
      if (r.status === 404 || r.status === 410) return { esito: 'rotto', dett: `HTTP ${r.status}` };
      if (r.ok) return { esito: 'ok', dett: `HTTP ${r.status}`, finale: r.url !== u ? r.url : '', segni: testo ? segniDi(testo) : null };
      if (tentativo === 0 && (r.status === 429 || r.status >= 500)) { await new Promise((ok) => setTimeout(ok, 4000)); continue; }
      return { esito: 'ricontrollare', dett: `HTTP ${r.status}` };
    } catch (e) {
      clearTimeout(timer);
      const c = e?.cause?.code || e?.code || e?.name || 'errore';
      if (c === 'ENOTFOUND') return { esito: 'rotto', dett: 'dominio inesistente' };
      if (tentativo === 0) { await new Promise((ok) => setTimeout(ok, 4000)); continue; }
      return { esito: 'ricontrollare', dett: c === 'AbortError' ? 'tempo scaduto' : String(c) };
    }
  }
}

const risultati = new Array(voci.length);
let prossimo = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (prossimo < voci.length) { const i = prossimo++; risultati[i] = { ...voci[i], ...(await prova(voci[i].u)) }; }
}));

// Protezione: se risulta rotta più di un quarto dei link, il problema è quasi certamente la rete del controllo,
// non i siti. In quel caso non si scrive niente e il controllo finisce con errore (resta il rapporto precedente).
{
  const nRotti = risultati.filter((r) => r.esito === 'rotto').length;
  if (nRotti > risultati.length / 4) { console.error(`Controllo non affidabile: ${nRotti} link su ${risultati.length} risultano rotti. Rapporto non aggiornato.`); process.exit(1); }
}
const oggi = new Date().toLocaleDateString('it-IT', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' });
const oggiIso = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
// Confronto con le impronte precedenti: le pagine i cui segni sono cambiati vanno verificate a mano.
const FI = path.join(ROOT, 'strumenti', 'fonti-impronte.json'), FS = path.join(ROOT, 'strumenti', 'storico-fonti.md');
let prima = {}; try { prima = JSON.parse(fs.readFileSync(FI, 'utf8')); } catch { prima = {}; }
const dopo = {}, cambiate = [];
for (const r of risultati) {
  if (!r.segni) { if (prima[r.u]) dopo[r.u] = prima[r.u]; continue; }
  const h = hash(r.segni), p = prima[r.u];
  dopo[r.u] = { h, segni: r.segni, visto: oggiIso, cambiato: p && p.h !== h ? oggiIso : (p ? p.cambiato || '' : '') };
  if (p && p.h !== h) {
    const via = p.segni.filter((x) => !r.segni.includes(x)), nuovi = r.segni.filter((x) => !p.segni.includes(x));
    cambiate.push({ ...r, via: via.slice(0, 8), nuovi: nuovi.slice(0, 8) });
  }
}
fs.writeFileSync(FI, JSON.stringify(dopo, null, 0).replace(/\},"/g, '},\n"') + '\n');
if (cambiate.length) {
  let storia = ''; try { storia = fs.readFileSync(FS, 'utf8'); } catch {}
  if (!storia) storia = '# Storico delle variazioni delle fonti ufficiali\n\nLe righe più recenti in alto. Lo scrive il controllo automatico (`strumenti/controlla-link.mjs`): una riga per ogni pagina ufficiale i cui importi, date o parole di stato sono cambiati. Ogni variazione va verificata a mano prima di cambiare la scheda.\n\n';
  const [testa, ...resto] = storia.split(/\n(?=- )/);
  const righe = cambiate.map((c) => `- ${oggiIso} — ${c.t}${c.z ? ' (' + c.z + ')' : ''} — tolti: ${c.via.join('; ') || 'nessuno'} — nuovi: ${c.nuovi.join('; ') || 'nessuno'} — ${c.u}`);
  fs.writeFileSync(FS, [testa.replace(/\n+$/, '\n'), ...righe, ...resto].join('\n').replace(/\n*$/, '\n'));
}
const rotti = risultati.filter((r) => r.esito === 'rotto'), dubbi = risultati.filter((r) => r.esito === 'ricontrollare');
const riga = (r) => `- [${r.lista}] ${r.t}${r.z ? ' (' + r.z + ')' : ''} — ${r.dett} — ${r.u}`;
const testo = `# Controllo automatico dei link

Ultimo controllo: ${oggi}. Link controllati: ${risultati.length}. Funzionanti: ${risultati.length - rotti.length - dubbi.length}. Rotti: ${rotti.length}. Da ricontrollare: ${dubbi.length}.

Questo file lo scrive ogni giorno il controllo su GitHub (\`strumenti/controlla-link.mjs\`): non modificarlo a mano.
Le **pagine cambiate** hanno importi, date o parole di stato diversi dal controllo precedente: verificale a mano e correggi la scheda solo dopo aver letto la pagina. Lo storico è in \`strumenti/storico-fonti.md\`.
L'aggiornamento automatico corregge per primi i link **rotti** (trova la nuova pagina ufficiale; se non c'è, sposta la misura in ARRIVO).
I link **da ricontrollare** spesso funzionano: alcuni siti pubblici bloccano i controlli automatici. Aprili prima di cambiare qualcosa.

## Rotti
${rotti.length ? rotti.map(riga).join('\n') : 'Nessuno.'}

## Pagine cambiate (da verificare a mano)
${cambiate.length ? cambiate.map((c) => `- [${c.lista}] ${c.t}${c.z ? ' (' + c.z + ')' : ''} — tolti: ${c.via.join('; ') || 'nessuno'} — nuovi: ${c.nuovi.join('; ') || 'nessuno'} — ${c.u}`).join('\n') : 'Nessuna.'}

## Da ricontrollare
${dubbi.length ? dubbi.map(riga).join('\n') : 'Nessuno.'}
`;
fs.writeFileSync(path.join(ROOT, 'strumenti', 'link-controllati.md'), testo);
console.log(`Link controllati: ${risultati.length}, rotti: ${rotti.length}, da ricontrollare: ${dubbi.length}, pagine cambiate: ${cambiate.length}.`);

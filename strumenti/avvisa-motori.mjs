// Avvisa i motori di ricerca delle pagine nuove, cambiate o tolte, con il protocollo IndexNow (Bing, Yandex, Seznam, Naver e altri; Google non lo usa: per Google c'è sitemap.xml con le date vere).
// Lo esegue GitHub dopo ogni pubblicazione: .github/workflows/avvisa-motori.yml. Non serve nessun account e non manda dati di chi usa il sito.
// PRIMA è il commit dell'ultimo avviso riuscito: se un avviso non parte, le sue pagine rientrano da sole in quello dopo.
// Uso:  PRIMA=<commit> node strumenti/avvisa-motori.mjs  → le pagine cambiate rispetto a quel commit (senza PRIMA: tutte)
//       TUTTO=true node strumenti/avvisa-motori.mjs      → tutte le pagine del sito
//       PROVA=true node strumenti/avvisa-motori.mjs      → mostra l'elenco e non manda niente
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const CFG = JSON.parse(fs.readFileSync('strumenti/sito.json', 'utf8'));
const { base: BASE, indexnow: CHIAVE } = CFG;
if (!/^[a-f0-9]{32}$/.test(CHIAVE || '')) { console.log('Nessuna chiave IndexNow in strumenti/sito.json: niente da fare.'); process.exit(0); }

const nuove = JSON.parse(fs.readFileSync('strumenti/impronte.json', 'utf8'));
let vecchie = {};
if (process.env.TUTTO !== 'true' && /^[a-f0-9]{40}$/.test(process.env.PRIMA || '')) {
  try { vecchie = JSON.parse(execFileSync('git', ['show', `${process.env.PRIMA}:strumenti/impronte.json`], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] })); }
  catch { console.log('Nel commit precedente non ci sono impronte: mando tutte le pagine.'); }
}
const cambiate = Object.keys(nuove).filter((p) => !vecchie[p] || vecchie[p][0] !== nuove[p][0]);
const tolte = Object.keys(vecchie).filter((p) => !nuove[p]);
const elenco = [...cambiate, ...tolte].map((p) => BASE + p);
const dire = (t) => { console.log(t); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, t + '\n\n'); };
if (!elenco.length) { dire('Nessuna pagina cambiata: nessun avviso.'); process.exit(0); }
console.log(elenco.slice(0, 20).join('\n') + (elenco.length > 20 ? `\n… e altre ${elenco.length - 20}` : ''));
if (process.env.PROVA === 'true') { console.log(`Prova: ${cambiate.length} pagine nuove o cambiate, ${tolte.length} tolte. Non ho mandato niente.`); process.exit(0); }

// Prima si aspetta che la versione pubblicata sia quella di questo commit: un motore che arriva troppo presto legge la pagina vecchia.
const attesa = (ms) => new Promise((r) => setTimeout(r, ms));
const leggi = async (p) => { try { const r = await fetch(`${BASE}${p}?t=${Date.now()}`, { cache: 'no-store' }); return r.ok ? await r.text() : ''; } catch { return ''; } };
const V = /const V='([^']+)'/.exec(fs.readFileSync('sw.js', 'utf8'))[1];
let online = false;
for (let i = 0; i < 40 && !online; i++) { online = (await leggi('sw.js')).includes(`'${V}'`); if (!online) await attesa(15000); }
if (!online) { dire(`Dopo dieci minuti il sito non mostra ancora la versione ${V}: avviso non mandato.`); process.exit(1); }
if ((await leggi(`${CHIAVE}.txt`)).trim() !== CHIAVE) { dire(`Il file ${CHIAVE}.txt non è leggibile sul sito: avviso non mandato.`); process.exit(1); }

// La prima volta, o dopo un cambio di chiave, il servizio deve finire di verificare il sito e risponde 403: si riprova ogni minuto. Lo stesso se è occupato.
async function manda(urlList) {
  for (let prova = 1; ; prova++) {
    let stato = 0, testo = '';
    try {
      const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify({ host: new URL(BASE).host, key: CHIAVE, keyLocation: `${BASE}${CHIAVE}.txt`, urlList }) });
      stato = r.status; testo = (await r.text()).slice(0, 300);
    } catch (e) { testo = e.message; }
    if (stato === 200 || stato === 202) { dire(`Versione ${V}: ${urlList.length} indirizzi mandati (in tutto ${cambiate.length} nuovi o cambiati, ${tolte.length} tolti). Risposta ${stato}, al tentativo ${prova}.`); return true; }
    const riprova = stato === 0 || stato === 429 || stato >= 500 || (stato === 403 && /VerificationNotCompleted/i.test(testo));
    console.log(`Tentativo ${prova}: risposta ${stato}. ${testo}`);
    if (!riprova || prova >= 20) { dire(`Avviso non accettato: risposta ${stato}. ${testo} Le stesse pagine rientrano nel prossimo avviso.`); return false; }
    await attesa(60000);
  }
}
let riuscito = true;
for (let i = 0; i < elenco.length; i += 5000) riuscito = (await manda(elenco.slice(i, i + 5000))) && riuscito;
process.exit(riuscito ? 0 : 1);

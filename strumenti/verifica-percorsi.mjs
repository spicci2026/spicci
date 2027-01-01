// Verifica gli incroci tra le destinazioni pubbliche e i collegamenti conteggiabili.
// Dalla radice del progetto, dopo la generazione delle pagine.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = f => fs.readFileSync(f,'utf8');
const files = dir => fs.readdirSync(dir).filter(f => f.endsWith('.html') && f !== 'index.html');
const schede = files('bonus');
let enti = 0;
for (const f of schede) {
  const page = read('bonus/'+f);
  const links = [...page.matchAll(/<a [^>]*data-sp-ente[^>]*>/g)];
  const disponibile = page.includes('class="chip on"') || !page.includes('La pagina ufficiale della prossima edizione non è ancora disponibile.');
  assert.equal(links.length,disponibile ? 1 : 0,f);
  if (links.length) {
    const url = new URL(links[0][0].match(/href="([^"]+)"/)[1]);
    assert(url.protocol === 'https:' && url.hostname !== 'spiccibonus.it' && links[0][0].includes('target="_blank"'), f);
    enti++;
  }
  if(page.includes('data-promemoria')) {
    assert(page.includes('promemoria.js?v=') && page.includes('class="chip on"'),f);
  }
}
function pagine(dir,campo) {
  return files(dir).filter(f => f !== 'nuovi-bonus.html').map(f => {
    const html = read(dir + '/' + f);
    assert(html.includes('data-filtro-elenco="'+campo+'"') && html.includes('filtri.js?v='),f);
    const voci = Array.from(html.matchAll(/<li data-voci="([^"]*)"><a href="\.\.\/bonus\/([^"]+)"/g),m => [m[1].split(' '),m[2]]);
    assert.equal(new Set(voci.map(x=>x[1])).size,voci.length,f);
    for(const [keys,slug] of voci) assert(keys[0] && schede.includes(slug), 'Controlla categoria e scheda '+slug);
    const filtra = v => voci.filter(([k])=> k.includes(v) || k.includes('*')).map(x=>x[1]).sort();
    return {slug:f.slice(0,-5),filtra,html};
  });
}
const regioni = pagine('regioni','categoria');
const temi = pagine('temi','regione');
assert.equal(regioni.length,20);
assert(temi.length>0);
for (const r of regioni) for (const t of temi) {
  assert(r.html.includes('value="'+t.slug+'"') && t.html.includes('value="'+r.slug+'"'));
  assert.deepEqual(r.filtra(t.slug), t.filtra(r.slug), r.slug + ' / ' + t.slug);
}
// Pagine delle campagne (aiuti/, dall'1/1/2027): niente menu, una sola ricerca da avviare, l'avvertenza e le preferenze sui cookie.
const aiuti = files('aiuti'), mappa = read('sitemap.xml');
for (const f of aiuti) {
  const h = read('aiuti/' + f), nazionale = !regioni.some(r => f.endsWith('-' + r.slug + '.html'));
  assert(h.includes('<body class="atterra">') && !h.includes('class="nav"'), f + ': la pagina di una campagna non ha il menu');
  assert.equal((h.match(/<h1>/g) || []).length, 1, f);
  assert.equal((h.match(/<form class="avvio"/g) || []).length, 1, f);
  assert(h.includes('non è un sito della Pubblica Amministrazione') && h.includes('data-preferenze-cookie') && h.includes('privacy.html'), f);
  // Quelle nazionali servono solo agli annunci: fuori dalla ricerca e dalla sitemap, per non fare concorrenza a temi/.
  // Il valore esatto "noindex" spegnerebbe le statistiche (sito.js): per questo è "noindex, follow".
  assert.equal(h.includes('<meta name="robots" content="noindex, follow">'), nazionale, f);
  assert.equal(mappa.includes('/aiuti/' + f + '<'), !nazionale, f);
  for (const m of h.matchAll(/href="\.\.\/bonus\/([^"#?]+)"/g)) if (m[1]) assert(schede.includes(m[1]), f + ' → ' + m[1]);
}
// Nessun link interno rotto, e ogni immagine di anteprima esiste.
const tutte = ['bonus','regioni','comuni','temi','guide','aiuti'].flatMap(d => fs.readdirSync(d).filter(f => f.endsWith('.html')).map(f => d + '/' + f)).concat(fs.readdirSync('.').filter(f => f.endsWith('.html')));
const esiste = new Map(), c_e = p => { if (!esiste.has(p)) esiste.set(p, fs.existsSync(p) && (!fs.statSync(p).isDirectory() || fs.existsSync(p + '/index.html'))); return esiste.get(p); };
let interni = 0; const anteprime = new Set();
for (const f of tutte) {
  const h = read(f), base = new URL('https://spiccibonus.it/' + f);
  for (const m of h.matchAll(/ (?:href|src)="([^"]+)"/g)) {
    if (/^(?:mailto:|tel:|#|data:|javascript:)/.test(m[1])) continue;
    const u = new URL(m[1].replace(/&amp;/g, '&'), base); if (u.origin !== base.origin) continue;
    interni++; assert(c_e('.' + decodeURIComponent(u.pathname)), f + ': link interno rotto → ' + m[1]);
  }
  const og = /<meta property="og:image" content="https:\/\/spiccibonus\.it\/([^"]+)"/.exec(h);
  if (og) { anteprime.add(og[1]); assert(c_e(og[1]), f + ': manca l’immagine ' + og[1]); }
}
console.log('Pagine per le campagne: '+aiuti.length+'. Link interni controllati: '+interni+'. Immagini di anteprima in uso: '+anteprime.size+'.');
console.log('Verificati '+regioni.length*temi.length+' incroci Regione e categoria, '+schede.length+' schede e '+enti+' link agli enti.');

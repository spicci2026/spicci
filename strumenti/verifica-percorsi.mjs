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
console.log('Verificati '+regioni.length*temi.length+' incroci Regione e categoria, '+schede.length+' schede e '+enti+' link agli enti.');

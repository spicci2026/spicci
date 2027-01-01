// Test offline dell'interfaccia dei promemoria e del file iCalendar, dalla radice del progetto.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const sorgente = fs.readFileSync('promemoria.js','utf8');
const adesso = Date.parse('2027-01-01T22:30:00Z');

function prova(scadenza, titolo='Bonus, famiglie; è ö 🐘 tutti', url='https://spicci.test/0?a=1&b=2', pronto='') {
  let dialogo, file, tempo = adesso;
  const btn = {
    hidden:true, textContent:'Promemoria', dataset:{promemoria:scadenza, titolo, ente:url},
    addEventListener(tipo, f) { this[tipo] = f; },
    setAttribute(k,v) {this[k]=v;}, focus() {this.focused = true;}
  };
  if (pronto) btn.href = pronto;
  class Option {
    constructor(text, value, _, selected) {
      this.text=text; this.value=String(value); this.selected=selected;
    }
  }
  const opts = [], sel = {value:'', get length(){return opts.length;}, add(o) { if (!opts.length || o.selected) this.value=o.value; opts.push(o); }};
  const chiudi={}, salva={}, q={select:sel};
  const document = {
    querySelectorAll:() => [btn], body:{appendChild(){}},
    createElement(tag) {
      if (tag==='a') return {click(){file=this.href;},remove(){}};
      assert.equal(tag,'dialog');
      dialogo={setAttribute(){},querySelector(k){return q[k] ||= {};},querySelectorAll:()=>[chiudi,salva],showModal(){},close(){this.onclose();},remove(){}};
      return dialogo;
    }
  };
  vm.runInNewContext(sorgente, {Date:class extends Date {static now(){return tempo;}},Intl,Blob,TextEncoder,Option,
    URL:class extends URL {static createObjectURL(blob){return blob;}},setTimeout(){},document,window:{}});
  if (btn.hidden) return null;
  assert.equal(btn['aria-haspopup'],'dialog');
  btn.click();
  assert.equal(q.strong.textContent,titolo);
  return {
    opts:opts.map(o=>o.text),
    select(i){sel.value=opts[i].value;sel.onchange();},
    scelta:() => sel.value, bottone:() => salva.textContent, tocca(){file=null;salva.onclick();return file;},
    time(t){tempo=Date.parse(t);},
    output:async () => {
      file=null; salva.onclick();
      if (!file) return null;
      assert.equal(file.type,'text/calendar;charset=utf-8');
      const raw=await file.text();
      assert(raw.endsWith('END:VCALENDAR\r\n'));
      assert(!/[^\r]\n/.test(raw));
      for(const row of raw.split('\r\n')) assert(Buffer.byteLength(row)<=75);
      const full = raw.replace(/\r\n /g,'');
      assert(full.includes('DTSTAMP:20270101T223000Z'));
      return full;
    },
    close(){chiudi.onclick();assert(btn.focused);}
  };
}

for(const s of ['Domande entro il 1 gennaio 2027, ore 23:00','Domande entro il 31 dicembre 2026',
  'Entro il 31 gennaio','Di norma entro il 31 gennaio 2027','Domande entro il 31 febbraio 2027',
  'Domande entro il 15 febbraio 2027 (alloggio entro il 15 gennaio)','Domande entro il 31 ottobre 2027, ore 02:15',
  'Domande entro il 28 marzo 2027, ore 02:15','Domande entro il 30 aprile 2027, ore 25:00',
  'Domande entro il 30 aprile 2027, ore 13:73','Fino a esaurimento fondi','Domande aperte dal 10 febbraio 2027']) assert.equal(prova(s),null,s);
for(const s of ["Domande entro l'8 febbraio 2027",'Domande dal 2 novembre 2026 al 13 gennaio 2027']) assert(prova(s),s);
let p = prova('Domande entro il 31 marzo 2027, ore 20');
assert.deepEqual(p.opts,['30 giorni prima','15 giorni prima','7 giorni prima','1 giorno prima','Solo la data']);
let text=await p.output();
assert(text.includes('DTSTART:20270331T180000Z'));
assert(text.includes('TRIGGER;VALUE=DATE-TIME:20270324T080000Z'));
assert(text.includes('Bonus\\, famiglie\\; è ö 🐘 tutti'));
assert(text.includes('URL:https://spicci.test/0?a=1&b=2'));
p.select(0);
assert((await p.output()).includes('TRIGGER;VALUE=DATE-TIME:20270301T080000Z'));
p.select(1);
assert((await p.output()).includes('TRIGGER;VALUE=DATE-TIME:20270316T080000Z'));
p.select(4);
assert(!(await p.output()).includes('VALARM'));
p.close();
p=prova('Domande entro il 31 ottobre 2027, ore 12');
p.select(3);
text=await p.output();
assert(text.includes('DTSTART:20271031T110000Z'));
assert(text.includes('TRIGGER;VALUE=DATE-TIME:20271030T070000Z'));
p=prova('Domande fino al 15 gennaio 2027');
assert.equal(p.opts.length,3);
text=await p.output();
assert(text.includes('DTSTART;VALUE=DATE:20270115'));
assert(text.includes('DTEND;VALUE=DATE:20270116'));
assert(text.includes('TRIGGER;VALUE=DATE-TIME:20270108T080000Z'));
p.time('2027-01-08T08:01:00Z'); assert.equal(await p.output(),null);
p=prova('Domande entro il 2 gennaio 2027, ore 12:00');
assert.equal(p.opts.length,0);
assert(!(await p.output()).includes('VALARM'));
p.time('2027-01-02T11:00:00Z');assert.equal(await p.output(),null);
text=await prova('Domande entro il 31 gennaio 2027', 'Bonus\r\nURL:fraude', 'javascript:alert(1)').output();
assert(!text.includes('\r\nURL:'));
assert(!text.includes('javascript:'));
// Con il file già pronto la prima scelta sono tutti gli avvisi e il tocco apre quel file; le altre scelte creano il file nel browser come prima.
const PRONTO='https://spiccibonus.it/promemoria/prova.ics';
p=prova('Domande entro il 31 marzo 2027, ore 20','Prova','https://ente.test/a',PRONTO);
assert.deepEqual(p.opts,['30, 15, 7 giorni e 1 giorno prima','30 giorni prima','15 giorni prima','7 giorni prima','1 giorno prima','Solo la data']);
assert.equal(p.scelta(),'tutti'); assert.equal(p.bottone(),'Aggiungi al calendario'); assert.equal(p.tocca(),PRONTO);
p.select(3); assert.equal(p.bottone(),'Scarica .ics'); assert((await p.output()).includes('TRIGGER;VALUE=DATE-TIME:20270324T080000Z'));
p.select(5); assert(!(await p.output()).includes('VALARM'));
p.time('2027-03-31T18:30:00Z'); p.select(0); assert.equal(p.tocca(),null,'termine passato');
p=prova('Domande entro il 4 gennaio 2027','Prova','https://ente.test/a',PRONTO);
assert.deepEqual(p.opts,['Il giorno prima','Solo la data']); assert.equal(p.tocca(),PRONTO);
p=prova('Domande entro il 2 gennaio 2027, ore 12:00','Prova','https://ente.test/a',PRONTO);
assert.equal(p.opts.length,0); assert.equal(p.bottone(),'Aggiungi al calendario'); assert.equal(p.tocca(),PRONTO);
// I file in promemoria/ esistono per ogni scadenza che l'app propone, sono validi e non promettono avvisi già passati.
const ics=fs.readdirSync('promemoria').filter(f=>f.endsWith('.ics'));
assert(ics.includes('controllo-lampo.ics'));
const catalogo=/spicci-(\d{4}-\d{2}-\d{2})/.exec(fs.readFileSync('sw.js','utf8'))[1];
for(const f of ics){
  const raw=fs.readFileSync('promemoria/'+f,'utf8');
  assert(raw.startsWith('BEGIN:VCALENDAR\r\n')&&raw.endsWith('END:VCALENDAR\r\n')&&!/[^\r]\n/.test(raw),f);
  for(const row of raw.split('\r\n')) assert(Buffer.byteLength(row)<=75,f);
  const full=raw.replace(/\r\n /g,'');
  assert.equal((full.match(/BEGIN:VEVENT/g)||[]).length,1,f); assert(full.includes('SUMMARY:')&&/UID:[^\r]+@spiccibonus\.it/.test(full),f);
  for(const m of full.matchAll(/TRIGGER;VALUE=DATE-TIME:(\d{4})(\d{2})(\d{2})/g)) assert(m.slice(1).join('-')>=catalogo,f+': avviso già passato');
}
console.log('Verifica promemoria superata ('+ics.length+' file pronti).');

// Dalla radice del progetto. Il test non accede alla rete.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const sorgente=fs.readFileSync('sito.js','utf8');
const host='https://spiccibonus.it';
const endpoint='https://stat.spiccibonus.it/v1/evento';
const chiave='spicci-consenso';
function prova({url=host+'/?privato=segreto',id=endpoint,v='sp1',gpc=false,app=false,embedded=false,mem=new Map(),blocco=false}={}) {
  const segnali={}, richieste=[]; let tempo=Date.UTC(2026,1,1,13);
  function listen(k,f){segnali[k]=f;}
  function el(tipo) {
    const q={};
    return {tipo,children:[],appendChild(n){this.children.push(n);},setAttribute(){},addEventListener:listen,
      focus(){},remove(){this.rimosso=true;},querySelector(k){return q[k] ||= el(k);}};
  }
  const corpo=el('body'),ris={hidden:false};
  const W={Date:class extends Date {static now(){return tempo;}},Intl,URL,navigator:{globalPrivacyControl:gpc,standalone:app},
    addEventListener:listen, location:new URL(url), setTimeout(){return 2;}, clearTimeout(){},
    SPICCI_CONFIG:{statistiche:id,criterio:v}, sessionStorage:{getItem(){},setItem(){}},
    localStorage:{getItem(k){if(blocco) throw Error();return mem.get(k)||null;},removeItem(k){mem.delete(k);},
      setItem(k,t){if(blocco)throw Error();mem.set(k,t);}},
    fetch:(a,b)=>{richieste.push({a,b,j:JSON.parse(b.body)});return Promise.resolve();},
    document:{currentScript:{src:host+'/sito.js',getAttribute(){return 'app';}},referrer:'https://www.google.it/search?q=segreto',
      title:'segreto',readyState:'complete',body:corpo,head:el('head'),createElement:el,querySelectorAll(){return [];},
      getElementById(k){return k==='v-perte'?ris:null;},addEventListener:listen}};
  W.window=W; W.top=embedded?{}:W;
  vm.runInNewContext(sorgente,W);
  function dialogo(){return corpo.children.find(t=>t.tipo==='aside' && !t.rimosso);}
  function bottoni(){return dialogo().querySelector('.sp-azioni').children;}
  function click(){segnali.click({isTrusted:true,target:{closest:()=>({protocol:'https:',origin:'https://ente.example',href:'https://ente.example/segreto',matches:()=>true})}});}
  function form(valido=true){ris.hidden=!valido;segnali.submit({target:{id:'form',value:'segreto'},isTrusted:true,defaultPrevented:true});}
  return {W,mem,segnali,richieste,click,form,dialogo,bottoni,avanza(x){tempo+=x;},apri:W.spicciPreferenzeCookie};
}
for(const opt of [{id:''},{id:'https://altro.invalid/'},{v:'vecchia'},{gpc:true},{app:true},{embedded:true},{url:'http://spiccibonus.it/'},{url:host+'/privacy.html'}]){
  const t=prova(opt); assert(!t.dialogo());t.click();t.form();assert.equal(t.richieste.length,0);
}
const spento=prova({id:''});spento.apri();assert.equal(spento.bottoni().length,1);spento.bottoni()[0].onclick();assert(!spento.dialogo());
for(const chiudi of [true,false]){
  const t=prova(); t.click();t.form();assert.equal(t.richieste.length,0);
  if(chiudi)t.dialogo().querySelector('.sp-close').onclick(); else t.bottoni()[0].onclick();
  t.click();assert.equal(t.richieste.length,0); assert.equal(JSON.parse(t.mem.get(chiave)).stat,false);
  assert(!prova({mem:t.mem}).dialogo());
}
const bl=prova({blocco:true});bl.bottoni()[1].onclick();bl.click();assert(!bl.richieste.length);
const t=prova();t.bottoni()[1].onclick();
t.segnali.visibilitychange();t.segnali.pageshow({persisted:true});t.form(false);
assert.equal(t.richieste.length,1);
assert.deepEqual(t.richieste[0].j,{v:'sp1',e:'page_view',browser:true,visita:true,ritorno:false,prima_ricerca:false,primo_ente:false,percorso:false,fonte:'ricerca'});
t.form();t.form();t.click();t.click();
assert.deepEqual(t.richieste.slice(1).map(x=>[x.j.prima_ricerca,x.j.primo_ente,x.j.percorso]),[[true,false,false],[false,false,false],[false,true,true],[false,false,false]]);
const altra=prova({mem:t.mem,url:host+'/pro.html'});altra.click();assert.equal(altra.richieste[1].j.e,'sp_contatto_pro');
assert(!altra.richieste[0].j.visita);
t.avanza(1800001);t.click();assert(t.richieste.at(-1).j.ritorno && !t.richieste.at(-1).j.browser);
t.avanza(28*86400000);t.form();assert(t.richieste.at(-1).j.browser && t.richieste.at(-1).j.visita);
for (const {a,b,j} of [...t.richieste,...altra.richieste]) {
  assert.equal(a,endpoint);assert.equal(b.referrerPolicy,'no-referrer');assert.equal(b.credentials,'omit');
  assert.equal(b.redirect,'error');assert.equal(b.method,'POST');assert(!b.body.includes('segreto'));assert.equal(Object.keys(j).length,9);
}
const n=t.richieste.length;t.apri();t.bottoni()[0].onclick();t.click();assert.equal(t.richieste.length,n);
altra.segnali.storage({key:chiave});altra.click();assert.equal(altra.richieste.length,2);
assert(!t.mem.has('spicci-misura'));
const sc=prova();sc.bottoni()[1].onclick();sc.avanza(190*86400000);sc.segnali.visibilitychange();sc.click();
assert.equal(sc.richieste.length,1);assert(!sc.mem.has('spicci-misura'));
console.log('Statistiche facoltative: controlli superati.');

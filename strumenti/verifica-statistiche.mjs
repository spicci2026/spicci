// Dalla radice del progetto. Il test non accede alla rete.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const sorgente=fs.readFileSync('sito.js','utf8');
const host='https://spiccibonus.it';
const endpoint='https://stat.spiccibonus.it/v1/evento';
const chiave='spicci-consenso';
function prova({url=host+'/?privato=segreto',id=endpoint,v='sp1',gpc=false,app=false,embedded=false,errore=false,mem=new Map(),blocco=false,sponsor=null,pagina='app'}={}) {
  const segnali={}, richieste=[]; let tempo=Date.UTC(2026,1,1,13);
  function listen(k,f){segnali[k]=f;}
  function el(tipo) {
    const q={};
    return {tipo,children:[],appendChild(n){this.children.push(n);},setAttribute(){},addEventListener:listen,
      focus(){},remove(){this.rimosso=true;},querySelector(k){return q[k] ||= el(k);}};
  }
  const main=el('main'),corpo=el('body'),ris={hidden:false},avviso=el('p'),revoca=el('button');
  const W={Date:class extends Date {static now(){return tempo;}},Intl,URL,navigator:{globalPrivacyControl:gpc,standalone:app},
    addEventListener:listen, location:new URL(url), setTimeout(){return 2;}, clearTimeout(){},
    SPICCI_CONFIG:{statistiche:id,criterio:v,sponsor}, sessionStorage:{getItem(){},setItem(){}},
    localStorage:{getItem(k){if(blocco) throw Error();return mem.get(k)||null;},removeItem(k){mem.delete(k);},
      setItem(k,t){if(blocco)throw Error();mem.set(k,t);}},
    fetch:(a,b)=>{richieste.push({a,b,j:JSON.parse(b.body)});return Promise.resolve();},
    document:{currentScript:{src:host+'/sito.js',getAttribute(){return pagina;}},referrer:'https://www.google.it/search?q=segreto',
      title:'segreto',readyState:'complete',body:corpo,head:el('head'),createElement:el,querySelector(q){return q==='main'?main:(errore&&q==='meta[name="robots"][content="noindex"]'?{}:null);},querySelectorAll(){return [];},
      getElementById(k){return k==='v-perte'?ris:k==='sp-stato-locale'?avviso:k==='sp-revoca'?revoca:null;},addEventListener:listen}};
  W.window=W; W.top=embedded?{}:W;
  vm.runInNewContext(sorgente,W);
  function dialogo(){return corpo.children.find(t=>t.tipo==='dialog' && !t.rimosso);}
  function bottoni(){return dialogo().querySelector('.sp-azioni').children;}
  function click(){segnali.click({isTrusted:true,target:{closest:()=>({protocol:'https:',origin:'https://ente.example',href:'https://ente.example/segreto',matches:()=>true})}});}
  function form(valido=true){ris.hidden=!valido;segnali.submit({target:{id:'form',value:'segreto'},isTrusted:true,defaultPrevented:true});}
  return {W,avviso,revoca,mem,segnali,richieste,click,form,dialogo,bottoni,
      spot:()=>main.children.find(c=>!c.rimosso),
      check:i=>dialogo().querySelector('.sp-elenco').children[i].children[1],avanza(x){tempo+=x;},apri:W.spicciPreferenzeCookie};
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
const sponsor = {versione:'abcdef0123456789abcd',tipo:'contesto-1', nome:'Prova', titolo:'Titolo', testo:'Testo',
  sito:'https://example.org/',dal:Date.UTC(2026,0,1),fino:Date.UTC(2026,2,1),pagine:['/scadenze.html','/regioni/emilia-romagna.html']};
const opz={url:host+'/scadenze.html',pagina:'sito',sponsor};
const pub=prova({...opz,id:''});
assert(pub.dialogo() && !pub.spot() && !pub.check(2).checked);
pub.bottoni()[1].onclick();
assert.equal(pub.richieste.length,0);
assert(!pub.mem.has(chiave));assert(pub.mem.has('spicci-sponsor'));
assert.equal(pub.spot().children[3].referrerPolicy,'no-referrer');
assert.equal(pub.spot().children[3].rel,'sponsored nofollow noopener noreferrer');
assert.equal(pub.spot().children[3].href,sponsor.sito);
for (const opt of [{app:true},{gpc:true},{embedded:true},{pagina:'app'},{url:host+'/'},{url:host+'/bonus/salute.html'},{url:host+'/scadenze.html?q=prova'},{url:host+'/comuni/bologna.html'},{url:host+'/privacy.html'},{sponsor:{...sponsor,sito:'https://example.org/?id=123'}},{sponsor:{...sponsor,fino:0}}]){
  const r=prova({...opz,id:'',mem:new Map(pub.mem),...opt});assert(!r.spot()&&!r.dialogo());assert.equal(r.richieste.length,0);
}
const seconda=prova({...opz,id:'',mem:new Map(pub.mem),sponsor:{...sponsor,versione:'cccccccccccccccccccc'}});
assert(seconda.dialogo() && !seconda.spot());
const reg=prova({...opz,id:'',url:host+'/regioni/emilia-romagna.html',mem:new Map(pub.mem)});
assert(reg.spot());reg.avanza(32*86400000);reg.segnali.visibilitychange();assert(!reg.spot());
pub.apri();pub.bottoni()[0].onclick();assert(!pub.spot());assert(!JSON.parse(pub.mem.get('spicci-sponsor')).si);
const doppio=prova(opz);assert(!doppio.check(1).checked && !doppio.check(2).checked);
doppio.check(2).checked=true;doppio.bottoni()[2].onclick();doppio.click();assert.equal(doppio.richieste.length,0);assert(doppio.spot());
doppio.apri();doppio.check(1).checked=true;doppio.check(2).checked=false;doppio.bottoni()[2].onclick();
assert.equal(doppio.richieste.length,1);assert(!doppio.spot());
const solo=prova(opz);solo.bottoni()[1].onclick();assert(solo.spot());assert.equal(solo.richieste.length,1);
solo.apri();solo.bottoni()[0].onclick();solo.click();assert.equal(solo.richieste.length,1);assert(!solo.spot());
const fermer=prova(opz);fermer.dialogo().querySelector('.sp-close').onclick();
assert(!fermer.spot() && !fermer.richieste.length && !prova({...opz,mem:fermer.mem}).dialogo());
const primaStat=prova();primaStat.bottoni()[1].onclick();
const poiSponsor=prova({...opz,mem:primaStat.mem});poiSponsor.dialogo().querySelector('.sp-close').onclick();
assert(JSON.parse(poiSponsor.mem.get(chiave)).stat);assert(!poiSponsor.spot());
console.log('Consenso, statistiche e sponsor contestuali controllati.');


// Verifica la configurazione generata e il collegamento diretto di revoca.
const conf={window:{}};vm.runInNewContext(fs.readFileSync('sito-config.js','utf8'),conf);
const configurata=conf.window.SPICCI_CONFIG;
const baseAttiva=prova({id:configurata.statistiche,v:configurata.criterio});
assert.equal(!!baseAttiva.dialogo(),configurata.statistiche===endpoint);
assert.equal(baseAttiva.richieste.length,0);
const decisione=prova();
assert.equal(decisione.bottoni().length,2);
assert.equal(decisione.bottoni()[0].textContent,'Rifiuta');
assert.equal(decisione.bottoni()[1].textContent,'Accetta statistiche');
decisione.bottoni()[1].onclick();
assert.equal(JSON.parse(decisione.mem.get(chiave)).info,'2026-12-15.1');
const gestione=prova({mem:decisione.mem,pagina:'sito',url:host+'/cookie.html'});
assert.equal(gestione.revoca.hidden,false);
assert.equal(gestione.richieste.length,0);
gestione.revoca.onclick();
assert(gestione.revoca.hidden && !gestione.mem.has('spicci-misura'));
assert(!JSON.parse(gestione.mem.get(chiave)).stat);
decisione.form();decisione.click();assert.equal(decisione.richieste.length,1);
assert(!prova({mem:decisione.mem}).dialogo());
for(const path of ['/privacy.html','/termini.html','/cookie.html','/404.html']){
 const t=prova({url:host+path,pagina:'sito'});
 assert(!t.dialogo());t.apri();t.bottoni()[1].onclick();t.form();t.click();
 assert.equal(t.richieste.length,0);
}
const old=new Map(decisione.mem);old.set(chiave,JSON.stringify({...JSON.parse(old.get(chiave)),stat:true,info:'prima'}));
const obsoleta=prova({mem:old});assert(obsoleta.dialogo());assert.equal(obsoleta.richieste.length,0);
const offline=prova({blocco:true});offline.bottoni()[1].onclick();offline.click();assert.equal(offline.richieste.length,0);
console.log('Cookie, revoca diretta, preferenza scaduta, assenza di invii prima della scelta e sulle pagine informative verificati.');

for(const opt of [{url:host+'/percorso-inesistente',errore:true},{url:host+'/cookie'},{url:host+'/privacy/'},{url:host+'/termini'}]){
 const r=prova({...opt,pagina:'sito'});assert(!r.dialogo());r.apri();r.bottoni()[1].onclick();r.click();r.form();assert.equal(r.richieste.length,0);
}
console.log('Pagine di errore su indirizzo arbitrario e informative senza estensione escluse.');

/* Spicci | Statistiche facoltative con Google Analytics 4, solo dopo il consenso. Vedi strumenti/misurazione.md. */
(function () {
  'use strict';
  var C = window.SPICCI_CONFIG || {};
  var CHIAVE = 'spicci-consenso', VERSIONE = 'ga1', INFORMATIVA = '2026-12-15.2';
  var pagina = (document.currentScript && document.currentScript.getAttribute('data-pagina')) || 'sito';
  var root = new URL('./', document.currentScript.src);
  // ID di misurazione di Google Analytics 4 (da strumenti/sito.json, campo ga4)
  var id = typeof C.statistiche === 'string' && /^G-[A-Z0-9]{4,15}$/.test(C.statistiche) ? C.statistiche : '';
  var attivo = location.origin === 'https://spiccibonus.it' && root.origin === location.origin &&
    !!id && C.criterio === VERSIONE;
  var eventi = ['page_view', 'sp_ricerca_completata', 'sp_apri_ente', 'sp_contatto_pro'];
  var ora = function () { return Date.now(); };
  function scadenza(t) {
    var d = new Date(t), giorno = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 6);
    var fine = new Date(d.getTime()); fine.setUTCMonth(fine.getUTCMonth() + 1, 0);
    d.setUTCDate(Math.min(giorno, fine.getUTCDate())); return d.getTime();
  }
  function scelta() {
    try {
      var s = JSON.parse(localStorage.getItem(CHIAVE) || 'null');
      if (!s || s.v !== VERSIONE || s.dest !== id || (s.stat === true && s.info !== INFORMATIVA) || typeof s.stat !== 'boolean' ||
          !Number.isSafeInteger(s.t) || s.t > ora() || !(scadenza(s.t) > ora())) return null;
      return s;
    } catch (e) { return null; }
  }
  function consentito() { var s = scelta(); return !!(attivo && s && s.stat); }
  // Il calendario resta leggibile anche senza JavaScript. Le ricerche sono locali.
  var filtro = document.getElementById('cercaScadenza');
  if (filtro) {
    var conteggio = document.getElementById('numeroScadenze');
    var normalizza = function (v) {
      return v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    };
    var lista = function (n) { return Array.prototype.slice.call(n); };
    // ogni giorno ha la sua data in grande e, sotto, i bonus che chiudono quel giorno
    // Tra un aggiornamento e l'altro, i giorni già passati spariscono da soli.
    var ora0 = new Date(), oggi = ora0.getFullYear() + '-' + ('0' + (ora0.getMonth() + 1)).slice(-2) + '-' + ('0' + ora0.getDate()).slice(-2);
    lista(document.querySelectorAll('#calendario .giorno')).forEach(function (g) { if (g.querySelector('time').getAttribute('datetime') < oggi) g.remove(); });
    var giorni = lista(document.querySelectorAll('#calendario .giorno')).map(function (g) {
      var data = g.querySelector('time').textContent;
      return { g: g, voci: lista(g.querySelectorAll('li')).map(function (r) { return { r: r, t: normalizza(data + ' ' + r.textContent) }; }) };
    });
    filtro.parentNode.hidden = false;
    filtro.addEventListener('input', function () {
      var parti = normalizza(filtro.value).split(' '), n = 0;
      giorni.forEach(function (o) {
        var qui = 0;
        o.voci.forEach(function (v) {
          var visibile = parti.every(function (parte) { return v.t.indexOf(parte) !== -1; });
          v.r.hidden = !visibile;
          if (visibile) { n++; qui++; }
        });
        o.g.hidden = !qui;
      });
      conteggio.textContent = !filtro.value ? '' : n === 0 ? 'Nessuna scadenza trovata. Prova con un altro nome.' : n === 1 ? '1 scadenza' : n + ' scadenze';
    });
  }

  // ---------- app installata: nessun banner, nessuna statistica, nessuna pubblicità ----------
  function inApp() {
    try {
      if (/[?&]source=app\b/.test(location.search)) { sessionStorage.setItem('spicci-app', '1'); return true; }
      if (sessionStorage.getItem('spicci-app') === '1') return true;
    } catch (e) {}
    return (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches)) ||
      window.navigator.standalone === true || document.referrer.indexOf('android-app://') === 0;
  }
  var APP = inApp();

  // Data del catalogo in fondo all'app (da sito-config.js, scritto a ogni aggiornamento)
  function scriviData() { var d = document.getElementById('dataCat'); if (d && C.aggiornato) d.textContent = C.aggiornato; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scriviData); else scriviData();

  function togliSpazi() {
    var L = document.querySelectorAll('.adv');
    for (var i = 0; i < L.length; i++) L[i].parentNode.removeChild(L[i]);
  }
  function pronto(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', f); else f(); }

  var timer = 0, dialogo = null, precedente = null, vista = false, sospeso = false;
  // La pagina 404 di GitHub Pages conserva nel browser il percorso richiesto.
  var pagineInfo = /\/(cookie|privacy|termini|404)(?:\.html)?\/?$/i.test(location.pathname) ||
    !!document.querySelector('meta[name="robots"][content="noindex"]');
  // Mai nella schermata dell'app (index.html): lì ci sono le risposte del profilo.
  var esclusa = APP || pagina === 'app' || pagineInfo || window.top !== window || navigator.globalPrivacyControl === true;
  var MISURA = 'spicci-misura', caricato = false;
  // Cancella anche la memoria della vecchia misurazione sp1, non più usata.
  function pulisci() {
    try { localStorage.removeItem(MISURA); } catch (e) {}
    try {
      var nomi = document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
        .filter(function (n) { return n === '_ga' || n.indexOf('_ga_') === 0; });
      nomi.forEach(function (n) {
        ['', '; domain=' + location.hostname, '; domain=.' + location.hostname].forEach(function (d) {
          document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
        });
      });
    } catch (e) {}
  }
  function spegni() {
    sospeso = true;
    if (caricato && typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    }
    if (id) window['ga-disable-' + id] = true;
    if (!consentito()) pulisci();
  }
  // Indirizzo della pagina senza parametri né frammenti: nessun dato digitato arriva a Google.
  // La provenienza (es. Google, Instagram) resta visibile: serve a sapere da dove arrivano le visite.
  function indirizzo() { return location.origin + location.pathname; }
  // Carica Google Analytics solo dopo il consenso; pubblicità e segnali di Google sempre negati.
  function carica() {
    if (caricato) { window['ga-disable-' + id] = false; window.gtag('consent', 'update', {analytics_storage:'granted'}); return; }
    caricato = true;
    window['ga-disable-' + id] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    window.gtag('set', 'ads_data_redaction', true);
    window.gtag('js', new Date());
    window.gtag('config', id, {send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,
      page_location:indirizzo()});
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  }
  // Solo eventi prestabiliti, senza parametri personali.
  function registra(nome) {
    if (esclusa || sospeso || eventi.indexOf(nome) < 0 || !consentito() || navigator.globalPrivacyControl === true) return;
    try {
      carica();
      window.gtag('event', nome, nome === 'page_view' ? {page_location:indirizzo(),page_title:document.title} : {});
    } catch (e) {}
  }
  function statoLocale() {
    var msg=document.getElementById('sp-stato-locale'), rev=document.getElementById('sp-revoca');
    if(!msg) return;
    var s=scelta();
    var testo = !attivo ? 'Le statistiche sono disattivate.' :
      !libero() ? 'La misurazione è sospesa in questa modalità del browser.' :
      !s ? 'Statistiche disattivate. Non hai ancora espresso una scelta valida in questo browser.' :
      s.stat ? 'Hai accettato le statistiche. Puoi revocarle qui in qualsiasi momento.' :
      'Hai rifiutato le statistiche. Puoi continuare a usare tutte le funzioni del sito.';
    if(attivo && s) testo+=' Scelta valida fino al '+new Date(scadenza(s.t)).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'})+'.';
    msg.textContent=testo;
    if(rev) {
      rev.hidden=!(attivo && s && s.stat);
      rev.onclick=function(){salva(false,null);};
    }
  }
  function applica() {
    statoLocale();
    clearTimeout(timer);
    var s = scelta();
    if (!s && attivo) { try { localStorage.removeItem(CHIAVE); } catch (e) {} }
    if (s) timer = setTimeout(applica,Math.min(86400000,Math.max(1,scadenza(s.t)-ora()+5)));
    if (!s || !s.stat || esclusa || !attivo) { spegni(); return; }
    sospeso = false;
    if (!vista && !document.hidden) { vista = true; registra('page_view'); }
  }
  // Solo campagne approvate per una pagina pubblica. Il profilo non viene letto.
  var CHIAVE_SP = 'spicci-sponsor', edizione = 'contesto-1', offerta = C.sponsor;
  var inserzione = null, timerSponsor = 0;
  function libero() { return !APP && window.top === window && navigator.globalPrivacyControl !== true; }
  function campagna() {
    if (!offerta || !/^[a-f0-9]{20}$/.test(offerta.versione) || location.origin !== 'https://spiccibonus.it' || root.origin !== location.origin ||
        offerta.tipo !== edizione || !Array.isArray(offerta.pagine) ||
        !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:\/[a-zA-Z0-9._~/-]*)?$/.test(offerta.sito)) return false;
    return offerta.dal <= ora() && ora() < offerta.fino;
  }
  function paginaSponsor() {
    var p = location.pathname.replace(/\/index\.html$/,'/');
    return libero() && pagina === 'sito' && campagna() && !location.search &&
      /^\/(?:bonus\/|scadenze\.html|regioni\/(?:[a-z-]+\.html)?)$/.test(p) && offerta.pagine.indexOf(p) !== -1;
  }
  function sceltaSponsor() {
    try {
      var z = JSON.parse(localStorage.getItem(CHIAVE_SP) || 'null');
      if (z && z.v === edizione && typeof z.si === 'boolean' && (!z.si || (offerta && offerta.versione === z.camp)) &&
          Number.isSafeInteger(z.t) && z.t <= ora() && scadenza(z.t) > ora()) return z;
    } catch (e) {}
    return null;
  }
  function rimuoviSponsor() {
    if (inserzione) inserzione.remove();
    inserzione = null;
  }
  function mostraSponsor() {
    clearTimeout(timerSponsor);
    if (!campagna()) {
      if (offerta && offerta.fino <= ora()) {
        try { var vecchia=JSON.parse(localStorage.getItem(CHIAVE_SP)); if(vecchia && vecchia.si && vecchia.camp===offerta.versione)localStorage.removeItem(CHIAVE_SP); } catch(e) {}
      }
      rimuoviSponsor(); return;
    }
    var z = sceltaSponsor();
    if (!z) { try { var scaduta=JSON.parse(localStorage.getItem(CHIAVE_SP)); if (scaduta && !(scadenza(scaduta.t) > ora())) localStorage.removeItem(CHIAVE_SP); } catch(e) {} }
    if (!paginaSponsor() || !z || !z.si) { rimuoviSponsor(); return; }
    timerSponsor = setTimeout(mostraSponsor,Math.max(1,Math.min(86400000,scadenza(z.t)-ora()+5,offerta.fino-ora()+5)));
    if (inserzione) return;
    var zona = document.querySelector('main');
    if (!zona) return;
    inserzione = document.createElement('aside');
    inserzione.className = 'sp-spot';
    inserzione.setAttribute('aria-label','Pubblicità');
    function testo(tag,t) {
      var n = document.createElement(tag); n.textContent = t; inserzione.appendChild(n); return n;
    }
    testo('small','Pubblicità, '+offerta.nome);
    testo('strong',offerta.titolo);
    testo('p',offerta.testo);
    var link = testo('a','Visita il sito di '+offerta.nome);
    link.href=offerta.sito; link.target='_blank'; link.rel='sponsored nofollow noopener noreferrer';
    link.referrerPolicy='no-referrer';
    var b=testo('button','Gestisci preferenze'); b.type='button'; b.onclick=function(){ preferenze(true); };
    zona.appendChild(inserzione);
  }
  function chiudi() {
    if (!dialogo) return;
    if (dialogo.open && dialogo.close) dialogo.close();
    dialogo.remove(); dialogo = null;
    if (precedente && precedente.focus) precedente.focus();
    precedente = null;
  }
  function salva(stat,spot) {
    var errore = false;
    function registraScelta(k,oggetto) {
      try {
        var t = JSON.stringify(oggetto);
        localStorage.setItem(k,t);
        if (localStorage.getItem(k) !== t) throw Error();
      } catch (e) {
        errore = true;
        try { localStorage.removeItem(k); } catch (ignora) {}
      }
    }
    var s = scelta(), z = sceltaSponsor();
    if (attivo && stat !== null && (!s || s.stat !== stat)) {
      registraScelta(CHIAVE,{v:VERSIONE,t:ora(),stat:stat,dest:id,info:INFORMATIVA});
    }
    if ((campagna() || z) && spot !== null && (!z || z.si !== spot)) {
      registraScelta(CHIAVE_SP,{v:edizione,t:ora(),si:spot,camp:spot?offerta.versione:null});
    }
    if (errore) {
      try {localStorage.removeItem(CHIAVE);localStorage.removeItem(CHIAVE_SP);} catch (e) {}
      spegni(); pulisci(); rimuoviSponsor();
      statoLocale();
      var err=dialogo?dialogo.querySelector('[role=status]'):document.getElementById('sp-stato-locale');
      if(err)err.textContent = 'Impossibile salvare. Le opzioni sono sospese in questa pagina. Verifica le impostazioni del browser.';
      return;
    }
    if (stat === false) { spegni(); pulisci(); }
    if (attivo) applica();
    mostraSponsor();
    chiudi();
  }
  function preferenze(manuale) {
    if (dialogo) { if (manuale) dialogo.focus(); return; }
    var s=scelta(), z=sceltaSponsor();
    var stat=attivo && libero(), spot=libero() && campagna() && (manuale || paginaSponsor());
    var revStat=!stat && attivo && s && s.stat, revSpot=!spot && z && z.si && manuale;
    var opz=stat || spot;
    precedente=document.activeElement;
    dialogo=document.createElement('dialog');
    dialogo.className='sp-cons'; dialogo.tabIndex=-1;
    dialogo.setAttribute('aria-labelledby','sp-cons-t');
    dialogo.setAttribute('aria-describedby','sp-cons-p');
    dialogo.innerHTML='<button type="button" class="sp-close" aria-label="Chiudi">×</button>'+
      '<h2 id="sp-cons-t">Cookie e preferenze</h2><p id="sp-cons-p"></p>'+
      '<div class="sp-elenco"></div><p class="sp-altro"><a class="sp-policy">Cookie policy</a><a class="sp-privacy">Privacy</a><a class="sp-come">Come funzionano gli sponsor</a></p>'+
      '<div class="sp-azioni"></div><small role="status"></small>';
    var p=dialogo.querySelector('#sp-cons-p'), x=dialogo.querySelector('.sp-close');
    var lista=dialogo.querySelector('.sp-elenco'),bottoni=dialogo.querySelector('.sp-azioni');
    var iniziale = (stat && !s) || (spot && !z);
    p.textContent = opz ? 'Puoi cercare i bonus anche se rifiuti. Cambia idea in qualsiasi momento da “Preferenze cookie” a fondo pagina.'+
      (iniziale?' Con la X rifiuti le nuove opzioni.':'') :
      'Le tue risposte restano nel browser. Puoi cercare i bonus gratis, senza pubblicità personalizzata.';
    function riga(t,descr,stato,sceltaAttiva) {
      var d=document.createElement(stato ? 'div' : 'label');
      d.className='sp-riga';
      var testo=document.createElement('span'),nome=document.createElement('strong'),spiega=document.createElement('small');
      nome.textContent=t; spiega.textContent=descr;
      testo.appendChild(nome);testo.appendChild(spiega);d.appendChild(testo);
      var v=document.createElement(stato ? 'span' : 'input');
      if (stato) {v.className='sp-stato';v.textContent=stato;}
      else {v.type='checkbox';v.setAttribute('role','switch');v.setAttribute('aria-label',t);v.checked=!!sceltaAttiva;}
      d.appendChild(v); lista.appendChild(d); return v;
    }
    riga('Funzioni essenziali','Profilo e preferiti restano in questo browser.','Sempre attive');
    var unica=stat && !spot;
    var a=riga('Statistiche',stat ? 'Con il tuo consenso usiamo Google Analytics (cookie _ga) per contare visite, pagine viste e clic verso gli enti. Google non riceve le risposte del profilo.' : 'Nessuna statistica da questa pagina.',stat?(unica?(s?(s.stat?'Accettate':'Rifiutate'):'Facoltative'):null):'Non attive',s && s.stat);
    var b=(spot || revSpot || !stat) ? riga('Sponsor',spot ? 'Mostra i messaggi di '+offerta.nome+' in base alla pagina pubblica che apri. Nessun uso del profilo o tracciamento del partner.' : 'Le aziende non ricevono le tue ricerche, il tuo ISEE o i tuoi recapiti.',spot?null:'Non attivi',z && z.si) : null;
    if(unica){dialogo.querySelector('.sp-come').hidden=true;dialogo.querySelector('.sp-come').setAttribute('hidden','');}
    function azione(testo,f) {
      var n=document.createElement('button'); n.type='button'; n.textContent=testo; n.onclick=f; bottoni.appendChild(n);
    }
    function tutto(si) { salva(stat?si:(revStat?false:null),spot?si:(revSpot?false:null)); }
    if (opz) {
      azione(stat && spot ? 'Rifiuta tutto' : ((stat && s && s.stat)||(spot && z && z.si)?'Revoca il consenso':'Rifiuta'),function(){tutto(false);});
      azione(stat && spot ? 'Accetta tutto' : (stat ? 'Accetta statistiche':'Accetta sponsor'),function(){tutto(true);});
      if(!unica) azione('Salva le mie scelte',function(){salva(stat?a.checked:null,spot?b.checked:null);});
    } else {
      azione('Chiudi',chiudi);
      if (revStat || revSpot) azione('Revoca il consenso',function(){tutto(false);});
    }
    dialogo.querySelector('.sp-policy').href=new URL('cookie.html',root).href;
    dialogo.querySelector('.sp-privacy').href=new URL('privacy.html',root).href;
    dialogo.querySelector('.sp-come').href=new URL('pubblicita.html',root).href;
    x.onclick=function(){
      if (iniziale) salva(stat && !s ? false : null,spot && !z ? false : null);
      if (dialogo) chiudi();
    };
    x.setAttribute('aria-label',iniziale?'Chiudi senza accettare nuove opzioni':'Chiudi senza modifiche');
    dialogo.addEventListener('cancel',function(e){e.preventDefault();x.onclick();});
    dialogo.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();x.onclick();}});
    document.body.appendChild(dialogo);
    if (dialogo.showModal) dialogo.showModal();
    else {dialogo.setAttribute('open',''); dialogo.setAttribute('role','dialog');}
    dialogo.focus();
  }

  window.spicciPreferenzeCookie=function(){ preferenze(true); };
  function aggiorna() { chiudi(); if (attivo) applica(); mostraSponsor(); }
  window.addEventListener('storage',function(e){ if (e.key===CHIAVE || e.key===CHIAVE_SP || e.key===null) aggiorna(); });
  window.addEventListener('pageshow',function(e){ if (e.persisted) aggiorna(); });
  document.addEventListener('visibilitychange',function(){ if (!document.hidden) { if (attivo) applica(); mostraSponsor(); } });
  document.addEventListener('submit',function(e){
    if (!e.isTrusted || !e.target || e.target.id !== 'form') return;
    var risultati=document.getElementById('v-perte');
    if (e.defaultPrevented && risultati && !risultati.hidden) registra('sp_ricerca_completata');
  });
  document.addEventListener('click',function(e){
    if (!e.isTrusted || e.defaultPrevented || !e.target || !e.target.closest) return;
    var a=e.target.closest('a');
    if (!a) return;
    if (location.pathname==='/pro.html' && a.matches('.cta[href^="mailto:"]')) registra('sp_contatto_pro');
    else if (a.protocol==='https:' && a.origin!==location.origin &&
      (a.matches('.fascia a.bott[target="_blank"]') ||
      (/^\/bonus\/[^/]+\.html$/.test(location.pathname) && a.matches('main a.btn[target="_blank"]')))) registra('sp_apri_ente');
  });
  pronto(function(){
    togliSpazi();
    var b=document.querySelectorAll('[data-preferenze-cookie]');
    for (var i=0;i<b.length;i++) b[i].addEventListener('click',function(e){e.preventDefault(); preferenze(true);});
    if (!attivo && C.criterio === VERSIONE && C.statistiche === '') { pulisci(); }
    if (attivo) applica(); else statoLocale();
    mostraSponsor();
    if ((attivo && !esclusa && !scelta()) || (paginaSponsor() && !sceltaSponsor())) preferenze(false);
  });
})();

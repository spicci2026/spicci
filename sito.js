/* Spicci | Conteggi facoltativi sul server di Spicci. Vedi strumenti/misurazione.md. */
(function () {
  'use strict';
  var C = window.SPICCI_CONFIG || {};
  var CHIAVE = 'spicci-consenso', VERSIONE = 'sp1';
  var pagina = (document.currentScript && document.currentScript.getAttribute('data-pagina')) || 'sito';
  var root = new URL('./', document.currentScript.src);
  var id = 'https://stat.spiccibonus.it/v1/evento';
  var attivo = location.origin === 'https://spiccibonus.it' && root.origin === location.origin &&
    C.statistiche === id && C.criterio === VERSIONE;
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
      if (!s || s.v !== VERSIONE || s.dest !== id || typeof s.stat !== 'boolean' ||
          !Number.isSafeInteger(s.t) || s.t > ora() || !(scadenza(s.t) > ora())) return null;
      return s;
    } catch (e) { return null; }
  }
  function consentito() { var s = scelta(); return !!(attivo && s && s.stat); }
  // Un solo foglio di stile per le schede, le pagine locali e il calendario.
  // I percorsi restano validi anche in una sottocartella di GitHub Pages.
  if (pagina !== 'app' && document.currentScript && document.currentScript.src) {
    var stile = document.createElement('link');
    stile.rel = 'stylesheet';
    stile.href = new URL('spicci.css?v=55538577b4', document.currentScript.src).href;
    document.head.appendChild(stile);
  }

  // Il calendario resta leggibile anche senza JavaScript. Le ricerche sono locali.
  var filtro = document.getElementById('cercaScadenza');
  if (filtro) {
    var righe = document.querySelectorAll('#calendario tbody tr');
    var conteggio = document.getElementById('numeroScadenze');
    var normalizza = function (v) {
      return v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    };
    var testi = Array.prototype.map.call(righe, function (r) { return normalizza(r.innerText); });
    filtro.parentNode.hidden = false;
    filtro.addEventListener('input', function () {
      var parti = normalizza(filtro.value).split(' '), n = 0;
      testi.forEach(function (testo, i) {
        var visibile = parti.every(function (parte) { return testo.indexOf(parte) !== -1; });
        righe[i].hidden = !visibile;
        if (visibile) n++;
      });
      conteggio.textContent = !filtro.value ? '' : n === 0 ? 'Nessuna scadenza trovata. Prova con un altro nome.' : n === 1 ? '1 scadenza' : n + ' scadenze';
      document.getElementById('calendario').hidden = !n;
    });
  }

  // ---------- app installata: nessun banner, nessuna statistica, nessuna pubblicità ----------
  function inApp() {
    try {
      if (/[?&]source=app\b/.test(location.search)) sessionStorage.setItem('spicci-app', '1');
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
  var pagineInfo = /\/(cookie|privacy|termini|404)\.html$/.test(location.pathname);
  var esclusa = APP || pagineInfo || window.top !== window || navigator.globalPrivacyControl === true;
  var MISURA = 'spicci-misura';
  function pulisci() { try { localStorage.removeItem(MISURA); } catch (e) {} }
  function spegni() { sospeso = true; if (!consentito()) pulisci(); }
  function canale() {
    try {
      if (!document.referrer) return 'diretto';
      var h = new URL(document.referrer).hostname;
      if (h === location.hostname) return 'diretto';
      if (/(^|\.)(google\.(it|com)|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(h)) return 'ricerca';
      if (/(^|\.)(facebook\.com|instagram\.com|tiktok\.com|t\.co|linkedin\.com|youtube\.com)$/.test(h)) return 'social';
    } catch (e) {}
    return 'altro';
  }
  // Nessun identificativo. Il browser calcola solo indicatori sì/no.
  function registra(nome) {
    if (esclusa || sospeso || eventi.indexOf(nome) < 0 || !consentito() || navigator.globalPrivacyControl === true) return;
    try {
      var t = ora(), m = new Intl.DateTimeFormat('sv-SE', {year:'numeric', month:'2-digit',timeZone:'Europe/Rome'}).format(t);
      var p;
      try { p = JSON.parse(localStorage.getItem(MISURA)); } catch (e) {}
      if (!p || !Number.isSafeInteger(p.ultimo) || p.ultimo > t || p.ultimo < scelta().t) p = {};
      var nuovo = p.mese !== m, delta = t - p.ultimo;
      var visita = nuovo || delta >= 1800000;
      var ritorno = visita && delta >= 1800000 && delta <= 2592000000;
      if (visita) p = {};
      var ricerca = nome === 'sp_ricerca_completata', ente = nome === 'sp_apri_ente';
      var azione = {v:VERSIONE,e:nome,browser:nuovo,visita:visita,ritorno:ritorno,
        prima_ricerca:ricerca && !p.r,primo_ente:ente && !p.a,
        percorso:ente && !!p.r && !p.f,fonte:visita ? canale() : 'nessuna'};
      var stato = {mese:m,ultimo:t,r:!!p.r || ricerca,a:!!p.a || ente,f:!!p.f || azione.percorso};
      if (!consentito()) return;
      localStorage.setItem(MISURA, JSON.stringify(stato));
      fetch(id,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
        redirect:'error',keepalive:true,headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify(azione)}).catch(function(){});
    } catch (e) {} // Memoria bloccata o rete assente. Nessuna coda né recupero retroattivo.
  }
  function applica() {
    clearTimeout(timer);
    var s = scelta();
    if (!s && attivo) { try { localStorage.removeItem(CHIAVE); } catch (e) {} }
    if (s) timer = setTimeout(applica,Math.min(86400000,Math.max(1,scadenza(s.t)-ora()+5)));
    if (!s || !s.stat || esclusa || !attivo) { spegni(); return; }
    sospeso = false;
    if (!vista && !document.hidden) { vista = true; registra('page_view'); }
  }
  function chiudi() {
    if (!dialogo) return;
    dialogo.remove(); dialogo = null;
    if (precedente && precedente.focus) precedente.focus();
    precedente = null;
  }
  function scegli(si) {
    var salvato = false;
    try {
      if (attivo) {
        if (si && consentito()) { chiudi(); return; }
        localStorage.setItem(CHIAVE,JSON.stringify({v:VERSIONE,t:ora(),stat:si,dest:id}));
        var s = scelta(); salvato = !!s && s.stat === si;
      } else localStorage.removeItem(CHIAVE);
    } catch (e) {}
    if (!salvato || !si) { spegni(); pulisci(); }
    if (!salvato && !si && attivo) { try { localStorage.removeItem(CHIAVE); } catch (e) {} }
    if (salvato) applica();
    if (!salvato && si) {
      dialogo.querySelector('[role=status]').textContent = 'Il browser non ha salvato la scelta. Le statistiche restano disattivate.';
      return;
    }
    chiudi();
  }
  function preferenze(manuale) {
    if (dialogo) { if (manuale) dialogo.focus(); return; }
    var opt = attivo && !APP && navigator.globalPrivacyControl !== true && window.top === window;
    var s = scelta();
    precedente = manuale ? document.activeElement : null;
    dialogo = document.createElement('aside');
    dialogo.className = 'sp-cons'; dialogo.tabIndex = -1;
    dialogo.setAttribute('role','dialog'); dialogo.setAttribute('aria-labelledby','sp-cons-t');
    dialogo.setAttribute('aria-describedby','sp-cons-p');
    dialogo.innerHTML = '<button type="button" class="sp-close" aria-label="Chiudi">×</button>' +
      '<h2 id="sp-cons-t">Preferenze cookie</h2><p id="sp-cons-p"></p>' +
      '<p><a class="sp-policy">Cookie</a> · <a class="sp-privacy">Privacy</a></p>' +
      '<div class="sp-azioni"></div><small role="status"></small>';
    var p = dialogo.querySelector('#sp-cons-p'), x = dialogo.querySelector('.sp-close');
    var bottoni = dialogo.querySelector('.sp-azioni');
    function azione(testo,f) {
      var b = document.createElement('button'); b.type='button'; b.textContent=testo; b.onclick=f; bottoni.appendChild(b);
    }
    if (opt) {
      p.textContent = 'Spicci funziona anche se rifiuti. Se accetti, usiamo la memoria del browser e il server di Spicci in Germania per stimare browser mensili, visite e provenienza, contare ricerche completate e clic verso enti o contatto Pro. Non inviamo le risposte o il nome del bonus al contatore. Puoi cambiare scelta in fondo alla pagina.';
      if (s) dialogo.querySelector('[role=status]').textContent = 'Scelta salvata il ' + new Date(s.t).toLocaleDateString('it-IT') + (s.stat ? ' · Statistiche accettate' : ' · Statistiche rifiutate');
      azione(s && s.stat ? 'Revoca il consenso' : 'Rifiuta',function(){ scegli(false); });
      azione('Accetta statistiche',function(){ scegli(true); });
    } else {
      p.textContent = 'Statistiche e pubblicità disattivate. Il profilo e i preferiti restano in questo browser. Puoi eliminarli dalla sezione Profilo.';
      azione('Chiudi',chiudi);
      if (s && s.stat) azione('Revoca il consenso', function(){ scegli(false); });
    }
    dialogo.querySelector('.sp-policy').href=new URL('cookie.html',root).href;
    dialogo.querySelector('.sp-privacy').href=new URL('privacy.html',root).href;
    x.onclick=function(){ if (opt && !s) scegli(false); else chiudi(); };
    x.setAttribute('aria-label',opt && !s?'Chiudi e rifiuta':'Chiudi senza modifiche');
    dialogo.addEventListener('keydown', function(e){ if (e.key==='Escape') x.onclick(); });
    document.body.appendChild(dialogo);
    if (manuale) dialogo.focus();
  }
  window.spicciPreferenzeCookie=function(){ preferenze(true); };
  function aggiorna() { chiudi(); applica(); }
  window.addEventListener('storage',function(e){ if (e.key===CHIAVE || e.key===null) aggiorna(); });
  window.addEventListener('pageshow',function(e){ if (e.persisted) aggiorna(); });
  document.addEventListener('visibilitychange',function(){ if (!document.hidden) applica(); });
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
      (a.matches('.item .bt.pri,.fcard .btn,.item .golink') ||
      (/^\/bonus\/[^/]+\.html$/.test(location.pathname) && a.matches('main a.btn[target="_blank"]')))) registra('sp_apri_ente');
  });
  pronto(function(){
    togliSpazi();
    var css=document.createElement('style');
    css.textContent='.sp-cons{position:fixed;inset:auto 12px 16px;z-index:10000;max-width:570px;max-height:80vh;overflow:auto;box-sizing:border-box;margin:auto;background:#fff;color:#112f36;box-shadow:0 12px 58px #092f3640;border:1px solid #c5dcd5;border-radius:20px;padding:20px;font:15px/1.45 DM,system-ui,sans-serif}.sp-cons h2{margin:0 32px 8px 0!important;font-size:20px!important}.sp-cons p{margin:6px 0 12px}.sp-cons a{font-weight:bold;color:#036653}.sp-cons button{cursor:pointer;font:inherit;color:#036653;background:white;border:1px solid #087465;padding:9px 12px;border-radius:11px;min-height:44px;font-weight:bold}.sp-cons .sp-close{position:absolute;top:7px;right:8px;width:44px;border:0;font:24px/1 sans-serif}.sp-azioni{display:flex;flex-wrap:wrap;gap:8px}.sp-azioni button{flex:1 1 176px}.sp-azioni button:hover{background:#e2f5ee}.sp-cons small:not(:empty){display:block;color:#52666b;margin-top:10px}@media(max-width:900px){.app .sp-cons{bottom:calc(76px + env(safe-area-inset-bottom));max-height:calc(94vh - 82px)}}';
    document.head.appendChild(css);
    var b=document.querySelectorAll('[data-preferenze-cookie]');
    for (var i=0;i<b.length;i++) b[i].addEventListener('click',function(e){e.preventDefault(); preferenze(true);});
    if (!attivo && C.criterio === VERSIONE && C.statistiche === '') { pulisci(); }
    if (attivo) {
      applica();
      if (!esclusa && !scelta()) preferenze(false);
    }
  });
})();

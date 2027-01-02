/* Spicci | Conteggio anonimo degli ingressi, per tutti, e statistiche facoltative con Google Analytics 4 (pagine viste e passi fatti), solo dopo il consenso. Vedi strumenti/misurazione.md. */
(function () {
  'use strict';
  var C = window.SPICCI_CONFIG || {};
  var CHIAVE = 'spicci-consenso', VERSIONE = 'ga1', INFORMATIVA = '2027-01-02.1';
  var pagina = (document.currentScript && document.currentScript.getAttribute('data-pagina')) || 'sito';
  var root = new URL('./', document.currentScript.src);
  // ID di misurazione di Google Analytics 4 (da strumenti/sito.json, campo ga4)
  var id = typeof C.statistiche === 'string' && /^G-[A-Z0-9]{4,15}$/.test(C.statistiche) ? C.statistiche : '';
  var attivo = location.origin === 'https://spiccibonus.it' && root.origin === location.origin &&
    !!id && C.criterio === VERSIONE;
  // Eventi ammessi, tutti senza parametri: pagina vista, contatto Pro e i passi fatti (dal 2/1/2027, richiesta del titolare).
  var eventi = ['page_view', 'sp_apri_ente', 'sp_contatto_pro', 'sp_sceglie_zona', 'sp_sceglie_categoria', 'sp_apri_dettaglio', 'sp_salva', 'sp_promemoria', 'sp_condividi'];
  // Il ponte (misura.html) è una pagina vuota che la schermata dell'app apre in un riquadro nascosto: Google Analytics si carica lì,
  // mai nella pagina dove si scrive il profilo, e riceve dall'app soltanto il nome di un passo fatto.
  var PONTE = false;
  try { PONTE = pagina === 'ponte' && window.parent !== window && window.parent === window.top && window.parent.location.origin === location.origin && /\/misura\.html$/.test(location.pathname); } catch (e) {}
  var erroreMemoria = false;
  var ora = function () { return Date.now(); };
  function scadenza(t) {
    var d = new Date(t), giorno = d.getUTCDate();
    d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 6);
    var fine = new Date(d.getTime()); fine.setUTCMonth(fine.getUTCMonth() + 1, 0);
    d.setUTCDate(Math.min(giorno, fine.getUTCDate())); return d.getTime();
  }
  function scelta() {
    if (erroreMemoria) return null;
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
    // Tra un aggiornamento e l'altro, i giorni già passati spariscono da soli.
    var oggi = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Rome', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
    Array.prototype.slice.call(document.querySelectorAll('#calendario tbody tr')).forEach(function (r) { if (r.querySelector('time').getAttribute('datetime') < oggi) r.remove(); });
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
    if (new URL(location.href).searchParams.getAll('source').indexOf('app') !== -1) {
      try { sessionStorage.setItem('spicci-app', '1'); } catch (e) {}
      return true;
    }
    try {
      if (sessionStorage.getItem('spicci-app') === '1') return true;
    } catch (e) {}
    return (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches)) ||
      // Solo l'app di Spicci: chi apre un link da Gmail, Telegram o un'altra app Android arriva con lo stesso prefisso ma sta usando il browser.
      window.navigator.standalone === true || /^android-app:\/\/it\.spicci\.app(?:\/|$)/.test(document.referrer);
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

  // ---------- conteggio anonimo di chi entra (richiesta del titolare del 2/1/2027) ----------
  // Conta tutti, anche chi rifiuta le statistiche: non usa cookie, non scrive niente nel browser e non riconosce nessuno.
  // Partono solo l'indirizzo pubblico della pagina, il suo titolo e il dominio da cui si arriva. Mai le risposte del profilo né quello che sta nell'indirizzo.
  // Spento se in strumenti/sito.json il campo "conteggio" (nome dell'account GoatCounter) è vuoto.
  // Restano fuori l'app installata, le pagine dentro altri siti, chi ha Global Privacy Control e chi ha scelto "Non contare le mie visite".
  var CONTA = location.origin === 'https://spiccibonus.it' && root.origin === location.origin && typeof C.conteggio === 'string' &&
    /^[a-z0-9][a-z0-9-]{1,48}$/.test(C.conteggio) ? 'https://' + C.conteggio + '.goatcounter.com/count' : '';
  var FUORI = 'spicci-nonconta', contato = false;
  function nonContare() { try { return localStorage.getItem(FUORI) === '1'; } catch (e) { return false; } }
  function manda(pagina, titolo, da, evento) {
    try {
      var r = fetch(CONTA + '?p=' + encodeURIComponent(pagina) + '&t=' + encodeURIComponent(titolo) + '&r=' + encodeURIComponent(da) + (evento ? '&e=true' : ''),
        {mode:'no-cors',credentials:'omit',cache:'no-store',keepalive:true,referrerPolicy:'no-referrer'});
      if (r && r.catch) r.catch(function () {});
    } catch (e) {}
  }
  function conta() {
    if (!CONTA || contato || document.hidden || APP || window.top !== window || navigator.webdriver || navigator.globalPrivacyControl === true || nonContare()) return;
    contato = true;
    // L'indirizzo è quello pubblico della pagina (canonical), non quello scritto nella barra: un indirizzo sbagliato o con dati in più non parte mai.
    var k = document.querySelector('link[rel="canonical"]'), da = '', interna = false, u;
    try {
      u = new URL(document.referrer);
      if (u.origin === location.origin) interna = true;
      else if (u.protocol === 'https:' || u.protocol === 'http:') da = u.origin;
      else if (u.protocol === 'android-app:') da = 'android-app://' + (u.host || u.pathname.split('/')[2] || '');
    } catch (e) {}
    // Le pagine dei momenti difficili si contano tutte sotto lo stesso nome: quale hai aperto non parte.
    var qui = riservataPag ? '/momenti-difficili' : k ? new URL(k.href).pathname : '/pagina-non-trovata';
    manda(qui, riservataPag ? 'Momenti difficili' : document.title.replace(/ \| Spicci$/, ''), da, false);
    // Un ingresso è una visita che comincia: passare da una pagina all'altra di Spicci non conta di nuovo. Il servizio conta una sola volta chi rientra entro 8 ore.
    if (!interna) manda('ingressi', 'Ingressi nel sito', da, true);
  }
  function sceltaConteggio() {
    var b = document.getElementById('sp-nonconta');
    if (!b || !CONTA) return;
    function scrivi() { b.textContent = nonContare() ? 'Torna a contare le mie visite' : 'Non contare le mie visite'; }
    b.onclick = function () {
      var fuori = !nonContare(), m = document.getElementById('sp-stato-locale');
      try { if (fuori) localStorage.setItem(FUORI, '1'); else localStorage.removeItem(FUORI); } catch (e) {}
      scrivi();
      if (m && nonContare() !== fuori) m.textContent = 'Impossibile salvare la scelta. Verifica le impostazioni del browser.';
    };
    scrivi(); b.hidden = false;
  }

  var timer = 0, dialogo = null, precedente = null, vista = false, sospeso = false;
  // La pagina 404 di GitHub Pages conserva nel browser il percorso richiesto.
  // Le pagine dei momenti difficili (debiti, avvocato, violenza) portano il segno spicci-riservata: niente richiesta sui cookie e niente statistiche.
  var riservataPag = !!document.querySelector('meta[name="spicci-riservata"]');
  var pagineInfo = /\/(cookie|privacy|termini|404)(?:\.html)?\/?$/i.test(location.pathname) ||
    !!document.querySelector('meta[name="robots"][content="noindex"]') || riservataPag;
  // Mai nella schermata dell'app (index.html): lì ci sono le risposte del profilo. I passi fatti nell'app passano dal ponte.
  var esclusa = PONTE ? (APP || navigator.globalPrivacyControl === true) : (APP || pagina === 'app' || pagina === 'ponte' || /^\/(?:index\.html)?$/i.test(location.pathname) ||
    pagineInfo || window.top !== window || navigator.globalPrivacyControl === true);
  var SCHEDA = /^\/bonus\/(?!index(?:\.html)?\/?$)[a-z0-9-]+(?:\.html)?\/?$/.test(location.pathname);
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
    var revoca = caricato && !sospeso;
    sospeso = true;
    if (id) window['ga-disable-' + id] = true;
    if (revoca && typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    }
    var consenso = consentito();
    if (!consenso || !libero()) scartaCoda();
    if (!consenso) pulisci();
  }
  // Indirizzo della pagina senza parametri né frammenti: nessun dato digitato arriva a Google.
  // Dal ponte l'indirizzo è quello della schermata dell'app, senza niente dopo la barra.
  function indirizzo() { return PONTE ? location.origin + '/' : location.origin + location.pathname; }
  // Del sito di provenienza teniamo solo l'origine, mai percorso, ricerca o frammento. Il ponte la riceve dall'app, già ridotta così.
  function provenienza() {
    try {
      var u = new URL(PONTE ? decodeURIComponent(location.hash.slice(1)) : document.referrer);
      if ((u.protocol === 'https:' || u.protocol === 'http:') && !(PONTE && u.origin === location.origin)) return u.origin + '/';
    } catch (e) {}
    return '';
  }
  // Carica Google Analytics solo dopo il consenso; pubblicità e segnali di Google sempre negati.
  function carica() {
    if (caricato) return;
    caricato = true;
    window['ga-disable-' + id] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    window.gtag('set', 'ads_data_redaction', true);
    window.gtag('js', new Date());
    window.gtag('config', id, {send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,
      page_location:indirizzo(),page_referrer:provenienza()});
    var s = document.createElement('script');
    s.async = true;
    s.referrerPolicy = 'no-referrer';
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  }
  // Solo eventi prestabiliti, senza parametri personali.
  function registra(nome) {
    if (esclusa || sospeso || eventi.indexOf(nome) < 0) return;
    if (!consentito() || !libero()) { spegni(); return; }
    try {
      carica();
      window.gtag('event', nome, nome === 'page_view' ? {page_location:indirizzo(),page_title:document.title} : {});
      return true;
    } catch (e) {}
  }
  function statoLocale() {
    var msg=document.getElementById('sp-stato-locale'), rev=document.getElementById('sp-revoca');
    if(!msg) return;
    var s=scelta();
    // Con il conteggio anonimo acceso la scelta riguarda solo Google Analytics: lo si chiama per nome.
    var testo = !attivo ? (CONTA?'Google Analytics è disattivato.':'Le statistiche sono disattivate.') :
      !libero() ? 'La misurazione è sospesa in questa modalità del browser.' :
      !s ? (CONTA?'Google Analytics è disattivato.':'Statistiche disattivate.')+' Non hai ancora espresso una scelta valida in questo browser.' :
      s.stat ? 'Hai accettato '+(CONTA?'Google Analytics. Puoi revocarlo':'le statistiche. Puoi revocarle')+' qui in qualsiasi momento.' :
      'Hai rifiutato '+(CONTA?'Google Analytics':'le statistiche')+'. Puoi continuare a usare tutte le funzioni del sito.';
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
    if (!s || !s.stat || esclusa || !attivo || !libero()) { spegni(); return; }
    // Riprendi anche senza un altro clic. Non ripetere la vista già contata.
    if (sospeso && caricato) {
      window['ga-disable-' + id] = false;
      window.gtag('consent', 'update', {analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    }
    sospeso = false;
    // La pagina di un bonus è anche "un dettaglio aperto", come il pulsante "Come averlo" nell'app.
    if (!vista && !document.hidden) { vista = true; registra('page_view'); if (SCHEDA) registra('sp_apri_dettaglio'); }
  }
  // Solo campagne approvate per una pagina pubblica. Il profilo non viene letto.
  var CHIAVE_SP = 'spicci-sponsor', edizione = 'contesto-1', offerta = C.sponsor;
  var inserzione = null, timerSponsor = 0;
  function libero() { return !APP && (window.top === window || PONTE) && navigator.globalPrivacyControl !== true; }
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
    if (erroreMemoria) return null;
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
    testo('small','Pubblicità · '+offerta.nome);
    testo('strong',offerta.titolo);
    testo('p',offerta.testo);
    var link = testo('a','Visita il sito di '+offerta.nome+' ↗');
    link.href=offerta.sito; link.target='_blank'; link.rel='sponsored nofollow noopener noreferrer';
    link.referrerPolicy='no-referrer';
    var b=testo('button','Gestisci preferenze'); b.type='button'; b.onclick=function(){ preferenze(true); };
    zona.appendChild(inserzione);
  }
  function chiudi() {
    if (!dialogo) return;
    if (dialogo.open && dialogo.close) dialogo.close();
    dialogo.remove(); dialogo = null;
    if (document.body.classList) document.body.classList.remove('sp-con-striscia');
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
    // Se nemmeno la rimozione è possibile, una vecchia scelta non deve riattivare
    // le opzioni alla prossima visibilitychange durante questa visita.
    erroreMemoria = errore;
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
    // Alla prima visita la richiesta è una striscia in basso: chi arriva da un annuncio vede subito quello che cercava e può scegliere senza essere bloccato.
    // Da "Preferenze cookie", o se c'è anche uno sponsor da chiedere, resta la finestra intera con tutte le voci.
    var striscia = !manuale && stat && !spot && typeof dialogo.show === 'function';
    dialogo.className='sp-cons'+(striscia?' sp-striscia':''); dialogo.tabIndex=-1;
    dialogo.setAttribute('aria-labelledby','sp-cons-t');
    dialogo.setAttribute('aria-describedby','sp-cons-p');
    dialogo.innerHTML='<div class="sp-top"><span class="sp-eyebrow">'+
      '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2l8.5 3v6c0 5-4 9-8.5 11C7.5 20 3.5 16 3.5 11V5z"/><path d="m8 12 3 3 5-6"/></svg> SPICCI · PRIVACY</span>'+
      '<button type="button" class="sp-close" aria-label="Chiudi">×</button></div>'+
      '<h2 id="sp-cons-t">Cookie e preferenze</h2><p id="sp-cons-p"></p>'+
      '<div class="sp-elenco"></div><p class="sp-altro"><a class="sp-policy">Cookie policy</a><a class="sp-privacy">Privacy</a><a class="sp-come">Come funzionano gli sponsor</a></p>'+
      '<div class="sp-azioni"></div><small role="status"></small>';
    var p=dialogo.querySelector('#sp-cons-p'), x=dialogo.querySelector('.sp-close');
    var lista=dialogo.querySelector('.sp-elenco'),bottoni=dialogo.querySelector('.sp-azioni');
    var iniziale = (stat && !s) || (spot && !z);
    p.textContent = opz ? 'Puoi cercare i bonus anche se rifiuti. Cambia idea in qualsiasi momento da “Preferenze cookie” a fondo pagina.'+
      (iniziale?' Con la X rifiuti le nuove opzioni.':'') :
      'Le tue risposte restano nel browser. Puoi cercare i bonus gratis, senza pubblicità personalizzata.';
    if (striscia) {
      dialogo.querySelector('#sp-cons-t').textContent=CONTA?'Possiamo usare Google Analytics?':'Possiamo contare le visite?';
      p.textContent=(CONTA?'Contiamo già gli ingressi in modo anonimo, senza cookie. Se accetti usiamo anche Google Analytics (cookie _ga) per misurare':'Solo con il tuo consenso usiamo Google Analytics (cookie _ga) per contare')+' visite, pagine e passi fatti, come i dettagli aperti e i clic verso gli enti. Mai le tue risposte. Se rifiuti o chiudi con la X funziona tutto lo stesso. Cambi idea da “Preferenze cookie”, in fondo.';
    }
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
    riga('Funzioni essenziali','Profilo e preferiti restano in questo browser.'+(CONTA?' Gli ingressi si contano in modo anonimo, senza cookie.':''),'Sempre attive');
    var unica=stat && !spot;
    var a=riga('Statistiche',stat ? 'Con il tuo consenso usiamo Google Analytics (cookie _ga) per contare visite, pagine viste e passi fatti: zona e categoria scelte, dettagli aperti, clic verso gli enti, bonus salvati, promemoria e condivisioni. Google non riceve le risposte del profilo, né quale zona o categoria hai scelto.' : 'Nessuna statistica da questa pagina.',stat?(unica?(s?(s.stat?'Accettate':'Rifiutate'):'Facoltative'):null):'Non attive',s && s.stat);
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
    if (striscia) {
      // In cima al documento, così si incontra per prima anche da tastiera e con i lettori di schermo; il fuoco resta dove stava.
      document.body.prepend(dialogo); dialogo.show(); document.body.classList.add('sp-con-striscia');
      if (dialogo.contains(document.activeElement)) document.activeElement.blur();
      return;
    }
    if (dialogo.showModal) dialogo.showModal();
    else {dialogo.setAttribute('open',''); dialogo.setAttribute('role','dialog');}
    dialogo.focus();
  }

  window.spicciPreferenzeCookie=function(){ preferenze(true); };
  function aggiorna() { chiudi(); if (attivo) applica(); mostraSponsor(); ponteApri(); }
  // ---------- passi fatti (dal 2/1/2027, richiesta del titolare): zona, categoria, dettaglio, ente, salvataggio, promemoria, condivisione ----------
  // Le pagine dicono solo "è successo" con un segnale interno (spicci-passo): niente nomi, niente valori. Qui si decide se contarlo:
  // solo con il consenso, senza parametri, mai dentro un elemento data-riservata né nelle pagine dei momenti difficili.
  var PASSI = {zona:'sp_sceglie_zona', categoria:'sp_sceglie_categoria', dettaglio:'sp_apri_dettaglio', ente:'sp_apri_ente', salva:'sp_salva', promemoria:'sp_promemoria', condividi:'sp_condividi'};
  var ponte = null, ponteOk = false, coda = [], unaVolta = {}, nPassi = 0;
  function ponteApri() {
    if (ponte || pagina !== 'app' || !attivo || !consentito() || !libero() || !document.body) return;
    ponte = document.createElement('iframe'); ponte.hidden = true; ponte.tabIndex = -1; ponte.title = 'Statistiche';
    ponte.setAttribute('aria-hidden', 'true'); ponte.setAttribute('hidden', '');
    ponte.src = new URL('misura.html', root).href + '#' + encodeURIComponent(provenienza());
    document.body.appendChild(ponte);
  }
  // Alla revoca liberiamo solo i posti dei passi ancora in attesa. Quelli già inviati restano contati.
  function scartaCoda() {
    nPassi -= coda.length;
    coda.forEach(function (n) { delete unaVolta[n]; });
    coda.length = 0;
  }
  function ponteManda() {
    if (!ponte || !ponteOk || !ponte.contentWindow) return;
    if (!consentito() || !libero()) { scartaCoda(); return; }
    while (coda.length) { try { ponte.contentWindow.postMessage({sp:coda.shift()}, location.origin); } catch (e) {} }
  }
  function passo(e) {
    if (!e || typeof e.detail !== 'string' || !Object.prototype.hasOwnProperty.call(PASSI, e.detail)) return;
    var n = PASSI[e.detail], t = e.target;
    if (PONTE || pagineInfo || (t && t.closest && t.closest('[data-riservata]'))) return;
    // Solo i passi ammessi consumano il limite. Nessun recupero delle scelte precedenti al consenso.
    if (pagina === 'app' && (!consentito() || !libero())) { scartaCoda(); return; }
    var singolo = n === 'sp_sceglie_zona' || n === 'sp_sceglie_categoria';
    if (nPassi >= 40 || (singolo && unaVolta[n])) return;
    if (pagina === 'app') coda.push(n);
    else if (!registra(n)) return;
    if (singolo) unaVolta[n] = 1;
    nPassi++;
    if (pagina === 'app') { ponteApri(); ponteManda(); }
  }
  document.addEventListener('spicci-passo', passo);
  window.addEventListener('message', function (e) {
    if (!e || e.origin !== location.origin || !e.data) return;
    if (PONTE) { if (e.source === window.parent && typeof e.data.sp === 'string' && eventi.indexOf(e.data.sp) > 0) registra(e.data.sp); }
    else if (ponte && e.source === ponte.contentWindow && e.data === 'sp-pronto') { ponteOk = true; ponteManda(); }
  });
  window.addEventListener('storage',function(e){ if (e.key===CHIAVE || e.key===CHIAVE_SP || e.key===null) aggiorna(); });
  window.addEventListener('pageshow',function(e){ if (e.persisted) aggiorna(); });
  document.addEventListener('visibilitychange',function(){ if (!document.hidden) { conta(); if (attivo) applica(); mostraSponsor(); } });
  // Il marcatore è riservato al link dell'ente nella singola scheda generata.
  // Le ricerche, i filtri e i promemoria restano sul dispositivo.
  function clic(e){
    if (!e.isTrusted || e.defaultPrevented || !e.target || !e.target.closest) return;
    if (e.type === 'auxclick' && e.button !== 1) return;
    var a=e.target.closest('a');
    if (!a) return;
    if (location.pathname==='/pro.html' && a.matches('.cta[href^="mailto:"]')) registra('sp_contatto_pro');
    else if (/^\/bonus\/(?!index(?:\.html)?\/?$)[a-z0-9-]+(?:\.html)?\/?$/.test(location.pathname) &&
      a.protocol==='https:' && a.origin!==location.origin &&
      a.matches('main a[data-sp-ente][target="_blank"]')) registra('sp_apri_ente');
  }
  document.addEventListener('click',clic);
  document.addEventListener('auxclick',clic);
  pronto(function(){
    togliSpazi();
    var css=document.createElement('style');
    css.textContent=`dialog.sp-cons{box-sizing:border-box;position:fixed;inset:0;max-height:calc(100vh - 26px);max-height:calc(100dvh - 26px);width:min(535px,calc(100vw - 26px));max-width:none;padding:22px 24px;margin:auto;border-radius:22px;background:#fff;color:#103831;border:1px solid #d5e5dc;box-shadow:0 12px 64px #0e373340;font:15px/1.44 DM,system-ui,sans-serif;overflow:auto;overscroll-behavior:contain;z-index:10000}
.sp-cons::backdrop{background:#072b294f;backdrop-filter:blur(2px)}
.sp-cons *{box-sizing:border-box}
.sp-cons .sp-top,.sp-cons .sp-eyebrow,.sp-cons .sp-riga,.sp-cons .sp-altro,.sp-cons .sp-azioni{display:flex;align-items:center;gap:10px}
.sp-cons .sp-top{justify-content:space-between;margin:-8px -8px 0 0}
.sp-cons .sp-eyebrow{font-size:11px;font-weight:700;letter-spacing:1.55px;color:#00725e;gap:7px}
.sp-cons h2#sp-cons-t{margin:0 0 6px;padding:0;letter-spacing:-.6px;font-size:25px;line-height:1.16;color:#112f36}
.sp-cons p#sp-cons-p{color:#405e5b;font-size:14px;line-height:1.45;margin:0 0 16px}
.sp-cons .sp-elenco{border:1px solid #dbe8e2;border-radius:16px;background:#fafcfb}
.sp-cons .sp-riga{padding:13px 15px;justify-content:space-between;margin:0;min-height:60px;text-align:left;color:#163b36;line-height:1.35}
.sp-cons .sp-riga+.sp-riga{border-top:1px solid #dfece5}
.sp-cons label.sp-riga{cursor:pointer}
.sp-cons .sp-riga strong{display:block;font-size:14px}
.sp-cons .sp-riga small{display:block;color:#46605c;font-weight:400;font-size:13px;margin-top:3px}
.sp-cons .sp-stato{font-size:11.5px;flex-shrink:0;font-weight:700;color:#526566;background:#eaf0ee;padding:4px 8px;border-radius:10px}
.sp-cons .sp-riga:first-child .sp-stato{background:#d9f4e8;color:#006451}
.sp-cons input[role=switch]{appearance:none;display:block;position:relative;flex:0 0 46px;cursor:pointer;width:46px;min-height:0;height:26px;margin:0;border:1px solid #758f88;border-radius:24px;padding:0;background:#687f7c}
.sp-cons input[role=switch]:before{display:block;content:'';position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:white}
.sp-cons input[role=switch]:checked{background:#006b57;border-color:#006b57}
.sp-cons input[role=switch]:checked:before{left:23px}
.sp-cons .sp-altro{flex-wrap:wrap;gap:7px 17px;margin:15px 0 17px}
.sp-cons a,.sp-spot a{color:#006751;text-decoration:underline;text-underline-offset:3px;font-size:13px;font-weight:700}
.sp-cons button,.sp-spot button{border:1px solid #006b58;border-radius:12px;background:white;color:#006651;min-height:44px;font:inherit;font-weight:700;font-size:14px;cursor:pointer;padding:9px 10px}
.sp-cons button.sp-close{min-width:44px;width:44px;height:44px;min-height:44px;font:24px/1 system-ui;padding:0;border:none;background:#f1f6f3}
.sp-cons .sp-azioni{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.sp-cons .sp-azioni button:only-child,.sp-cons .sp-azioni button:nth-child(3){grid-column:1 / -1;color:#fff;background:#006752}
.sp-cons button:hover{box-shadow:inset 0 0 0 2px #009477}
.sp-cons :focus-visible,.sp-spot :focus-visible{outline:3px solid #c16a00;outline-offset:3px}
.sp-cons [role=status]:not(:empty){display:block;font-size:13px;margin-top:9px;color:#864125}
.sp-spot{border:1px solid #d7e3de;padding:18px;margin:32px 0 16px;border-radius:16px;text-align:left;background:#f4f8f6;color:#153835}
.sp-spot small,.sp-spot strong{display:block}
.sp-spot small{font-size:12px;color:#415c57;letter-spacing:.6px}
.sp-spot strong{font-size:19px;margin:7px 0}
.sp-spot button{margin-left:14px;border:0;background:transparent;font-size:12px;text-decoration:underline}
@media(max-width:540px){dialog.sp-cons:not(.sp-striscia){width:calc(100vw - 16px);padding:16px 15px;border-radius:19px;margin:auto auto max(8px,env(safe-area-inset-bottom));max-height:calc(100dvh - 18px - env(safe-area-inset-bottom))}.sp-cons .sp-riga{padding:11px;gap:6px}.sp-cons h2#sp-cons-t{font-size:22px}.sp-cons .sp-altro{gap:7px 12px}.sp-cons .sp-stato{font-size:11px}.sp-cons .sp-azioni button{font-size:13px;min-height:48px}}
.sp-cons [hidden]{display:none!important}
dialog.sp-striscia{inset:auto 12px max(12px,env(safe-area-inset-bottom)) auto;margin:0;width:min(440px,calc(100vw - 24px));padding:14px 16px 14px;border-radius:18px;box-shadow:0 8px 36px #0e373338}
.sp-striscia .sp-eyebrow,.sp-striscia .sp-elenco{display:none!important}
.sp-striscia .sp-top{position:absolute;top:4px;right:4px;margin:0}
.sp-striscia button.sp-close{background:none}
.sp-striscia h2#sp-cons-t{font-size:17px;letter-spacing:-.3px;margin:3px 44px 5px 0}
.sp-striscia p#sp-cons-p{font-size:13px;line-height:1.42;margin:0}
.sp-striscia .sp-altro{margin:6px 0 10px}
body.sp-con-striscia{padding-bottom:230px}
.sp-cons .sp-azioni button{line-height:1.26;min-height:48px;display:flex;align-items:center;justify-content:center;letter-spacing:0;border-width:1.5px}
.sp-cons .sp-azioni button:first-child:not(:only-child),.sp-cons .sp-azioni button:nth-child(2){color:#005d50;background:#eef9f4;border-color:#0a7060}
.sp-cons .sp-azioni button:first-child:not(:only-child):hover,.sp-cons .sp-azioni button:nth-child(2):hover{background:#d7f0e5}
.sp-cons .sp-altro{flex-wrap:wrap}.sp-cons .sp-stato{white-space:normal;text-align:right;max-width:100px}
@media(max-width:390px){.sp-cons .sp-riga{align-items:flex-start}.sp-cons .sp-stato{max-width:94px}.sp-cons .sp-azioni{gap:7px}.sp-cons .sp-azioni button{font-size:13px;padding:8px 4px}}
@media(forced-colors:active){.sp-cons input[role=switch]{appearance:auto}.sp-cons input[role=switch]:before{display:none}}
`;
    document.head.appendChild(css);
    var b=document.querySelectorAll('[data-preferenze-cookie]');
    for (var i=0;i<b.length;i++) b[i].addEventListener('click',function(e){e.preventDefault(); preferenze(true);});
    if (!attivo && C.criterio === VERSIONE && C.statistiche === '') { pulisci(); }
    conta(); sceltaConteggio();
    if (attivo) applica(); else statoLocale();
    // Nel ponte non c'è niente da mostrare: avvisa l'app che è pronto e basta.
    if (PONTE) { try { window.parent.postMessage('sp-pronto', location.origin); } catch (e) {} return; }
    mostraSponsor(); ponteApri();
    if ((attivo && !esclusa && !scelta()) || (paginaSponsor() && !sceltaSponsor())) preferenze(false);
  });
})();

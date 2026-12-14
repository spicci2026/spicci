/* Spicci · consenso ai cookie, statistiche e pubblicità.
   - Legge la configurazione da sito-config.js (generato da strumenti/sito.json).
   - Niente statistiche né pubblicità prima di una scelta dell'utente (linee guida del Garante, 10 giugno 2021).
   - Google Consent Mode v2: tutto "negato" finché l'utente non accetta.
   - Nell'app installata (Google Play, Microsoft Store, schermata Home) non mostra banner, statistiche né pubblicità.
   - Il profilo dell'utente (età, ISEE, caselle) non viene mai inviato: le statistiche ricevono solo pagine viste e clic sui link ufficiali.
   Non modificare a mano gli ID: stanno in strumenti/sito.json. */
(function () {
  var C = window.SPICCI_CONFIG || {};
  var CHIAVE = 'spicci-consenso', VERSIONE = 1, DURATA_GIORNI = 180;
  var pagina = (document.currentScript && document.currentScript.getAttribute('data-pagina')) || 'sito';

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

  if (APP) { pronto(function () { togliSpazi(); var b = document.querySelectorAll('[data-preferenze-cookie]'); for (var i = 0; i < b.length; i++) b[i].style.display = 'none'; }); return; }

  // ---------- Consent Mode v2: valori predefiniti, tutto negato ----------
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied', functionality_storage: 'granted', security_storage: 'granted', wait_for_update: 500 });

  function leggi() {
    try {
      var s = JSON.parse(localStorage.getItem(CHIAVE) || 'null');
      if (!s || s.v !== VERSIONE) return null;
      if (Date.now() - Date.parse(s.data) > DURATA_GIORNI * 864e5) return null; // si richiede di nuovo dopo 6 mesi
      return s;
    } catch (e) { return null; }
  }
  function salva(stat, pub) {
    var s = { v: VERSIONE, stat: !!stat, pub: !!pub, data: new Date().toISOString() };
    try { localStorage.setItem(CHIAVE, JSON.stringify(s)); } catch (e) {}
    return s;
  }

  function carica(src, attr) {
    var s = document.createElement('script'); s.async = true; s.src = src;
    if (attr) for (var k in attr) s.setAttribute(k, attr[k]);
    document.head.appendChild(s); return s;
  }

  var gaCaricato = false, adsCaricato = false;
  function avviaStatistiche() {
    if (!C.ga4 || gaCaricato) return; gaCaricato = true;
    carica('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(C.ga4));
    gtag('js', new Date());
    gtag('config', C.ga4, { allow_google_signals: false, allow_ad_personalization_signals: false, cookie_expires: 34128000, page_title: document.title, spicci_pagina: pagina });
  }
  function avviaPubblicita(personalizzata) {
    var spazi = document.querySelectorAll('.adv');
    if (!C.adsense || !spazi.length || pagina === 'app') { togliSpazi(); return; }
    if (!adsCaricato) {
      adsCaricato = true;
      window.adsbygoogle = window.adsbygoogle || [];
      if (!personalizzata) window.adsbygoogle.requestNonPersonalizedAds = 1;
      carica('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(C.adsense), { crossorigin: 'anonymous' });
    }
    for (var i = 0; i < spazi.length; i++) {
      var box = spazi[i], slot = (C.slot || {})[box.getAttribute('data-adv')];
      if (!slot) { box.parentNode.removeChild(box); continue; }
      if (box.getAttribute('data-pronto')) continue;
      box.setAttribute('data-pronto', '1'); box.className += ' on';
      var ins = document.createElement('ins');
      ins.className = 'adsbygoogle'; ins.style.display = 'block';
      ins.setAttribute('data-ad-client', C.adsense); ins.setAttribute('data-ad-slot', slot);
      ins.setAttribute('data-ad-format', 'auto'); ins.setAttribute('data-full-width-responsive', 'true');
      box.appendChild(ins);
      try { window.adsbygoogle.push({}); } catch (e) {}
    }
  }
  function applica(s) {
    gtag('consent', 'update', {
      analytics_storage: s.stat ? 'granted' : 'denied',
      ad_storage: s.pub ? 'granted' : 'denied', ad_user_data: s.pub ? 'granted' : 'denied', ad_personalization: s.pub ? 'granted' : 'denied'
    });
    if (s.stat) avviaStatistiche();
    avviaPubblicita(s.pub); // dopo una scelta: con "Rifiuta" solo annunci non personalizzati
  }

  // ---------- banner ----------
  var CSS = '.spc-banner{position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;max-width:620px;margin:0 auto;background:#fff;color:#22252b;border:1px solid #f1e2c6;border-radius:18px;box-shadow:0 10px 40px rgba(34,37,43,.18);padding:16px 16px 14px;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '.spc-banner h2{font-size:17px;margin:0 0 6px}.spc-banner p{margin:0 0 10px}.spc-banner a{color:#c2410c}' +
    '.spc-x{position:absolute;top:8px;right:10px;border:0;background:none;font-size:22px;line-height:1;color:#666b73;cursor:pointer;padding:6px}' +
    '.spc-btns{display:flex;flex-wrap:wrap;gap:8px}.spc-btns button{flex:1 1 140px;min-height:44px;border-radius:12px;font:inherit;font-weight:800;cursor:pointer;border:2px solid #f4511e;background:#fff;color:#c2410c;padding:8px 12px}' +
    '.spc-btns button.spc-si{background:#f4511e;color:#fff}.spc-opz{display:none;margin:6px 0 12px}.spc-opz.on{display:block}' +
    '.spc-opz label{display:flex;gap:10px;align-items:flex-start;margin:8px 0}.spc-opz input{margin-top:4px;width:18px;height:18px;accent-color:#f4511e}.spc-opz small{color:#666b73;display:block}' +
    '.adv{margin:22px 0;text-align:center}.adv.on{min-height:120px}.adv>span{display:block;font:12px system-ui,sans-serif;color:#666b73;text-align:left;margin-bottom:4px}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  var banner = null;
  function mostraBanner(apriOpzioni) {
    if (banner) banner.parentNode.removeChild(banner);
    var s = leggi() || { stat: false, pub: false };
    var cookieUrl = (C.base || '') + 'cookie.html';
    banner = document.createElement('div');
    banner.className = 'spc-banner'; banner.setAttribute('role', 'dialog'); banner.setAttribute('aria-labelledby', 'spc-t'); banner.setAttribute('aria-live', 'polite');
    banner.innerHTML = '<button type="button" class="spc-x" aria-label="Chiudi e rifiuta">×</button>' +
      '<h2 id="spc-t">Cookie e privacy</h2>' +
      '<p>Usiamo cookie tecnici per far funzionare il sito. Con il tuo consenso usiamo anche cookie di <b>statistica</b>, per capire quali pagine servono di più, e di <b>pubblicità</b>, per mostrare annunci più adatti e tenere Spicci gratuito. Il tuo profilo (età, ISEE, situazioni) non viene mai inviato. <a href="' + cookieUrl + '">Cookie policy</a></p>' +
      '<div class="spc-opz' + (apriOpzioni ? ' on' : '') + '">' +
      '<label><input type="checkbox" disabled checked> <span><b>Tecnici</b> · sempre attivi<small>Ricordano le tue scelte e il profilo sul tuo dispositivo.</small></span></label>' +
      '<label><input type="checkbox" id="spc-stat"' + (s.stat ? ' checked' : '') + '> <span><b>Statistiche</b><small>Google Analytics 4: pagine viste e clic, senza dati del profilo.</small></span></label>' +
      '<label><input type="checkbox" id="spc-pub"' + (s.pub ? ' checked' : '') + '> <span><b>Pubblicità personalizzata</b><small>Google AdSense. Se la rifiuti vedrai comunque pochi annunci, non personalizzati.</small></span></label>' +
      '</div>' +
      '<div class="spc-btns"><button type="button" class="spc-no">Rifiuta</button><button type="button" class="spc-pers">' + (apriOpzioni ? 'Salva le scelte' : 'Personalizza') + '</button><button type="button" class="spc-si">Accetta tutto</button></div>';
    document.body.appendChild(banner);
    var opz = banner.querySelector('.spc-opz'), pers = banner.querySelector('.spc-pers');
    function chiudi(stat, pub) { var x = salva(stat, pub); banner.parentNode.removeChild(banner); banner = null; applica(x); }
    banner.querySelector('.spc-x').onclick = function () { chiudi(false, false); };
    banner.querySelector('.spc-no').onclick = function () { chiudi(false, false); };
    banner.querySelector('.spc-si').onclick = function () { chiudi(true, true); };
    pers.onclick = function () {
      if (!opz.classList.contains('on')) { opz.classList.add('on'); pers.textContent = 'Salva le scelte'; return; }
      chiudi(banner.querySelector('#spc-stat').checked, banner.querySelector('#spc-pub').checked);
    };
  }

  // Riapre le preferenze (link "Preferenze cookie" in fondo alle pagine)
  window.spicciPreferenzeCookie = function () {
    if (C.cmp === 'google' && window.googlefc && window.googlefc.showRevocationMessage) { window.googlefc.showRevocationMessage(); return; }
    mostraBanner(true);
  };

  // Evento utile: quante persone aprono la pagina ufficiale di un bonus
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="http"]') : null;
    if (!a || a.host === location.host) return;
    gtag('event', 'apri_link_esterno', { link_url: a.href, link_domain: a.host, link_text: (a.textContent || '').slice(0, 80) });
  }, true);

  pronto(function () {
    var b = document.querySelectorAll('[data-preferenze-cookie]');
    for (var i = 0; i < b.length; i++) b[i].addEventListener('click', function (e) { e.preventDefault(); window.spicciPreferenzeCookie(); });
    if (C.cmp === 'google') {
      // Banner certificato di Google (AdSense > Privacy e messaggi): carica AdSense, che mostra il messaggio e aggiorna il Consent Mode.
      if (C.ga4) avviaStatistiche();
      avviaPubblicita(true);
      return;
    }
    if (!C.ga4 && !C.adsense) { togliSpazi(); return; } // nulla da chiedere finché statistiche e pubblicità non sono configurate
    var s = leggi();
    if (s) applica(s); else mostraBanner(false);
  });
})();

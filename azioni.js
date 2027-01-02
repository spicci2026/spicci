/* Spicci | Azioni comuni all'app e alle pagine pubbliche: condividere, immagine per le storie, passi spuntati e avvio della ricerca.
   Tutto avviene sul dispositivo: nessun dato viene inviato. Le statistiche stanno solo in sito.js. */
(function () {
  'use strict';
  var radice = new URL('./', document.currentScript.src).href;
  function el(tag, cls, testo) { var e = document.createElement(tag); if (cls) e.className = cls; if (testo !== undefined) e.textContent = testo; return e; }
  function bott(cls, testo, f) { var b = el('button', cls, testo); b.type = 'button'; b.addEventListener('click', f); return b; }
  var nomeFile = function (s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60); };

  // ---------- mandare il link ----------
  function manda(d, avviso) {
    var testo = d.testo || d.titolo + ': ' + d.importo + '. Requisiti e scadenze su Spicci:';
    try {
      if (navigator.share) { navigator.share({ title: d.titolo, text: testo, url: d.url }).catch(function () {}); return; }
      if (navigator.clipboard) { navigator.clipboard.writeText(testo + ' ' + d.url).then(function () { avviso('Link copiato: incollalo dove vuoi.'); }, function () { window.prompt('Copia il link', d.url); }); return; }
    } catch (e) {}
    window.prompt('Copia il link', d.url);
  }

  // ---------- immagine verticale per storie e stati (1080×1920) ----------
  function carica(src) { return new Promise(function (si) { var i = new Image(); i.onload = function () { si(i); }; i.onerror = function () { si(null); }; i.src = src; }); }
  function righe(c, testo, largo, max) {
    var P = String(testo || '').split(/\s+/), R = [], r = '';
    for (var i = 0; i < P.length; i++) {
      var prova = r ? r + ' ' + P[i] : P[i];
      if (c.measureText(prova).width <= largo || !r) r = prova; else { R.push(r); r = P[i]; }
      if (R.length === max) break;
    }
    if (R.length < max && r) { R.push(r); return R; }
    var u = R[max - 1]; while (u && c.measureText(u + '…').width > largo) u = u.replace(/\s*\S+$/, ''); R[max - 1] = u.replace(/[,;:.]$/, '') + '…';
    return R;
  }
  function tondo(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function moneta(c, x, y, r) {
    c.save(); c.translate(x, y); c.rotate(-13 * Math.PI / 180);
    c.fillStyle = '#e59824'; c.beginPath(); c.arc(-r * .12, r * .12, r, 0, 7); c.fill();
    c.fillStyle = '#ffcb4b'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.strokeStyle = '#ffe89e'; c.lineWidth = r * .09; c.beginPath(); c.arc(0, 0, r * .78, 0, 7); c.stroke();
    c.fillStyle = '#77500f'; c.font = '700 ' + r * 1.3 + 'px DM,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('€', 0, r * .07); c.restore();
  }
  function disegna(d) {
    var attese = [carica(radice + (d.regione ? 'immagini/regioni/' + nomeFile(d.regione) + '.svg' : 'riviera.svg'))];
    if (document.fonts && document.fonts.load) attese.push(document.fonts.load('700 80px DM').catch(function () {}), document.fonts.load('400 40px DM').catch(function () {}));
    return Promise.all(attese).then(function (A) {
      var k = document.createElement('canvas'), c, W = 1080, H = 1920, M = 84, L = W - M * 2, y;
      k.width = W; k.height = H; c = k.getContext('2d');
      c.fillStyle = '#e3f3ec'; c.fillRect(0, 0, W, H);
      if (A[0]) { if (d.regione) c.drawImage(A[0], 0, 0, W, 810); else c.drawImage(A[0], 40, 250, 1000, 519); }
      // pannello verde con il contenuto: resta nella zona che Instagram e TikTok non coprono
      c.fillStyle = '#064947'; tondo(c, 0, 720, W, H - 720 + 90, 70); c.fill();
      // importo nel gettone d'oro
      var corpo = 84, testo = String(d.importo || ''); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
      c.font = '700 ' + corpo + 'px DM,sans-serif'; while (corpo > 50 && c.measureText(testo).width > L - 72) { corpo -= 4; c.font = '700 ' + corpo + 'px DM,sans-serif'; }
      var I = righe(c, testo, L - 72, 2), largo = Math.max.apply(null, I.map(function (t) { return c.measureText(t).width; })), alto = I.length * corpo * 1.16 + 44;
      y = 812; c.fillStyle = '#ffcb4b'; tondo(c, M, y, largo + 72, alto, 34); c.fill(); c.fillStyle = '#4a3000';
      I.forEach(function (t, i) { c.fillText(t, M + 36, y + 22 + corpo * (.9 + i * 1.16)); }); y += alto + 64;
      c.fillStyle = '#fff'; c.font = '700 74px DM,sans-serif'; righe(c, d.titolo, L, 3).forEach(function (t) { y += 78; c.fillText(t, M, y); }); y += 30;
      c.fillStyle = '#cfe8df'; c.font = '400 42px DM,sans-serif'; righe(c, d.breve, L, 3).forEach(function (t) { y += 57; c.fillText(t, M, y); }); y += 34;
      c.fillStyle = '#ffd877'; c.font = '700 40px DM,sans-serif'; righe(c, [d.quando, d.luogo].filter(Boolean).join(', '), L, 2).forEach(function (t) { y += 54; c.fillText(t, M, y); });
      // firma
      var f = Math.max(y + 70, 1540); if (f > 1700) f = 1700;
      c.fillStyle = '#fff'; tondo(c, M, f, L, 128, 40); c.fill(); moneta(c, M + 74, f + 64, 38);
      c.fillStyle = '#112f36'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '700 46px DM,sans-serif'; c.fillText('spiccibonus.it', M + 134, f + 66);
      c.fillStyle = '#52666b'; c.font = '400 32px DM,sans-serif'; c.textAlign = 'right'; c.fillText('Gratis, senza registrazione', M + L - 40, f + 67);
      return new Promise(function (si, no) { k.toBlob(function (b) { b ? si(b) : no(Error('immagine')); }, 'image/png'); });
    });
  }

  // ---------- foglio "Condividi" ----------
  var foglio = null;
  function scegli(d, avviso) {
    if (foglio) foglio.remove();
    var F = foglio = el('dialog', 'foglio'), file = null, url = '';
    F.setAttribute('aria-labelledby', 'foglioT');
    function chiudi() { if (F.close && F.open) F.close(); F.remove(); if (url) URL.revokeObjectURL(url); if (foglio === F) foglio = null; }
    var T = el('div', 'foglio-testa'), h = el('h2', null, 'Condividi'); h.id = 'foglioT'; T.appendChild(h); var x = bott('chiudi', '×', chiudi); x.setAttribute('aria-label', 'Chiudi'); T.appendChild(x); F.appendChild(T);
    var C = el('div', 'foglio-corpo'), A = el('div', 'anteprima'), S = el('div', 'foglio-az'); A.appendChild(el('span', null, 'Preparo l’immagine…')); C.appendChild(A); C.appendChild(S); F.appendChild(C);
    S.appendChild(el('p', 'foglio-nome', d.titolo));
    S.appendChild(bott('bt pri', 'Manda il link', function () { manda(d, avviso); }));
    var im = bott('bt', 'Usa l’immagine', function () {
      if (!file) return;
      try { if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: d.titolo }).catch(function () {}); return; } } catch (e) {}
      var a = el('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); avviso('Immagine scaricata.');
    }); im.disabled = true; S.appendChild(im);
    S.appendChild(el('p', 'foglio-nota', 'L’immagine è in verticale, per le storie di Instagram e Facebook e per lo stato di WhatsApp.'));
    disegna(d).then(function (b) { if (foglio !== F) return; file = new File([b], 'spicci-' + nomeFile(d.titolo) + '.png', { type: 'image/png' }); url = URL.createObjectURL(b); var i = el('img'); i.alt = 'Anteprima: ' + d.titolo + ', ' + d.importo; i.src = url; A.textContent = ''; A.appendChild(i); im.disabled = false; })
      .catch(function () { A.textContent = 'Immagine non disponibile su questo browser.'; });
    F.addEventListener('cancel', function (e) { e.preventDefault(); chiudi(); });
    F.addEventListener('click', function (e) { if (e.target === F) chiudi(); });
    document.body.appendChild(F); if (F.showModal) F.showModal(); else F.setAttribute('open', '');
  }
  window.SpicciAzioni = { manda: manda, scegli: scegli, disegna: disegna };

  // ---------- solo pagine pubbliche ----------
  function avviso(t) { var b = document.getElementById('toast'); if (!b) { b = el('div', 'toast'); b.id = 'toast'; b.setAttribute('role', 'status'); document.body.appendChild(b); } b.textContent = t; b.hidden = false; clearTimeout(avviso.t); avviso.t = setTimeout(function () { b.hidden = true; }, 3600); }
  var KMIEI = 'spicci-miei-v1';
  function miei() { try { var o = JSON.parse(localStorage.getItem(KMIEI) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function ricorda(o) { try { localStorage.setItem(KMIEI, JSON.stringify(o)); } catch (e) {} }
  // Comune e tema passano all'app dalla memoria di questa scheda del browser: mai dall'indirizzo, così non finiscono in nessun registro.
  function prepara(o) { o.t = Date.now(); try { sessionStorage.setItem('spicci-inizio', JSON.stringify(o)); } catch (e) {} }
  // Un passo fatto (zona scelta, bonus salvato o condiviso): il segnale resta nella pagina, senza nomi né valori. Lo legge sito.js.
  function passo(n, da) { try { (da || document).dispatchEvent(new CustomEvent('spicci-passo', { detail: n, bubbles: true })); } catch (e) {} }
  function pagine() {
    // Le pagine portano la data di chiusura: i giorni che mancano li calcola il browser, così sono giusti in qualunque momento.
    var oggi = new Date(); oggi = Date.UTC(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
    Array.prototype.forEach.call(document.querySelectorAll('[data-fine]'), function (e) { var g = Math.round((Date.parse(e.getAttribute('data-fine') + 'T00:00:00Z') - oggi) / 864e5); if (g > 45 || isNaN(g)) return;
      e.textContent = g < 0 ? 'Termine passato: controlla' : g === 0 ? 'Scade oggi' : g === 1 ? 'Scade domani' : 'Scade tra ' + g + ' giorni'; e.className = e.className.replace('b-quando', 'b-scade'); });
    // Uscita rapida dalle pagine dei momenti difficili: niente ritorno con il tasto Indietro.
    Array.prototype.forEach.call(document.querySelectorAll('[data-esci]'), function (b) { b.addEventListener('click', function () { location.replace('https://www.google.it/'); }); });
    var L = document.querySelectorAll('[data-condividi]');
    Array.prototype.forEach.call(L, function (b) { b.hidden = false; b.addEventListener('click', function () { passo('condividi', b); scegli(JSON.parse(b.getAttribute('data-condividi')), avviso); }); });
    // Passi e documenti spuntati: la stessa memoria di "I miei bonus" nell'app.
    Array.prototype.forEach.call(document.querySelectorAll('[data-passi]'), function (B) {
      var k = B.getAttribute('data-passi'), C = B.querySelectorAll('input[type=checkbox]'), o = miei(), f = o[k] && o[k].f || [];
      Array.prototype.forEach.call(C, function (c, i) { c.checked = f.indexOf(i) >= 0; c.addEventListener('change', function () { var m = miei(), r = m[k]; if (!r || !r.d) { r = m[k] = { d: Date.now(), f: [] }; avviso('Salvato in “I miei bonus” nell’app Spicci'); passo('salva', c); } if (!r.f || !r.f.slice) r.f = []; var j = r.f.indexOf(i); if (c.checked && j < 0) r.f.push(i); if (!c.checked && j >= 0) r.f.splice(j, 1); ricorda(m); }); });
    });
    document.addEventListener('click', function (e) { var a = e.target && e.target.closest && e.target.closest('a[data-inizia]'); if (a) { var o = {}; ['regione', 'bisogno', 'comune'].forEach(function (c) { if (a.getAttribute('data-' + c)) o[c] = a.getAttribute('data-' + c); }); prepara(o); } });
    Array.prototype.forEach.call(document.querySelectorAll('form[data-inizia]'), function (f) {
      var com = f.querySelector('[name=comune]'), er = f.querySelector('[role=alert]'), D = f.querySelector('datalist'), ISTAT = null, chiesto = false;
      var norma = function (s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, "'").trim(); };
      function suggerisci() { if (!ISTAT || !D) return; var v = norma(com.value), n = 0, r = f.getAttribute('data-regione'), A = []; D.textContent = ''; if (v.length < 2) return;
        ISTAT.comuni.forEach(function (c) { if (norma(c[0]).indexOf(v) === 0) A.push([c[0], ISTAT.regioni[c[1]]]); }); A.sort(function (a, b) { return (b[1] === r) - (a[1] === r); }); A.slice(0, 20).forEach(function (c) { var o = el('option'); o.value = c[0]; o.label = c[0] + ', ' + c[1]; D.appendChild(o); n++; }); }
      com.addEventListener('focus', function () { if (chiesto) return; chiesto = true; fetch(radice + 'comuni.json').then(function (r) { return r.json(); }).then(function (d) { ISTAT = d; suggerisci(); }).catch(function () {}); });
      com.addEventListener('input', suggerisci);
      // Basta il Comune: l'età si può dire dopo, dai risultati (dal 2/1/2027).
      f.addEventListener('submit', function (e) { var c = com.value.trim(); e.preventDefault(); er.textContent = c ? '' : 'Scrivi il tuo Comune.'; er.hidden = !!c; if (!c) { com.focus(); return; }
        passo('zona', f); prepara({ comune: c, bisogno: f.getAttribute('data-bisogno') || '', regione: f.getAttribute('data-regione') || '' }); location.href = radice; });
    });
  }
  if (!document.body || !document.body.classList.contains('app')) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pagine); else pagine(); }
})();

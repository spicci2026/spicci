/* Promemoria di Spicci. L'unico output è un file iCalendar creato nel browser. */
(function () {
  'use strict';
  const GIORNO = 86400000;
  const mesi = 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ');
  const roma = new Intl.DateTimeFormat('it-IT', {
    timeZone:'Europe/Rome', year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  });
  const giornoIT = new Intl.DateTimeFormat('it-IT', {timeZone:'Europe/Rome', dateStyle:'long'});

  // Il giorno civile si rappresenta con un intero UTC per sottrarre giorni
  // di calendario, anche nelle settimane di passaggio all'ora legale.
  function civile(ms) {
    const p = {};
    for (const parte of roma.formatToParts(ms)) p[parte.type] = +parte.value;
    return Date.UTC(p.year, p.month-1, p.day, p.hour, p.minute);
  }
  function istante(giorno, ore, minuti) {
    const t = giorno + (ore * 60 + minuti) * 60000;
    let utc = t - (civile(t) - t);
    utc += t - civile(utc);
    // Nessuna ipotesi per un'ora inesistente o ripetuta nel cambio dell'ora.
    if (civile(utc) !== t || (ore === 2 && [utc-3600000, utc+3600000].some(o => civile(o) === t))) return null;
    return utc;
  }
  function termine(testo) {
    // Serve un termine esplicito, univoco e completo di anno nel campo s.
    const re = new RegExp("\\b(?:entro(?: il| l['’])?|fino al|al|scade(?: il)?|oltre il)\\s*(\\d{1,2})°? (" + mesi.join('|') + ") (20\\d{2})\\b", 'i');
    const m = re.exec(testo);
    if (!m || /\b(?:di norma|indicativ[oa]|presunt[oa]|da confermare)\b/i.test(testo)) return null;
    const resto = testo.slice(m.index + m[0].length);
    if (/\b(?:entro|fino al|scade|al)\s+(?:il\s+|l['’])?\d/i.test(resto)) return null;
    const giorno = Date.UTC(+m[3], mesi.indexOf(m[2].toLowerCase()), +m[1]);
    if (new Date(giorno).getUTCDate() !== +m[1]) return null;
    const ora = /^[,\s]*(?:ore|alle)\s+(\d{1,2})(?:[:.](\d{2}))?\b(?![:.]\d)/i.exec(resto);
    if (!ora && /\b(?:ore|alle)\s+\d/i.test(testo)) return null;
    if (ora && (+ora[1] > 23 || +ora[2] > 59)) return null;
    const fine = ora ? istante(giorno, +ora[1], +(ora[2] || 0)) : istante(giorno + GIORNO, 0, 0);
    if (fine === null || fine <= Date.now()) return null;
    return {giorno, fine, orario:!!ora};
  }

  function testoIcs(s) {
    return s.replace(/[\\,;]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');
  }
  function piega(riga) {
    // RFC 5545, limite di 75 ottetti, spazio incluso sulle continuazioni.
    const encoder = new TextEncoder();
    let n = 0, out = '';
    for (const c of riga) {
      const lun = encoder.encode(c).length;
      if (n + lun > 75) { out += '\r\n '; n = 1; }
      out += c;
      n += lun;
    }
    return out;
  }
  function data(ms) { return new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, ''); }
  function evento(x, avviso) {
    const titolo = testoIcs(x.titolo);
    const giorno = data(x.giorno).slice(0,8);
    const uid = giorno + '-' + encodeURIComponent(x.titolo + ' ' + x.url) + '@spiccibonus.it';
    const righe = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Spicci//Promemoria//IT','BEGIN:VEVENT',
      'UID:' + uid, 'DTSTAMP:' + data(Date.now()), 'TRANSP:TRANSPARENT'];
    if (x.orario) righe.push('DTSTART:' + data(x.fine));
    else righe.push('DTSTART;VALUE=DATE:' + giorno, 'DTEND;VALUE=DATE:' + data(x.giorno + GIORNO).slice(0,8));
    righe.push('SUMMARY:Scadenza · ' + titolo,
      'DESCRIPTION:' + testoIcs(x.testo + (x.url ? '\nFonte ufficiale • ' + x.url : '')));
    if (x.url) righe.push('URL:' + x.url);
    if (avviso) righe.push('BEGIN:VALARM', 'TRIGGER;VALUE=DATE-TIME:' + data(avviso),
      'ACTION:DISPLAY', 'DESCRIPTION:' + titolo + ' · ' + testoIcs(x.testo), 'END:VALARM');
    righe.push('END:VEVENT','END:VCALENDAR');
    return righe.map(piega).join('\r\n') + '\r\n';
  }
  function scarica(x, avviso) {
    const file = new Blob([evento(x, avviso)], {type:'text/calendar;charset=utf-8'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = 'spicci-' + data(x.giorno).slice(0,8) + '.ics';
    document.body.appendChild(a);
    try { a.click(); }
    finally { a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  }

  function apri(b, x) {
    if (x.fine <= Date.now()) { b.hidden = true; return; }
    const box = document.createElement('dialog');
    box.className = 'sp-ics';
    box.setAttribute('aria-labelledby','sp-ics-t');
    box.setAttribute('aria-describedby','sp-ics-d');
    box.innerHTML = '<h2 id="sp-ics-t">Salva nel calendario</h2>' +
      '<div id="sp-ics-d"><strong></strong><p></p></div>' +
      '<label for="sp-ics-s">Quando vuoi l’avviso?</label><select id="sp-ics-s"></select>' +
      '<p class="sp-ics-time" aria-live="polite"></p>' +
      '<p class="sp-ics-note">Apri il file .ics nel calendario e conferma l’importazione. Controlla gli avvisi nella tua app.</p>' +
      '<div class="sp-ics-actions"><button type="button">Chiudi</button><button type="button">Scarica .ics</button></div>' +
      '<p role="status"></p>';
    box.querySelector('strong').textContent = x.titolo;
    box.querySelector('#sp-ics-d p').textContent = x.testo;
    const sel = box.querySelector('select');
    const quando = box.querySelector('.sp-ics-time');
    const stato = box.querySelector('[role=status]');
    const [chiudi, salva] = box.querySelectorAll('button');
    for (const n of [30, 15, 7, 1]) {
      const ms = istante(x.giorno - n * GIORNO, 9, 0);
      if (ms > Date.now()) sel.add(new Option(n === 1 ? '1 giorno prima' : n + ' giorni prima', ms, false, n === 7));
    }
    if (!sel.length) {
      sel.hidden = box.querySelector('label').hidden = true;
      quando.textContent = 'Il termine è vicino. Puoi salvare la data senza avviso.';
    } else {
      sel.add(new Option('Solo la data', 0));
      sel.onchange = () => {
        stato.textContent = '';
        quando.textContent = +sel.value ? giornoIT.format(+sel.value) + ' alle 09:00, ora italiana' : 'Senza avviso';
      };
      sel.onchange();
    }
    function rimuovi() { box.remove(); b.focus(); }
    box.onclose = rimuovi;
    chiudi.onclick = () => box.close ? box.close() : rimuovi();
    salva.onclick = () => {
      const avviso = +sel.value;
      if (x.fine <= Date.now() || (avviso && avviso <= Date.now())) {
        stato.textContent = 'L’orario è passato. Chiudi e aggiorna la pagina.';
        return;
      }
      try {
        scarica(x, avviso);
        stato.textContent = 'Apri il file scaricato per completare il salvataggio.';
      } catch (_) {
        stato.textContent = 'Download non riuscito. Riprova nel browser del telefono o del computer.';
      }
    };
    document.body.appendChild(box);
    if (box.showModal) box.showModal();
    else { box.setAttribute('open',''); box.setAttribute('role','dialog'); chiudi.focus(); }
  }

  function prepara(b, titolo, testo, link, conto) {
    const t = termine(testo || '');
    if (!titolo || !t) return false;
    if (conto && b.classList.contains('sp-remind')) {
      const giorni = t.giorno / GIORNO - Math.floor(civile(Date.now()) / GIORNO);
      if (giorni <= 45) b.textContent += ' · ' + (giorni === 0 ? 'oggi' : giorni === 1 ? 'domani' : 'tra ' + giorni + ' giorni');
    }
    let url = '';
    if (link && /^https:\/\//i.test(link)) {
      try { url = new URL(link).href; } catch (_) {}
    }
    b.setAttribute('aria-label', b.textContent + ' per ' + titolo);
    b.setAttribute('aria-haspopup','dialog');
    b.addEventListener('click', () => apri(b, {...t, titolo, testo, url}));
    b.hidden = false;
    return true;
  }
  window.SpicciPromemoria = {prepara};
  for (const b of document.querySelectorAll('button[data-promemoria]')) {
    prepara(b, b.dataset.titolo, b.dataset.promemoria, b.dataset.ente);
  }
})();

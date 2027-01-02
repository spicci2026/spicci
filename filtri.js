/* Filtro delle pagine Regione e categoria, senza salvataggio del profilo.
   Gli indirizzi per le campagne usano soltanto valori della lista pubblica. */
(function () {
  'use strict';
  const root = document.querySelector('[data-filtro-elenco]');
  if (!root) return;
  const campo = root.dataset.filtroElenco;
  const selezione = root.querySelector('select');
  const stato = root.querySelector('[role=status]');
  const gruppi = Array.from(root.querySelectorAll('[data-gruppo]'));
  // Un titolo che raccoglie più gruppi ("Dei Comuni", "Di Regioni e Comuni") sparisce se sotto non resta niente.
  const raccoglitori = Array.from(root.querySelectorAll('[data-contiene]'));
  function filtra() {
    const valore = selezione.value;
    let attive = 0, attese = 0, locali = 0;
    for (const g of gruppi) {
      let n = 0;
      for (const r of g.querySelectorAll('li')) {
        const v = r.dataset.voci;
        r.hidden = !!valore && v !== '*' && !v.split(' ').includes(valore);
        if (!r.hidden) {
          n++;
          if (v !== '*' && g.dataset.gruppo !== 'arrivo' && g.dataset.gruppo !== 'nazionali') locali++;
        }
      }
      g.querySelector('[data-numero]').textContent = n;
      g.hidden = n === 0;
      if (g.dataset.gruppo === 'arrivo') attese = n;
      else attive += n;
      if (g.dataset.gruppo === 'nazionali') g.open = !!valore || !locali;
    }
    for (const c of raccoglitori) c.hidden = !c.querySelector('[data-gruppo]:not([hidden])');
    const arr = root.querySelector('[data-gruppo="arrivo"]');
    if (arr) arr.open = !attive && !!attese;
    let msg = (attive === 1 ? '1 aiuto aperto' : attive + ' aiuti aperti') + ' e ' + attese + ' in arrivo';
    if (!attive && !attese) msg = 'Nessun aiuto trovato. Prova a cambiare il filtro.';
    else if (valore && attive && !locali) msg += '. Oggi aperti solo quelli nazionali, che valgono anche qui.';
    stato.textContent = msg;
  }
  function leggi() {
    const v = new URL(location.href).searchParams.get(campo);
    selezione.value = Array.from(selezione.options).some(o => o.value === v) ? v : '';
    filtra();
  }
  selezione.addEventListener('change', () => {
    filtra();
    // Una zona o una categoria scelta è un passo fatto: il segnale non dice quale. Lo legge sito.js.
    if (selezione.value) try { root.dispatchEvent(new CustomEvent('spicci-passo', {detail: campo === 'regione' ? 'zona' : 'categoria', bubbles:true})); } catch (_) {}
    const url = new URL(location.href);
    if (selezione.value) url.searchParams.set(campo, selezione.value);
    else url.searchParams.delete(campo);
    try { history.replaceState(history.state, '', url.href); } catch (_) {}
  });
  window.addEventListener('pageshow', leggi);
  window.addEventListener('popstate', leggi);
  leggi();
  selezione.parentNode.hidden = false;
})();

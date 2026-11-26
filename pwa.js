/* Volley Scout Pro - installazione e offline: registra il service worker, segnala offline/aggiornamenti,
   chiede all'archivio di non essere cancellato e tiene lo schermo acceso durante la partita. */
(function () {
  'use strict';
  function $(s) { return document.querySelector(s); }
  function toast(m) {
    var t = $('#toast'); if (!t) return;
    t.textContent = m; t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  /* --- indicatore offline --- */
  function net() { var n = $('#net'); if (n) n.hidden = navigator.onLine; }
  window.addEventListener('online', net); window.addEventListener('offline', net); net();

  /* --- service worker (serve https o localhost: da file:// non parte) --- */
  var wantReload = false;
  function banner(worker) {
    var b = $('#update'); if (!b) return;
    b.hidden = false;
    $('#update-go').onclick = function () { wantReload = true; worker.postMessage('SKIP_WAITING'); };
    $('#update-later').onclick = function () { b.hidden = true; };
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (wantReload) location.reload(); });
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      if (reg.waiting && navigator.serviceWorker.controller) banner(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var nw = reg.installing, first = !navigator.serviceWorker.controller;
        nw.addEventListener('statechange', function () {
          if (nw.state === 'installed' && !first) banner(nw);
          if (nw.state === 'activated' && first) toast('App pronta per l\'uso offline');
        });
      });
      if (navigator.onLine) reg.update();
    }).catch(function () { /* senza service worker l'app funziona comunque online */ });
  }

  /* --- archivio protetto --- */
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

  /* --- schermo sempre acceso nella schermata di gioco --- */
  var lock = null, want = false;
  function wake(on) {
    want = on;
    if (!('wakeLock' in navigator)) return;
    if (on && !lock) {
      navigator.wakeLock.request('screen').then(function (l) {
        lock = l; l.addEventListener('release', function () { lock = null; });
      }).catch(function () {});
    } else if (!on && lock) { lock.release().catch(function () {}); lock = null; }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && want) wake(true); });

  window.VSW = {
    view: function (v) { wake(v === 'game'); },
    persistInfo: function (el) {
      if (!el || !navigator.storage || !navigator.storage.persisted) return;
      navigator.storage.persisted().then(function (p) {
        el.textContent = p ? 'Archivio protetto dal browser: s\u00ec.' : 'Archivio non protetto dal browser: esporta il JSON dopo ogni partita.';
      });
    }
  };
})();

/* Volley Scout Pro - service worker (funzionamento offline)
   Tutti i file dell'app vengono salvati alla prima apertura e serviti dalla cache.
   IMPORTANTE: quando modifichi uno qualsiasi dei file, cambia VERSION qui sotto:
   cosi' i tablet scaricano la nuova versione e lo segnalano con il banner "Aggiorna". */
var VERSION = 'vsp-2026-11-25-1';
var FILES = ['./', 'index.html', 'style.css', 'app.js', 'match.js', 'schemes.js', 'game.js', 'scout.js', 'stats.js', 'pwa.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(FILES); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('vsp-') === 0 && k !== VERSION; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* la nuova versione si attiva solo quando l'utente preme "Aggiorna" (mai in mezzo a una partita) */
self.addEventListener('message', function (e) { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      return hit || fetch(req);
    }).catch(function () {
      return req.mode === 'navigate' ? caches.match('index.html') : Response.error();
    })
  );
});

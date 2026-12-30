// Hors connexion. Ne touche jamais aux données (elles sont dans localStorage).
const CACHE = 'tdb-v1';
const FICHIERS = ['./', 'index.html', 'style.css', 'logic.js', 'app.js', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)));
});

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// shortcut: réseau d'abord (les mises à jour arrivent seules) ; si le réseau faible devient gênant, servir le cache d'abord.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(rep => {
      if (rep.ok) { const copie = rep.clone(); caches.open(CACHE).then(c => c.put(e.request, copie)); }
      return rep;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

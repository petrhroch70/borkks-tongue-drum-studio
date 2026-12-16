const CACHE_NAME = 'tonguedrum-v2';
const CORE_ASSETS = ['/', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // YouTube a další se nikdy nekešují

  const store = (res) => {
    if (res && res.status === 200) {
      const copy = res.clone();
      caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
    }
    return res;
  };

  // HTML: nejdřív síť (čerstvá verze), při offline keš, jinak úvodní stránka.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(store)
        .catch(() => caches.match(req).then((c) => c || caches.match('/')))
    );
    return;
  }

  // Ostatní (hashované assety _assets/*, ikona, manifest): keš první, na pozadí obnova.
  event.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req).then(store).catch(() => cached);
      return cached || net;
    })
  );
});

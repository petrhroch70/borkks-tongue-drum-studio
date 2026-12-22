const CACHE_NAME = 'tonguedrum-v5';
const CORE_ASSETS = ['/', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  // Při první návštěvě se CSS/JS načtou dřív, než SW převezme řízení – proto je
  // vyčteme z úvodní stránky a uložíme hned (jinak by offline chyběl vzhled i skripty).
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(CORE_ASSETS);
        const html = await (await cache.match('/')).text();
        const assets = [...new Set(html.match(/\/_assets\/[^"'\s)<>]+/g) || [])];
        await cache.addAll(assets);
      })
      .catch(() => {})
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
  if (url.pathname.startsWith('/api/')) return; // účty a postup vždy ze sítě, nikdy z keše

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

// Keeps a copy of the app, so it opens without a connection. Matches are handled by the app itself.
const CACHE = 'oche-app';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/')));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const isApp = (url) => url.origin === self.location.origin && !url.pathname.startsWith('/api/');

// The page says which files it used, because they loaded before this was listening. Older files go.
self.addEventListener('message', (event) => {
  const wanted = event.data.filter((name) => isApp(new URL(name)));
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await cache.addAll(wanted);
      const keep = new Set(wanted);
      for (const request of await cache.keys()) {
        if (request.url.includes('/assets/') && !keep.has(request.url)) await cache.delete(request);
      }
    }),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !isApp(new URL(request.url))) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(
        (response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put('/', copy)));
          }
          return response;
        },
        () => caches.match('/'),
      ),
    );
    return;
  }
  event.respondWith(caches.match(request).then((saved) => saved ?? fetch(request)));
});

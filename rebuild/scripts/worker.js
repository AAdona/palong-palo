self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith('electric-') && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      if (req.mode === 'navigate') {
        try {
          return await fetch(req);
        } catch {
          return cache.match('index.html');
        }
      }
      const saved = await cache.match(req);
      if (saved) return saved;
      const fresh = await fetch(req);
      // Files that are not saved up front, such as sign-in, work offline after their first use.
      if (fresh.ok && new URL(req.url).pathname.startsWith('/assets/')) await cache.put(req, fresh.clone());
      return fresh;
    }),
  );
});

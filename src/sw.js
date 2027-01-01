const V = '__VERSION__',
  FILES = __FILES__,
  NAME = 'booknotes-' + V;
self.addEventListener('install', (e) =>
  e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) =>
        Promise.all(k.filter((n) => n.startsWith('booknotes-') && n !== NAME).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('message', (e) => {
  if (e.data === 'go') self.skipWaiting();
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method !== 'GET' ||
    u.origin !== location.origin ||
    !u.href.startsWith(self.registration.scope)
  )
    return;
  e.respondWith(
    caches
      .open(NAME)
      .then(
        async (c) =>
          (await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })) ||
          fetch(e.request),
      ),
  );
});

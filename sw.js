const V = '1.5-924f6a',
  FILES = ["app.js","c/chunk-BP2MW24A.js","c/chunk-DHGZPJ4Q.js","c/chunk-ITIEKRXH.js","c/chunk-OFZOU3TO.js","c/chunk-OZUULB5V.js","c/chunk-QOVKQU42.js","c/chunk-XVPMNS4Y.js","c/directory-open-01563666-IIL3I5OY.js","c/directory-open-4ed118d0-QCAJMB7O.js","c/draw-ZVOJCFXN.js","c/en-B4ZKOASM-CDPE42Z2.js","c/es-ES-U4NZUMDT-MDFYHWJZ.js","c/file-open-002ab408-MTZJ4NRS.js","c/file-open-7c801643-VXS27ISP.js","c/file-save-3189631c-ES2V3GY2.js","c/file-save-745eba88-PYWVOIFU.js","c/image-GAAHSSAO-V7LQUEFI.js","c/image-blob-reduce.esm-JECLGYY5.js","c/l-XTMQ3TFE.js","c/percentages-BXMCSKIN-5LN5NKDE.js","c/pica-672MZPEN.js","c/roundRect-PTWX4CGC.js","c/subset-shared.chunk-AE5QO3S4.js","c/subset-worker.chunk-K25HKWSQ.js","c/x-HFNMPYCU.js","demo-library.json","demo.js","draw.css","fonts/Assistant/Assistant-Bold.woff2","fonts/Assistant/Assistant-Medium.woff2","fonts/Assistant/Assistant-Regular.woff2","fonts/Assistant/Assistant-SemiBold.woff2","fonts/Assistant-Bold-ZDZZ6JHA.woff2","fonts/Assistant-Medium-DZ25RZU3.woff2","fonts/Assistant-Regular-PLF2XOGW.woff2","fonts/Assistant-SemiBold-CZ5MX6FK.woff2","fonts/Cascadia/CascadiaCode-Regular.woff2","fonts/ComicShanns/ComicShanns-Regular-279a7b317d12eb88de06167bd672b4b4.woff2","fonts/ComicShanns/ComicShanns-Regular-6e066e8de2ac57ea9283adb9c24d7f0c.woff2","fonts/ComicShanns/ComicShanns-Regular-dc6a8806fa96795d7b3be5026f989a17.woff2","fonts/ComicShanns/ComicShanns-Regular-fcb0fc02dcbee4c9846b3e2508668039.woff2","fonts/Excalifont/Excalifont-Regular-349fac6ca4700ffec595a7150a0d1e1d.woff2","fonts/Excalifont/Excalifont-Regular-3f2c5db56cc93c5a6873b1361d730c16.woff2","fonts/Excalifont/Excalifont-Regular-41b173a47b57366892116a575a43e2b6.woff2","fonts/Excalifont/Excalifont-Regular-623ccf21b21ef6b3a0d87738f77eb071.woff2","fonts/Excalifont/Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9.woff2","fonts/Excalifont/Excalifont-Regular-b9dcf9d2e50a1eaf42fc664b50a3fd0d.woff2","fonts/Excalifont/Excalifont-Regular-be310b9bcd4f1a43f571c46df7809174.woff2","fonts/Liberation/LiberationSans-Regular.woff2","fonts/Lilita/Lilita-Regular-i7dPIFZ9Zz-WBtRtedDbYE98RXi4EwSsbg.woff2","fonts/Lilita/Lilita-Regular-i7dPIFZ9Zz-WBtRtedDbYEF8RXi4EwQ.woff2","fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTA3j6zbXWjgevT5.woff2","fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTQ3j6zbXWjgeg.woff2","fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTk3j6zbXWjgevT5.woff2","fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTo3j6zbXWjgevT5.woff2","fonts/Nunito/Nunito-Regular-XRXI3I6Li01BKofiOc5wtlZ2di8HDIkhdTs3j6zbXWjgevT5.woff2","fonts/Virgil/Virgil-Regular.woff2","icon-180.png","icon-192.png","icon-512.png","index.html","manifest.webmanifest","style.css"],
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

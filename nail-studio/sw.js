// Büyük ve değişmeyen dosyalar (el modeli, yazı tipi) bir kez iner, sonra cihazdan okunur.
// Geri kalan her şey önce ağdan istenir ki yeni renkler hemen görünsün; internet yoksa son kopya açılır.
const DEPO = 'oje-provasi-1', KALICI = /\/(vendor|modeller|font)\//;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('oje-provasi-') && k !== DEPO) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const depo = await caches.open(DEPO), eski = await depo.match(e.request, { ignoreSearch: true });
    if (eski && KALICI.test(u.pathname)) return eski;
    try {
      const y = await fetch(e.request);
      if (y.status === 200) e.waitUntil(depo.put(e.request, y.clone()));
      return y;
    } catch (h) { if (eski) return eski; throw h; }
  })());
});

const CACHE = 'tauro-web-2026-12-14-cuentas-cafecito-sin-nombre';
const FILES = ['./','index.html','app.js','state-guard.js','theme.js','capture-parser.js','capture.js','ocr-licencias.html','quotes.js','lib.js','sync.js','premium.js','web.js','web.css','policy.css','privacidad.html','config.js','manifest.json','icon.svg','icon-192.png','icon-512.png','icon-maskable-512.png','exceljs.min.js'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('tauro-web-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') event.respondWith(fetch(event.request).catch(() => caches.match('index.html')));
  else if (new URL(event.request.url).pathname.includes('/vendor/ocr/')) {
    event.respondWith(caches.open(CACHE).then(async cache => {
      const hit = await cache.match(event.request); if (hit) return hit;
      const response = await fetch(event.request);
      if (response.ok) event.waitUntil(cache.put(event.request, response.clone()).catch(() => {}));
      return response;
    }));
  } else event.respondWith(caches.match(event.request).then(hit => hit || fetch(event.request)));
});

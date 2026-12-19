const VER = 'cifras-ibaluze-0.0.19';
const FILES = ['./', 'index.html', 'style.css', 'chords.js', 'version.js', 'site.js', 'acordes.js', 'historico.js', 'nuvem-config.js', 'nuvem.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/cheio-192.png', 'icons/cheio-512.png'];
// Cada versão é guardada inteira e aberta do aparelho (rápido e sem internet). A nova espera o app pedir para entrar.
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VER).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('message', (e) => { if (e.data === 'atualiza') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('cifras-ibaluze-') && k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VER).then((c) => c.match(e.request, { ignoreSearch: e.request.mode === 'navigate' })).then((m) => m || fetch(e.request)));
});

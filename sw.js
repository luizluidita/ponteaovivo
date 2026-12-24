// Rede primeiro, para receber versões novas; o cache só entra quando não há internet.
const CACHE = 'ponte-ao-vivo-v4';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'manifest.webmanifest', 'icones/marca.svg', 'icones/icone.svg', 'icones/icone-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ponte-ao-vivo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) {
      const copia = r.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copia)));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});

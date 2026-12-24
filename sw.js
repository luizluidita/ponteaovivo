// Rede primeiro, para receber versões novas; o cache entra quando não há internet ou ela não responde.
const CACHE = 'ponte-ao-vivo-v8';
const ESPERA = 3000;
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'manifest.webmanifest', 'icones/marca.svg', 'icones/icone.svg', 'icones/icone-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ponte-ao-vivo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const guardado = () => caches.match(e.request, { ignoreSearch: true });
  const rede = fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) {
      const copia = r.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copia)));
    }
    return r;
  });
  // Com sinal fraco a rede não responde nem dá erro: depois da espera, abre o que está guardado.
  const demora = new Promise(z => setTimeout(z, ESPERA)).then(guardado).then(r => r || rede);
  e.respondWith(Promise.race([rede, demora]).catch(() => guardado().then(r => r || Response.error())));
});

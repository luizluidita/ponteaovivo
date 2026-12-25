// Rede primeiro, para receber versões novas; o cache entra quando não há internet ou ela não responde.
importScripts('idioma.js', 'avisos.js');
const CACHE = 'ponte-ao-vivo-v24';
const ESPERA = 3000;
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'idioma.js', 'avisos.js', 'manifest.webmanifest', 'icones/marca.svg', 'icones/icone.svg', 'icones/icone-192.png'];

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

// Aviso com o app fechado: alguém pediu atualização ou respondeu ao pedido deste aparelho.
self.addEventListener('push', e => {
  const a = e.data?.json() || {};
  const titulo = a.titulo || 'Ponte ao Vivo';
  e.waitUntil((async () => {
    const { tr } = self.idioma;
    const es = await self.idioma.lerNoCache() === 'es'; // nunca falha: sem escolha guardada, vale o idioma do aparelho
    // Mostrar vem primeiro: nada pode impedir a notificação de aparecer.
    await self.registration.showNotification(tr(titulo), {
      body: tr(a.corpo), tag: a.tag, renotify: Boolean(a.tag), lang: es ? 'es' : 'pt-BR', icon: 'icones/icone-192.png', badge: 'icones/selo-96.png',
      vibrate: [200, 100, 200], data: { tela: a.tela, tipo: a.tipo },
    });
    await self.listaAvisos.juntar({ tipo: a.tipo, titulo, corpo: a.corpo, tela: a.tela });
    (await self.clients.matchAll({ type: 'window' })).forEach(p => p.postMessage({ chegou: true }));
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { tela = '', tipo = '' } = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(paginas => {
    if (!paginas.length) return self.clients.openWindow(tela ? `./#${tipo}=${tela}` : './#avisos');
    paginas[0].postMessage({ aviso: tipo, tela });
    return paginas[0].focus();
  }));
});

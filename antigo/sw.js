// Fica no lugar do sw.js do app no endereço antigo: sem cache, para a página que leva ao endereço novo sempre abrir.
// Os avisos de quem ainda não ligou no endereço novo continuam chegando por aqui.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ponte-ao-vivo-')).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('push', e => {
  const a = e.data?.json() || {};
  e.waitUntil(self.registration.showNotification(a.titulo || 'Ponte ao Vivo', {
    body: a.corpo, tag: a.tag, renotify: Boolean(a.tag), icon: 'icone-192.png', badge: 'selo-96.png', vibrate: [200, 100, 200], data: { tela: a.tela, tipo: a.tipo },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { tela = '', tipo = '' } = e.notification.data || {};
  e.waitUntil(self.clients.openWindow(tela ? `./#${tipo}=${tela}` : './#avisos'));
});

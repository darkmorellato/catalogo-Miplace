// Endereço antigo (catalogo-miplace.vercel.app): quem já visitou tem um
// service worker guardando o site velho. Este o substitui, apaga o cache,
// se remove e recarrega a aba, que então segue para https://miplace.ind.br.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
        const tabs = await self.clients.matchAll({ type: 'window' });
        await self.registration.unregister();
        await Promise.all(tabs.map((tab) => tab.navigate(tab.url).catch(() => {})));
    })());
});

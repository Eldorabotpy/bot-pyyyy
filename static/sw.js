// Service worker mínimo do Mundo de Eldora.
// O jogo NÃO é guardado em cache: tudo vem sempre da rede (API, socket.io, login,
// pagamentos e arquivos do jogo passam direto). A única coisa guardada é a página
// /static/offline.html, mostrada quando uma página não abre por falta de conexão.
const CACHE_OFFLINE = 'eldora-offline-v1';
const PAGINA_OFFLINE = '/static/offline.html';

self.addEventListener('install', (evento) => {
    evento.waitUntil(
        caches.open(CACHE_OFFLINE)
            .then((cache) => cache.add(new Request(PAGINA_OFFLINE, { cache: 'reload' })))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (evento) => {
    evento.waitUntil(
        caches.keys()
            .then((chaves) => Promise.all(chaves.filter((c) => c !== CACHE_OFFLINE).map((c) => caches.delete(c))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (evento) => {
    const req = evento.request;
    // Só abertura de páginas (GET). Todo o resto segue normalmente para a rede.
    if (req.mode !== 'navigate' || req.method !== 'GET') return;
    evento.respondWith(fetch(req).catch(() => caches.match(PAGINA_OFFLINE)));
});

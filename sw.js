/* Service worker do Sabichão — cache-first.
   Objetivo: o jogo abre e funciona sem rede, tal como em file://.
   Ao mudar ficheiros, subir a versão em CACHE para os clientes apanharem a nova cópia. */
const CACHE = 'sabichao-v24';
const ASSETS = [
  './',
  './index.html',
  './assets/app.css',
  './assets/app.js',
  './assets/fonts/baloo2.woff2',
  './assets/fonts/nunito.woff2',
  './manifest.webmanifest',
  './assets/favicon.svg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/audio/pt/manifest.comum.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      // recheio de segurança: se a cache ficou incompleta (navegador que apagou dados, cache
      // de uma versão anterior), volta a guardar o que faltar sem falhar o activate
      .then(() => caches.open(CACHE))
      .then(cache => Promise.all(ASSETS.map(url => cache.add(url).catch(() => {}))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* a API de contas e ranking vai sempre direto à rede (nunca entra na cache) */
  if (url.pathname.startsWith('/api/')) return;

  /* cache-first também para assets/audio/pt/ (manifest e MP3): com um URL aberto, o
     handler guarda cada ficheiro pedido pelo jogo à medida que é usado; os 6,8k ficheiros
     não entram no ASSETS de precache (não se descarregam todos no install).
     O elemento <audio> pede com Range: se não estiver em cache, vai-se buscar o ficheiro
     inteiro (sem Range) para o poder guardar — um 206 parcial não entra no Cache Storage. */
  const audio = url.pathname.includes('/assets/audio/');
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      const comRange = audio && req.headers.has('range');
      const alvo = comRange ? new Request(req.url) : req;
      return fetch(alvo).then(res => {
        // guarda só respostas boas (200 inteiros) do próprio site (para o próximo arranque offline)
        if (res && res.ok && res.type === 'basic' && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE)
            .then(cache => cache.put(comRange ? req.url : req, copy))
            .catch(() => {});
        }
        return res;
      }).catch(() => {
        // sem rede e sem cache: numa navegação, serve a página inicial guardada
        if (req.mode === 'navigate') {
          return caches.match('./index.html').then(hit => hit || caches.match('./'));
        }
        throw new Error('offline e sem cópia em cache');
      });
    })
  );
});

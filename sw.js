/* Service worker do Sabichão — cache-first.
   Objetivo: o jogo abre e funciona sem rede, tal como em file://.
   Ao mudar ficheiros, subir a versão em CACHE para os clientes apanharem a nova cópia. */
const CACHE = 'sabichao-v10';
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
  './assets/icon-512.png'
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

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        // guarda só respostas boas do próprio site (para o próximo arranque offline)
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy));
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

/* Service worker do Sabichão — cache-first.
   Objetivo: o jogo abre e funciona sem rede, tal como em file://.
   Ao mudar ficheiros, subir a versão em CACHE para os clientes apanharem a nova cópia.

   Duas caches separadas (JGP-45):
   - CACHE (sabichao-vN): só a casca versionada (HTML/CSS/JS/fontes/ícones + manifest comum).
     Quando CACHE sobe, as versões antigas são apagadas.
   - AUDIO_CACHE ('sabichao-audio'): biblioteca de áudio (manifests e MP3), conteúdo
     endereçado por sha1 e imutável — NUNCA é apagada num bump de CACHE. As entradas de
     áudio que estavam nas caches versionadas antigas são migradas para aqui no activate. */
const CACHE = 'sabichao-v27';
const AUDIO_CACHE = 'sabichao-audio';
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
  './assets/audio/pt/manifest.comum.json',
  './assets/audio/en/manifest.comum.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    /* apaga as caches de casca antigas (sabichao-vNN), mas nunca a cache de áudio;
       antes de apagar cada versão antiga, salva o áudio que lá esteja (v23/v24 e anteriores
       guardavam os MP3 na cache de casca) para a biblioteca persistente. */
    const keys = await caches.keys();
    for (const k of keys) {
      if (k === CACHE || k === AUDIO_CACHE) continue;
      try {
        const velha = await caches.open(k);
        for (const req of await velha.keys()) {
          let u;
          try { u = new URL(req.url); } catch (e) { continue; }
          if (!u.pathname.includes('/assets/audio/')) continue;
          /* só cria sabichao-audio se houver mesmo áudio para migrar */
          const audio = await caches.open(AUDIO_CACHE);
          if (await audio.match(req, { ignoreSearch: true })) continue;
          const res = await velha.match(req);
          if (res && res.status === 200) await audio.put(req, res);
        }
      } catch (e) {}
      await caches.delete(k);
    }
    /* recheio de segurança: se a cache de casca ficou incompleta (navegador que apagou dados,
       cache de uma versão anterior), volta a guardar o que faltar sem falhar o activate */
    const cache = await caches.open(CACHE);
    await Promise.all(ASSETS.map(url => cache.add(url).catch(() => {})));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* a API de contas e ranking vai sempre direto à rede (nunca entra na cache) */
  if (url.pathname.startsWith('/api/')) return;

  /* cache-first também para assets/audio/ (manifests e MP3), agora na cache dedicada
     sabichao-audio (primeiro) e na CACHE de casca por compatibilidade com arranques antigos.
     O prefetch do jogo (app.js) e os pedidos do <audio> guardam aqui os ficheiros à medida
     que são pedidos; os 6,8k ficheiros não entram no ASSETS de precache.
     O elemento <audio> pede com Range: se não estiver em cache, vai-se buscar o ficheiro
     inteiro (sem Range) para o poder guardar — um 206 parcial não entra no Cache Storage. */
  const audio = url.pathname.includes('/assets/audio/');
  event.respondWith((async () => {
    let hit = null;
    if (audio) {
      try {
        /* sem caches.has (raros browsers) tenta abrir; no browser actual só abre se existir,
           para não criar uma cache de áudio vazia só por ter havido um pedido de manifest */
        if (typeof caches.has !== 'function' || await caches.has(AUDIO_CACHE)) {
          const ac = await caches.open(AUDIO_CACHE);
          hit = await ac.match(req, { ignoreSearch: true });
        }
      } catch (e) {}
    }
    if (!hit) hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;

    const comRange = audio && req.headers.has('range');
    const alvo = comRange ? new Request(req.url) : req;
    try {
      const res = await fetch(alvo);
      // guarda só respostas boas (200 inteiros) do próprio site (para o próximo arranque offline)
      if (res && res.ok && res.type === 'basic' && res.status === 200) {
        const copy = res.clone();
        const destino = audio ? AUDIO_CACHE : CACHE;
        const chave = comRange ? req.url : req;
        try {
          const c = await caches.open(destino);
          await c.put(chave, copy);
        } catch (e) {}
      }
      return res;
    } catch (e) {
      // sem rede e sem cache: numa navegação, serve a página inicial guardada
      if (req.mode === 'navigate') {
        const idx = (await caches.match('./index.html')) || (await caches.match('./'));
        if (idx) return idx;
      }
      throw new Error('offline e sem cópia em cache');
    }
  })());
});

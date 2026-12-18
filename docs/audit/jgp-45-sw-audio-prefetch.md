# Service Worker: cache de áudio persistente + prefetch do jogo (JGP-45)

**Data:** 2026-12-18
**Commit local:** `ae4bac49` (*feat(audio): cache de áudio persistente e prefetch do jogo (JGP-45)*, em `main`, sem push)
**Veredito:** FEITO — `sw.js` `sabichao-v25` com cache de áudio dedicada e não versionada
(`sabichao-audio`), migração do áudio antigo, prefetch do manifest do jogo em segundo plano e
4 + 3 testes novos; suite Playwright completa (preencher) verde.

## Problema

1. O `activate` do `sw.js` fazia
   `caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))`:
   **toda a biblioteca de áudio já ouvida (e os MP3 em cache) era apagada a cada bump de
   `CACHE`** — o v21→v22 limpou o offline das frases já tocadas.
2. Não havia prefetch: cada MP3 só era pedido quando a frase era dita (`new Audio(url)`), logo
   havia atraso antes de cada som e, offline, só tocava o que já tinha sido ouvido.

## Desenho

- **Duas caches no `sw.js`:**
  - `CACHE = 'sabichao-v25'` — só a casca versionada (`ASSETS`: HTML/CSS/JS/fontes/ícones e
    `manifest.comum.json`, 6 699 B).
  - `AUDIO_CACHE = 'sabichao-audio'` — não versionada; guarda tudo o que está sob
    `/assets/audio/` (manifests parciais e MP3, endereçados por sha1, imutáveis).
- **`activate`:** apaga as versões antigas de `CACHE` (v24 e anteriores), mas **nunca**
  `sabichao-audio`. Antes de apagar cada cache velha, copia as entradas `/assets/audio/` que
  lá estejam (o código antigo guardava os MP3 na cache de casca) para `sabichao-audio`, sem
  duplicar e só respostas 200. A cache de áudio só é criada quando há mesmo algo para guardar
  (não fica uma cache vazia só por ter passado um manifest).
- **`fetch` (cache-first):** para `/assets/audio/` procura primeiro em `sabichao-audio` (via
  `caches.has`, sem criar a cache no miss) e depois em `caches.match` (compatibilidade com
  entradas antigas da `CACHE` de casca); resposta 200 inteira do próprio site é guardada em
  `sabichao-audio` (áudio) ou `CACHE` (casca). O `<audio>` pede com `Range`: no miss o SW vai à
  rede **sem `Range`** (`new Request(req.url)`) para receber o 200 inteiro e guardá-lo — um 206
  parcial não entra no Cache Storage. `/api/` continua sem passar pelo handler.
- **Prefetch ao entrar no jogo (`assets/app.js`):** `prefetchJogo(jogo)` é chamado em
  `startGame` e `startCompanhia`. Depois de o `manifest.<jogo>.json` chegar (reutiliza
  `loadManifest`, agora com `MANIFEST_RAW`), lança `fetch(url)` sem `Range` para cada MP3 do
  manifest, **3 em paralelo**, com arranque por `requestIdleCallback` (fallback `setTimeout`).
  Não bloqueia o jogo nem o `min` de `say()`; falhas (`catch`) são ignoradas; para quando o
  jogo fecha ou se troca de jogo (`goHome`, `chooseGame`, `openModo`, `openRanking`, `abrirOnb`
  e o próprio `prefetchJogo` ao reiniciar). Não prefetcha com `navigator.connection.saveData`
  nem `effectiveType` `2g`/`slow-2g`; em `file://` ou sem `fetch`/`caches` também não.
- **Testes:** `tests/audio.spec.ts` ganhou 4 (prefetch pede exatamente o manifest do jogo e só
  same-origin; sair do jogo para os pedidos; `saveData`/`2g` não prefetcha; offline depois do
  prefetch uma frase toca da cache com `<audio>` real). `tests/pwa.spec.ts` ganhou 3 sobre o
  `sw.js` real com harness Node `tests/sw-harness.ts` (bump de `CACHE` entre versões mantém
  `sabichao-audio` e migra o áudio antigo; `Range` → pedido sem `Range` → 200 guardado em
  `sabichao-audio` + cache-first; 206 não guardado, entrada antiga em `CACHE` compatível,
  `/api/` não intercetado).

## Números

- `sw.js`: 3 036 → 5 137 B; `CACHE` `sabichao-v24` → **`sabichao-v25`**; `AUDIO_CACHE`
  `sabichao-audio`.
- `assets/app.js`: 185 184 → 187 360 B (+2 176 B); `assets/audio/pt/` intacto (6 841 MP3,
  76 502 880 B, 15 parciais).
- Prefetch por jogo (manifest → MP3): `formas` 35 ficheiros / 404 256 B (~0,40 MB);
  `memoria` 16 / 84 192 B; `somar` 600 / 6 871 392 B; `letras` 965 / 10 327 584 B;
  `mais` 1 716 / 21 474 624 B. `manifest.<jogo>.json` pesa 3 783 B (`formas`) a 185 331 B
  (`mais`); só o manifest é descarregado no arranque do jogo, os MP3 vêm em fundo (3 de cada
  vez) e ficam em `sabichao-audio` mesmo depois de bumps de `CACHE`.
- Testes de áudio+PWA (3 viewports): **90 passed** (audio 25 ×3 + pwa 5 ×3), 1,7 min.
- Suite completa: 660 passed (37,4 min), exit 0 — 220 testes × 3 viewports.
- axe: 120 relatórios `docs/audit/axe-playwright-*.json`, **0 violações**.

## Ficheiros

- `sw.js` — `CACHE` v25, `AUDIO_CACHE = 'sabichao-audio'`, `activate` com migração e sem
  apagar a cache de áudio, `fetch` cache-first com `sabichao-audio` primeiro, guarda 200
  inteiros e o truque do `Range`/206 mantido.
- `assets/app.js` — `MANIFEST_RAW`, `pararPrefetch`/`prefetchPermitido`/`prefetchJogo`, chamadas
  em `startGame`/`startCompanhia` e cancelamento em `goHome`/`chooseGame`/`openModo`/
  `openRanking`/`abrirOnb`.
- `tests/audio.spec.ts` — 4 testes novos (JGP-45) — 25 testes.
- `tests/pwa.spec.ts` — 3 testes novos (JGP-45) — 5 testes.
- `tests/sw-harness.ts` (novo) — harness Node (`vm`) que corre o `sw.js` real com Cache
  Storage/`fetch`/`Request` simulados e eventos `install`/`activate`/`fetch`.
- `docs/audio.md` — secção Service Worker (duas caches, migração, prefetch) e secção de testes.
- `README.md` — áudio offline/prefetch e contagem da suite.
- `android-app/assets/web/sw.js` e `android-app/assets/web/assets/app.js` — sync.

## Comandos e resultados reais

| Passo | Comando | Resultado |
| --- | --- | --- |
| Testes alvo (3 viewports) | `env -u PYTHONPATH npx playwright test tests/pwa.spec.ts tests/audio.spec.ts --reporter=line` | **90 passed** (1,7 min) |
| Sync Android | `python3 android-app/tool/sync_web_assets.py` | `6869 ficheiros, 78420507 bytes (copiados 0, atualizados 1, removidos 0)` |
| Check Android | `python3 android-app/tool/sync_web_assets.py --check` | `assets/web OK — 6869 ficheiros, 78420507 bytes, iguais ao site` (exit 0) |
| Suite completa | `env -u PYTHONPATH npx playwright test` | **660 passed** (37,4 min, exit 0) — 220 testes × 3 viewports, 0 falhas |
| axe | contagem de `docs/audit/axe-playwright-*.json` com violações | 120 relatórios, **0 com violações** |

## Por fazer (fora desta card)

- Rebuild do APK Android para embutir `sw.js` v25 e o novo `app.js` (card próprio).
- Push para produção (aprovação do Rogério à parte; commits locais em `main`).

# Manifest de áudio por jogo + espera antes de escolher TTS (JGP-44)

**Data:** 2026-12-18
**Commit local:** `c4220db5` (*feat(audio): manifest por jogo e espera antes de escolher TTS (JGP-44)*, em `main`, sem push)
**Veredito:** FEITO — manifest dividido em 15 parciais (união == manifest completo), app carrega
`manifest.comum.json` no arranque e `manifest.<jogo>.json` ao abrir o jogo com `manifestReady`
(timeout 800 ms), primeira frase já não cai em TTS, `sw.js` `sabichao-v24`, testes de áudio
21 × 3 verdes e suite Playwright completa verde.

## Problema

1. `assets/audio/pt/manifest.json` tinha **738 831 bytes** (196 341 B gzip) e era descarregado
   inteiro no arranque (`fetch('assets/audio/pt/manifest.json')` em `assets/app.js`), antes de
   qualquer jogo. No arranque isso eram **738 831 B** de manifest em **1 083 482 B** de pedidos.
2. `AUDIO` começava `{}` e o `fetch` era assíncrono: enquanto não chegava, `audioDaFrase()`
   devolvia `''` e a primeira frase de um jogo caía no TTS do aparelho (corrida em rede lenta
   ou arranque a frio).

## Desenho

- **Partição por jogo** (`tools/audio/split_manifest.py`, idempotente, `--check`): as 17
  categorias do inventário mapeiam 1-a-1 aos 14 jogos (`B_letras`→letras, `C_juntar`→juntar,
  `D_contar`→contar, `E_numeros`+`Z_numeros`→numeros, `F_somar`→somar, `G_mais`→mais,
  `H_memoria`→memoria, `I_formas`→formas, `J_palmas`→palmas, `K_comeca`→comeca,
  `L_rimar`→rimar, `M_ler`→ler, `N_pontinhos`→pontinhos, `O_falta`→falta) + `comum`
  (`A_fixas`, `A_voz_pais` e frases partilhadas — 1: `Cada número diz quantas coisas há.`).
  Cada `sha1` fica num único parcial e a união dos 15 == `manifest.json` (6 841 chaves).
- **`manifest.json` completo mantém-se** em `assets/audio/pt/` para QA/compatibilidade
  (testes, `gen_audio*.py`), mas **a app nunca o pede**.
- **App (`assets/app.js`)**: `loadManifest(nome)` pede `assets/audio/pt/manifest.<nome>.json`
  uma vez e junta em `AUDIO`; `comum` carrega no arranque; `chooseGame`/`startGame`/
  `startCompanhia` pedem o manifest do jogo. `manifestReady(jogo)` espera `comum`+`jogo` com
  `Promise.race` e timeout de **800 ms** (resolve sempre, nunca rejeita). `say()` espera por
  `manifestReady(G.game)` antes de escolher `Audio` vs `speechSynthesis`; se já estiver tudo em
  memória (`manifestPronto`) arranca no mesmo tick, mantendo o comportamento síncrono antigo.
  `falar()` usa o `AUDIO` carregado (frases `letraFrase` no comum). Fallback TTS obrigatório
  em falta/erro/timeout/`S.audio==='tts'`; caminhos relativos compatíveis com o APK (`file://`
  falha em silêncio → TTS). Se um jogo não foi aberto, as frases só desse jogo caem em TTS.
- **SW (`sw.js`)**: `CACHE` v23 → **v24**; `./assets/audio/pt/manifest.comum.json` (6 699 B)
  entra no `ASSETS` de precache; os `manifest.<jogo>.json` e MP3 ficam em cache on-demand.

## Números medidos (Playwright/Chromium, locale pt-PT)

| Momento | Antes | Depois |
| --- | ---: | ---: |
| Arranque (todos os pedidos do site) | 6 pedidos, **1 083 482 B** | 6 pedidos, **352 708 B** (3.ª medição 353 001 B) |
| Manifest no arranque | `manifest.json` 738 831 B (196 341 B gzip) | `manifest.comum.json` **6 699 B** (1 890 B gzip) |
| Abrir «Caça às Letras» | 0 B (já descarregado) | `manifest.letras.json` **104 223 B** (28 067 B gzip) |
| 1.ª frase do jogo | TTS se o manifest não chegasse | MP3 (espera até 800 ms pelo manifest) |

Diferença no arranque: **−730 774 B (−67,4 %)**; carga do manifest: **−732 132 B (−99,1 %)**.
O manifest de cada jogo fica em cache do SW depois de aberto.

Parciais (15, total 738 873 B com overhead de 15 JSON; entradas 6 841):

| Parcial | Entradas | Bytes |
| --- | ---: | ---: |
| `manifest.comum.json` | 62 | 6 699 |
| `manifest.letras.json` | 965 | 104 223 |
| `manifest.juntar.json` | 325 | 35 103 |
| `manifest.contar.json` | 482 | 52 059 |
| `manifest.numeros.json` | 1 127 | 121 719 |
| `manifest.mais.json` | 1 716 | 185 331 |
| `manifest.somar.json` | 600 | 64 803 |
| `manifest.memoria.json` | 16 | 1 731 |
| `manifest.formas.json` | 35 | 3 783 |
| `manifest.palmas.json` | 515 | 55 623 |
| `manifest.comeca.json` | 116 | 12 531 |
| `manifest.rimar.json` | 392 | 42 339 |
| `manifest.ler.json` | 76 | 8 211 |
| `manifest.pontinhos.json` | 21 | 2 271 |
| `manifest.falta.json` | 393 | 42 447 |

## Ficheiros

- `tools/audio/split_manifest.py` (novo) — partição idempotente + `--check`.
- `tools/audio/test_split_manifest.py` (novo) — 5 testes (união == completo, partição por
  categorias, idempotência, `--check`, falha se faltar frase no manifest completo).
- `assets/audio/pt/manifest.{comum,letras,juntar,contar,numeros,mais,somar,memoria,formas,palmas,comeca,rimar,ler,pontinhos,falta}.json`
  (novos, 15) — `manifest.json` completo intacto.
- `assets/app.js` — `loadManifest`/`manifestReady`/`manifestPronto`, `AUDIO` agregado,
  carregamento por jogo, `say()` espera antes de escolher TTS.
- `sw.js` — `CACHE` `sabichao-v24`, comum em precache.
- `tests/audio.spec.ts` — 21 testes (6 novos; describe JGP-44 com `serviceWorkers: 'block'`
  para `page.route` intercetar os manifests).
- `docs/audio.md` — desenho, tabela de parciais, números antes/depois, v24, testes.
- `android-app/assets/web/` — sync (6869 ficheiros, 15 parciais novos + `app.js`/`sw.js`).
- `android-app/test/assets_test.dart` — manifest 6 841 + `manifest.comum.json`/`letras` no
  bundle (actualização do teste que estava em 6 797 desde o JGP-43).

## Comandos e resultados reais

| Passo | Comando | Resultado |
| --- | --- | --- |
| Split | `python3 tools/audio/split_manifest.py` (2.ª vez) | 15 parciais, todos `(igual)` — idempotente; 6 841 entradas |
| Check | `python3 tools/audio/split_manifest.py --check` | `OK: 15 manifest parciais` (exit 0) |
| Testes Python | `python3 -m unittest discover -s tools/audio -p 'test_*.py' -v` | 5 testes, OK |
| Medição antes | `node measure.mjs` (JGP-43) | home 6 pedidos 1 083 482 B; `manifest.json` 738 831 B; 1.ª frase MP3 (localhost rápido) |
| Medição depois | `node measure.mjs` (JGP-44) | home 6 pedidos 352 708 B; `manifest.comum.json` 6 699 B; abrir letras `manifest.letras.json` 104 223 B; 1.ª frase MP3, `falado: []` |
| Testes de áudio | `env -u PYTHONPATH npx playwright test tests/audio.spec.ts --reporter=list` | **63 passed** (21 × 3, 1,4 min) |
| Sync Android | `python3 android-app/tool/sync_web_assets.py` | `6869 ficheiros, 78416230 bytes (copiados 15, atualizados 2, removidos 0)` |
| Check Android | `python3 android-app/tool/sync_web_assets.py --check` | `assets/web OK — 6869 ficheiros, 78416230 bytes, iguais ao site` (exit 0) |
| Suite completa | `env -u PYTHONPATH npx playwright test` | **639 passed** (36,4 min; 0 falhas, 0 saltados, 0 flaky), exit 0 — 213 testes × 3 viewports |
| axe | contagem de `docs/audit/axe-playwright-*.json` com violações | 120 relatórios, **0 com violações** |

## Por fazer (fora desta card)

- Rebuild do APK Android para embutir os manifests parciais + `sw.js` v24 (card próprio).
- Deploy/push para produção (aprovação do Rogério à parte; commit local em `main`).

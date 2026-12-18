# JGP-46 — Velocidade da fala e botão de silenciar

**Veredito:** FEITO — `S.velocidade` (`normal` | `devagar`) e `S.mudo` (`true` | `false`) em
`assets/app.js`, UI na secção **Áudio** do `#pais` e botão redondo `#mudoJogo` no topo do ecrã
do jogo, `sw.js` `sabichao-v26`, testes novos em `tests/audio.spec.ts` e `tests/parents.spec.ts`.

## O que mudou

- **Estado** (`assets/app.js`): `def()` cria `velocidade:'normal'` e `mudo:false`; `limpa()`
  valida (`r.velocidade = r.velocidade==='devagar'?'devagar':'normal'`, `r.mudo = r.mudo===true`)
  e `save()` persiste ambos em `caca-letras-v1`.
- **Velocidade**: `VEL_DEVAGAR = 0.8`, `VEL_TTS = 0.85`, `velocidadeAudio()` devolve `0.8` em
  «devagar» e `1` em «normal». `fala()` usa `u.rate = VEL_TTS * velocidadeAudio()` (0.68 em
  devagar, 0.85 em normal); `say()` e `falar()` aplicam `a.playbackRate = velocidadeAudio()` ao
  `<audio>` da biblioteca. O timeout de segurança do `say()` divide a duração pela velocidade
  (`d / vel + 1 s`).
- **Mudo**: em `say()` (depois da legenda e do `#vivo`, depois de `synth.cancel()`/`pararAudio()`)
  `if(S.mudo){fin();return}` — mantém legenda e `aria-live`, não cria `Audio` nem chama
  `speechSynthesis`, resolve no `min`. `falar()` sai logo com `if(S.mudo)return`. `alternarMudo()`
  liga/desliga `S.mudo`, grava, chama `quiet()` ao ligar e sincroniza `aria-pressed` em todos os
  `[data-mudo]`.
- **UI** (`index.html`, `assets/app.js`, `assets/app.css`):
  - `#pais` → secção **Áudio**: `#velSeg` (`[data-vel="normal"]` / `[data-vel="devagar"]`,
    `aria-pressed`, `aria-label` «Velocidade da fala» / «Speech speed») e `#mudoBtn`
    (`[data-mudo]`, `Silenciar` / `Mute`, `aria-pressed`, `aria-label` «Silenciar o som e a voz» /
    «Mute sound and voice»). Textos PT/EN em `ui`/`ui` EN (`velAria`, `velNormal`, `velDevagar`,
    `mudo`, `mudoAria`, `mudoJogoAria`).
  - Ecrã do jogo (`#jogo .topo`): botão redondo `#mudoJogo` (`[data-mudo]`, ícone novo `#i-mudo`,
    ao lado de `#ajuda`), 52×52 px (44×44 px em ecrãs estreitos), mesmo estado `S.mudo`; CSS
    `#mudoJogo[aria-pressed="true"]{background:var(--coral)}` e
    `#mudoBtn[aria-pressed="true"]{background:var(--tecla);color:#fff}`.
  - Botões são `<button>` nativos: Enter/Espaço alternam e o foco mantém-se; `aria-pressed`
    atualizado em `renderPais()` e `aplicaTextos()` via `aplicarMudo()`.
- **Service worker** (`sw.js`): `CACHE` `sabichao-v25` → **`sabichao-v26`** (casca cache-first;
  `sabichao-audio` continua não versionada).
- **Testes**:
  - `tests/audio.spec.ts` (+4): «devagar» aplica `playbackRate 0.8` no MP3 e `u.rate 0.68` no
    TTS em `say()` e `falar()`, «normal» repõe `1×`/`0.85`; `S.mudo` em `say()` não cria `Audio`
    nem chama `speechSynthesis`, mantém `#legenda` e `#vivo` e resolve no `min` (~350 ms no
    teste); `falar()` com mudo não toca nada. `tests/helpers.ts` `stubVoz()` regista `u.rate`
    (`taxas()`).
  - `tests/parents.spec.ts` (+2): UI PT/EN, valores por omissão, `aria-pressed`, teclado
    (Enter/Espaço), persistência em `localStorage` e após reload, efeito real (mudo não cria
    `Audio`/TTS; destravar volta a tocar); botão `#mudoJogo` no jogo ≥44 px, `aria-pressed`
    sincronizado com o painel.
  - `tests/pwa.spec.ts`: `SW_CACHE` esperado passa a `sabichao-v26` (o harness continua a
    simular bumps v26→v27→v28 preservando `sabichao-audio`).

## QA (real)

| Passo | Comando | Resultado |
| --- | --- | --- |
| Foco JGP-46 (áudio + pais) | `env -u PYTHONPATH npx playwright test tests/audio.spec.ts tests/parents.spec.ts -g "velocidade\|silenciar\|mudo"` | 12 + 6 = **18 passed** |
| Áudio + PWA | `env -u PYTHONPATH npx playwright test tests/audio.spec.ts tests/pwa.spec.ts` | **102 passed** (1,7 min) — 29×3 + 5×3 |
| Pais | `env -u PYTHONPATH npx playwright test tests/parents.spec.ts` | **66 passed** (58,8 s) — 22×3 |
| Suite completa | `env -u PYTHONPATH npx playwright test` | **678 passed** (33,4 min, exit 0) — 226 testes × 3 viewports |
| axe | contagem de `docs/audit/axe-playwright-*.json` com violações | **120 relatórios, 0 com violações** |
| Android | `python3 android-app/tool/sync_web_assets.py` + `--check` | 6 869 ficheiros, 78 423 602 B; 4 atualizados; **--check OK** |

## Ficheiros

- `assets/app.js`, `assets/app.css`, `index.html`, `sw.js`
- `tests/audio.spec.ts`, `tests/parents.spec.ts`, `tests/helpers.ts`, `tests/pwa.spec.ts`
- `docs/audio.md`, `README.md`, `docs/audit/jgp-46-velocidade-mudo.md`
- `android-app/assets/web/{index.html,sw.js,assets/app.js,assets/app.css}` (sync)

## Commits e pendências

- Commit local em `main` (sem `git push`; o Rogério aprova o push à parte).
- Pendências: rebuild do APK Android para embutir `sw.js` v26/app.js novos (card próprio);
  `git push` (aprovação do Rogério).

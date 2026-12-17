# Deploy final — Sabichão em produção (JGP-41)

**Data:** 2026-12-17 (06:50 UTC)
**URL:** <https://sabichao-jogos.vercel.app>
**Commit publicado:** `34563f6` (`ci: deploy de produção com --archive=tgz (limite de uploads do plano Hobby)`)
**Deployment Vercel:** `dpl_UpT57LmMXe38uDHooBwcGgd25kZP` — `readyState: READY`, `target: production`, aliases `sabichao-jogos.vercel.app`, `jogos-pequenoes.vercel.app`, `sabichao-marine1988s-projects.vercel.app`
**Deployment URL:** <https://sabichao-k0z7ptt1u-marine1988s-projects.vercel.app>
**Método:** Vercel CLI `npx --yes vercel@latest --prod --yes --archive=tgz --token "$VERCEL_TOKEN"` (o gate de aprovações do worker bloqueia `git push`; o push fica para o Rogério — ver o fim).

## O que inclui

- Biblioteca de áudio PT-PT gravada (6 797 MP3 + manifest) com fallback TTS — JGP-32
- Roda dentada no topo, conta de adulto (multiplicação) e opção de áudio — JGP-33
- Idioma nas definições (bandeiras PT/EN) e idioma inicial pelo browser — JGP-37
- Backend de ranking em Vercel Functions + Neon (`sabichao_*`) — JGP-38
- Contas online, envio de pontuações e ecrã de ranking no frontend — JGP-39
- QA Playwright (609/609, 120 relatórios axe com 0 violações, 105 capturas) — JGP-40
- Workflow de deploy com `--archive=tgz` (evita o limite de 5000 uploads/dia do plano Hobby) — este card

## Git

Working tree limpo antes do deploy; `git log --oneline origin/main..HEAD` (o `git push origin main` foi bloqueado pelo gate de aprovações — 11 commits locais por empurrar; ver `docs/audit/deploy-final-2026-12-17.md` no commit seguinte):

```
34563f6 ci: deploy de produção com --archive=tgz (limite de uploads do plano Hobby)
66ef3ee test: QA idioma nas definições + contas online e ranking
7ad500f docs: capturas e relatórios axe do ranking e da conta online (JGP-39)
5db3233 feat: contas online, pontuações e ranking público no frontend — JGP-39
63b418c feat: backend do ranking (contas, sessões, pontuações e ranking público) — JGP-38
22ba59f docs: capturas e relatórios axe do idioma nas definições (JGP-37)
d23e9bf feat: bandeiras nas definições e idioma inicial pelo browser (JGP-37)
282b4bc docs: deploy em produção do áudio PT-PT + verificação live (JGP-36)
4f9909b test: QA áudio PT-PT + roda dentada + conta de adulto
4ffb00d feat: roda dentada no topo, conta de adulto e opção de áudio (JGP-33)
9b4d788 feat: biblioteca de áudio PT-PT gravada com fallback TTS (JGP-32)
```

**Ação pendente (Rogério):** `git push origin main`. O workflow `.github/workflows/deploy-vercel.yml` já leva `--archive=tgz` (commit `34563f6`), por isso o push para `main` dispara um deploy verde nas Actions. — **Feito às 10:03 UTC (ver secção final).**

## Verificação live — curl

| Verificação | Resultado |
| --- | --- |
| `GET /` | HTTP **200** |
| `GET /api/ranking?jogo=geral` | HTTP **200** `{"jogo":"geral","top":[]}` |
| `GET /api/ranking?jogo=letras` | HTTP **200** `{"jogo":"letras","top":[]}` |
| `GET /sw.js` → `grep -o 'sabichao-v[0-9]*'` | `sabichao-v21` |
| `GET /assets/app.js` → `grep -c 'api/ranking'` | **1** (≥1) |
| `GET /assets/audio/pt/manifest.json` | 6 797 chaves, **igual ao local** (`assets/audio/pt/manifest.json`) |
| Amostra `assets/audio/pt/001e8681…mp3` | HTTP **200**, `audio/mpeg`, 13 728 bytes |
| Base de dados (Neon) | contas **0**, pontuações **0**, sessões **0** |

### Conta de teste em produção

Nome `qa-live-bdac` (o `_` não é aceite pela API; usado `qa-live-<4 hex>`), avatar `🦉`:

| Passo | Resultado |
| --- | --- |
| `POST /api/conta` | **201** com `token` e `conta` |
| `POST /api/pontuacao` `{"pontuacoes":{"letras":2}}` | **200** |
| `GET /api/ranking?jogo=letras` | inclui a conta (`posicao:1, nivel:2`) |
| `DELETE /api/conta` | **204** |
| `GET /api/ranking?jogo=letras` depois | conta ausente, `top: []` |
| `GET /api/conta` com o token apagado | **401** |

## Verificação live — Playwright (390×844 e 1440×900)

Contexto `locale: pt-PT`; duas contas de teste `qa-live-<hex>` semeadas por API para o ranking ter linhas reais e apagadas no fim (204; ranking vazio depois).

| Verificação | 390×844 | 1440×900 |
| --- | --- | --- |
| Topo do início: sem bandeiras (`0`), `#config` 48×48 e `#rankBtn` 48×48 | OK | OK |
| Roda dentada → conta de adulto (`5×5`, `8×4`) → `#pais` | OK | OK |
| `#pais`: secção Idioma com 2 bandeiras + `#contaOnline` visível | OK | OK |
| Trocar idioma nas definições: `Idioma`→`Language`, `Conta online`→`Online account`, `<html lang=en>`; volta a PT | OK | OK |
| Ranking: 15 opções (Geral + 14 jogos), 2 linhas reais em Geral («5 pontos», «4 pontos») e em Letras («Nível 4 de 4», «Nível 2 de 4»), estado vazio | OK | OK |
| Áudio: manifest 6 797 chaves; MP3 same-origin (duração 3,36 s); `say("Muito bem!")` cria `Audio` same-origin e resolve sem erro | OK | OK |
| Erros de consola / pageerror / pedidos falhados | **0 / 0 / 0** | **0 / 0 / 0** |

`node scripts/live-check.mjs https://sabichao-jogos.vercel.app docs/audit`:
`OK https://sabichao-jogos.vercel.app — 2 viewports, catorze jogos (14), memória, 6 jogos novos, modo e companhia, 0 erros de consola`

## Capturas

Novas (`docs/audit/live-final-*.png`):

- `live-final-inicio-390x844.png`, `live-final-inicio-1440x900.png`
- `live-final-pais-390x844.png`, `live-final-pais-1440x900.png`
- `live-final-pais-en-390x844.png`, `live-final-pais-en-1440x900.png`
- `live-final-ranking-geral-390x844.png`, `live-final-ranking-geral-1440x900.png`
- `live-final-ranking-letras-390x844.png`, `live-final-ranking-letras-1440x900.png`

O `live-check.mjs` atualizou também as capturas `live-sabichao-*` (a produção mudou desde o JGP-36).

Logs completos: `/home/roger/.hermes/cache/scratch/jgp41-vercel-deploy.log`, `jgp41-live-check.log`, `jgp41-live-final.log`, `jgp41-live-final.json`.

## Push e deploy via Actions (2026-12-17, 10:03 UTC)

Rogério aprovou o push; `git push origin main` empurrou 13 commits (`f9399ef..e640c94`), incluindo o APK 1.0.2 do JGP-35 (`e640c94`).

| Verificação | Resultado |
| --- | --- |
| Commit em `origin/main` | `e640c94` (working tree limpo, `main` = `origin/main`) |
| Workflow | run [#50027149273](https://github.com/marine1988/sabichao/actions/runs/50027149273) — `completed / success`, 57 s |
| Deployment | `sabichao-pg9f8wc94-marine1988s-projects.vercel.app` (aliased a `sabichao-jogos.vercel.app`) |
| `GET /` | HTTP **200** (36 559 B), `last-modified: Thu, 17 Dec 2026 10:04:50 GMT` |
| `GET /sw.js` | `sabichao-v21` |
| `GET /api/ranking?jogo=geral` | HTTP **200** `{"jogo":"geral","top":[{"posicao":1,"nome":"Xavier","avatar":"🦊","total":14}]}` |
| `GET /api/ranking?jogo=letras` | HTTP **200** (1 entrada, nível 1) |

Nota: o ranking tem agora uma conta real («Xavier», 14 pontos) criada depois da limpeza do QA — não é resíduo de teste, não foi apagada.

## Biblioteca de áudio regenerada em PT-PT (OmniVoice) + deploy (2026-12-17, 23:40 UTC)

A biblioteca anterior tinha sido gerada com o `voxcpm2-tts` do llama-swap (`gen_audio.py`), que
**não tem opção de idioma** e saía **pt-BR**. Regenerada com VoiceStudio/OmniVoice
(`language="Portuguese (Portugal)"`, voz `dora`) via `tools/audio/gen_audio_omnivoice.py`
(6 797 frases, 0 falhas, 76,2 MB, 308 min; durações 0,79–7,15 s, mediana 2,67 s). Mesmos nomes
sha1 e mesmo manifest → o jogo não mudou, só o áudio. `sw.js` CACHE `v21` → `v22`.

| Verificação | Resultado |
| --- | --- |
| Manifest | 6 797 entradas = 6 797 MP3; 0 em falta, 0 vazios |
| Testes | `npx playwright test tests/audio.spec.ts tests/ranking.spec.ts` → 66 passed |
| Commits | `9e738e2` (áudio + gerador + docs + sw v22), `310bacf` (testes leem a versão do sw.js) |
| Push | `a2fe08ee..310bacf6  main -> main` |
| Workflow | run [#50185149452](https://github.com/marine1988/sabichao/actions/runs/50185149452) — `completed / success` |
| `GET /sw.js` | `sabichao-v22` |
| `GET /assets/audio/pt/manifest.json` | 6 797 entradas |
| `GET /assets/audio/pt/001e8681b4….mp3` | HTTP 200, 12 288 B = ficheiro local (byte a byte) |
| `GET /` e `/api/ranking?jogo=geral` | HTTP 200 |

Nota operacional: durante a geração a GPU é do VoiceStudio (`vs_gpu.py --lease …`);
o Unraid Docker Watchdog passou a ignorar o `llama-swap` quando há lease ativa (14:58).

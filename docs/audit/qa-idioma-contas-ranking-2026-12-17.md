# QA Playwright — idioma nas definições, contas online e ranking (JGP-40)

- **Data:** 2026-12-17 (WET), run final às 06:44 UTC
- **Workspace:** `/home/roger/projetos/jogos-pequenoes`
- **Cards cobertas:** JGP-37 (idioma nas definições + idioma inicial pelo browser),
  JGP-38 (API de contas e ranking), JGP-39 (frontend de contas, envio de pontuações e ecrã de
  ranking)
- **Commits auditados:** `d23e9bf` + `22ba59f` (JGP-37), `63b418c` (JGP-38), `5db3233` +
  `7ad500f` (JGP-39)
- **Commit desta card:** `test: QA idioma nas definições + contas online e ranking` (autor
  `marine1988 <rogerio17_ff@sapo.pt>`, local, **sem push**)
- **Veredicto: PASS**

## Resumo das contagens

| Verificação | Resultado |
| --- | --- |
| Suite Playwright completa (3 viewports) | **609 / 609 verdes** (203 × mobile 390×844, tablet 768×1024, desktop 1440×900) |
| Tempo da suite | 32,0 min, 0 falhas, 0 saltados, 0 flaky |
| Testes novos nesta card | +6 por viewport (**+18** no total) |
| Relatórios axe | **120** ficheiros `docs/audit/axe-playwright-*.json`, **0 violações** |
| Capturas | **105** `docs/audit/sabichao-*.png` (35 estados × 3 viewports), 0 erros de consola nem pedidos falhados |
| Capturas novas | `sabichao-conta-entrar-{mobile,tablet,desktop}.png` (3) + `ranking`/`pais-contas`/`conta-criar` renovadas (9) |
| Sync Android | `sync_web_assets.py --check` OK — 6 810 ficheiros, 87 044 543 bytes, iguais ao site |
| Preview real (Vercel) | `dpl_HCWxKEMgBLHnK1XcWLHya3XtbiXB` READY (Preview, sem `--prod`), commit `7ad500f` |
| E2E ao vivo contra o preview | **1 / 1 passou** (20,4 s) — API real + Neon real |
| Base Neon depois do ensaio | 0 contas `qa_%`, 0 contagens, 0 sessões (sem lixo) |

Logs completos: `/home/roger/.hermes/cache/scratch/qa-contas-rank.log` (suite),
`/home/roger/.hermes/cache/scratch/qa-live-ranking.log` (preview),
`/home/roger/.hermes/cache/scratch/qa-shots.log` (capturas).

> Nota sobre artefactos: a suite reescreve os 120 JSON do axe e todas as capturas. Só ficaram
> no commit as capturas do ranking/contas (pedidas pela card) e o relatório novo; os JSON do
> axe foram repostos porque o único diff era o campo `timestamp`.

## O que esta card acrescentou aos testes

Para fechar a cobertura obrigatória sem mexer em regras dos jogos, só se tocou em testes e
configs:

- `tests/helpers.ts` — `mockApi` passou a contar **PIN errados seguidos** por conta, como o
  backend: ao 5.º erro responde `429 {erro:'bloqueado', segundos:300}`; sucesso limpa a contagem.
- `tests/parents.spec.ts` — 3 testes novos + 1 alargado na secção «Conta online (JGP-39)»:
  - `nome: o campo limita a 12 caracteres e o erro local aparece se o limite for contornado`
    (campo `maxlength=12`, validação local de 3–12 em «Criar conta» e «Entrar», nada chega à API);
  - `bloqueio ao 5.º PIN errado seguido (429): nem o PIN certo entra durante o bloqueio`
    (4×401 «PIN errado.», 5.º → «Demasiadas tentativas. Espera 300 s.», PIN certo também 429,
    `p.online` fica `null`; passado o bloqueio entra);
  - `conta ligada à criança certa: criar na 2.ª criança não toca na 1.ª` (linha
    `data-jogador="1"`, token e `POST /api/pontuacao` dessa conta, persiste após reload,
    `GET /api/conta` no arranque com o token dela);
  - `estado antigo sem p.online ou com p.online inválido não rebenta e fica «sem conta»`
    (alargado: `online` com `token`/`nome` inválidos **e** estado antigo sem a chave `online`,
    sem `ge`/`companhia`/`duelos`/`faixa` — sem pedidos à API e sem erros).
- `tests/ranking.spec.ts` — 3 testes novos:
  - `teclado: Tab chega ao troféu, Enter abre o ranking, setas mudam o jogo e Enter em Voltar fecha`
    (foco em `#rankBtn` → `#rankJogo`, `ArrowDown` muda para `letras` e dispara um 2.º pedido,
    `Tab` → `#rankVoltar`, `Enter` limpa o hash);
  - `service worker: CACHE é sabichao-v21 e /api/ranking nunca entra na cache`
    (SW ativo e a controlar a página, página recarregada, pedido real a `/api/ranking` com o SW
    no meio; `caches.keys()` = `['sabichao-v21']`, nenhum URL `/api/` em cache, precache com
    `/index.html`, `CACHE` lido do `sw.js` = `sabichao-v21`);
  - `offline sem API: a app continua jogável, sem erros de consola, e o ranking e as contas
    mostram o erro` (`page.route('**/api/**', r => r.abort())`: uma ronda do Caça às Letras
    responde e avança, o ranking dá «Sem ligação. Tenta outra vez.» + «Tentar outra vez» que
    também falha, criar/entrar dão «Sem ligação à internet. Tenta outra vez.», `p.online` fica
    `null`, 0 erros de consola).
- `tests/live-ranking.spec.ts` + `playwright.live.config.ts` — E2E ao vivo contra o preview
  (sem `webServer`, `testMatch` só `live-*.spec.ts`); o `playwright.config.ts` local passou a
  ter `testIgnore: ['**/live-*.spec.ts']`, por isso a suite local continua com 0 saltados.
- `scripts/shots.mjs` — captura do diálogo «Entrar» (`sabichao-conta-entrar-{tag}.png`).
- `.vercelignore` — `playwright.live.config.ts` fora do deploy.
- `README.md` / `docs/ranking.md` — contagens (203/viewport, 609 no total) e secção do E2E ao
  vivo + nota do `mockApi` com bloqueio ao 5.º erro.

### Única filtragem de consola admitida

`errosDe()` em `tests/ranking.spec.ts` (e já antes em `tests/parents.spec.ts`) ignora a linha
genérica do **browser** «Failed to load resource: the server responded with a status of 4xx/5xx»
e, agora, «Failed to load resource: net::ERR_FAILED» — é o Chromium a registar as respostas HTTP
de erro / pedidos abortados da API falsa e do cenário offline. Exceções (`pageerror`) e qualquer
outro `console.error` da app continuam a falhar o teste.

## Mapa de cobertura obrigatória

| Ponto da card | Onde está coberto |
| --- | --- |
| 1. Idioma: sem bandeiras no topo; `#lingua` no `#pais`; browser `en-US`→EN, `pt-PT`→PT (contextos com `locale`, sem `localStorage`); `?lang` ganha; escolha persiste; troca atualiza o painel; teclado/foco; PT/EN | `tests/i18n.spec.ts` (3 testes + 3 blocos de idioma inicial: `en-US` em `test.use({locale})`, `pt-PT`/`fr-FR`/`es-ES` em `browser.newContext`, `?lang=pt`/`?lang=en`) |
| 2. Contas: criar; validações (nome curto/longo/repetido, PIN não numérico, PINs diferentes); entrar certo/errado; bloqueio ao 5.º erro (429); sessão inválida→401 e limpeza; sair; apagar; conta na criança certa; `p.online` persiste; estado antigo sem `online` | `tests/parents.spec.ts` «Conta online (JGP-39)» (12 testes: 9 anteriores + 3 novos + o de estado antigo alargado) |
| 3. Pontuações com a API real: subir de nível → `POST /api/pontuacao` guarda o máximo; ranking por jogo e geral refletem; empate pela ordem de chegada; máximo dos dois idiomas e `fixed` | Preview: `tests/live-ranking.spec.ts` (nível 2 a jogar 3 rondas à primeira, `POST` com `letras:2`, enviar `letras:1` não baixa o 2; empate A/B no nível 2 com A primeiro; geral 15 vs 2 pontos). Local: `tests/parents.spec.ts` «mudar de nível dispara POST /api/pontuacao…» (máximo de `g.level`/`g.fixed`/`ge.level`/`ge.fixed`, clamp) + `tools/ranking/test-api.mjs` (backend, JGP-38) |
| 4. Ranking: botão do topo e `#ranking` direto; `<select>`; carregar/vazio/erro+retry; Voltar limpa hash; PT/EN; teclado; axe 0; SW não guarda `/api/` e `CACHE` = `sabichao-v21` | `tests/ranking.spec.ts` (6 anteriores + 3 novos), `tests/a11y.spec.ts` «ranking, conta online e diálogos sem violações» |
| 5. Offline / sem API (`route.abort()`): app jogável, 0 erros de consola, ranking e contas com mensagem de erro | `tests/ranking.spec.ts` «offline sem API…» |
| 6. Regressão: suite completa 3 viewports; `sync_web_assets.py --check`; axe 0; shots sem erros | este relatório (abaixo) |
| 7. Preview real + E2E ao vivo + limpeza da BD | abaixo |
| 8. Docs | este ficheiro, `README.md`, `docs/ranking.md` |
| 9. Commit local, sem push, sem promover o preview | `test: QA idioma nas definições + contas online e ranking` (local; preview continua Preview) |

## 6. Regressão (suite completa)

```bash
cd /home/roger/projetos/jogos-pequenoes
env -u PYTHONPATH npm test -- --reporter=list 2>&1 | tee /home/roger/.hermes/cache/scratch/qa-contas-rank.log
```

Resultado (últimas linhas do log):

```
  Slow test file: [tablet] › tests/companhia.spec.ts (5.8m)
  Slow test file: [desktop] › tests/companhia.spec.ts (5.8m)
  Slow test file: [mobile] › tests/companhia.spec.ts (5.5m)
  Consider running tests from slow files in parallel. See: https://playwright.dev/docs/test-parallel
  609 passed (32.0m)
```

- 203 testes por viewport × 3 viewports = **609 passed**, 0 failed, 0 skipped, 0 flaky.
- Testes novos (nome + tempo na execução mobile; tablet e desktop também verdes):

```
✓ 159 [mobile] › Conta online (JGP-39) › estado antigo sem p.online ou com p.online inválido não rebenta e fica «sem conta» (465ms)
✓ 160 [mobile] › Conta online (JGP-39) › nome: o campo limita a 12 caracteres e o erro local aparece se o limite for contornado (514ms)
✓ 161 [mobile] › Conta online (JGP-39) › bloqueio ao 5.º PIN errado seguido (429): nem o PIN certo entra durante o bloqueio (849ms)
✓ 162 [mobile] › Conta online (JGP-39) › conta ligada à criança certa: criar na 2.ª criança não toca na 1.ª (549ms)
✓ 178 [mobile] › Ranking — teclado, service worker e offline › teclado: Tab chega ao troféu, Enter abre o ranking, setas mudam o jogo e Enter em Voltar fecha (268ms)
✓ 179 [mobile] › Ranking — teclado, service worker e offline › service worker: CACHE é sabichao-v21 e /api/ranking nunca entra na cache (329ms)
✓ 180 [mobile] › Ranking — teclado, service worker e offline › offline sem API: a app continua jogável, sem erros de consola, e o ranking e as contas mostram o erro (1.9s)
```

### axe

```
$ python3 -c "import json,glob;print(...)"
axe relatorios: 120 com violacoes: 0
```

Estados com relatório (40 × 3 viewports = 120), incluindo os das cards:
`ranking-dados`, `ranking-vazio`, `ranking-erro`, `pais-conta`, `pais-conta-ligada`,
`conta-criar`, `conta-entrar`, `home`, `conta`, `pais`, `audio-home`, `audio-jogo`,
`onb-1..3`, `onb-quatro-1..3`, `companhia*`, `memoria*`, `formas*`, `palmas*`, `comeca*`,
`rimar*`, `ler*`, `pontinhos*`, `falta*`.

### Android

```
$ env -u PYTHONPATH python3 android-app/tool/sync_web_assets.py --check
assets/web OK — 6810 ficheiros, 87044543 bytes, iguais ao site
```

### Capturas

```bash
env -u PYTHONPATH BASE=http://127.0.0.1:4173 node scripts/shots.mjs docs/audit
# → sem erros de consola nem pedidos falhados
```

- 105 PNG `docs/audit/sabichao-*.png` (35 estados × 3 viewports), 0 erros de consola e
  0 pedidos falhados.
- Novas desta card: `sabichao-conta-entrar-{390x844,768x1024,1440x900}.png`; renovadas:
  `sabichao-ranking-*`, `sabichao-pais-contas-*`, `sabichao-conta-criar-*`.

## 7. Preview real (Vercel) + E2E ao vivo

Deploy a partir do repo, **sem `--prod`** e com `--archive=tgz` (obrigatório no plano Hobby com
os ~6 800 MP3):

```bash
set -a; . /home/roger/.hermes/.env; set +a
npx --yes vercel@latest deploy --yes --archive=tgz --token "$VERCEL_TOKEN"
# → https://sabichao-ijblcpnel-marine1988s-projects.vercel.app
```

- Deployment: `dpl_HCWxKEMgBLHnK1XcWLHya3XtbiXB`, estado **READY**, ambiente **Preview**
  (não promovido, produção intocada em `sabichao-8s06h6u3f`), commit `7ad500f`, `gitDirty: 1`
  (só ficheiros de teste ignorados pelo `.vercelignore`).
- Verificação rápida:

```
GET /                                          → 200
GET /api/ranking?jogo=geral                    → 200 {"jogo":"geral","top":[]}
GET /api/ranking?jogo=letras                   → 200 {"jogo":"letras","top":[]}
GET /sw.js                                     → sabichao-v21
```

E2E ao vivo (`tests/live-ranking.spec.ts`, config própria sem `webServer`):

```bash
PREVIEW_URL=https://sabichao-ijblcpnel-marine1988s-projects.vercel.app \
  env -u PYTHONPATH npx playwright test --config playwright.live.config.ts --reporter=list
```

Output completo:

```
Running 1 test using 1 worker

  ✓  1 [live-chromium] › tests/live-ranking.spec.ts:71:3 › Preview real — contas, pontuações e ranking (JGP-40) › criar conta, subir de nível (máximo guardado), ranking por jogo e geral, empate por chegada, entrar noutro contexto, sair e apagar (20.0s)

  1 passed (20.4s)
```

O que o ensaio fez, contra a API real e a base Neon real:

1. Contexto novo (390×844): criou a conta `qa-e2e-<4>` pela UI (`POST /api/conta` → **201**),
   `conta: qa-e2e-<4>` no painel, `p.online.token` guardado e o progresso inicial chegou à API
   (`GET /api/conta` → `letras: 1`).
2. Subiu de nível **a jogar**: 3 acertos à primeira no Caça às Letras → `g.letras.level = 2` e
   `POST /api/pontuacao` (debounce 1,2 s) gravou `letras: 2` (`GET /api/conta` → `letras: 2`).
3. Máximo guardado: `POST /api/pontuacao {letras: 1}` com o token → **200** com
   `pontuacoes.letras: 2` (o 1 não baixou o 2).
4. Empate pela ordem de chegada: criou `qa-e2e-<4>b` pela API (**201**) e enviou
   `{letras: 2}` (**200**); em `GET /api/ranking?jogo=letras` as duas aparecem no nível 2 com
   `posicao` A < B (A chegou ao nível 2 primeiro).
5. Ranking na UI: geral → `qa-e2e-<4>` com **15 pontos** (2 em letras + 1 nos outros 13 jogos)
   antes de B com **2 pontos**; por jogo (`letras`) → `qa-e2e-<4>` **Nível 2 de 4** antes de B
   **Nível 2 de 4**.
6. Contexto B, sem `localStorage`: o ranking público mostra a conta (Nível 2 de 4) sem sessão.
7. Entrar no contexto B (`POST /api/entrar` → **200**): `conta: qa-e2e-<4>` e o nível 2 do
   servidor fundido no progresso local (`g.letras.level = 2`).
8. Sair: `POST /api/sair` → `sem conta` e o token passou a dar **401** em `GET /api/conta`.
9. Entrar outra vez e apagar: 1.º toque «Confirmar: apagar conta?», 2.º toque
   `DELETE /api/conta` → **204**, `sem conta`, token → **401**.
10. A conta desapareceu do ranking por jogo e geral (`GET /api/ranking` sem o nome) e da lista
    na UI (por jogo e geral, `toHaveCount(0)`).
11. Limpeza da conta empatada B: `DELETE /api/conta` → **204**, fora do ranking por jogo e geral.
12. 0 erros de consola em ambos os contextos.

Limpeza da base (com o helper SQL de `tools/ranking/db.mjs`), no fim:

```sql
delete from sabichao_contas where nome like 'qa_%';
```

```
{"antes":[],"apagadas":[],"contas_depois":0,"pontuacoes_depois":0,"sessoes_depois":0}
```

O ensaio já apagou as duas contas pelo caminho normal (`DELETE /api/conta`), por isso o
`delete` de limpeza não encontrou nada: **0 contas, 0 pontuações e 0 sessões** na base.

## Riscos e observações

- **Nada funcional mudou** nesta card: só testes, configs, `.vercelignore`, capturas e docs. As
  regras dos jogos, o backend e o site publicado ficaram como estavam.
- O preview **não** foi promovido; fica para a card de deploy final (JGP-41).
- O `delete from sabichao_contas where nome like 'qa_%'` também apanharia contas `qa-…` de
  ensaios anteriores (o `_` é wildcard em SQL) — a base estava vazia antes e depois.
- A suite completa correu com o servidor local `python3 -m http.server 4173` já aberto
  (`reuseExistingServer`), como em todas as execuções anteriores.

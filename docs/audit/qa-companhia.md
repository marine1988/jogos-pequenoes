# QA Playwright — fluxo jogo → modo e modo companhia (2026-12-15)

**Veredicto: PASS**

- **Data:** 2026-12-15 (suite completa às 23:01–23:31 UTC)
- **Commit base:** `e93dbe1` — *feat: jogo → modo (sozinho/companhia), 2–4 jogadores* (JGP-25)
- **Alterações à app:** nenhuma (código de `assets/app.js`, `assets/app.css`, `index.html` e `sw.js`
  ficou como no JGP-25)
- **Log completo:** `/home/roger/.hermes/cache/scratch/qa-companhia.log`

## Testes adicionados

### `tests/companhia.spec.ts` (21 testes novos, 63 com os 3 viewports)

1. **Ecrã inicial** — 14 cartões (`#entrada a[data-jogo]`), cada um só com o nome do jogo
   (sem `.idade` e texto igual ao nome), zero cartões de Duelo (`a[data-duelo]` e `a[href="#duelo"]`).
2. **Jogo → modo → «Sozinho»** — tocar em «Caça às Letras» abre `#modo` com «Quem vai jogar?»,
   nome do jogo, 3 botões (Sozinho / 1 jogador, Com companhia / 2 a 4 jogadores, Contas), `#vivo` e
   voz; «Sozinho» com duas crianças pergunta qual delas joga (`#escolha`), entra no jogo com
   estrelas visíveis, nível ativo, sem placar de companhia (`G.mode === 'solo'`).
3. **Companhia com 2 crianças** — 5 rondas cada (10 no total), turnos alternados Xavier/Maria,
   placar com os dois e `.agora` no jogador da vez, `#quem`/`#vivo`/legenda/voz com «Vez do/a …»;
   em cada ronda: certo soma um ponto só ao jogador da vez, errado mantém a pontuação, marca a certa
   (`ok`), marca a errada (`no`), desativa todas as opções e bloqueia a ronda; fim em `#dueloFim`
   com «O Xavier ganhou!», placar 3/5 vs 2/5, um só `.venceu`, voz com o nome do vencedor e os dois
   anúncios de vez; progresso guardado (`g`, `ge`, `duelos`) exatamente igual e histórico em
   `players[i].companhia` (`{jogo:'letras', pontos:3, max:5, jogadores:['Xavier','Maria'], venceu:true}`).
4. **4 crianças registadas: 2, 3 e 4 jogadores** — painel dos pais acrescenta Rita e João (4 no
   total, `#addJog` escondido); com 4 registados vêm todos selecionados; tirar 2 (3 e 2 escolhidos,
   `#vivo` anuncia a contagem); mínimo 2 recusa desselecionar o último e diz «É preciso escolher pelo
   menos 2 jogadores.»; começa com 2 (só Xavier e Maria no placar), com 3 (Xavier, Maria, Rita) e
   com 4 (todos, `placarNome` = os quatro nomes); em cada tamanho, o placar tem todos, o jogador da
   vez está em `.agora` e `#vivo`/voz anunciam cada nome («Vez do Xavier» … «Vez do João»).
5. **Os 13 jogos em companhia (2 jogadores)** — um teste por jogo (Caça às Letras, Juntar Letras,
   Contar, Encontrar Números, Mais ou Menos, Somar, Formas, Bater Palmas, Começa Por…, Rimar, Lê e
   Escolhe, Pontinhos, Qual Falta?), cada um: 5 rondas por jogador com certas e erradas alternadas;
   a ronda é do jogo certo (elemento-raiz próprio visível, `#jogoTitulo`), turnos certos, placar e
   voz; uma tentativa por ronda (a certa fica `ok`, a errada `no` e as opções desativam; em «Juntar
   Letras» as duas vagas ficam cheias/ok); chega a `#dueloFim` com «O Xavier ganhou!», 3/5 vs 2/5,
   um só vencedor e histórico de companhia correto por jogador.
6. **Memória em companhia** — tabuleiro partilhado de 6 pares (12 cartas) ao nível mínimo, sem
   estrelas e nível desativado; Xavier encontra um par, ganha ponto e mantém a vez; falha (duas
   cartas diferentes) vira-as para baixo e passa a vez à Maria; Maria encontra os cinco pares
   restantes mantendo a vez e ganha 5/6 vs 1/6; `#dueloFim` com «A Maria ganhou!» e progresso
   guardado (`g`, `ge`) intacto.
7. **Contas pelo ecrã de modo (antigo Duelo)** — `#modoContas` abre `#duelo` com «Vez do Xavier»,
   «Pergunta 1 de 5», 3 opções e placar dos dois; 5+5 perguntas, `x/5`, troca de vez, fim com
   «O Xavier ganhou!», 3/5 vs 2/5, voz do vencedor e «A resposta certa era…»; histórico em
   `players[i].duelos` e `#dueloHist` no painel dos pais («Último duelo: Xavier 3 – Maria 2.»).
8. **Resposta errada marca a certa e avança; `#vivo`/voz** — com «Contar»: pergunta na voz igual ao
   `#vivo`; Xavier erra → certa `ok`, errada `no`, tudo desativado, `#vivo` = legenda = fala
   «Esse é o …. Conta outra vez, devagar.», passa a «Vez da Maria» (com voz); Maria acerta →
   ponto para ela, «Muito bem! …», volta a «Vez do Xavier», placar 0 → 1.
9. **PT/EN (`?lang=en`)** — questionário, cartão «Letter Hunt», ecrã de modo («Who is playing?»,
   «Alone», «With company», «Sums»), escolha («Choose 2 to 4 players.», «Start»), ronda («Your
   turn, Xavier» em `#vivo`/legenda/voz), 10 rondas e resultado («Xavier wins!», 3/5 e 2/5,
   «Play again», «Back to the start»).

### `tests/helpers.ts`

- `startCompanhia(page, id)` — jogo → modo → Com companhia → começar.
- `responderCompanhia(page, id, acertar)` — responde a uma ronda de companhia com uma tentativa
  (usa `G.key`/`G.pts`/`G.round`/`G.turn` e os hooks de cada jogo), devolve o estado da ronda
  (`pontosAntes`, `pontos`, `certoOk`, `erradoNo`, `okCount`, `noCount`, `disabled`, `locked`,
  `vivo`, `legenda`, `turno`, `ronda`) e espera pela ronda seguinte ou pelo ecrã final.

### `tests/a11y.spec.ts` (1 teste novo, 3 com os 3 viewports)

- **modo, escolha de jogadores, ronda de companhia e ecrã final sem violações** — audita
  `companhia-modo`, `companhia-escolha`, `companhia` e `companhia-fim` (WCAG 2A/AA e 2.1A/AA),
  em `docs/audit/axe-playwright-companhia*-<viewport>.json`.

### `scripts/shots.mjs`

- Novo bloco 5b (jogo → modo → companhia com 2 jogadores, Caça às Letras): capturas
  `sabichao-companhia-modo`, `sabichao-companhia-escolha`, `sabichao-companhia` e
  `sabichao-companhia-fim` nos três viewports.

### `README.md`

- Descrição da suite com `tests/companhia.spec.ts`; contagens atualizadas (126 testes por viewport,
  378 no total; 84 relatórios axe) e lista de verdes axe com modo/escolha/companhia/resultado.

## Resultados

| Verificação | Resultado |
|---|---|
| Suite completa (`npm test -- --reporter=list`) | **378/378** (126 testes × 3 viewports: mobile 390×844, tablet 768×1024, desktop 1440×900), 0 falhas, 29,5 min |
| Axe (wcag2a/aa, wcag21a/aa) | **84 relatórios, 0 violações** (72 anteriores + 12 novos: `companhia-modo`, `companhia-escolha`, `companhia`, `companhia-fim` × 3 viewports) |
| Capturas (`scripts/shots.mjs`) | **0 erros de consola nem pedidos falhados**; 12 capturas novas de companhia |
| Assets Android (`sync_web_assets.py --check`) | **OK** — 12 ficheiros, 405420 bytes, iguais ao site |
| Erros de consola / JS | 0 |

Nota de execução: a primeira tentativa da suite foi interrompida pelo dispatcher (worker morto aos
27 min, com 1 teste de companhia em timeout de clique por starvation); a suite completa foi repetida
do zero e passou 378/378. O teste em questão passa isolado (4,3 s) e no spec completo (21/21).

## Capturas

- `docs/audit/sabichao-companhia-modo-{390x844,768x1024,1440x900}.png` — ecrã «Quem vai jogar?»
- `docs/audit/sabichao-companhia-escolha-{390x844,768x1024,1440x900}.png` — escolha de jogadores
- `docs/audit/sabichao-companhia-{390x844,768x1024,1440x900}.png` — ronda de companhia
- `docs/audit/sabichao-companhia-fim-{390x844,768x1024,1440x900}.png` — ecrã final de companhia

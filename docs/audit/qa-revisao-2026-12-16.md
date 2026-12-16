# QA completo da revisão — todos os jogos e funções (2026-12-16)

**Veredicto: PASS**

- **Data:** 2026-12-16 (suite completa 03:07–03:39 UTC, 31,7 min)
- **Commits revistos:** `b9872c1` (JGP-30: onboarding 1–4 crianças, adicionar criança e textos),
  `5296401` (JGP-28: retirar «Contas» do ecrã de modo e apagar o antigo Duelo),
  `3b46efa` (QA do fluxo jogo → modo e companhia), `e93dbe1` (jogo → modo 2–4 jogadores)
- **Commit desta QA:** `test: QA completo da revisão (onboarding 1–4, modo, companhia)` (local, sem push)
- **Suite completa:** **480/480** testes verdes — **160 por viewport** × 3
  (`mobile` 390×844, `tablet` 768×1024, `desktop` 1440×900); 0 falhas, 0 testes saltados,
  0 retries (eram 369/369 = 123 × 3 antes desta QA: **+37 testes**)
- **Log completo:** `/home/roger/.hermes/cache/scratch/qa-revisao.log`
  (última linha: `480 passed (31.7m)`)
- **Axe (WCAG 2 A/AA + 2.1 A/AA):** **90 relatórios** `docs/audit/axe-playwright-*.json`,
  **0 com violações** (75 antigos + 15 novos = 5 ecrãs × 3 viewports)
- **Capturas:** `env -u PYTHONPATH BASE=http://127.0.0.1:4173 node scripts/shots.mjs docs/audit`
  → `sem erros de consola nem pedidos falhados`; **15 capturas novas**
  (`sabichao-onboarding-quatro-1|2|3-<viewport>.png`, `sabichao-modo-sem-contas-<viewport>.png`,
  `sabichao-companhia-4-<viewport>.png`)
- **Android:** `python3 android-app/tool/sync_web_assets.py --check` →
  `assets/web OK — 12 ficheiros, 399560 bytes, iguais ao site`
  (CACHE do service worker subiu para `sabichao-v17` por causa da correção de hash)
- **Regras dos jogos:** não foram alteradas. Nenhum defeito de jogo encontrado.

## O que foi coberto

1. **Onboarding 1–4** (`tests/onboarding.spec.ts`, `tests/a11y.spec.ts`)
   - passo 1 com 4 opções (`Uma/Duas/Três/Quatro crianças`), 3 e 4 crianças criam
     3/4 nomes + 3/4 idades (12 radios, 3 por criança) e 3/4 jogadores; `completarOnb(n)`
     para n=1, 2, 3 e 4; PT e EN (`Four children` → `Child 4`, `7 years or older`, `Start playing`);
     teclado (Enter avança), nomes 12 caracteres/HTML escapado, Saltar, voltar atrás,
     persistência (`ONB_KEY='1'`), painel dos pais com 3/4 jogadores e `#addJog` visível.
   - axe novo: `onb-quatro-1`, `onb-quatro-2`, `onb-quatro-3` nos 3 viewports.
2. **Ecrã de modo — 14 jogos** (`tests/companhia.spec.ts`)
   - percorridos os 14 cartões em PT e em EN: `#modos button` = 2 (`#modoSozinho`,
     `#modoCompanhia`), `#modoContas` ausente, texto visível sem `/contas|sums|duel|duelo/i`;
     `#modoSozinho` «1 jogador», `#modoCompanhia` «2 a 4 jogadores».
3. **«Quem joga?» com 2, 3 e 4 crianças** (`tests/companhia.spec.ts`)
   - com 4 registadas: 4 selecionadas, descer a 2, 3 e 4, nunca abaixo de 2, `#quemAdd` ausente
     às 4 (teste já existente do JGP-30 confirmado);
   - com 3: 3 selecionadas, descer a 2, tentar descer a 1 é recusado
     (`É preciso escolher pelo menos 2 jogadores.`), começar com 3;
   - botão **Adicionar criança** (`#quemAdd`) cria a criança, aparece na lista e é selecionável;
     com 1 criança «Com companhia» abre «Quem joga?» com o botão;
   - voltar do painel dos pais com a lista atualizada (3.ª criança adicionada no painel aparece
     já selecionada e selecionável em «Quem joga?»).
4. **Modo companhia — 13 jogos sem memória** (`tests/companhia.spec.ts`)
   - por jogo, **arranque com 4 crianças** (`Xavier` 7+ → 3, `Maria` 5-6 → 2, `Rita` 3-4 → 1,
     `João` 5-6 → 2; níveis limitados ao máximo do jogo): turnos pelos 4 (`#quem`,
     `.placarItem.agora`, `#vivo` «Vez do/a …»), placar com 4 nomes, cada ronda ao nível do
     jogador (`G.lv` e `#nivel i.on`), 4 rondas erradas, placar a zeros e **progresso guardado
     exatamente igual** (g/ge/duelos);
   - jogos completos até `#dueloFim`: 2 jogadores (13 jogos, já existente), **3 jogadores**
     (`Contar`: Xavier 5, Rita 3, Maria 2 → ranking a 3, «O Xavier ganhou!», histórico,
     `#dueloOutra` repõe os 3 a zeros), **4 jogadores** (`Caça às Letras`: Xavier 5, João 3,
     Rita 1, Maria 0 → ranking a 4, histórico com `jogadores` de 4 e `venceu` só para o 1.º,
     `#dueloOutra` nova sessão com 4);
   - **Memória**: tabuleiro ao **nível mais baixo** dos dois (Xavier 3, Maria 1 → 4 pares / 8
     cartas), par mantém a vez (1-0), falha passa a vez à Maria, Maria fecha os 3 pares
     restantes (3/4 vs 1/4), «A Maria ganhou!», histórico `max:4`.
5. **Modo sozinho** (`tests/companhia.spec.ts`, `tests/games.spec.ts`, `tests/revisao.spec.ts`)
   - os 14 jogos abrem e têm ronda (suite existente confirmada);
   - com 4 crianças: `#escolha` mostra os 4 nomes, escolher a Rita abre `Caça às Letras` ao
     nível dela (1 de 4, `G.lv=1`), acertar à primeira dá estrela e só guarda o progresso dela,
     o menu mostra «Rita», os outros 3 ficam a zeros;
   - demonstração `#ajuda` testada em **todos** os 14 jogos (6 originais ganham teste novo em
     `tests/revisao.spec.ts`; os 8 novos já tinham; axe cobre os ecrãs de demo).
6. **Outras funções**
   - **PT/EN:** paridade das chaves dos dois packs (`ui`, `m`, `jogos`, 14 jogos, nº de níveis,
     nomes não vazios); troca PT→EN **pela interface** e percurso início → modo → companhia →
     jogo (10 rondas) → fim → painel dos pais → volta a PT, sem qualquer string portuguesa,
     sem chaves `data-t`/`data-ta` por traduzir e sem chaves de texto à vista; em inglês:
     `Who is playing?`, `With company`, `Add child`, `Your turn, Xavier`, `Xavier wins!`,
     `Play again`, `For parents`, `Erase progress`, `Last game with company: Letter Hunt —
     Xavier 3/5, Maria 2/5.`; nomes por omissão `Child 1` em EN;
   - **Painel dos pais:** jogadores 1–4 (adicionar até 4, `#addJog` some às 4), remover com
     confirmação em dois toques, com 1 jogador já não há «Remover», voltar a adicionar,
     recarregar mantém; dificuldade fixa diferente por criança e por jogo (ex.: `#dif-letras-0=2`,
     `#dif-letras-1=4`, `#dif-somar-1=3`), letras em jogo (ligar nova, descer até 3, 4.ª saída
     recusada com `Mantém pelo menos 3 letras em jogo.`), voz das letras (alternativa `ah` e
     forma à medida `aah` em `sabichao-voz-v1`), rondas por sessão (6 → 6 estrelas na sessão
     seguinte), nível fixo manda na sessão (`G.lv=2`), apagar progresso (confirmação em dois
     toques; limpa níveis/domínio e `ge`; mantém níveis fixos e letras em jogo);
   - **Endereços/voltar:** `#duelo` a jogar volta ao início e limpa o endereço; hashes
     desconhecidos caem no início com URL limpo; `/#duelo` direto fica no início (sem onboarding,
     sem modo, sem jogo); `/#letras` abre o jogo (com 2 crianças abre `#escolha`, cujo
     «Voltar» regressa ao início); `#dueloOutra`/`#dueloFimCasa` testados; em inglês também;
   - **Nomes por omissão:** «Vez da Criança 1», «A Criança 1 ganhou!» e nunca «do Criança».
7. **Acessibilidade (axe)** — novos ecrãs nos 3 viewports: passo 1 do questionário com as 4
   opções e «Quatro crianças» escolhida (`onb-quatro-1`), nomes a 4 (`onb-quatro-2`), idades a 4
   (`onb-quatro-3`), «Quem joga?» com 4 (`companhia-4`), ronda de companhia com placar de 4
   (`companhia-4-ronda`). Todos com `violations: []`.
8. **Capturas** — 15 novas (5 ecrãs × 3 viewports), verificadas visualmente: o ecrã de modo
   mostra só «Sozinho» e «Com companhia» (sem «Contas»); o questionário mostra as 4 opções com
   «Quatro crianças» selecionada; «Quem joga?» mostra os 4 jogadores selecionados sem botão
   «Adicionar criança».

## Problemas da revisão e o teste que prova cada correção

| Problema da revisão | Correção (commit) | Teste que prova |
| --- | --- | --- |
| Onboarding só permitia 1–2 crianças | `b9872c1` — 4 opções no passo 1, N blocos de nome/sexo/idade | `tests/onboarding.spec.ts`: «três crianças: «Três crianças» no passo 1 cria três nomes, três idades e três jogadores»; «quatro crianças: quatro opções no passo 1, quatro nomes e quatro idades»; «completarOnb(n): 1, 2, 3 e 4 crianças criam exatamente n jogadores»; «em inglês: escolher «Four children» cria quatro crianças com nomes e idades»; `a11y.spec.ts`: «quatro crianças: questionário, «Quem joga?» a 4 e ronda de companhia sem violações» |
| «Quem joga?» não deixava adicionar criança | `b9872c1` — botão «Adicionar criança» / `Add child` até 4 | `tests/companhia.spec.ts`: ««Quem joga?»: adicionar criança até 4 e o botão desaparece com quatro»; «com 1 criança: «Com companhia» abre «Quem joga?» com o botão de adicionar»; ««Quem joga?» com 3 crianças: 3 escolhidas, descer até 2 e não abaixo, começar com 3»; ««Quem joga?»: voltar do painel dos pais com a lista atualizada»; «jogo completo com 4 jogadores: ranking, vencedor, histórico e «Jogar outra vez»» |
| Textos «Contas»/«Sums»/«Duelo» na UI | `5296401` — «Contas» fora do ecrã de modo, antigo Duelo apagado; `b9872c1` — textos de «duelo» fora da UI, `#dueloHist` lê `p.companhia` | `tests/companhia.spec.ts`: «ecrã de modo: os 14 jogos têm exatamente dois botões, sem «Contas»/«Sums»/«Duelo» (PT e EN)»; «em inglês: botão «Add child», sem «duel» e histórico com companhia traduzido»; `tests/revisao.spec.ts`: «troca PT→EN pela interface: início, modo, companhia, jogo, fim e painel dos pais sem português»; `tests/smoke.spec.ts`: «mostra os 14 cartões de jogo, sem etiqueta de idade e sem cartão de Duelo» |
| Nomes por omissão «do Criança N» | `b9872c1` — artigo feminino para nomes por omissão | `tests/companhia.spec.ts`: «nomes por omissão no feminino e último jogo com companhia no painel dos pais» (afirma «Vez da Criança 1», «A Criança 1 ganhou!» e que `body` nunca contém «do Criança») |

## Correções mínimas desta QA (fora de regras de jogo)

- **`assets/app.js` — `setHash`/`route`:** um hash antigo ou desconhecido (`#duelo`, `#…`) passa a
  ser limpo com `history.replaceState` e a app fica no início com URL limpo; `/#duelo` direto já
  não deixa `#duelo` no endereço. Comportamento de `#letras` e restantes jogos inalterado.
  Testes: `tests/revisao.spec.ts` «#duelo e hashes desconhecidos redirecionam para o início;
  hash de jogo abre o jogo» e «em inglês: #duelo, «Quem joga?» e o resultado também falam inglês».
- **`sw.js`:** `CACHE` `sabichao-v16` → `sabichao-v17` (obrigatório após mexer em `app.js`);
  assets Android sincronizados (`--check` OK).
- **`tests/helpers.ts`:** `responderCompanhia` passou a encontrar a opção certa em **níveis 3–4**
  de `numeros` (`mini > span`) e `mais` (`.letra`) e a montar `juntar` por letras/sílabas a partir
  de `G.key` (maiúsculas), incluindo a ordem certa e a peça errada; `certoOk` de `juntar` verifica
  todas as vagas cheias. Isto era limitação do helper de teste (não do jogo) que só aparecia com
  crianças de faixas diferentes (níveis 3/4).
- **Novos helpers de teste** em `tests/companhia.spec.ts`: `tresCriancas`, `quatroCriancas`,
  `progresso`, `niveisDe`, `NOMES4`, `VEZES4`.
- **`scripts/shots.mjs`:** recolha de erros extraída para `ligarErros(page, tag)` e novo bloco de
  capturas com 4 crianças (onboarding 1–4, modo sem Contas, «Quem joga?» a 4) num contexto novo.

## Contagens finais

| Item | Valor |
| --- | --- |
| Testes por viewport | 160 |
| Viewports | mobile 390×844, tablet 768×1024, desktop 1440×900 |
| Testes totais | **480** (480 passed, 0 failed, 31.7 min) |
| Testes novos nesta QA | 37 (onboarding +3, companhia +20, a11y +1, parents +3, revisao.spec 10) |
| Relatórios axe | **90** (`axe-playwright-*.json`), **0 com violações** |
| Relatórios axe novos | 15 (5 ecrãs × 3 viewports) |
| Capturas novas | 15 (5 ecrãs × 3 viewports) |
| Shots | 0 erros de consola / pedidos falhados |
| Android sync | OK — 12 ficheiros, 399560 bytes, iguais ao site |
| Service worker | `sabichao-v17` |

# QA Playwright — Pontinhos (2026-12-15)

**Veredicto: PASS**

- **Data:** 2026-12-15 (suite completa às 01:57–02:14 UTC)
- **Commit base:** `d57b88e` — *feat: jogo Pontinhos (subitizar)* (JGP-17)
- **Jogo verificado:** «Pontinhos» (`#pontinhos`, «Dots» em inglês) — 13.º jogo do Sabichão
- **Alterações ao jogo:** nenhuma (regras, padrão de dado/ten-frame, textos e estilos ficaram como no JGP-17)

## Testes adicionados

### `tests/pontinhos.spec.ts` (7 testes novos, 21 com os 3 viewports)

1. **Abre pelo menu em PT** — cartão «Pontinhos» e título, nível 1 de 4, `data-n=3`,
   cartão `#cena .pontosCartao[data-n][data-padrao="dado"][data-nivel="1"]` com
   `span.pontosTab[aria-hidden=true]`, 9 casas no dado e 1–3 pontos desenhados
   (um `.ponto` por unidade, grupo único `data-g="0"`); 3 opções `button` de número
   (`data-n` distinto, `aria-label` = «n, nome do número», algarismo visível, uma só
   `data-certo="1"` igual à quantidade de pontos); pergunta «Quantos pontos? Olha bem.»
   na legenda, `#vivo` e voz; alvos ≥44 px depois da animação das cartas.
2. **Resposta errada** (nível 4, ten-frame determinístico com 8 pontos = 5 + 3) — a
   opção ganha `no` e fica desativada; aparece `#cena .pontosDica[data-n]` com
   «5 + 3»; legenda/`#vivo`/voz dizem «Olha para os grupos: cinco e mais três.»;
   voltar a clicar na opção desativada não faz nada; a certa continua disponível.
3. **Resposta certa** — acerta ao fim de um erro (nível 4, 8 = 5 + 3, movimento
   reduzido): a opção ganha `ok`, o cartão ganha `ok`, a dica sai, **todos os pontos
   acendem** com a cor da estrela (`var(--estrela)`) e a legenda/`#vivo`/voz dizem
   «Oito pontos: cinco e três.»; a ronda fecha sozinha e chega uma ronda nova com
   outra quantidade (nunca repete a anterior).
4. **Os 4 níveis** (gerador determinístico, seed 8) — nível 1: 1–3 em dado, grupo
   único; nível 2: 1–5 em dado; nível 3: 1–6 em dado (4 = 2+2, 5 = 4+1, 6 = 3+3, nunca
   mais de 2 grupos); nível 4: 5–10 em ten-frame (10 casas, fila de cima cheia até 5,
   6–10 = 5 + resto). Em cada ronda: a quantidade de `.ponto` é igual a `data-n`,
   o número de grupos e pontos por grupo bate com as regras do jogo, 3 opções dentro
   do intervalo do nível, nomes acessíveis e algarismos visíveis corretos.
5. **Demonstração** — `#ajuda` abre `#demo`; no nível 1 desenha 3 pontos em dado,
   3 cartas, erro com cruz e dica «Olha bem para os pontos e conta devagar.» e depois
   o acerto com «Três pontos.»; no nível 4 desenha 7 = cinco e dois em ten-frame com
   a dica à vista «5 + 2», «Olha para os grupos: cinco e mais dois.» e «Sete pontos:
   cinco e dois.»; a voz canta as três frases; `#demoFechar` fecha e volta à ronda
   original, sem erros de JavaScript.
6. **PT/EN** — com `?lang=en`: `html[lang=en]`, «Dots» no cartão e no título,
   «Level 1 of 4», «How many dots? Look carefully.», dica «Look carefully at the dots
   and count slowly.», resposta «Three dots.» (ou «One dot.»/«Two dots.» conforme a
   ronda), nomes acessíveis `n, <número em inglês>` e os 4 níveis em inglês no painel
   do nível («1 to 3 dots», «5 to 10 dots, in a ten-frame»).
7. **Teclado** — focar a opção certa e responder com Enter (→ `ok` + legenda da
   confirmação); na ronda seguinte, focar uma errada e responder com Espaço (→ `no`,
   desativada, dica na legenda).

### `tests/a11y.spec.ts` (1 teste novo, 3 com os 3 viewports)

- **Pontinhos: ronda normal e resposta errada sem violações** — audita a ronda normal
  (`pontinhos`, nível 1 em dado) e o estado de resposta errada no nível 4 em ten-frame
  (`pontinhos-erro`, com a dica dos grupos «5 + 3» à vista; seed determinística 8).

### `scripts/shots.mjs`

- Captura do jogo adicionada ao lote (`memoria`, `formas`, `palmas`, `comeca`, `rimar`,
  `ler`, `pontinhos`).

### `README.md`

- Contagem de relatórios axe actualizada (60 → 66) com Pontinhos (ronda normal e
  resposta errada).

## Resultados

| Verificação | Resultado |
|---|---|
| Suite completa (`npm test -- --reporter=list`) | **285/285** (95 testes × 3 viewports: mobile 390×844, tablet 768×1024, desktop 1440×900), 0 falhas, 15,6 min |
| Axe (wcag2a/aa, wcag21a/aa) | **66 relatórios, 0 violações** (60 anteriores + 6 novos: `pontinhos` e `pontinhos-erro` × 3 viewports) |
| Capturas (`scripts/shots.mjs`) | **0 erros de consola nem pedidos falhados** (3 capturas novas) |
| Erros de consola / JS | 0 |

## Capturas

- `docs/audit/sabichao-pontinhos-390x844.png`
- `docs/audit/sabichao-pontinhos-768x1024.png`
- `docs/audit/sabichao-pontinhos-1440x900.png`

## Relatórios axe novos

- `docs/audit/axe-playwright-pontinhos-{mobile,tablet,desktop}.json`
- `docs/audit/axe-playwright-pontinhos-erro-{mobile,tablet,desktop}.json`

## Log da suite

`/home/roger/.hermes/cache/scratch/qa-pontinhos.log` — última linha:
`285 passed (15.6m)`.

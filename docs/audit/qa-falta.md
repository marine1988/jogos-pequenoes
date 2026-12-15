# QA Playwright — Qual Falta? (2026-12-15)

**Veredicto: PASS**

- **Data:** 2026-12-15 (suite completa às 02:56–03:13 UTC)
- **Commit base:** `7d1734d` — *feat: jogo Qual Falta? (sequências)* (JGP-19)
- **Jogo verificado:** «Qual Falta?» (`#falta`, «What's Missing?» em inglês) — 14.º jogo do Sabichão
- **Alterações ao jogo:** nenhuma (regras, sequências, níveis, textos e estilos ficaram como no JGP-19)

## Testes adicionados

### `tests/falta.spec.ts` (7 testes novos, 21 com os 3 viewports)

1. **Abre pelo menu em PT** — cartão «Qual Falta?» e título, nível 1 de 5, `#opcoes.faltaOps[data-n=3]`,
   fila `#cena .faltaFila[role=img][aria-label][data-miss][data-nivel="1"][data-resposta]` visível com
   4–5 cartões `.faltaCard`, exatamente um `.faltaVazia` com «?» sempre interior (nunca o 1.º nem o
   último), algarismos visíveis iguais ao `data-n`; progressão aritmética de passo 1 dentro de 1–5;
   3 opções `button.faltaOpt` com números distintos, `aria-label` = «n, nome do número», algarismo
   visível e uma só `data-certo="1"` igual ao `data-resposta`; pergunta (frase com pausa no espaço +
   «Qual falta?») na legenda, `#vivo` e voz; sem dica à vista; alvos ≥44 px depois da animação das
   cartas.
2. **Resposta errada** — a opção ganha `no` e fica desativada; exatamente uma `no`, nenhuma `ok`, 3
   opções presentes, a certa e a outra errada continuam disponíveis; a fila mantém o «?» e não ganha
   `ok`; aparece `#cena .faltaDica[data-antes][data-depois]` com o texto
   «O número que falta está entre A e B.» (vizinhos do espaço); legenda/`#vivo`/voz dizem
   «Ouve outra vez: <frase> O número que falta está entre o <A> e o <B>.»; voltar a clicar na opção
   desativada não faz nada (sem nova fala, dica e legenda mantêm-se).
3. **Resposta certa** — depois de um erro: a opção ganha `ok`, a fila ganha `ok`, o `.faltaVazia`
   passa a mostrar o número (com `data-n`, classe `ok`, um só `.faltaCard.ok`), o `aria-label` da fila
   passa a ter a sequência completa sem «?» e a dica sai; legenda/`#vivo`/voz dizem «Faltava o X.»;
   a ronda fecha sozinha e chega outra sequência (nunca a mesma) por responder, com a legenda de
   volta à pergunta.
4. **Os 5 níveis** (painel rápido do nível: 5 botões com os textos de cada nível) —
   verifica o `FALTA_BANCO` da app: tamanhos `[7, 32, 82, 32, 51]`, todos os bancos com progressões
   aritméticas de 4–5 termos e «?» interior, chaves `números@posição` únicas (sem sequências
   repetidas), filas de 4 e de 5 em todos os níveis; nível 5 com os três saltos — 32 sequências de 2
   (mín. 2, máx. 20), 12 de 5 (mín. 5, máx. 30) e 7 de 10 (mín. 10, máx. 50). Joga uma ronda de cada
   nível 1–4 (1–5, 1–10, 1–20 de 1 em 1; contagem para trás de 1 em 1) e 5 rondas do nível 5, todas
   com passo 2/5/10 e todas presentes no banco do nível 5.
5. **Demonstração** — `#ajuda` abre `#demo`; nível 1 desenha `1, 2, ?, 4, 5` (5 cartões, `aria-label`
   «1, 2, ?, 4, 5»), 3 cartas com a certa em 3, erro com cruz e dica «O número que falta está entre
   2 e 4.», frase «Ouve outra vez: Um, dois… quatro, cinco. …», acerto que preenche o «?» com 3 e
   `aria-label` «1, 2, 3, 4, 5», «Faltava o três.»; nível 5 desenha o salto de 2 (`2, 4, ?, 8, 10`,
   certa 6, dica «O número que falta está entre 4 e 8.», «Faltava o seis.»); a voz canta as frases;
   `#demoFechar` fecha e volta à ronda original, sem erros de JavaScript.
6. **PT/EN** — com `?lang=en`: `html[lang=en]`, «What's Missing?» no cartão e no título,
   «Level 1 of 5», pergunta «… What's missing?», dica visível «The missing number is between A and
   B.», fala «Listen again: … The missing number is between <A> and <B>.», resposta «The missing
   number was X.», fila preenchida com o número certo, nomes acessíveis `n, <número em inglês>` e os
   5 níveis em inglês no painel do nível («1 to 5, counting up» … «Steps of 2, 5 and 10, up to 50»).
7. **Teclado** — focar a opção certa e responder com Enter (→ `ok`, «Faltava o X.», «?» preenchido);
   na ronda seguinte, focar uma errada e responder com Espaço (→ `no`, desativada, dica na legenda e
   no palco).

### `tests/a11y.spec.ts` (1 teste novo, 3 com os 3 viewports)

- **Qual Falta?: ronda normal e resposta errada sem violações** — audita a ronda normal
  (`falta`, nível 1) e o estado de resposta errada (`falta-erro`, com a dica entre os vizinhos à
  vista).

### `scripts/shots.mjs`

- Captura do jogo adicionada ao lote (`memoria`, `formas`, `palmas`, `comeca`, `rimar`, `ler`,
  `pontinhos`, `falta`).

### `README.md`

- Contagem de relatórios axe actualizada (66 → 72) com Qual Falta? (ronda normal e resposta errada).

## Resultados

| Verificação | Resultado |
|---|---|
| Suite completa (`npm test -- --reporter=list`) | **312/312** (104 testes × 3 viewports: mobile 390×844, tablet 768×1024, desktop 1440×900), 0 falhas, 17,0 min |
| Axe (wcag2a/aa, wcag21a/aa) | **72 relatórios, 0 violações** (66 anteriores + 6 novos: `falta` e `falta-erro` × 3 viewports) |
| Capturas (`scripts/shots.mjs`) | **0 erros de consola nem pedidos falhados** (3 capturas novas) |
| Erros de consola / JS | 0 |

## Capturas

- `docs/audit/sabichao-falta-390x844.png`
- `docs/audit/sabichao-falta-768x1024.png`
- `docs/audit/sabichao-falta-1440x900.png`

## Relatórios axe novos

- `docs/audit/axe-playwright-falta-{mobile,tablet,desktop}.json`
- `docs/audit/axe-playwright-falta-erro-{mobile,tablet,desktop}.json`

## Log da suite

`/home/roger/.hermes/cache/scratch/qa-falta.log` — última linha:
`312 passed (17.0m)`.

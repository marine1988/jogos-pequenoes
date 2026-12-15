# QA Playwright — Rimar (2026-12-15)

**Veredicto: PASS**

- **Data:** 2026-12-15 (suite completa às 00:10–00:21 UTC)
- **Commit base:** `4bb46b4` — *feat: jogo Rimar* (JGP-13)
- **Jogo verificado:** «Rimar» (`#rimar`, «Rhyme Time» em inglês) — 11.º jogo do Sabichão
- **Alterações ao jogo:** nenhuma (regras, banco e textos ficaram como no JGP-13)

## Testes adicionados

### `tests/rimar.spec.ts` (8 testes novos, 24 com os 3 viewports)

1. **Abre pelo menu em PT** — cartão «Rimar» e título, nível 1 de 3, `data-n=3`,
   3 opções `button` com imagem decorativa (`aria-hidden`) + palavra visível e
   `aria-label` igual à palavra; palavra-alvo no palco (`.rimasAlvo[data-palavra][data-final]`)
   com imagem e final destacado em `<b>`; pergunta «Qual rima com …? …, … ou ….» na
   legenda, `#vivo` e voz (opções pela ordem do ecrã); alvos ≥44 px.
2. **Resposta errada** — a opção ganha `no` e fica desativada, a dica «Ouve outra vez: ….
   Qual rima com …?» vai para legenda/`#vivo`/voz; voltar a clicar não faz nada; a opção
   certa e a outra errada continuam disponíveis.
3. **Resposta certa** — fecha a ronda com `ok`, revela `#cena .rimasPar[data-final]` com
   as duas palavras e o `<b>` em ambas, `-final` em `.rimaFim`, e a voz/legenda/`#vivo`
   dizem «… e … rimam: os dois acabam em -….»; o par sai e chega uma ronda nova com
   outra palavra-alvo.
4. **Cada ronda tem exatamente uma rima** — em 4 rondas: 3 opções distintas, alvo fora
   das opções, `data-rima="1"` numa única carta (a que acaba em `-final`), as duas
   erradas não acabam no final, e o destaque de cada carta é o fim da própria palavra.
5. **Três níveis** (gerador determinístico, seed 8) — nível 1 com o banco de rimas
   claras (`n:1`); nível 2 com os dois distratores a começar pela mesma letra/som da
   palavra-alvo; nível 3 com o banco de rimas de duas sílabas (`n:3`), final com ≥2
   sílabas, alvo e rima com pelo menos duas sílabas (e verificação do próprio banco).
6. **Demonstração** — `#ajuda` abre `#demo` com a palavra-alvo e 3 cartas, marca uma
   errada (cruz) e depois a certa com o par revelado (`data-final` igual ao do alvo);
   a voz canta pergunta, dica e final comum; `#demoFechar` fecha e volta à ronda
   original, sem erros de JavaScript.
7. **PT/EN** — com `?lang=en`: `html[lang=en]`, «Rhyme Time» no cartão, título e painel
   do nível, «Which one rhymes with …?», «Listen again: …», «… and … rhyme: they both
   end in -….», nomes acessíveis iguais às palavras e instruções dos 3 níveis em inglês.
8. **Teclado** — focar a opção certa e responder com Enter (→ `ok` + par); na ronda
   seguinte, focar uma errada e responder com Espaço (→ `no`, desativada e dica).

### `tests/a11y.spec.ts` (1 teste novo, 3 com os 3 viewports)

- **Rimar: ronda normal e resposta errada sem violações** — audita a ronda normal
  (`rimar`) e o estado de resposta errada (`rimar-erro`).

### `scripts/shots.mjs`

- Captura do jogo adicionada ao lote (`memoria`, `formas`, `palmas`, `comeca`, `rimar`).

### `README.md`

- Contagem de relatórios axe actualizada (36 → 54) com Bater Palmas, Começa Por… e
  Rimar (ronda normal e resposta errada).

## Resultados

| Verificação | Resultado |
|---|---|
| Suite completa (`npm test -- --reporter=list`) | **231/231** (77 testes × 3 viewports: mobile 390×844, tablet 768×1024, desktop 1440×900), 0 falhas, 11,4 min |
| Axe (wcag2a/aa, wcag21a/aa) | **54 relatórios, 0 violações** (48 anteriores + 6 novos: `rimar` e `rimar-erro` × 3 viewports) |
| Capturas (`scripts/shots.mjs`) | **0 erros de consola nem pedidos falhados** |
| Erros de consola / JS | 0 |

## Capturas

- `docs/audit/sabichao-rimar-390x844.png`
- `docs/audit/sabichao-rimar-768x1024.png`
- `docs/audit/sabichao-rimar-1440x900.png`

## Relatórios axe novos

- `docs/audit/axe-playwright-rimar-{mobile,tablet,desktop}.json`
- `docs/audit/axe-playwright-rimar-erro-{mobile,tablet,desktop}.json`

## Log da suite

`/home/roger/.hermes/cache/scratch/qa-rimar.log` — última linha:
`231 passed (11.4m)`.

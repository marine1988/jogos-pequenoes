# QA Playwright — Bater Palmas (2026-12-14)

**Veredicto: PASS**

- **Data:** 2026-12-14 (execução da suite às 22:35 UTC)
- **Commit base:** `b627a11` — *feat: jogo Bater Palmas (sílabas)* (JGP-9)
- **Jogo verificado:** «Bater Palmas» (`#palmas`) — 9.º jogo do Sabichão

## Testes adicionados

### `tests/palmas.spec.ts` (7 testes novos, 21 com os 3 viewports)

1. **Abre pelo menu em PT** — nome «Bater Palmas» no cartão e no título, pergunta
   «Quantas palmas tem …?» na legenda, `#vivo` e voz; 4 opções `1`–`4` (botões com
   palmas desenhadas, nomes acessíveis «1 palma»…«4 palmas») e alvos ≥44 px.
2. **Resposta errada** — a opção fica desativada (`no`), a legenda/`#vivo`/voz dão a
   dica «Ouve outra vez: …», voltar a clicar não faz nada e o cartão certo continua
   disponível.
3. **Resposta certa** — fecha a ronda, mostra a divisão em sílabas (`sa · pa · to`),
   esconde a palavra inteira, a voz diz «Sa-pa-to: três palmas!» e chega uma palavra nova.
4. **Quatro níveis** — nível 1 (1–2 sílabas), nível 2 (3), nível 3 (4) e nível 4
   (1–4 sílabas; na 2.ª ronda a comparação «Qual tem mais sílabas: A ou B?» com duas
   cartas, erro → «Procura a que tem mais.», acerto → `#cena .palmasSplit` com a
   divisão das duas palavras).
5. **Demonstração** — `#ajuda` abre `#demo` no nível 1 (palavra + 4 opções) e no
   nível 4 (2 cartas de comparação), fecha com `#demoFechar`, sem erros de JS.
6. **PT/EN** — com `?lang=en`: `html[lang=en]`, cartão e título «Clap the Syllables»,
   pergunta «How many claps does … have?», nomes acessíveis «1 clap»…«4 claps» e
   instruções dos níveis em inglês no painel do nível.
7. **Teclado** — focar a opção certa e responder com Enter; na ronda seguinte, focar
   uma errada e responder com Espaço (→ `no` e dica).

### `tests/a11y.spec.ts` (1 teste novo, 3 com os 3 viewports)

- **Bater Palmas: ronda normal e resposta errada sem violações** — audita a ronda
  normal (`palmas`) e o estado de resposta errada (`palmas-erro`).

### `scripts/shots.mjs`

- Captura do jogo adicionada ao lote (`memoria`, `formas`, `palmas`).

## Resultados

| Verificação | Resultado |
|---|---|
| Suite completa (`npm test -- --reporter=list`) | **171/171** (57 testes × 3 viewports: mobile 390×844, tablet 768×1024, desktop 1440×900), 0 falhas, 8,0 min |
| Axe (wcag2a/aa, wcag21a/aa) | **42 relatórios, 0 violações** (36 anteriores + 6 novos: `palmas` e `palmas-erro` × 3 viewports) |
| Capturas (`scripts/shots.mjs`) | **0 erros de consola nem pedidos falhados** |
| Erros de consola / JS | 0 |

## Capturas

- `docs/audit/sabichao-palmas-390x844.png`
- `docs/audit/sabichao-palmas-768x1024.png`
- `docs/audit/sabichao-palmas-1440x900.png`

## Relatórios axe novos

- `docs/audit/axe-playwright-palmas-{mobile,tablet,desktop}.json`
- `docs/audit/axe-playwright-palmas-erro-{mobile,tablet,desktop}.json`

## Log da suite

`/home/roger/.hermes/cache/scratch/qa-palmas.log` — última linha:
`171 passed (8.0m)`.

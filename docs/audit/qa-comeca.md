# QA Playwright — Começa Por… (2026-12-14)

**Veredicto: PASS**

- **Data:** 2026-12-14 (execução da suite às 23:33 UTC)
- **Commit base:** `d6612f8` — *feat: jogo Começa Por… (som inicial)* (JGP-11)
- **Jogo verificado:** «Começa Por…» (`#comeca`, «Starts With…» em inglês) — 10.º jogo do Sabichão

## Testes adicionados

### `tests/comeca.spec.ts` (8 testes novos, 24 com os 3 viewports)

1. **Abre pelo menu em PT** — nome «Começa Por…» no cartão e no título, nível 1 de 3,
   3 opções (`data-n=3`, sem lupa/letra), cada uma `button` com imagem decorativa
   (`aria-hidden`), `aria-label` igual à palavra e palavra escondida até responder;
   pergunta «Ouve bem: …. Qual começa como …?» na legenda, `#vivo` e voz; alvos ≥44 px.
2. **Resposta errada** — a opção ganha `no`, fica desativada, a palavra aparece com a
   primeira letra em `<b>` (tamanho do grafema), a dica «Ouve outra vez: …, como em …»
   vai para legenda/`#vivo`/voz; voltar a clicar não faz nada e o cartão certo continua
   disponível.
3. **Resposta certa** — fecha a ronda com `ok` e a palavra com a primeira letra
   destacada (`<b>`), legenda/`#vivo`/voz dizem «… começa por …»; chega uma ronda nova
   (som-alvo diferente, 3 opções, palavras antigas escondidas).
4. **Três níveis** — nível 1 sem lupa; nível 2 mostra a letra/som-alvo na lupa
   (`.lupa .letra`) e a pergunta «Qual começa pelo som desta letra? …, como em …»;
   nível 3 tem 4 opções por ronda e, ao longo de 6 rondas (gerador determinístico,
   seed 8), o banco inclui os sons **j** e **ch**.
5. **Modelo de som nunca está entre as opções** — em 4 rondas: `data-modelo` ausente
   das palavras das opções, palavras distintas, modelo nomeado na pergunta e opção
   certa é outra palavra com o mesmo som inicial.
6. **Demonstração** — `#ajuda` abre `#demo` no nível 1 (3 imagens, sem lupa, «Ouve bem…
   Qual começa como…», erro marcado) e no nível 3 (4 imagens + lupa), fecha com
   `#demoFechar`, sem erros de JavaScript.
7. **PT/EN** — com `?lang=en`: `html[lang=en]`, cartão e título «Starts With…», pergunta
   «Listen: …. Which one starts like …?», dica «Listen again: …, as in …», confirmação
   «… starts with …», nomes acessíveis iguais às palavras e instruções dos 3 níveis em
   inglês no painel do nível.
8. **Teclado** — focar a opção certa e responder com Enter; na ronda seguinte, focar uma
   errada e responder com Espaço (→ `no`, desativada e dica).

### `tests/a11y.spec.ts` (1 teste novo, 3 com os 3 viewports)

- **Começa Por…: ronda normal e resposta errada sem violações** — audita a ronda normal
  (`comeca`) e o estado de resposta errada (`comeca-erro`).

### `scripts/shots.mjs`

- Captura do jogo adicionada ao lote (`memoria`, `formas`, `palmas`, `comeca`).

## Resultados

| Verificação | Resultado |
|---|---|
| Suite completa (`npm test -- --reporter=list`) | **201/201** (67 testes × 3 viewports: mobile 390×844, tablet 768×1024, desktop 1440×900), 0 falhas, 10,5 min |
| Axe (wcag2a/aa, wcag21a/aa) | **48 relatórios, 0 violações** (42 anteriores + 6 novos: `comeca` e `comeca-erro` × 3 viewports) |
| Capturas (`scripts/shots.mjs`) | **0 erros de consola nem pedidos falhados** |
| Erros de consola / JS | 0 |

## Capturas

- `docs/audit/sabichao-comeca-390x844.png`
- `docs/audit/sabichao-comeca-768x1024.png`
- `docs/audit/sabichao-comeca-1440x900.png`

## Relatórios axe novos

- `docs/audit/axe-playwright-comeca-{mobile,tablet,desktop}.json`
- `docs/audit/axe-playwright-comeca-erro-{mobile,tablet,desktop}.json`

## Log da suite

`/home/roger/.hermes/cache/scratch/qa-comeca.log` — última linha:
`201 passed (10.5m)`.

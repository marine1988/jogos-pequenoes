# QA Playwright — Lê e Escolhe (2026-12-15)

**Veredicto: PASS**

- **Data:** 2026-12-15 (suite completa às 00:58–01:11 UTC)
- **Commit base:** `dc16481` — *feat: jogo Lê e Escolhe (ler palavras)* (JGP-15)
- **Jogo verificado:** «Lê e Escolhe» (`#ler`, «Read and Choose» em inglês) — 12.º jogo do Sabichão
- **Alterações ao jogo:** nenhuma (regras, banco, textos e estilos ficaram como no JGP-15)

## Testes adicionados

### `tests/ler.spec.ts` (7 testes novos, 21 com os 3 viewports)

1. **Abre pelo menu em PT** — cartão «Lê e Escolhe» e título, nível 1 de 4, `data-n=2`,
   2 opções `button` com `aria-label` igual à palavra, palavra em **minúsculas** (texto
   visível = letras em `<span>` = `data-palavra`, `text-transform: none` — sem uppercase),
   uma letra por `<span>` com atraso crescente de 0,11 s (`transition-delay`, as letras
   acendem uma a uma); imagem grande no palco (`#cena .lerAlvo[data-palavra][data-nivel]`,
   `role="img"`, `aria-label="Imagem para ler"`, emoji decorativo `aria-hidden`); a palavra
   da imagem é a certa (uma única `data-certo="1"`); pergunta
   «Lê e escolhe a palavra que está na imagem. Gato.» na legenda, `#vivo` e voz; alvos ≥44 px.
2. **Resposta errada** — a opção ganha `no` e fica desativada, aparece `#cena .lerDica`
   com a leitura devagar do banco (sílabas unidas por hífen, p.ex. `ga-to`) e a 1.ª letra
   em `<b>`; legenda/`#vivo`/voz dizem «Quase. Lê devagar: ga-to.»; voltar a clicar não faz
   nada; a opção certa continua disponível.
3. **Resposta certa** — a opção ganha `ok` e **todas as letras acendem** com a cor da
   estrela (`var(--estrela)`; com movimento reduzido para a asserção não correr contra o
   fecho automático da ronda); a dica sai; legenda/`#vivo`/voz dizem «Muito bem! Gato.»;
   a ronda fecha sozinha e chega uma ronda nova com outra palavra-alvo.
4. **Os 4 níveis** (gerador determinístico, seed 8) — nível 1: 2 opções, voz diz a palavra
   e banco `n:1`; nível 2: 3 opções, banco `n:2`, e **a legenda/`#vivo`/voz não contêm a
   palavra-alvo** (só «Lê e escolhe a palavra que está na imagem.»); nível 3: 3 opções,
   banco `n:3`, **pares mínimos** (mesmo tamanho, alvo a uma letra de pelo menos um
   distrator, e todas as opções com vizinho mínimo na ronda — a família do doc
   `gato/pato/rato`, `bola/bolo/bala`); nível 4: 4 opções, banco `n:4`, palavras de 5–6
   letras. No fim valida o contrato do banco (2/3/3/4 opções, minúsculas, alvo nas opções).
5. **Demonstração** — `#ajuda` abre `#demo` com `#demoCena .lerAlvo` e 2 cartas (nível 1);
   a carta errada ganha `no`, aparece `#demoCena .lerDica` com a leitura devagar e a
   legenda diz a dica; depois a certa ganha `ok` e as letras da palavra; a voz canta
   pergunta, dica e confirmação; `#demoFechar` fecha e volta à ronda original, sem erros
   de JavaScript.
6. **PT/EN** — com `?lang=en`: `html[lang=en]`, «Read and Choose» no cartão e no título,
   «Level 1 of 4», «Read and choose the word in the picture. Cat.», «Nearly. Read it
   slowly: …», «Well done! Cat.», nomes acessíveis iguais às palavras e os 4 níveis em
   inglês no painel do nível.
7. **Teclado** — focar a opção certa e responder com Enter (→ `ok` + «Muito bem! …»); na
   ronda seguinte, focar uma errada e responder com Espaço (→ `no`, desativada, dica na
   legenda e `#cena .lerDica`).

### `tests/a11y.spec.ts` (1 teste novo, 3 com os 3 viewports)

- **Lê e Escolhe: ronda normal e resposta errada sem violações** — audita a ronda normal
  (`ler`) e o estado de resposta errada (`ler-erro`, com a leitura devagar em `#cena`).

### `scripts/shots.mjs`

- Captura do jogo adicionada ao lote (`memoria`, `formas`, `palmas`, `comeca`, `rimar`, `ler`).

### `README.md`

- Contagem de relatórios axe actualizada (54 → 60) com Lê e Escolhe (ronda normal e
  resposta errada).

## Resultados

| Verificação | Resultado |
|---|---|
| Suite completa (`npm test -- --reporter=list`) | **258/258** (86 testes × 3 viewports: mobile 390×844, tablet 768×1024, desktop 1440×900), 0 falhas, 12,6 min |
| Axe (wcag2a/aa, wcag21a/aa) | **60 relatórios, 0 violações** (54 anteriores + 6 novos: `ler` e `ler-erro` × 3 viewports) |
| Capturas (`scripts/shots.mjs`) | **0 erros de consola nem pedidos falhados** |
| Erros de consola / JS | 0 |

## Capturas

- `docs/audit/sabichao-ler-390x844.png`
- `docs/audit/sabichao-ler-768x1024.png`
- `docs/audit/sabichao-ler-1440x900.png`

## Relatórios axe novos

- `docs/audit/axe-playwright-ler-{mobile,tablet,desktop}.json`
- `docs/audit/axe-playwright-ler-erro-{mobile,tablet,desktop}.json`

## Log da suite

`/home/roger/.hermes/cache/scratch/qa-ler.log` — última linha:
`258 passed (12.6m)`.

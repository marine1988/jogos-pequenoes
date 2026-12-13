# Seletor de idioma PT/EN (2026-12-13)

## Problema

O botão de idioma mostrava **o idioma de destino**, não o atual: com a app em
português, o botão dizia "English" (bandeira do Reino Unido). Ao clicar, a app
passava a inglês e o botão dizia "Português". Para quem lê o botão como indicador
do estado, parece que as línguas estão trocadas — foi essa a sensação reportada:
«escolho inglês e fica português e vice-versa».

A troca em si sempre funcionou (textos, jogos, voz e progresso por idioma); o que
estava errado era o controlo não mostrar qual é a língua ativa.

## O que mudou

- O botão único passou a um **grupo com dois botões**: `Português` (bandeira PT) e
  `English` (bandeira UK), sempre os dois à vista.
- O idioma ativo fica **destacado** (fundo claro) e com `aria-pressed="true"`; o
  outro fica discreto. Clicar no inativo muda diretamente, sem lógica de alternância.
- O grupo tem `aria-label` traduzido ("Idioma" / "Language") e cada botão tem
  `lang="pt"` / `lang="en"` para os leitores de ecrã pronunciarem bem.
- Cache do service worker: `sabichao-v5` → `sabichao-v6`.

## Verificação

- `tests/i18n.spec.ts`: PT → EN → PT verifica o `lang` do documento, os textos, os
  cartões e o estado `aria-pressed` dos dois botões.
- `npx playwright test` — **144/144**, 3 viewports.
- Axe: relatórios `docs/audit/axe-playwright-*.json` regenerados, **0 violações**.
- Capturas do ecrã inicial regeneradas (`docs/audit/sabichao-home-*.png`).

## Produção

Deploy `sabichao-msxxfunew`, alias <https://sabichao-jogos.vercel.app>,
`last-modified` de 2026-12-13 19:19 UTC.

Verificação ao vivo (browser, 390×844): em PT os botões estão `pt:true, en:false`;
clicar em English muda os textos, os cartões e passa a `pt:false, en:true`; voltar
a Português repõe tudo. Service worker `v6` ativo, 0 erros de consola.

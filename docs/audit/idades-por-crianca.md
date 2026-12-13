# Idades por criança (2026-12-13)

## Motivo

O onboarding perguntava **uma só idade** para todas as crianças. Numa casa com um
filho de 4 anos e outro de 7, os dois ficavam presos à mesma faixa: ou o mais novo
apanhava jogos demasiado difíceis, ou o mais velho ficava em jogos demasiado fáceis.
O mesmo acontecia no painel dos pais e nas perguntas do Duelo.

## O que mudou

- **Onboarding, passo 3**: um grupo de três faixas por criança, com o nome de cada
  uma por cima (`Xavier` → 7+, `Maria` → 3-4). A pergunta passa a "Que idade tem?"
  quando só há uma criança.
- **Estado**: cada jogador guarda a sua `faixa` (`3-4`, `5-6`, `7+`). O estado antigo,
  com uma faixa comum, é migrado na leitura: todos os jogadores herdam a faixa antiga.
- **Níveis**: `aplicaFaixa` acerta o ponto de partida jogo a jogo **só da criança
  cuja idade mudou**; a outra mantém o progresso.
- **Painel dos pais**: uma linha de idade por jogador, com o nome à frente.
- **Duelo**: cada jogador recebe perguntas com o limite da sua própria faixa
  (3-4 → até 10; 5-6 → até 20; 7+ → até 30), sem repetir perguntas entre os dois.
- **Service worker**: cache `sabichao-v4` → `sabichao-v5`, para quem já tem a app
  instalada receber esta versão.

## Verificação

- `npx playwright test` — **144/144** testes, 3 viewports (mobile, tablet, desktop).
- Axe: relatórios `docs/audit/axe-playwright-*.json` regenerados, **0 violações**.
- Testes novos/atualizados: duas idades diferentes no onboarding, idades separadas
  no painel dos pais, Duelo com Xavier a 3-4 e Maria a 7+ (primeiras 5 perguntas
  ≤ 10, últimas 5 ≤ 30).
- Capturas: `docs/audit/sabichao-onboarding-3-*.png` e `sabichao-pais-*.png`
  (regeneradas pelo `npm run shots`).

## Produção

Deploy `sabichao-ilcq95ucy`, alias <https://sabichao-jogos.vercel.app>,
`last-modified` de 2026-12-13 11:16 UTC.

Verificação ao vivo (browser, 390×844, primeira utilização): o passo 3 mostra
**2 grupos de idade**, Xavier fica `7+` e Maria `3-4`, o estado guardado tem
`players[].faixa = ["7+","3-4"]` e níveis 3 e 1, o service worker fica ativo e a
consola não tem erros.

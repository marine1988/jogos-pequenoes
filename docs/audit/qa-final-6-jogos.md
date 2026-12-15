# QA final — Fase 1 (6 jogos de apoio à aprendizagem) — 2026-12-15

**Veredicto: PASS** — suite completa verde, 0 violações axe, deploy em produção verificado.

## Âmbito

Fase 1 do apoio à aprendizagem — **Bater Palmas**, **Começa Por…**, **Rimar**,
**Lê e Escolhe**, **Pontinhos** e **Qual Falta?** — 14 jogos no total, mais o Duelo.

- **Data:** 2026-12-15 (suite completa às 03:13–03:30 UTC)
- **Commits da fase:** `631801d` (docs ideias), `b627a11` (Bater Palmas), `5148771` (QA Palmas),
  `d6612f8` (Começa Por…), `0993292` (QA Começa Por…), `4bb46b4` (Rimar), `3004ab6` (QA Rimar),
  `dc16481` (Lê e Escolhe), `75cbef5` (QA Lê e Escolhe), `d57b88e` (Pontinhos),
  `170f551` (QA Pontinhos), `7d1734d` (Qual Falta?), `adf8a8e` (QA Qual Falta?),
  `2a3caf4` (QA final, docs e live-check)
- **Autor dos commits:** `marine1988 <rogerio17_ff@sapo.pt>`

## QA completo

| Verificação | Resultado |
|---|---|
| Suite (`env -u PYTHONPATH npm test -- --reporter=list`) | **312/312** (104 testes × 3 viewports: mobile 390×844, tablet 768×1024, desktop 1440×900), 0 falhas, **16,5 min** |
| Axe (`docs/audit/axe-playwright-*.json`, wcag2a/aa, wcag21a/aa) | **72 relatórios, 0 violações** (36 dos 6 jogos novos: ronda normal + resposta errada × 3 viewports) |
| Capturas (`BASE=http://127.0.0.1:4173 node scripts/shots.mjs docs/audit`) | **0 erros de consola nem pedidos falhados**; 54 capturas `sabichao-*.png`, incluindo 18 dos 6 jogos novos |
| Nome antigo (`grep -ri "pequen" index.html assets/ manifest.webmanifest sw.js README.md`) | **0 resultados** |
| Service worker | `CACHE = 'sabichao-v13'` (subiu em cada jogo: v6→v12; v13 com a descrição do manifest) |

### Testes por spec (mobile; repetido nos 3 viewports)

- `tests/palmas.spec.ts` — 7 · `tests/comeca.spec.ts` — 8 · `tests/rimar.spec.ts` — 8
- `tests/ler.spec.ts` — 7 · `tests/pontinhos.spec.ts` — 7 · `tests/falta.spec.ts` — 7
- `tests/a11y.spec.ts` — 11 (6 auditam os jogos novos) · `tests/games.spec.ts` — 14
- restantes (smoke 5, onboarding 8, duelo 7, novos-jogos 9, pais 3, pwa 2, i18n 1)

Log completo: `/home/roger/.hermes/cache/scratch/qa-final-14.log` — última linha `312 passed (16.5m)`.

## Documentação atualizada

- `README.md`: 14 jogos, lista completa e uma secção por jogo novo, referência a
  `docs/ideias-jogos-apoio-aprendizagem.md`, 312 testes (104/viewport), 72 relatórios axe,
  estrutura e specs dos 6 jogos novos.
- `manifest.webmanifest` e `package.json`: «catorze minijogos» e a lista dos 14 jogos.
- `scripts/live-check.mjs`: `JOGOS = 14`, textos «catorze jogos», abre os 6 jogos novos em
  produção e exige ≥1 opção em `#opcoes`.
- `tests/smoke.spec.ts` e `tests/helpers.ts`: contagens 14 e nomes até «catorze».

## Deploy e verificação live

- **Deployment:** `dpl_Cwj5S3nD9cFc6b7tiEepYepUiQNH` — `READY` / produção,
  aliases `sabichao-jogos.vercel.app` (produção), `jogos-pequenoes.vercel.app` e
  `sabichao-marine1988s-projects.vercel.app`; `aliasError: null`.
- **URL de produção:** <https://sabichao-jogos.vercel.app>
- **HTTP:** `curl -s -o /dev/null -w '%{http_code}'` → **200**;
  `last-modified: Tue, 15 Dec 2026 03:32:54 GMT`; `sw.js` servido com `sabichao-v13`.
- **Live-check:** `node scripts/live-check.mjs https://sabichao-jogos.vercel.app docs/audit`
  ```
  OK https://sabichao-jogos.vercel.app — 2 viewports, catorze jogos (14), memória, 6 jogos novos e duelo, 0 erros de consola
  ```
  Em 390×844 e 1440×900: 14 cartões, onboarding, 6 jogos novos com ronda (≥1 opção), Memória e
  Duelo, 0 erros de consola/rede.
- **Capturas live:** `docs/audit/live-sabichao-*.png` (20 ficheiros: onboarding, menu, memória,
  duelo e os 6 jogos novos × 2 viewports).

### Git push

`git push origin main` foi bloqueado pelo gate de aprovações do Hermes (escrita remota em
single-query mode). Não contornado; comando exato a executar manualmente:

```bash
git push origin main
```

## Notas

- `git push` pendente (acima); o deploy manual na Vercel foi feito a partir do commit `2a3caf4`.
- Sem alterações às regras nem aos textos dos jogos nesta tarefa.

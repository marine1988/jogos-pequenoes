# Validação em produção — Sabichão

Data: 2026-12-13 · Deploy JGP-8 · workspace `/home/roger/projetos/jogos-pequenoes`

| | |
| --- | --- |
| URL de produção | <https://sabichao-jogos.vercel.app> |
| Repositório | <https://github.com/marine1988/sabichao> |
| Projeto Vercel | `sabichao` (`prj_73M0v1rLy8GHRCC405OKCOTeZlTJ`, equipa `marine1988s-projects`) |
| Deployment | `dpl_7x9pdzCfhPR5cXhc3WiT5PUwmW4K` — `readyState=READY`, `readySubstate=PROMOTED`, `target=production` |
| Aliases | `sabichao-jogos.vercel.app`, `sabichao-marine1988s-projects.vercel.app`, `jogos-pequenoes.vercel.app` |
| Domínio antigo | `jogos-pequenoes.vercel.app` → **308** → `https://sabichao-jogos.vercel.app/` |

## Porque não é `sabichao.vercel.app`

Esse domínio pertence a outra conta Vercel. A API respondeu, ao tentar associá-lo:

```json
{"error":{"code":"owned-on-other-team","message":"Cannot add sabichao.vercel.app since it's already assigned to another project."}}
```

O que está lá é um projeto alheio («Sabichão — O Vidente Mágico»). `sabichao-app.vercel.app`
também estava ocupado (`domain_taken`), por isso o domínio de produção passou a ser
`sabichao-jogos.vercel.app`, e o antigo `jogos-pequenoes.vercel.app` ficou em redirect 308.

## Gate local (antes de publicar)

```
npm test                              → 144 passed (7.1m) — 48 testes x 3 viewports
axe (docs/audit/axe-playwright-*.json) → 36 relatórios, 0 violações
grep -ri "pequen" index.html assets/ manifest.webmanifest sw.js → 0 resultados
scripts/shots.mjs                     → sem erros de consola nem pedidos falhados
```

Logs: `docs/audit/playwright-jgp8-gate.log`, `docs/audit/playwright-jgp8-gate-final.log`.

## Verificação ao vivo

```
$ curl -s -o /dev/null -w '%{http_code}' https://sabichao-jogos.vercel.app/
200

$ curl -s https://sabichao-jogos.vercel.app/ | grep -o Sabichão | wc -l
8

$ curl -s https://sabichao-jogos.vercel.app/ | grep -c Pequenões
0

$ curl -sI https://jogos-pequenoes.vercel.app/ | head -1
HTTP/2 308        (location: https://sabichao-jogos.vercel.app/)

$ node scripts/live-check.mjs https://sabichao-jogos.vercel.app docs/audit
OK https://sabichao-jogos.vercel.app — 2 viewports, 8 jogos, memória e duelo, 0 erros de consola
```

Cabeçalhos do HTML: `last-modified: Sun, 13 Dec 2026 03:41:10 GMT`, `content-length: 25629`,
`x-vercel-cache: HIT`. Manifest servido diz *«oito minijogos … memória e formas»*;
service worker servido tem `const CACHE = 'sabichao-v4'`.

Capturas: `docs/audit/live-sabichao-{onboarding,menu,memoria,duelo}-{390x844,1440x900}.png`
(o menu vai em `fullPage`, por isso vêem-se os 8 cartões **e** o cartão do Duelo).

## Push para `main`: pendente (gate de aprovações)

O deploy está LIVE feito pelo CLI, mas o `git push origin main` foi bloqueado pelo gate de
aprovações da sessão (o mesmo que travou o JGP-4). Não foi contornado. Falta, numa sessão
interativa:

```bash
cd /home/roger/projetos/jogos-pequenoes
git push origin main        # 9 commits à frente de origin/main (49ff233)
```

ou, equivalentemente, fazer merge do PR #1 (<https://github.com/marine1988/sabichao/pull/1>),
que já tem os 9 commits. Depois de `main` receber o push, o workflow
`.github/workflows/deploy-vercel.yml` passa a publicar sozinho em cada push (os secrets
`VERCEL_TOKEN`, `VERCEL_ORG_ID` e `VERCEL_PROJECT_ID` já existem no repositório).

O backup do trabalho está em `origin/ci/deploy-vercel` (`9e9c604`), portanto nenhum commit
se perde enquanto o push para `main` não for feito.

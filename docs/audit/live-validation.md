# Validação em produção — jogos-pequenoes.vercel.app

> Nota (2026-12-13): este relatório é anterior ao rebrand **Sabichão** (JGP-5) e
> descreve a versão com a identidade visual antiga, que ainda está em produção.
> As capturas `live-*.png` correspondem a esse estado.

Deploy: `dpl_J83WGwYEaSx2MnHTywDtWQ78VnpA` (`readyState: READY`, `target: production`)
Projeto: `jogos-pequenoes` (`prj_73M0v1rLy8GHRCC405OKCOTeZlTJ`, org `team_dVgEa0bkSFIW5aWxcVnt1P3x`)
Data: 2026-12-12 22:36 UTC

## HTTP (sem cookies/auth)

| Verificação | Comando | Resultado |
| --- | --- | --- |
| Código HTTP | `curl -s -o /dev/null -w '%{http_code}' https://jogos-pequenoes.vercel.app/` | `200` |
| Conteúdo | `curl -s https://jogos-pequenoes.vercel.app/ \| grep -c "Jogos Pequenões"` | `6` (≥1) |
| `Last-Modified` | `curl -sI https://jogos-pequenoes.vercel.app/` | `Sat, 12 Dec 2026 22:36:19 GMT` (do deploy acima) |
| `assets/app.css` | `curl -o /dev/null -w '%{http_code}'` | `200` |
| `assets/app.js` | `curl -o /dev/null -w '%{http_code}'` | `200` |
| `sw.js` | `curl -sI` | `200`, `cache-control: public, max-age=0, must-revalidate` |
| `manifest.webmanifest` | `curl -sI` | `200`, `content-type: application/manifest+json` |

Deployment Protection: desligada (`ssoProtection: null`, `passwordProtection: null`) — não foi preciso mexer na API.

## Browser (produção, 0 erros de consola)

| Viewport | Jogos no ecrã | Fluxo jogo → menu → início | Erros de consola | Captura |
| --- | --- | --- | --- | --- |
| 390×844 | 6/6 | ok (`Caça às Letras`, 2 opções, legenda preenchida) | 0 | `docs/audit/live-390x844.png` |
| 1440×900 | 6/6 | ok (`Caça às Letras`, 2 opções, legenda preenchida) | 0 | `docs/audit/live-1440x900.png` |

Service worker registado em produção (`navigator.serviceWorker.getRegistration()` → registo ativo), PWA instalável.

## Deploy automático

Workflow `.github/workflows/deploy-vercel.yml` (push em `main` + `workflow_dispatch`), secrets
`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` configurados no repo.

Os dois passos do workflow (`vercel pull --environment=production` e `vercel deploy --prod`) foram
executados a partir de um clone limpo do repo — exatamente o que o runner faz — e produziram este
deployment `READY`. Falta apenas o run real do Actions, que só dispara com o commit na `main`.

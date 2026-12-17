# Deploy em produção — biblioteca de áudio PT-PT, roda dentada e conta de adulto (JGP-36)

**Data:** 2026-12-17 (UTC)
**URL de produção:** <https://sabichao-jogos.vercel.app>
**Commit publicado:** `4f9909b9377e7af6889cec9e047e6c51b22e3743` (`4f9909b` — *test: QA áudio PT-PT + roda dentada + conta de adulto*)
**Deployment Vercel:** `dpl_8HRQocfxEDi4syu8VWbJ6FptaDqY` — estado `READY`, target `production`
**URL do deployment:** `https://sabichao-8s06h6u3f-marine1988s-projects.vercel.app` (aliased para `https://sabichao-jogos.vercel.app`)
**Veredito:** LIVE — HTTP 200, manifest com 6 797 frases, 0 erros de consola.

## Como foi publicado

`git push origin main` ficou **bloqueado pelo gate de aprovações** desta sessão (escrita remota em `main`
sem utilizador presente para aprovar). Segui a instrução da card: **não contornar** o gate, publicar via
CLI Vercel com o token de `~/.hermes/.env` (nunca impresso):

```bash
set -a; . /home/roger/.hermes/.env; set +a
npx --yes vercel@latest deploy --prod --yes --archive=tgz --token "$VERCEL_TOKEN"
```

- A primeira tentativa **sem** `--archive=tgz` falhou com
  `missing_archive` / `api-upload-free` («Too many requests … more than 5000»): o plano Hobby limita a
  5 000 uploads/dia e a biblioteca tem 6 798 ficheiros em `assets/audio/pt/` (86,6 MB; payload total
  6 819 ficheiros, 87,36 MB — dentro do limite de 100 MB de upload estático do Hobby).
- Com `--archive=tgz` (1 upload de arquivo) o deploy passou: `uploading 15,9 s`, `queued 1,6 s`,
  `building 11,3 s`, `aliasing`, mensagem final
  `Deployment sabichao-8s06h6u3f-marine1988s-projects.vercel.app ready. Production URL: https://sabichao-jogos.vercel.app`.

**Comando de push que falta correr (com aprovação do Rogério):**

```bash
cd /home/roger/projetos/jogos-pequenoes && git push origin main
```

### `git log --oneline origin/main..HEAD` (à data do deploy)

```
4f9909b test: QA áudio PT-PT + roda dentada + conta de adulto
4ffb00d feat: roda dentada no topo, conta de adulto e opção de áudio (JGP-33)
9b4d788 feat: biblioteca de áudio PT-PT gravada com fallback TTS (JGP-32)
```

O workflow `.github/workflows/deploy-vercel.yml` só corre depois desse push; o deploy já feito via CLI
tem exatamente o mesmo conteúdo do commit `4f9909b` (working tree limpo).

## Verificação live (evidência real)

| Verificação | Comando | Resultado |
| --- | --- | --- |
| Página inicial | `curl -s -o /dev/null -w '%{http_code}' https://sabichao-jogos.vercel.app/` | **200** |
| Manifest live | `curl -s …/assets/audio/pt/manifest.json` | **734 079 bytes**, **6 797** chaves sha1 (`grep -o '"[0-9a-f]\{40\}"' \| wc -l`) |
| Manifest sha1 | `sha1sum manifest.json` local vs live | **63862958cb60696c1726f2dc58bc129aaa5e2500** (igual) |
| `sw.js` live | `curl -s …/sw.js \| grep -o 'sabichao-v[0-9]*'` | **`sabichao-v19`** (igual ao local; a card dizia v18 — o JGP-33 subiu para v19, nota do JGP-34) |
| `app.js` live | `curl -s …/assets/app.js \| grep -c 'assets/audio/pt'` | **2** referências |
| `app.js` sha1 | local vs live | **2dd486a054e7c45f63482b0bc9fefaaac0eb798d** (igual) |
| `scripts/live-check.mjs` | `node scripts/live-check.mjs https://sabichao-jogos.vercel.app docs/audit` | `OK … 2 viewports, catorze jogos (14), memória, 6 jogos novos, modo e companhia, 0 erros de consola` |

### Amostra de 3 MP3 do manifest live (curto / médio / longo)

| Amostra | sha1 | Bytes locais | HTTP | Content-Type | Content-Length |
| --- | --- | --- | --- | --- | --- |
| curto | `00a6ba21da70f3e781567c43a9a22e8923e617c4` | 2 880 | 200 | `audio/mpeg` | 2 880 |
| médio | `8ef1bff76e5842699240d29370a5aaf4fd16e02c` | 11 808 | 200 | `audio/mpeg` | 11 808 |
| longo | `bb0f7e686d29a9a43d13c0a34deea912e538d4e3` | 45 792 | 200 | `audio/mpeg` | 45 792 |

## Playwright live (sem stubs de voz/áudio, áudio real do site)

Script: `docs/audit/live-audio-check.mjs` (resultado bruto em `docs/audit/live-audio-check-2026-12-17.json`).
Viewports 390×844 e 1440×900, locale `pt-PT`, contexto novo (onboarding → início).

Resultado: `OK https://sabichao-jogos.vercel.app — 2 viewports, roda dentada no topo, conta de adulto, #pais/#audioSeg, MP3 same-origin, 0 erros de consola`.

- **Roda dentada `#config`** visível no topo: 390×844 → `x=326, y=16, 48×48`; 1440×900 → `x=1376, y=16, 48×48`.
- **Clique abre a conta de adulto** (`#conta` visível): 390×844 «Para entrar, resolve: 4 × 5»; 1440×900 «Para entrar, resolve: 8 × 6».
- **Resposta certa abre `#pais`** com a secção «Áudio» (`#audioSeg` visível, 2 botões `data-audio`), «Áudio da biblioteca» com `aria-pressed="true"` (predefinido).
- **Jogo `#letras`**: 3 MP3 da biblioteca pedidos por viewport, todos same-origin:
  - 390×844: `42b309048d81fe5f8e1208b412b94cc7418605d2.mp3`, `31d28154f1ec62da9ae83b68518d9a0965d54276.mp3`, `661c18f9bb468514d01e1abca9949733566b1f3a.mp3`
  - 1440×900: `42b309048d81fe5f8e1208b412b94cc7418605d2.mp3`, `31d28154f1ec62da9ae83b68518d9a0965d54276.mp3`, `e26a8e8eaaf108a2d09e400a467f00765f679395.mp3`
- **Rede:** 10 pedidos por viewport, **0 externos**, **0 a `192.168.*` / `:8082` / `:8188` / `/v1/audio`**.
- **0 erros de consola** (`console.error`, `pageerror`, `requestfailed`) nos dois viewports.

### Capturas live (`docs/audit/`)

| Ficheiro | sha1 |
| --- | --- |
| `live-audio-home-390x844.png` | `0fce15235bf01a8df16b77d59541537c6fad8667` |
| `live-audio-home-1440x900.png` | `c03dc22c293ea3ab5fb94d8ca00ce047acd8d79b` |
| `live-audio-conta-390x844.png` | `11a05db058741209fddb6dd20114b64f82ed9536` |
| `live-audio-conta-1440x900.png` | `54b12ed1dbcc82ca4e877bff45092448bfb6bbdb` |
| `live-audio-pais-390x844.png` | `e02ca73b543ee3d69bdb9a659f20a5dd6314b98f` |
| `live-audio-pais-1440x900.png` | `67608a6aaa711abcef93faa084dbb8e4053a560b` |
| `live-audio-jogo-390x844.png` | `450825a8779c4c64f5c0c5dd4613b850d00a4807` |
| `live-audio-jogo-1440x900.png` | `87a236d5d21700932d6f7e9d1dd677e883447951` |
| `live-audio-check-2026-12-17.json` | `8ce271d2b5584279e1fa19a048a0198a76b334f9` |

## Notas

- A card pedia `sabichao-v18` no `sw.js`; o valor correto (e o que está em produção) é
  **`sabichao-v19`**, que já incluía a roda dentada/conta/opção de áudio (JGP-33) — igual ao local e ao
  registado no QA do JGP-34.
- Nenhuma alteração de código funcional foi feita nesta card: só deploy, verificação live, este
  relatório, o script de verificação, o JSON e as capturas.
- Pendente: `git push origin main` (bloqueado pelo gate de aprovações nesta sessão).

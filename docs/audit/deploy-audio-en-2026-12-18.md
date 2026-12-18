# Deploy em produção — áudio PT-PT novo, biblioteca EN, velocidade/mudo e manifests por jogo (JGP-43→49)

**Data:** 2026-12-18 (16:36–16:37 UTC)
**URL de produção:** <https://sabichao-jogos.vercel.app>
**Commit publicado:** `2a3f0432` (`docs(audio): QA ASR dos 6 841 MP3 PT + correção do mapeamento texto/sha1 por janela (JGP-48)`)
**Actions:** run [`50339737642`](https://github.com/marine1988/sabichao/actions/runs/50339737642) — `completed/success`, 1 min 12 s (workflow `deploy-vercel.yml`, push para `main`)
**Deployment Vercel:** <https://sabichao-64yc5tfwq-marine1988s-projects.vercel.app> (`inspect` `7ujmTAU9WiARU4NxfFCMEyYyCCj1`), `readyState: READY`, target `production`, aliased para <https://sabichao-jogos.vercel.app>; 14 341 ficheiros extraídos do arquivo.
**Veredito:** LIVE — HTTP 200, `sw.js` v27, manifests PT (6 841) e EN (7 432) iguais aos locais, 0 erros de consola.

## Como foi publicado

`git push origin main` (autorizado pelo Rogério às 16:35 UTC): `af6cc39e..2a3f0432`, 12 commits. O workflow
`.github/workflows/deploy-vercel.yml` correu `vercel deploy --prod --yes --archive=tgz` e o alias ficou
pronto em ~1 min.

### O que este deploy leva (acumulado desde o deploy anterior, `af6cc39e`/JGP-42)

- **JGP-43:** 44 frases `letraFrase` (`A_voz_pais`, voz dos pais PT) → 6 841 MP3 PT; `sw.js` v23.
- **JGP-44:** manifest dividido em 15 parciais (14 jogos + comum; `manifest.comum.json` 6 699 B no arranque)
  e `manifestReady` (timeout 800 ms) antes de escolher MP3 vs TTS; `sw.js` v24.
- **JGP-45:** cache de áudio dedicada e não versionada `sabichao-audio` + prefetch do áudio do jogo; `sw.js` v25.
- **JGP-46:** velocidade da fala (devagar 0,8 no MP3 / 0,68 no TTS) e botão de silenciar; `sw.js` v26.
- **JGP-47:** biblioteca EN completa (7 432 MP3, 134 MB, `en-GB-SoniaNeural`; `phrases_en.json` com 17 categorias,
  7 479 entradas) + manifest EN + troca PT↔EN sem recarregar; `sw.js` v27.
- **JGP-49:** APK 1.0.4 `versionCode 5` com as duas bibliotecas (261,5 MB, sha256 `4404bb4e…`).
- **JGP-48:** QA ASR dos 6 841 MP3 PT (relatório `docs/audit/audio-asr-qa-2026-12-17.md`);
  OK 5 966 (87,2 %), SUSPEITO 779 (11,4 %), VAZIO 96 (1,4 %).

## Verificação live — curl (16:38 UTC)

| Verificação | Resultado |
| --- | --- |
| `GET /` | HTTP **200** (37 420 B) — sha256 igual ao `index.html` local |
| `GET /sw.js` | HTTP **200**, `sabichao-v27`; sha256 igual ao local |
| `GET /assets/audio/pt/manifest.json` | **6 841** chaves, igual ao local |
| `GET /assets/audio/en/manifest.json` | **7 432** chaves, igual ao local |
| `GET /assets/audio/pt/manifest.comum.json` | 200, 6 699 B, 62 chaves |
| `GET /assets/audio/pt/manifest.mais.json` | 200, 185 331 B, 1 716 chaves |
| `GET /assets/audio/en/manifest.letras.json` | 200, 134 679 B, 1 247 chaves |
| `GET /assets/audio/pt/cabe1a1cd…mp3` (clip `vé`) | 200, 4 320 B |
| `GET /api/ranking?jogo=geral` | 200 |

## Verificação live — `node scripts/live-check.mjs`

```
OK https://sabichao-jogos.vercel.app — 2 viewports, catorze jogos (14), memória, 6 jogos novos, modo e companhia, 0 erros de consola
```

- 1.ª passagem: falhou em 390×844 com um `requestfailed` de um MP3
  (`/assets/audio/pt/31d28154f1ec62da9ae83b68518d9a0965d54276.mp3`, `net::ERR_ABORTED`) — o prefetch do jogo é
  cancelado ao sair do ecrã; **2.ª passagem verde** (16:38). Fica anotado como flake do script
  (o `ERR_ABORTED` de um prefetch cancelado não é erro real); se repetir, isentar `ERR_ABORTED` em `live-check.mjs`.
- Capturas: `docs/audit/live-sabichao-*.png` (16 atualizadas neste commit).

## Git

```
2a3f0432 docs(audio): QA ASR dos 6 841 MP3 PT + correção do mapeamento texto/sha1 por janela (JGP-48)
8895eee7 chore: APK 1.0.4 com bibliotecas de áudio PT-PT (6 841) e EN (7 432) (JGP-49)
d20f2f4c docs: documentar biblioteca de áudio EN, voz, manifests e QA (JGP-47)
b262e9c5 feat(audio): biblioteca de áudio EN com inventário, Edge TTS e manifests por idioma (JGP-47)
13b7070c docs: registar velocidade da fala, mudo e QA (JGP-46)
8aeffebe feat(audio): velocidade da fala e botão de silenciar (JGP-46)
7460acca docs: registar commit e QA do áudio persistente e prefetch (JGP-45)
ae4bac49 feat(audio): cache de áudio persistente e prefetch do jogo (JGP-45)
3d12dfc7 docs: registar commit e QA do manifest por jogo (JGP-44)
c4220db5 feat(audio): manifest por jogo e espera antes de escolher TTS (JGP-44)
b989ea79 docs: registar commit e QA do relatório da voz dos pais (JGP-43)
572e74a5 feat(audio): 44 frases letraFrase da voz dos pais em PT-PT (JGP-43)
```

(commit anterior no remoto: `af6cc39e` — APK 1.0.3, sw v22.)

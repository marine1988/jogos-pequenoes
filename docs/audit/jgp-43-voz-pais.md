# Voz dos pais — 44 frases `letraFrase` PT-PT em falta (JGP-43)

**Data:** 2026-12-18
**Commit local:** `572e74a5e9885ec3c39350485be51672ff338ebc` (`572e74a5` — *feat(audio): 44 frases letraFrase da voz dos pais em PT-PT (JGP-43)*, em `main`, sem push)
**Veredito:** FEITO — 44 frases novas na biblioteca (6 797 → 6 841 MP3), manifest 6 841
entradas, `sw.js` `sabichao-v23`, 15 testes de áudio verdes e suite Playwright completa verde.

## Problema

O botão «ouvir letra» do painel dos pais (`renderVoz()` em `assets/app.js`) chama
`falar(P.m.letraFrase(<forma>))`; `P.m.letraFrase` é `v => v + '. Letra ' + v + '.'`.
As formas faladas vêm de `NAMES` + `ALT` (44 valores distintos: á, ah, a, bê, bé, …, vê,
vé), mas o manifest só tinha a variante em maiúsculas («A. Letra A.», 19). Em 100% dos
casos a frase não existia no manifest e o painel dos pais caía no TTS do aparelho.

## O que mudou

- `tools/audio/phrases_pt.json`: nova categoria `A_voz_pais` com as **44 frases**
  `<v>. Letra <v>.` (por ordem alfabética, sem duplicados); categoria `A_fixas` intacta.
  Total: **17 categorias, 6 842 entradas, 6 841 frases únicas** (1 repetida entre categorias).
- Geração só das 44 frases em falta com VoiceStudio/OmniVoice (`gen_audio_omnivoice.py`,
  `--workers 2`): **44 geradas, 0 falhadas, 80,8 s, +295 776 bytes**.
- `assets/audio/pt/manifest.json`: **6 797 → 6 841 entradas** (734 079 → **738 831 bytes**).
- `assets/audio/pt/`: **6 797 → 6 841 MP3**, 76 207 104 → **76 502 880 bytes** (~76,5 MB;
  ~5,31 h a 32 kbps).
- `sw.js`: `CACHE` **`sabichao-v22` → `sabichao-v23`**.
- `android-app/assets/web/`: sync do site (6854 ficheiros, 77 675 663 bytes; 44 MP3 novos +
  `manifest.json`/`sw.js` atualizados). **Sem rebuild do APK** (card próprio; a 1.0.3 ainda
  embute os 6 797 MP3).
- `docs/audio.md`: contagens novas (17 categorias / 6 842 entradas / 6 841 únicas / 76 502 880
  bytes / manifest 738 831 bytes), `A_voz_pais` documentada, `CACHE` até v23 e secção de testes
  atualizada (15 testes).
- `tests/audio.spec.ts`: `EMPTY = 6841`; marcadores de `docs/audio.md` (`6 841`, `76 502 880`);
  novos testes:
  1. `voz dos pais: as 44 frases letraFrase (NAMES ∪ ALT) estão no manifest e em disco` — lê
     `NAMES`/`ALT` de `assets/app.js`, exige 44 formas e confirma `sha1` + ficheiro de cada
     `<v>. Letra <v>.` no manifest;
  2. `«ouvir letra» no painel dos pais toca o MP3 da biblioteca, não o TTS` — abre `#pais`,
     clica a letra A (→ `á. Letra á.`) e a forma ALT `ah` (→ `ah. Letra ah.`) e verifica que
     `new Audio()` é chamado com o MP3 certo e `speechSynthesis` não é usado.

### As 44 frases (`A_voz_pais`)

```
a. Letra a.            ah. Letra ah.          bé. Letra bé.          bê. Letra bê.
cê. Letra cê.          dé. Letra dé.          dê. Letra dê.          e. Letra e.
efe. Letra efe.        eh. Letra eh.          ele. Letra ele.        eme. Letra eme.
ene. Letra ene.        erre. Letra erre.      esse. Letra esse.      guê. Letra guê.
gê. Letra gê.          i. Letra i.            ih. Letra ih.          jota. Letra jota.
o. Letra o.            oh. Letra oh.          oó. Letra oó.          pé. Letra pé.
pê. Letra pê.          sê. Letra sê.          té. Letra té.          tê. Letra tê.
u. Letra u.            uh. Letra uh.          vé. Letra vé.          vê. Letra vê.
á. Letra á.            é. Letra é.            éfe. Letra éfe.        éle. Letra éle.
éme. Letra éme.        éne. Letra éne.        érre. Letra érre.      ésse. Letra ésse.
í. Letra í.            ó. Letra ó.            ô. Letra ô.            ú. Letra ú.
```

## Comandos e resultados reais

| Passo | Comando | Resultado |
| --- | --- | --- |
| Enumerar em falta | script Python sobre `NAMES`+`ALT` de `assets/app.js` vs `phrases_pt.json` | 44 formas, 44 frases `letraFrase`, **0 já no inventário** |
| Gerar | `~/.hermes/profiles/homelab/scripts/vs_gpu.py --lease 60 with -- python3 tools/audio/gen_audio_omnivoice.py --workers 2` | `inventário: 6841 frases únicas; a gerar 44`; `gerados 44, saltados 0, falhados 0 · 80.8s · +295776 bytes novos`; `biblioteca: 6841 MP3, 76502880 bytes (76.5 MB), manifest 6841 entradas, 738831 bytes`; lease libertou VoiceStudio e religou llama-swap |
| Sync Android | `python3 android-app/tool/sync_web_assets.py` | `assets/web sincronizado — 6854 ficheiros, 77675663 bytes (copiados 44, atualizados 2, removidos 0)` |
| Check Android | `python3 android-app/tool/sync_web_assets.py --check` | `assets/web OK — 6854 ficheiros, 77675663 bytes, iguais ao site` (exit 0) |
| Testes de áudio | `env -u PYTHONPATH npx playwright test tests/audio.spec.ts --project=mobile` | **15 passed** (15,4 s), incluindo os 2 testes novos |
| Suite completa | `env -u PYTHONPATH npx playwright test` | **621 passed** (34,9 min; 0 falhas, 0 saltados, 0 flaky), exit 0 — 207 testes × 3 viewports |
| Manifest/fotos | contagem Python direta | manifest 6 841 chaves / 738 831 bytes; 6 841 MP3 / 76 502 880 bytes; 17 categorias / 6 842 entradas / 6 841 únicas |

### Amostra de frases novas (sha1 → ficheiro)

| Frase | sha1 | Ficheiro |
| --- | --- | --- |
| `a. Letra a.` | `0a71a03da4629ef8ea463eb64e3d96fec4ace1ed` | `assets/audio/pt/0a71a03da4629ef8ea463eb64e3d96fec4ace1ed.mp3` |
| `á. Letra á.` | `97a57da4c863c2319bc7b44c959657b8c68a5e4d` | `assets/audio/pt/97a57da4c863c2319bc7b44c959657b8c68a5e4d.mp3` |
| `ah. Letra ah.` | `2ab4ae1c8da6ea044ac2ff4255e89a5b32048872` | `assets/audio/pt/2ab4ae1c8da6ea044ac2ff4255e89a5b32048872.mp3` |
| `vê. Letra vê.` | `7a29f7c5757c7948f297750c1226aed77cd43cfd` | `assets/audio/pt/7a29f7c5757c7948f297750c1226aed77cd43cfd.mp3` |
| `vé. Letra vé.` | `4f70f32585a2c0fc9e1c3b2aff6d6afd171a238c` | `assets/audio/pt/4f70f32585a2c0fc9e1c3b2aff6d6afd171a238c.mp3` |

## Por fazer (fora desta card)

- Rebuild do APK Android para embutir os 6 841 MP3 e o `sw.js` v23 (card próprio; a 1.0.3
  ainda tem 6 797 MP3 e `sabichao-v22`).
- Deploy/push para produção (aprovação do Rogério à parte; commit local em `main`).

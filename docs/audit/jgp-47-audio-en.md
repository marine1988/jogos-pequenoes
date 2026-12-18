# JGP-47 — Biblioteca de áudio EN (inglês)

Data: 2026-12-18
Tarefa: Kanban `t_87bb5c6e` (board `jogos-pequenoes`)
Estado: concluído — suíte completa 702/702, axe 0 violações em 126 relatórios.

## Resumo

Em `?lang=en` o Sabichão já tem biblioteca de áudio gravada, espelho da PT-PT:

- **Inventário EN**: `tools/audio/phrases_en.json` — 17 categorias, **7 479 entradas**, **7 432 frases únicas**;
  gerado por `node tools/audio/build_inventory.mjs` a partir do pack `id:'en'` de `assets/app.js`
  (o script confirma primeiro que reproduz exatamente o `phrases_pt.json`: 6 842 entradas / 6 841 únicas).
- **Voz EN**: Edge TTS `en-GB-SoniaNeural` (escolhida entre Sonia/Ryan/Hollie/Oliver/Ana e OmniVoice
  clonado com referência EN) — ver tabela de qualidade abaixo.
- **Áudio EN**: `assets/audio/en/` — **7 432 MP3**, **134 008 800 bytes** (~134,0 MB), mono 48 kHz
  32 kbps, `manifest.json` **802 659 bytes** (7 432 chaves sha1) + **15 parciais** por jogo.
- **App**: `loadManifest`/`manifestReady`/prefetch usam o idioma ativo (`LANG`/`P.id`)
  (`assets/audio/<idioma>/…`); `setLang()` troca a biblioteca sem recarregar (`trocaIdiomaAudio()`);
  fallback TTS igual em ambos.
- **SW**: `CACHE` `sabichao-v26` → **`sabichao-v27`**; precache inclui `assets/audio/en/manifest.comum.json`.
- **Android**: `pubspec.yaml` declara `assets/web/assets/audio/en/`; sync feito
  (14 317 ficheiros, 214 038 733 bytes, `--check` OK). Rebuild do APK em card próprio
  `JGP-49` (`t_43b1520e`).

## Inventário EN (contagens e diferenças)

| Categoria | EN | PT | Diferença / porquê |
| --- | ---: | ---: | --- |
| `A_fixas` | 18 | 18 | igual |
| `A_voz_pais` | 54 | 44 | EN `NAMES` tem 26 letras e `ALT` 28 formas faladas |
| `B_letras` | 1 293 | 965 | 171 palavras EN (vs 127 PT) × 7 + 24 letras × 4 |
| `C_juntar` | 387 | 325 | P2 19 (vs 17), P3 18 (vs 9), LW 25 (vs 22) |
| `D_contar` | 482 | 482 | igual (1–20 × 11 objetos) |
| `E_numeros` | 1 108 | 1 108 | igual |
| `F_somar` | 587 | 600 | sem género: `sNo` 10 (vs 20), `ds2` 3 (vs 5), `ds3` 1 (vs 2) |
| `G_mais` | 1 716 | 1 716 | igual |
| `H_memoria` | 16 | 16 | igual |
| `I_formas` | 35 | 35 | igual |
| `J_palmas` | 515 | 515 | igual |
| `K_comeca` | 142 | 116 | 71 palavras EN (vs 58 PT) × 2 |
| `L_rimar` | 630 | 392 | 30 conjuntos EN (vs 20), 6 permutações × `no`+`mesmo` |
| `M_ler` | 62 | 76 | menos strings únicas (ok/leitura lenta repetidos entre níveis) |
| `N_pontinhos` | 21 | 21 | igual |
| `O_falta` | 393 | 393 | igual |
| `Z_numeros` | 20 | 20 | igual |
| **Total** | **7 479 / 7 432 únicas** | **6 842 / 6 841 únicas** | 47 frases repetidas entre categorias EN |

Validação: `node tools/audio/build_inventory.mjs --check` → `OK: reproduz phrases_pt.json
exatamente` + `OK: tools/audio/phrases_en.json atualizado`. Nenhuma frase com `[`, `]`, `{`, `}`
ou espaços duplos; nenhum jogo perdido (17 categorias todas > 0).

## Voz EN — opções testadas e escolha

Amostra fixa de 12 frases do inventário (curtas, letras, números, rimas, `Let's`, `shh`),
sintetizada por cada voz e transcrita com `faster-whisper large-v3` (int8 CPU, `language='en'`),
comparada com a frase original por `difflib` ratio e WER por palavras. Amostras/JSONs em
`~/.hermes/profiles/coder/cache/scratch/jgp47_en_test/` (`edge/<voz>/`, `omni/`,
`edge-results.json`, `omni-results.json`, `ref_en.{wav,mp3,txt}`).

| Opção | Ratio | WER | ≥0,9 | Tempo de síntese | Observações |
| --- | ---: | ---: | ---: | ---: | --- |
| Edge `en-GB-SoniaNeural` | 0,977 | 0,093 | 11/12 | 15,96 s /12 seq. (1,33 s/frase); 9,2–9,7 frases/s c/16 paralelo | **escolhida** |
| Edge `en-GB-RyanNeural` | 0,976 | 0,086 | 11/12 | 15,44 s /12 | boa, masculina |
| Edge `en-GB-HollieNeural` | 0,970 | 0,106 | 11/12 | 18,15 s /12 | pior em `shh` |
| Edge `en-GB-OliverNeural` | 0,976 | 0,086 | 11/12 | 16,29 s /12 | masculina |
| Edge `en-US-AnaNeural` | 0,962 | 0,139 | 10/12 | 16,10 s /12 | voz infantil en-US (fora do en-GB) |
| OmniVoice + ref EN (Sonia 12,5 s) | 0,979 | 0,072 | 11/12 | 44,9 s /12 (≈1,0 s/frase, GPU exclusiva) | ~2 h para 7 432; duplo TTS→clonagem |

**Decisão:** Edge TTS `en-GB-SoniaNeural` — voz neural nativa en-GB (feminina, clara, coerente
com a voz PT-PT), melhor/igual qualidade ASR que as restantes, geração em ~13 min sem GPU e sem
parar o llama-swap. OmniVoice exigia 2 h de GPU exclusiva e clonar uma referência já sintética,
sem ganho real. Nota: `edge-tts --list-voices` lista só `Hollie`/`Oliver` como en-GB, mas
`Sonia`/`Ryan` sintetizam ficheiros distintos (confirmado por sha1 e ASR); MP3 ficam no repo, e
`Hollie` é o substituto se a Sonia desaparecer.

Amostras da escolha: `edge/en-GB-SoniaNeural/00.mp3` … `11.mp3`; transcrição completa em
`edge-results.json` (ex.: `The cat starts with the letter C. Try another one.` → 1,00; `shh, as
in shark` → 1,00).

## Geração

Comando real (venv com `edge-tts`; também funciona `uv run --with edge-tts python …`):

```bash
cd /home/roger/projetos/jogos-pequenoes
env -u PYTHONPATH <venv>/bin/python3 tools/audio/gen_audio_edge.py \
  --inventory tools/audio/phrases_en.json --out assets/audio/en --workers 16
```

Resultado real: **7 432 gerados, 0 falhados, 777,1 s (~13,0 min), 9,7 frases/s**, 134 008 800
bytes de MP3, manifest 7 432 entradas / 802 659 bytes. Formato: MP3 mono 48 kHz 32 kbps
(`loudnorm=I=-16:TP=-1.5:LRA=11`, `-map_metadata -1`, sem ID3), igual ao PT. Amostra de 23
clips EN medida por `ffprobe` no teste: 406 464 bytes, durações 1,87–9,10 s; todos `mp3`,
`channels=1`, `sample_rate=48000`, `bit_rate=32000`.

Gerador: `tools/audio/gen_audio_edge.py` — idempotente (salta MP3 existentes), retomável
(`--from-index`, progresso em `~/.hermes/cache/scratch/sabichao-edge-en-progress.json`),
`--force` refaz, 4 tentativas por frase, escrita atómica do MP3, manifest só com ficheiros
existentes e não vazios.

### Manifests por jogo EN

`python3 tools/audio/split_manifest.py --inventory tools/audio/phrases_en.json --manifest
assets/audio/en/manifest.json --out assets/audio/en` (idempotente; `--check` OK: 15 parciais):

| Parcial | Entradas | Bytes |
| --- | ---: | ---: |
| `manifest.comum.json` | 94 | 10 155 |
| `manifest.letras.json` | 1 247 | 134 679 |
| `manifest.juntar.json` | 365 | 39 423 |
| `manifest.contar.json` | 482 | 52 059 |
| `manifest.numeros.json` | 1 127 | 121 719 |
| `manifest.mais.json` | 1 716 | 185 331 |
| `manifest.somar.json` | 587 | 63 399 |
| `manifest.memoria.json` | 16 | 1 731 |
| `manifest.formas.json` | 35 | 3 783 |
| `manifest.palmas.json` | 515 | 55 623 |
| `manifest.comeca.json` | 142 | 15 339 |
| `manifest.rimar.json` | 630 | 68 043 |
| `manifest.ler.json` | 62 | 6 699 |
| `manifest.pontinhos.json` | 21 | 2 271 |
| `manifest.falta.json` | 393 | 42 447 |

União dos 15 == `manifest.json` (7 432 chaves), sem chaves repetidas; `comum` = `A_fixas` +
`A_voz_pais` + 22 partilhadas (94). PT mantém exatamente os mesmos 15 parciais
(`split_manifest.py --check` OK).

## App (`assets/app.js`)

- `loadManifest(nome)` usa `assets/audio/<LANG>/manifest.<nome>.json`; cache em `MANIFESTS` com
  chave `idioma|nome`; `MANIFEST_RAW`/`MANIFEST_OK` idem; `AUDIO` só recebe entradas do idioma
  ativo (respostas de um idioma que já não é o ativo são guardadas mas não poluem `AUDIO`).
- `manifestPronto`/`manifestReady` e `prefetchJogo` usam as mesmas chaves e `MANIFEST_RAW[idioma|jogo]`.
- `trocaIdiomaAudio()` chamada por `setLang()`: `pararPrefetch()`, `pararAudio()`, limpa `AUDIO`
  e repõe-no dos `MANIFEST_RAW` do novo idioma (ou pede o `comum` se ainda não veio).
- `audioDaFrase`/`say`/`falar` inalterados fora disto: `AUDIO[sha1]` → `new Audio(url)`;
  fallback `speechSynthesis` idêntico; `S.audio`, `S.velocidade`, `S.mudo` valem para os dois idiomas.
- `sw.js`: `CACHE = 'sabichao-v27'`, `ASSETS` com `./assets/audio/pt/manifest.comum.json` e
  `./assets/audio/en/manifest.comum.json`; `sabichao-audio` continua não versionada.
- `android-app/pubspec.yaml`: `- assets/web/assets/audio/en/` (e `pt/`).
- `tests/pwa.spec.ts`: espera `sabichao-v27` e precache com os dois manifests comuns.

## Ficheiros

Novos:
- `tools/audio/phrases_en.json` (342 403 bytes; 17 categorias, 7 479 entradas)
- `tools/audio/build_inventory.mjs` (gerador/validador do inventário PT+EN)
- `tools/audio/gen_audio_edge.py` (gerador Edge TTS EN)
- `assets/audio/en/` (7 432 MP3 + `manifest.json` + 15 parciais; 134 008 800 bytes MP3)
- `docs/audit/jgp-47-audio-en.md` (este relatório)

Alterados:
- `README.md` (contagens 234/viewport, 702 testes, 126 relatórios axe, áudio PT+EN)
- `assets/app.js` (manifests por idioma, `trocaIdiomaAudio`, prefetch)
- `sw.js` (`sabichao-v27`, precache do comum EN)
- `android-app/pubspec.yaml` (`assets/web/assets/audio/en/`)
- `tests/audio.spec.ts` (+8 testes EN: 37 × 3 viewports)
- `tests/pwa.spec.ts` (v27 + precache EN)
- `docs/audio.md` (secção EN, voz, gerador, manifests, SW, testes, regeneração, Android)
- `android-app/assets/web/` (sync: 14 317 ficheiros, 214 038 733 bytes)
- `docs/audit/axe-playwright-audio-en-{home,jogo}-<viewport>.json` (6 relatórios novos)

## QA — comandos e resultados reais

| Comando | Resultado |
| --- | --- |
| `node tools/audio/build_inventory.mjs --check` | PT reproduzido exatamente; EN atualizado (exit 0) |
| `python3 tools/audio/split_manifest.py --check` | OK: 15 manifest parciais (PT) |
| `python3 tools/audio/split_manifest.py --inventory tools/audio/phrases_en.json --manifest assets/audio/en/manifest.json --out assets/audio/en --check` | OK: 15 manifest parciais (EN) |
| `python3 -m unittest discover -s tools/audio -p 'test_*.py'` | Ran 5 tests — OK |
| `env -u PYTHONPATH npx playwright test tests/audio.spec.ts --project=desktop` | **37 passed (1.1 m)** |
| `env -u PYTHONPATH npx playwright test tests/pwa.spec.ts --project=desktop` | **5 passed** |
| `python3 android-app/tool/sync_web_assets.py` | assets/web sincronizado — 14 317 ficheiros, 214 038 733 bytes (copiados 7448, atualizados 2) |
| `python3 android-app/tool/sync_web_assets.py --check` | assets/web OK — 14 317 ficheiros, 214 038 733 bytes, iguais ao site |
| Suite completa `env -u PYTHONPATH npx playwright test` (3 viewports) | **702 passed (35,7 min, exit 0)** |
| `env -u PYTHONPATH python3 -c "…violations…"` sobre `docs/audit/axe-playwright-*.json` | **126 relatórios, 0 com violações** |

Axe: 126 relatórios (os 120 existentes + 6 novos `axe-playwright-audio-en-{home,jogo}-{mobile,tablet,desktop}.json`)
com **0 violações**. A 1.ª execução completa deu 701/702 + 1 falha num teste de
`tests/parents.spec.ts` com `ENOSPC: no space left on device` (disco a 100%: 339 MB livres
depois de somar 268 MB de áudio/sync ao repo). Libertados ~8,7 GB de caches (`~/.cache/pip`
2,9 GB e o `.tts-kokoro` de 5,8 GB em `~/.hermes/cache/scratch/tts-ptpt/`), o teste isolado
passou (`1 passed`) e a 2.ª execução completa fechou em **702 passed (35,7 min)**. As entradas
`docs/audit/axe-playwright-*.json` já existentes só mudam `timestamp`, por isso foram
repostas (`git checkout`) — os 6 relatórios EN novos entram no commit.

## Notas / decisões

- O áudio EN **não** foi incluído no APK 1.0.3; criado card JGP-49 (`t_43b1520e`) para rebuild
  1.0.4 (dependente desta tarefa). O `pubspec.yaml` e o sync já estão prontos.
- A biblioteca EN tem 134 MB (mais 58 MB que a PT: frases mais longas e 7 432 vs 6 841 clips) —
  o APK vai crescer ~134 MB no próximo rebuild; se for problema de tamanho, o gerador suporta
  `--bitrate 24k` (não usado; o requisito era 32 kbps 48 kHz, igual ao PT).
- `gen_audio.py` (VoxCPM2) continua a não servir para PT-PT; Edge TTS é só para EN e usa
  internet **só na geração** (runtime lê apenas estáticos).
- Amostras/voz/Whisper ficam em scratch (`~/.hermes/profiles/coder/cache/scratch/jgp47_en_test/`),
  não no repo; os MP3 finais estão em `assets/audio/en/`.

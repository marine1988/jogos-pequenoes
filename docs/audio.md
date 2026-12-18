# Biblioteca de áudio PT-PT (voz gravada) + fallback TTS

O Sabichão fala por defeito com uma **biblioteca de áudio PT-PT gravada** (gerada fora do
jogo, custo 0, com o modelo local **OmniVoice** no VoiceStudio, voz `dora`, `language="Portuguese (Portugal)"`).
O `speechSynthesis` do aparelho
continua a existir como **fallback**: quando a frase não está na biblioteca, o ficheiro não
carrega/toca, ou o modo é «voz do aparelho» (`S.audio === 'tts'`), a fala volta ao TTS nativo
exatamente como antes.

> **Nota (17/Dez):** a primeira geração usou `voxcpm2-tts` do llama-swap (`gen_audio.py`), que
> **não tem opção de idioma** e saía **pt-BR**. A biblioteca foi regenerada com
> `gen_audio_omnivoice.py` (VoiceStudio/OmniVoice + `Portuguese (Portugal)`). Não voltar a usar
> o `gen_audio.py` para PT-PT.

Nada é pedido a APIs externas em runtime: o jogo só lê ficheiros estáticos do próprio site
(`assets/audio/pt/<sha1>.mp3` + `manifest.json`), tal como os restantes assets.

## Inventário (`tools/audio/phrases_pt.json`)

Fonte de verdade das frases a gerar: 17 categorias, **6 842 entradas**, **6 841 frases únicas**
(1 frase repetida entre categorias), já depois de resolver `[texto|fala]` → fala e `{L}` → nome
da letra.

| Categoria | Frases | | Categoria | Frases |
| --- | ---: | --- | --- | ---: |
| `A_fixas` | 18 | | `I_formas` | 35 |
| `A_voz_pais` | 44 | | `J_palmas` | 515 |
| `B_letras` | 965 | | `K_comeca` | 116 |
| `C_juntar` | 325 | | `L_rimar` | 392 |
| `D_contar` | 482 | | `M_ler` | 76 |
| `E_numeros` | 1 108 | | `N_pontinhos` | 21 |
| `F_somar` | 600 | | `O_falta` | 393 |
| `G_mais` | 1 716 | | `Z_numeros` | 20 |
| `H_memoria` | 16 | | | |

`A_voz_pais` (44 frases, JGP-43): `letraFrase(v)` = «`<v>. Letra <v>.`» para cada forma falada
de `NAMES` e `ALT` em `assets/app.js` (á, ah, a, bê, bé, …, vê, vé). É o que o botão «ouvir
letra» do painel dos pais diz ao escolher a letra e ao testar uma forma (`falar(...)`).

**Fora do inventário — fica sempre em TTS (fallback):**

- prompts do **Começa Por…** com listas de 3–4 palavras (~91 milhões de combinações: 912 720
  nos níveis 1–2 + 89 295 360 no nível 3; inviável pré-gerar);
- frases com **nomes de jogadores** (`vez`, `menu`, `fimS`, `fimT`, `dueloVenceu`, prompts em
  modo companhia) — os nomes são livres (até 4 jogadores, `NOME_MAX=12`);
- todas as frases em **inglês** (`?lang=en`): a biblioteca é só PT-PT.

## Gerador (`tools/audio/gen_audio.py`)

Script de desenvolvimento, **nunca corre em runtime da app**. Lê o inventário, pede cada frase
ao servidor local (`POST http://192.168.1.5:8082/v1/audio/speech` com
`{model:'voxcpm2-tts', input:<frase>, response_format:'wav', voice:'dora'}`), converte para
**MP3 mono 32 kbps** com `ffmpeg` e grava em `assets/audio/pt/<sha1(frase)>.mp3`. No fim escreve
`assets/audio/pt/manifest.json` com `{ "<sha1 hex>": "<caminho relativo>" }` — chaves únicas,
lookup O(1), só para ficheiros que existem.

```bash
python3 tools/audio/gen_audio.py                 # gera o que falta (idempotente)
python3 tools/audio/gen_audio.py --limit 20      # prova rápida
python3 tools/audio/gen_audio.py --force         # refaz tudo
python3 tools/audio/gen_audio.py --voice dora    # outra voz
python3 tools/audio/gen_audio.py --workers 3 --bitrate 32k
```

Opções: `--inventory`, `--out`, `--url` (ou env `SABICHAO_TTS_URL`), `--model`, `--voice`,
`--bitrate`, `--limit`, `--force`, `--workers`. Ficheiros existentes são saltados (não vazios);
se uma frase falhar, o manifest fica sem ela e uma re-execução retoma (o jogo usa TTS nessa
frase entretanto). O relatório final dá contagem de gerados/saltados/falhados, bytes e nº de
entradas do manifest.

### Medição real

12 frases de amostra contra o VoxCPM2 já aquecido (`voxcpm2-tts`, voz `dora`): **~0,90 s/frase
em média** (média 41 caracteres → 3,12 s de áudio; RTF ~0,29). Extrapolação: 6 797 frases ≈
**1h40 de geração local, 0 €**, ≈ **5,8 h de áudio** (~1,95 GB WAV 48 kHz mono → **~86 MB em MP3
mono 32 kbps**).

### Estado atual da biblioteca

- `assets/audio/pt/manifest.json`: **6 841 entradas** (exatamente as 6 841 frases únicas do
  inventário; chaves = `sha1(frase)`, sem colisões);
- **6 841 ficheiros MP3** em `assets/audio/pt/`, **76 502 880 bytes** (~76,5 MB);
- duração estimada a 32 kbps: ~5,31 h; manifest com 738 831 bytes.
- JGP-43: +44 frases `A_voz_pais` (letraFrase) geradas com VoiceStudio/OmniVoice (~81 s).

## Integração na app (`assets/app.js`)

- No arranque, `fetch('assets/audio/pt/manifest.json')` carrega o manifest em async; se falhar
  (404, rede, `file://` sem ficheiro), `AUDIO` fica `{}` e tudo cai silenciosamente em TTS.
- `say(msg, min)` calcula o `speak` (texto depois de `[show|speak]` → speak e `{L}` → nome da
  letra) e o `sha1(speak)` (implementação síncrona em JS, porque `crypto.subtle` não existe em
  `file://` no APK). Se `AUDIO[sha1]` existir e `S.audio !== 'tts'`, toca `new Audio(url)` em
  vez de `speechSynthesis`.
- **Fallback obrigatório**: sem entrada no manifest, `error` no `Audio`, `play()` rejeitado, ou
  `S.audio === 'tts'` → caminho TTS atual (`synth.speak(fala(speak))`) sem alterar `sayId`,
  timeout nem `min`.
- A promessa de `say` resolve no `ended` do áudio, mantendo o `min` como hoje; há um timeout de
  segurança = **duração + 1 s** (via `loadedmetadata`; se a duração não for finita, estimativa
  por comprimento da frase).
- **Cancelamento**: `quiet()` faz `sayId++`, `synth.cancel()` e `pararAudio()` (pausa o
  `Audio` em curso e desliga os handlers); um novo `say` também para o áudio anterior — nunca
  há duas falas sobrepostas.
- `falar(t)` (teste de voz das letras, no painel dos pais) usa a biblioteca se a frase existir,
  com o mesmo fallback.
- Caminhos relativos (`assets/audio/pt/…`) para funcionar no APK (WebView sobre
  `http://127.0.0.1:<porta>`). No APK os MP3 + manifest vão embutidos no bundle
  (`pubspec.yaml`: `assets/web/assets/audio/pt/`); desde JGP-43 `android-app/assets/web/` tem
  os 6 841 MP3 (a 1.0.3 ainda embute 6 797 até ao rebuild do APK, card próprio).

## Opção de áudio no painel dos pais

- `S.audio` (`'lib'` por omissão | `'tts'`), validado em `limpa()` e gravado por `save()` no
  estado local (`caca-letras-v1`); não depende do idioma.
- Secção **Áudio** no `#pais`: botões `[data-audio="lib"]` («Áudio da biblioteca») e
  `[data-audio="tts"]` («Voz do aparelho (TTS)»), com `aria-pressed` marcado em `renderPais()`.
- `say()`/`falar()` consultam `S.audio` em cada fala: `'tts'` salta a biblioteca; `'lib'` usa
  o MP3 com fallback TTS. O efeito é imediato na fala seguinte.

## Service Worker (`sw.js`)

- `CACHE` sobe a cada alteração ao site: **`sabichao-v18`** na biblioteca de áudio,
  **`sabichao-v19`** com a roda dentada, a conta de adulto e a opção de áudio,
  **`sabichao-v20`** com o idioma nas definições e o idioma inicial pelo browser,
  **`sabichao-v21`** com o ranking público e as contas online (`/api/` nunca entra na cache),
  **`sabichao-v22`** com a biblioteca PT-PT regenerada (OmniVoice),
  **`sabichao-v23`** com as 44 frases `A_voz_pais` (JGP-43).
- Os 6 841 MP3 **não** entram no `ASSETS` de precache: o handler de `fetch` (cache-first)
  guarda cada ficheiro de `assets/audio/pt/` à medida que é pedido, incluindo o
  `manifest.json`. O jogo continua a abrir offline e os áudios já ouvidos ficam em cache.

## Android

`python3 android-app/tool/sync_web_assets.py` copia `assets/` recursivamente, pelo que os MP3 e
o manifest entram em `android-app/assets/web/`. Correr o sync depois de mexer no site e validar:

```bash
python3 android-app/tool/sync_web_assets.py
python3 android-app/tool/sync_web_assets.py --check   # tem de sair 0
```

O manifest e os 6 797 MP3 são também **embutidos no APK** (desde a 1.0.2): `android-app/pubspec.yaml`
declara `assets/web/assets/audio/pt/` (o Flutter só inclui diretórios listados um a um; não desce
subdirectórios). Na 1.0.3 os MP3 novos são mais curtos e o APK fica em 124 426 065 bytes
(~124,4 MB; os MP3 ficam guardados sem compressão no zip). Verificação da 1.0.3: 6 797 MP3 +
`manifest.json` no APK com CRC32/MD5 iguais aos do site, `manifest` idêntico ao do site
(6 797 chaves), `sw.js` com `CACHE` `sabichao-v22`, `flutter test` carrega o manifest e um
MP3 do `rootBundle`; detalhes em [`docs/audit/android-app-qa.md`](audit/android-app-qa.md) (JGP-42;
a 1.0.2 está no JGP-35).

## Testes (`tests/audio.spec.ts`)

15 testes × 3 viewports (mobile/tablet/desktop):

- o manifest cobre exatamente as 6 841 frases do inventário (chaves `sha1`, sem colisões) e
  todos os ficheiros existem, com tamanho > 500 bytes;
- em disco: 6 841 MP3 sem órfãos, amostra ≥20 mono 32 kbps, `docs/audio.md` com as contagens;
- as 44 frases `letraFrase` (`<v>. Letra <v>.`) para as formas faladas de `NAMES` e `ALT`
  existem no manifest e em disco (JGP-43);
- o botão «ouvir letra» do painel dos pais toca o MP3 da biblioteca e não cai no TTS;
- amostra de 24 ficheiros carrega e toca (`duration > 0.1`);
- com áudio disponível, `say` cria `Audio` com o URL certo e **não** chama `speechSynthesis`;
- frase fora do manifest (nome de jogador) cai em `speechSynthesis`;
- manifest abortado / `play()` rejeitado / erro do ficheiro (`onerror`) / `S.audio === 'tts'`
  caem em `speechSynthesis`;
- `quiet()` para o áudio em curso e não sobrepõe falas;
- o service worker guarda um MP3 em cache on-demand (`caches.match` depois de o pedir);
- ronda com áudio só faz pedidos same-origin e o SW `sabichao-v23` guarda o MP3 on-demand;
- axe 0 violações e 0 erros de consola no início e num jogo (relatórios em
  `docs/audit/axe-playwright-audio-{home,jogo}-<viewport>.json`).

`tests/helpers.ts` `stubVoz()` também faz `window.Audio` falhar (`play()` rejeitado): os testes
antigos verificam o caminho TTS/legenda e têm de cair no `synth.speak`. Os testes da biblioteca
registam o seu próprio stub de `Audio` depois de `stubVoz`, que prevalece.

Para correr só estes testes:

```bash
env -u PYTHONPATH npx playwright test tests/audio.spec.ts
```

## Como regenerar (ex.: mudar textos ou voz)

1. Atualizar `tools/audio/phrases_pt.json` (frases únicas, depois de resolver `[show|speak]` e
   `{L}`).
2. **VoiceStudio (PT-PT, o caminho certo):** `vs_gpu.py --lease 300 with -- python3 tools/audio/gen_audio_omnivoice.py --workers 2`
   (idempotente: só gera os ficheiros que faltam; usar `--force` para refazer; o manifest é
   reescrito no fim; progresso em `~/.hermes/cache/scratch/sabichao-omni-progress.json`).
   Requer GPU: o `vs_gpu.py with` para o llama-swap e arranca o VoiceStudio (≈2 h para 6 841).
   O antigo `gen_audio.py` (llama-swap `voxcpm2-tts`) **só serve para pt-BR** — não usar para PT-PT.
3. Confirmar o manifest e os ficheiros: `python3 tools/audio/gen_audio_omnivoice.py` sem trabalho
   pendente imprime a contagem final.
4. Subir `CACHE` em `sw.js` se a biblioteca mudou de forma visível (frases novas/regravadas).
5. `python3 android-app/tool/sync_web_assets.py` e `--check` (o APK embute a biblioteca — rebuild
   do APK se a biblioteca mudou).
6. QA: `env -u PYTHONPATH npx playwright test tests/audio.spec.ts` e a suite completa.

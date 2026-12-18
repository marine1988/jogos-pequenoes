# Biblioteca de áudio (PT-PT e EN) + fallback TTS

O Sabichão fala por defeito com uma **biblioteca de áudio gravada** (gerada fora do jogo,
custo 0): em PT-PT voz **OmniVoice** no VoiceStudio (`dora`, `language="Portuguese (Portugal)"`)
em `assets/audio/pt/`; em inglês (`?lang=en`) voz **Edge TTS `en-GB-SoniaNeural`** em
`assets/audio/en/`. O `speechSynthesis` do aparelho
continua a existir como **fallback**: quando a frase não está na biblioteca, o ficheiro não
carrega/toca, ou o modo é «voz do aparelho» (`S.audio === 'tts'`), a fala volta ao TTS nativo
exatamente como antes.

> **Nota (17/Dez):** a primeira geração PT-PT usou `voxcpm2-tts` do llama-swap (`gen_audio.py`), que
> **não tem opção de idioma** e saía **pt-BR**. A biblioteca PT-PT foi regenerada com
> `gen_audio_omnivoice.py` (VoiceStudio/OmniVoice + `Portuguese (Portugal)`). Não voltar a usar
> o `gen_audio.py` para PT-PT.
>
> **Nota (18/Dez, JGP-47):** a biblioteca EN foi gerada com `gen_audio_edge.py`
> (Edge TTS `en-GB-SoniaNeural`), escolhida entre OmniVoice clonado com referência EN (Sonia) e
> Edge TTS — ver [Biblioteca EN](#biblioteca-en-inglês-jgp-47).

Nada é pedido a APIs externas em runtime: o jogo só lê ficheiros estáticos do próprio site
(`assets/audio/<idioma>/<sha1>.mp3` + manifests), tal como os restantes assets. Desde o JGP-44 a app
**não descarrega o manifest completo no arranque**: carrega `manifest.comum.json` (pequeno) e
só pede `manifest.<jogo>.json` quando um jogo abre — ver [Manifest por jogo](#manifest-por-jogo-jgp-44).

## Inventário PT (`tools/audio/phrases_pt.json`)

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
  modo companhia) — os nomes são livres (até 4 jogadores, `NOME_MAX=12`).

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
  inventário; chaves = `sha1(frase)`, sem colisões); **738 831 bytes** — é o manifest completo,
  usado por QA/compatibilidade, e **nunca é pedido pela app** (ver abaixo);
- **6 841 ficheiros MP3** em `assets/audio/pt/`, **76 502 880 bytes** (~76,5 MB);
- duração estimada a 32 kbps: ~5,31 h.
- JGP-43: +44 frases `A_voz_pais` (letraFrase) geradas com VoiceStudio/OmniVoice (~81 s).
- JGP-44: manifest dividido em **15 parciais** — `manifest.comum.json` (62 entradas, 6 699 bytes)
  + um `manifest.<jogo>.json` por jogo (ver tabela abaixo; união == manifest completo).

## Biblioteca EN (inglês) (JGP-47)

Em inglês (`?lang=en`) a biblioteca é um espelho da PT-PT em `assets/audio/en/`: 17 categorias,
**7 479 entradas**, **7 432 frases únicas** (47 frases repetidas entre categorias, já depois de
deduplicar dentro de cada categoria), voz sintetizada fora do jogo — nada muda em
runtime (o jogo continua a ler só ficheiros estáticos do próprio site, e o fallback TTS é o
mesmo).

| Categoria | EN | PT | Porquê |
| --- | ---: | ---: | --- |
| `A_fixas` | 18 | 18 | iguais |
| `A_voz_pais` | 54 | 44 | EN tem 26 letras em `NAMES` e 28 formas em `ALT` |
| `B_letras` | 1 293 | 965 | 171 palavras EN (vs 127 PT): 171×7 + 24×4 |
| `C_juntar` | 387 | 325 | mais itens: P2 19 (vs 17), P3 18 (vs 9), LW 25 (vs 22) |
| `D_contar` | 482 | 482 | iguais (1–20 × 11 objetos) |
| `E_numeros` | 1 108 | 1 108 | iguais |
| `F_somar` | 587 | 600 | sem género: `sNo` 10 (vs 20), demos `ds2` 3 (vs 5) e `ds3` 1 (vs 2) |
| `G_mais` | 1 716 | 1 716 | iguais |
| `H_memoria` | 16 | 16 | iguais |
| `I_formas` | 35 | 35 | iguais |
| `J_palmas` | 515 | 515 | iguais |
| `K_comeca` | 142 | 116 | 71 palavras EN (vs 58 PT) × 2 |
| `L_rimar` | 630 | 392 | 30 conjuntos EN (vs 20), 6 permutações × `no`+`mesmo` |
| `M_ler` | 62 | 76 | mais repetições de `ok`/leitura lenta entre níveis EN |
| `N_pontinhos` | 21 | 21 | iguais |
| `O_falta` | 393 | 393 | iguais |
| `Z_numeros` | 20 | 20 | iguais |

**Inventário (`tools/audio/phrases_en.json`)**: gerado por
`node tools/audio/build_inventory.mjs` — o script extrai `packPT()`/`packEN()` de
`assets/app.js` num sandbox Node (`vm`) e enumera as mesmas chamadas a `m.*`/`ui.*` que os jogos
e as demonstrações fazem (resolve `[mostra|fala]` → fala e `{L}` → nome da letra, e deduplica
por categoria). Antes de escrever o EN, **confirma que reproduz exatamente o `phrases_pt.json`**
(mesmas 17 categorias, 6 842 entradas, 6 841 frases únicas) — se não, sai 1. `--check` valida sem
escrever. Os textos EN usam o `ladybird`/`en-GB` do pack `id:'en'` (o mesmo que `P.fala='en-GB'`).

### Escolha da voz EN (2–3 opções, Whisper + amostras)

Amostra fixa de 12 frases EN (curtas, números, letras, rimas, `Let's`, `shh`), sintetizadas e
transcritas com `faster-whisper large-v3` (int8 CPU) e comparadas com a frase original
(difflib ratio e WER por palavras); amostras e JSONs em
`~/.hermes/profiles/coder/cache/scratch/jgp47_en_test/` (`edge/<voz>/*.mp3`, `omni/*.mp3`,
`edge-results.json`, `omni-results.json`, `ref_en.{wav,mp3,txt}`):

| Opção | Ratio médio | WER médio | Quase-iguais (≥0,9) | Custo |
| --- | ---: | ---: | ---: | --- |
| Edge TTS `en-GB-SoniaNeural` | 0,977 | 0,093 | 11/12 | 0 GPU; ~1,3 s/frase sequencial, **9,2–9,7 frases/s com 16 em paralelo** |
| Edge TTS `en-GB-RyanNeural` | 0,976 | 0,086 | 11/12 | idem |
| Edge TTS `en-GB-HollieNeural` | 0,970 | 0,106 | 11/12 | idem |
| Edge TTS `en-GB-OliverNeural` | 0,976 | 0,086 | 11/12 | idem |
| Edge TTS `en-US-AnaNeural` | 0,962 | 0,139 | 10/12 | idem (voz infantil en-US, fora do British English) |
| OmniVoice + ref EN (Sonia, 12,5 s) | 0,979 | 0,072 | 11/12 | **~1,0 s/frase** GPU exclusive (VoiceStudio/llama-swap parado); ~2 h |

**Escolha: Edge TTS `en-GB-SoniaNeural`.** É uma voz neural nativa en-GB (feminina, clara,
adequada a miúdos e coerente com a voz PT-PT), com qualidade de transcrição equivalente à
melhor alternativa (0,977 vs 0,979 de ratio; a diferença é ruído de ASR) e geração em ~13 min
sem ocupar a GPU/parar o llama-swap. O OmniVoice clonado exigia 2 h de GPU exclusiva e clonava
uma referência já sintética (duplo TTS→clonagem), sem ganho de qualidade. O `edge-tts
--list-voices` desta máquina lista só `Hollie`/`Oliver` como en-GB, mas `Sonia`/`Ryan` continuam
a sintetizar ficheiros distintos (verificado por sha1 e Whisper); os MP3 ficam no repo, por isso
uma futura regeneração só depende da voz continuar disponível (se não estiver, `Hollie` é o
substituto direto). O Edge TTS é usado **só no build** — em runtime nada sai do site.

**Gerador (`tools/audio/gen_audio_edge.py`)**: lê o inventário (`--inventory`), salta ficheiros
existentes (`--force` para refazer), corre `--workers 16` pedidos `edge-tts` em paralelo,
converte cada um com `ffmpeg` para **MP3 mono 48 kHz 32 kbps** com `loudnorm -16 LUFS` (igual ao
PT) e reescreve `manifest.json` com `{ "sha1(frase)": "assets/audio/en/<sha1>.mp3" }`. É
idempotente e retomável (progresso em `~/.hermes/cache/scratch/sabichao-edge-en-progress.json`).

```bash
uv run --with edge-tts python tools/audio/gen_audio_edge.py \
  --inventory tools/audio/phrases_en.json --out assets/audio/en --workers 16
```

### Estado atual da biblioteca EN

- `assets/audio/en/manifest.json`: **7 432 entradas**, **802 659 bytes** (chaves = sha1 das
  frases únicas EN, sem colisões);
- **7 432 MP3** em `assets/audio/en/`, **134 008 800 bytes** (~134,0 MB), mono 48 kHz 32 kbps,
  durações da amostra 1,87–9,10 s (~9,3 h de áudio);
- geração real: **7 432 gerados, 0 falhados, 777,1 s (~13,0 min)** a 9,7 frases/s (16 workers);
- 15 parciais em `assets/audio/en/` (mesma partição do PT, `split_manifest.py` com
  `--inventory tools/audio/phrases_en.json --manifest assets/audio/en/manifest.json --out assets/audio/en`):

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

  O comum EN tem 94 entradas (`A_fixas` + `A_voz_pais` + 22 frases partilhadas; ex.:
  `A. Letter A.`).

## Manifest por jogo (JGP-44)

O manifest completo PT tinha **738 831 bytes** (195 KB gzip) e era descarregado **inteiro no
arranque**, antes de qualquer jogo. Agora é uma **partição** pelas categorias do inventário,
que correspondem 1-a-1 aos jogos (`tools/audio/split_manifest.py`, idempotente). A mesma
partição (e o mesmo script, com `--inventory`/`--manifest`/`--out`) é aplicada ao EN — os 15
parciais EN estão na tabela da [Biblioteca EN](#biblioteca-en-inglês-jgp-47).

| Parcial | Categorias do inventário | Entradas | Bytes |
| --- | --- | ---: | ---: |
| `manifest.comum.json` | `A_fixas`, `A_voz_pais` + partilhadas (`Cada número diz quantas coisas há.`) | 62 | 6 699 |
| `manifest.letras.json` | `B_letras` | 965 | 104 223 |
| `manifest.juntar.json` | `C_juntar` | 325 | 35 103 |
| `manifest.contar.json` | `D_contar` | 482 | 52 059 |
| `manifest.numeros.json` | `E_numeros` + `Z_numeros` | 1 127 | 121 719 |
| `manifest.mais.json` | `G_mais` | 1 716 | 185 331 |
| `manifest.somar.json` | `F_somar` | 600 | 64 803 |
| `manifest.memoria.json` | `H_memoria` | 16 | 1 731 |
| `manifest.formas.json` | `I_formas` | 35 | 3 783 |
| `manifest.palmas.json` | `J_palmas` | 515 | 55 623 |
| `manifest.comeca.json` | `K_comeca` | 116 | 12 531 |
| `manifest.rimar.json` | `L_rimar` | 392 | 42 339 |
| `manifest.ler.json` | `M_ler` | 76 | 8 211 |
| `manifest.pontinhos.json` | `N_pontinhos` | 21 | 2 271 |
| `manifest.falta.json` | `O_falta` | 393 | 42 447 |

- **Partição, não cópia**: cada chave `sha1` fica exatamente num parcial; a união dos 15 ==
  `manifest.json` (6 841 chaves). Uma frase que apareça em mais de uma categoria vai para o
  `comum` (não se repete nos jogos) para estar sempre disponível quando qualquer jogo abre.
- **Decisão:** `manifest.json` completo **mantém-se** em `assets/audio/pt/` como artefacto de
  QA/compatibilidade (testes, scripts antigos, `gen_audio*.py` continuam a escrevê-lo). A app
  deixou de o pedir: no arranque só pede `manifest.comum.json`; cada jogo pede o seu quando abre.
- Script: `python3 tools/audio/split_manifest.py` (escreve os 15 parciais; só reescreve quando
  muda) e `--check` (sai 1 se algum parcial faltar ou estiver desatualizado — corre nos testes).
  Teste Python: `python3 -m unittest discover -s tools/audio -p 'test_*.py'` (5 testes).
- Medição real (Playwright, Chromium, `locale=pt-PT`, home + abrir letras):

  | Momento | Antes (JGP-43) | Depois (JGP-44) |
  | --- | ---: | ---: |
  | Arranque (pedidos do site) | 6 pedidos, **1 083 482 B** | 6 pedidos, **352 708 B** |
  | Manifest no arranque | `manifest.json` **738 831 B** | `manifest.comum.json` **6 699 B** |
  | Abrir «Caça às Letras» | 0 B (já tudo descarregado) | `manifest.letras.json` **104 223 B** |
  | 1.ª frase do jogo (rede lenta) | caía em TTS se o manifest não chegasse | espera até 800 ms pelo manifest e toca MP3 |

  Ou seja, **−730 774 B (−67,4 %)** no arranque (−732 132 B só de manifest). O manifest de cada
  jogo fica em cache do service worker (on-demand) depois de aberto.

## Integração na app (`assets/app.js`)

- **Carregamento por jogo (JGP-44)** e **por idioma (JGP-47)**: `loadManifest(nome)` pede
  `assets/audio/<LANG>/manifest.<nome>.json` uma única vez (chave `idioma|nome`, promessa em cache
  em `MANIFESTS`) e junta as entradas em `AUDIO` (mapa `sha1 → caminho`) **só do idioma ativo**.
  No arranque carrega `comum`; `chooseGame()`, `startGame()` e `startCompanhia()` chamam
  `loadManifest(jogo)`. `setLang()` chama `trocaIdiomaAudio()`: para o áudio/prefetch em curso,
  limpa `AUDIO` e repõe-no a partir de `MANIFEST_RAW` do novo idioma (ou pede o `comum` desse
  idioma); os parciais já carregados não se repetem ao voltar atrás, e respostas fora de tempo de
  outro idioma não poluem `AUDIO`. O prefetch usa `MANIFEST_RAW[idioma|jogo]`.
- `manifestReady(jogo)` devolve a promessa de `comum` + `jogo` com **timeout curto de 800 ms**
  (`MANIFEST_TIMEOUT`): resolve sempre (true/false), nunca rejeita. `manifestPronto(jogo)` é o
  atalho síncrono quando os dois já estão em memória (mantém o comportamento síncrono antigo).
- `say(msg, min)` calcula o `speak` (texto depois de `[show|speak]` → speak e `{L}` → nome da
  letra) e o `sha1(speak)` (implementação síncrona em JS, porque `crypto.subtle` não existe em
  `file://` no APK). **Espera por `manifestReady(G.game)` antes de escolher a fonte**: se
  `AUDIO[sha1]` existir e `S.audio !== 'tts'`, toca `new Audio(url)`; senão (frase fora do
  manifest carregado, manifest do jogo ainda não chegou em 800 ms, ou falhou) cai em
  `synth.speak(fala(speak))` sem falhar. É isto que evita a corrida que fazia a 1.ª frase de um
  jogo cair no TTS em rede lenta.
- Se um jogo não foi aberto, o seu manifest não está em `AUDIO` e uma frase só desse jogo cai
  em TTS (verificado nos testes). Se o manifest chegar depois do timeout, fica carregado para
  as falas seguintes.
- **Fallback obrigatório**: sem entrada no manifest carregado, `error` no `Audio`, `play()`
  rejeitado, ou `S.audio === 'tts'` → caminho TTS atual (`synth.speak(fala(speak))`) sem
  alterar `sayId`, timeout nem `min`.
- A promessa de `say` resolve no `ended` do áudio, mantendo o `min` como hoje; há um timeout de
  segurança = **duração + 1 s** (via `loadedmetadata`; se a duração não for finita, estimativa
  por comprimento da frase).
- **Cancelamento**: `quiet()` faz `sayId++`, `synth.cancel()` e `pararAudio()` (pausa o
  `Audio` em curso e desliga os handlers); um novo `say` também para o áudio anterior — nunca
  há duas falas sobrepostas.
- `falar(t)` (teste de voz das letras, no painel dos pais) usa o `AUDIO` já carregado (as
  frases `letraFrase` estão no `comum`, carregado no arranque) com o mesmo fallback TTS; não
  espera (é síncrono).
- Caminhos relativos (`assets/audio/pt/…`) para funcionar no APK (WebView sobre
  `http://127.0.0.1:<porta>`). Em `file://` sem `fetch`, `loadManifest` falha em silêncio
  (`.catch(()=>false)`) e tudo cai em TTS. No APK os MP3 + todos os manifests vão embutidos no
  bundle (`pubspec.yaml`: `assets/web/assets/audio/pt/` e `assets/web/assets/audio/en/`, que
  incluem os `manifest.*.json`); desde JGP-43 `android-app/assets/web/` tem os 6 841 MP3 PT (e
  desde JGP-47 os 7 432 MP3 EN) — o APK 1.0.4 (JGP-49) já embute as duas bibliotecas atuais (a
  1.0.3 embutia 6 797 PT e nenhum EN).

## Opção de áudio no painel dos pais

- `S.audio` (`'lib'` por omissão | `'tts'`), validado em `limpa()` e gravado por `save()` no
  estado local (`caca-letras-v1`); não depende do idioma.
- Secção **Áudio** no `#pais`: botões `[data-audio="lib"]` («Áudio da biblioteca») e
  `[data-audio="tts"]` («Voz do aparelho (TTS)»), com `aria-pressed` marcado em `renderPais()`.
- `say()`/`falar()` consultam `S.audio` em cada fala: `'tts'` salta a biblioteca; `'lib'` usa
  o MP3 com fallback TTS. O efeito é imediato na fala seguinte.

## Velocidade da fala e mudo (JGP-46)

- `S.velocidade`: `'normal'` (por omissão) | `'devagar'`, validado em `limpa()` e persistido em
  `localStorage`. «Devagar» aplica **`playbackRate = 0.8`** ao `Audio` da biblioteca
  (`velocidadeAudio()`) e **`u.rate = 0.85 × 0.8 = 0.68`** ao TTS (`fala()`); «normal» mantém
  `1×` e `0.85`. O timeout de segurança do `say()` passa a dividir a duração pela velocidade
  (`d / 0.8 + 1 s`) para não cortar um MP3 lido devagar. Vale em `say()` e `falar()`.
- `S.mudo`: `true|false` (por omissão `false`). Quando está ligado, `say()` e `falar()` não
  criam `Audio` nem chamam `speechSynthesis`; `say()` mantém a legenda (`#legenda`) e a região
  `aria-live` (`#vivo`) e resolve no `min` (como o caminho TTS), e `quiet()` continua a parar
  qualquer áudio em curso ao ligar o mudo.
- UI: no `#pais` (secção **Áudio**) há o grupo segmentado `#velSeg` (`[data-vel="normal"]` /
  `[data-vel="devagar"]`, `aria-pressed`, `aria-label` «Velocidade da fala» / «Speech speed») e
  o botão `#mudoBtn` (`[data-mudo]`, `Silenciar` / `Mute`, `aria-pressed`, `aria-label`
  «Silenciar o som e a voz» / «Mute sound and voice»). No topo do ecrã do jogo (#jogo) existe
  ainda o botão redondo `#mudoJogo` (`[data-mudo]`, ícone `#i-mudo`, 52×52 / 44×44, ao lado de
  `#ajuda`), com o mesmo estado `S.mudo` sincronizado com o painel; ambos os botões são
  `<button>` nativos, por isso Enter/Espaço alternam e o foco visível mantém-se.
- Testes: `tests/audio.spec.ts` (4 testes novos: `playbackRate`/`rate` em `say()` e `falar()`,
  mudo em `say()`/`falar()` com legenda, `aria-live` e resolução no `min`) e
  `tests/parents.spec.ts` (2 testes novos: UI PT/EN, `aria-pressed`, teclado, persistência e
  efeito real; botão do jogo ≥44 px sincronizado com o painel). `tests/helpers.ts` `stubVoz()`
  regista agora `u.rate` (`taxas()`).

## Service Worker (`sw.js`)

- Duas caches: **`CACHE`** (`sabichao-vN`) só com a casca versionada (HTML/CSS/JS/fontes/ícones
  e `manifest.comum.json`) e **`sabichao-audio`** (JGP-45) para a biblioteca de áudio
  (`/assets/audio/…`, conteúdo endereçado por sha1, imutável). `CACHE` sobe a cada alteração ao
  site: **`sabichao-v18`** na biblioteca de áudio, **`sabichao-v19`** com a roda dentada, a conta
  de adulto e a opção de áudio, **`sabichao-v20`** com o idioma nas definições e o idioma inicial
  pelo browser, **`sabichao-v21`** com o ranking público e as contas online (`/api/` nunca entra
  na cache), **`sabichao-v22`** com a biblioteca PT-PT regenerada (OmniVoice),
  **`sabichao-v23`** com as 44 frases `A_voz_pais` (JGP-43), **`sabichao-v24`** com os manifests
  por jogo (`manifest.comum.json` entra no `ASSETS` de precache, 6 699 B; os
  `manifest.<jogo>.json` e os MP3 ficam em cache on-demand), **`sabichao-v25`** com a cache de
  áudio persistente e o prefetch do jogo (JGP-45), **`sabichao-v26`** com a velocidade da fala
  e o botão de silenciar (JGP-46) e **`sabichao-v27`** com a biblioteca EN (`manifest.comum.json`
  EN também entra no `ASSETS` de precache; JGP-47).
- No `activate`, as versões antigas de `CACHE` são apagadas, mas **`sabichao-audio` nunca é**;
  o áudio que estava nas caches versionadas antigas (v24 e anteriores guardavam os MP3 na cache
  de casca) é copiado para `sabichao-audio` antes de a cache velha ser apagada.
- Os 6 841 MP3 PT e os 7 432 MP3 EN **não** entram no `ASSETS` de precache: o handler de `fetch` (cache-first)
  procura primeiro em `sabichao-audio` e depois na `CACHE` de casca (compatibilidade), e guarda
  as respostas 200 inteiras do site em `sabichao-audio` (áudio) ou em `CACHE` (casca). O
  elemento `<audio>` pede com `Range`: se não estiver em cache, o SW vai à rede **sem `Range`**
  (um 206 parcial não entra no Cache Storage) e guarda o 200. `/api/` nunca é intercetado nem
  guardado. O jogo continua a abrir offline (com o comum em precache) e o áudio ouvido fica em
  cache mesmo depois de bumps de `CACHE`.
- **Prefetch ao entrar num jogo (JGP-45):** depois de o `manifest.<jogo>.json` chegar,
  `prefetchJogo(jogo)` em `assets/app.js` pede em fundo os MP3 desse manifest com `fetch(url)`
  (sem `Range`), 3 em paralelo e arranque por `requestIdleCallback` (fallback `setTimeout`); o
  SW guarda-os em `sabichao-audio`. Não bloqueia o jogo nem o `min` de `say()`, falhas são
  ignoradas, para quando o jogo fecha (`goHome`/`chooseGame`/`openModo`/`openRanking`/`abrirOnb`)
  ou se abre outro jogo, e não corre com `navigator.connection.saveData` ou `effectiveType`
  `2g`/`slow-2g`.

## Android

`python3 android-app/tool/sync_web_assets.py` copia `assets/` recursivamente, pelo que os MP3
(PT e EN) e os manifests entram em `android-app/assets/web/`. Correr o sync depois de mexer no
site e validar:

```bash
python3 android-app/tool/sync_web_assets.py
python3 android-app/tool/sync_web_assets.py --check   # tem de sair 0
```

As **duas bibliotecas** (PT e EN) e os seus manifests são **embutidas no APK**: o
`android-app/pubspec.yaml` declara `assets/web/assets/audio/pt/` (desde a 1.0.2) **e
`assets/web/assets/audio/en/`** (desde o JGP-47), porque o Flutter só inclui diretórios listados
um a um e não desce subdirectórios. O sync do JGP-47 copiou o site inteiro: **14 317 ficheiros,
214 038 733 bytes** (PT + EN, manifests incluídos), `--check` OK.

**APK 1.0.4 (JGP-49, 2026-12-18):** `dist/sabichao-android-1.0.4.apk`, **261 549 003 bytes**
(~261,5 MB), sha256 `4404bb4e4944f79dee6dc6140421aa808d07cd824ce8d3f7e0abcc53f1ee93ea` — é o
primeiro APK com as duas bibliotecas atuais: **6 841 MP3 PT** (76 502 880 B) + **16 JSON PT** e
**7 432 MP3 EN** (134 008 800 B) + **16 JSON EN**, todos com CRC32 no ZIP e MD5/SHA-256 iguais
aos do site e guardados sem compressão; `manifest.json` PT (738 831 B, 6 841 chaves) e EN
(802 659 B, 7 432 chaves) idênticos aos do site; `sw.js` com `CACHE` `sabichao-v27`; os
**14 317 ficheiros web** do APK iguais byte a byte ao site (0 em falta, 0 extra, 0 diferenças);
`flutter test` **39 passed** (inclui o teste novo da biblioteca EN: manifest 7 432, `comum` 94,
`letras` 1 247 e um MP3 EN lido do `rootBundle`). A 1.0.3 ainda tinha 6 797 MP3 PT e nenhum MP3
EN (`sw.js` `sabichao-v22`, 124 426 065 B). Verificação detalhada (comandos, `aapt2`,
`apksigner`, hashes): [`docs/audit/android-app-qa.md`](audit/android-app-qa.md) — secções JGP-49
(1.0.4), JGP-42 (1.0.3) e JGP-35 (1.0.2).

## Testes (`tests/audio.spec.ts`)

**37 testes** × 3 viewports (mobile/tablet/desktop) — JGP-44 acrescentou 6, JGP-45 acrescentou 4,
JGP-46 acrescentou 4 e JGP-47 acrescentou 8 (2 estáticos EN + 6 de app EN):

- o manifest comum cobre exatamente as 6 841 frases do inventário (chaves `sha1`, sem colisões) e
  todos os ficheiros existem, com tamanho > 500 bytes;
- **manifests por jogo (JGP-44)**: 15 parciais = 14 jogos + comum; cada parcial tem as frases
  exatas das suas categorias (menos comuns); nenhuma chave repetida; união == `manifest.json`
  completo; `split_manifest.py --check` sai 0;
- **arranque**: só é pedido `manifest.comum.json` (6 699 B, < 10 KB), nunca o `manifest.json`
  completo nem manifests de jogos; `AUDIO` tem exatamente as 62 entradas comuns;
- **`manifestReady('letras')`** carrega só o manifest desse jogo (comum + letras, sem somar);
- **abrir letras com manifest atrasado 300 ms** espera por ele e a 1.ª frase toca o MP3 do
  jogo, sem cair em TTS;
- **manifest do jogo acima de 800 ms**: a 1.ª frase cai em TTS sem falhar, o jogo continua e o
  manifest que chega tarde fica carregado;
- **frase de jogo não carregado** (exclusiva do somar, só o comum em memória) cai em TTS;
- `sem manifest comum` (pedido abortado) cai em `speechSynthesis`;
- em disco: 6 841 MP3 sem órfãos (e só `manifest.json`/`manifest.<nome>.json` como JSON),
  amostra ≥20 mono 32 kbps, `docs/audio.md` com as contagens;
- as 44 frases `letraFrase` (`<v>. Letra <v>.`) para as formas faladas de `NAMES` e `ALT`
  existem no manifest e em disco (JGP-43);
- o botão «ouvir letra» do painel dos pais toca o MP3 da biblioteca e não cai no TTS;
- amostra de 24 ficheiros carrega e toca (`duration > 0.1`);
- com áudio disponível, `say` cria `Audio` com o URL certo e **não** chama `speechSynthesis`;
- frase fora do manifest (nome de jogador) cai em `speechSynthesis`;
- `play()` rejeitado / erro do ficheiro (`onerror`) / `S.audio === 'tts'` caem em
  `speechSynthesis`;
- `quiet()` para o áudio em curso e não sobrepõe falas;
- o service worker guarda um MP3 em cache on-demand (`caches.match` depois de o pedir);
- **prefetch (JGP-45)**: entrar num jogo (`formas`, 35 frases) pede em fundo exatamente os MP3
  do seu manifest (fetch sem `Range`), sem pedidos externos e sem bloquear a ronda; sair do jogo
  (`goHome`) para os pedidos; com `saveData` ou `effectiveType: '2g'` não há prefetch (com `4g`
  há); offline depois do prefetch, um elemento `<audio>` real carrega uma frase do jogo a partir
  da cache (`duration > 0.1`);
- **velocidade e mudo (JGP-46)**: «devagar» aplica `playbackRate = 0.8` no MP3 e `u.rate = 0.68`
  no TTS em `say()` e `falar()`; «normal» repõe `1×` e `0.85`; com `S.mudo` `say()` não cria
  `Audio` nem chama `speechSynthesis`, mantém legenda e `aria-live` e resolve no `min`; `falar()`
  também não toca nada;
- ronda com áudio só faz pedidos same-origin, o SW `sabichao-v27` guarda o MP3 na cache de
  áudio, e o `manifest.json` completo nunca é pedido;
- **EN (JGP-47)**: inventário 7 479 entradas / 7 432 únicas, manifest EN == sha1 das frases,
  15 parciais EN que particionam o manifest (`split_manifest.py --check` com `--inventory` EN
  sai 0), `letraFrase` EN (`A. Letter A.`, `ay. Letter ay.`, `zed. Letter zed.`) presentes; em
  disco 7 432 MP3 EN sem órfãos, amostra ≥20 mono 48 kHz 32 kbps (1,87–9,10 s); `?lang=en` só
  pede `assets/audio/en/manifest.comum.json` no arranque e `say('Well done!')` toca o MP3 EN
  (sem TTS); abrir letras em EN com manifest atrasado 300 ms espera e toca MP3 EN (nenhum pedido
  PT); mudar PT↔EN nas definições limpa `AUDIO` e troca a biblioteca sem recarregar; frase EN
  fora do manifest cai em TTS; prefetch em EN pede os MP3 EN sem `Range`/same-origin; axe 0
  violações em EN (início e jogo);
- axe 0 violações e 0 erros de consola no início e num jogo (relatórios em
  `docs/audit/axe-playwright-audio-{home,jogo}-<viewport>.json`, mais os novos
  `axe-playwright-audio-en-{home,jogo}-<viewport>.json`).

`tests/pwa.spec.ts` cobre o próprio `sw.js` (JGP-45, harness Node `tests/sw-harness.ts` que corre
o ficheiro real com Cache Storage/`fetch` simulados, 3 testes novos): bump de `CACHE` entre duas
versões (v27→v28→v29) preserva `sabichao-audio`, migra o áudio que estava nas caches de casca
antigas e apaga-as; `Range` pede o ficheiro inteiro sem `Range`, guarda o 200 em
`sabichao-audio`, serve cache-first; um 206 parcial não é guardado; uma entrada antiga na
`CACHE` de casca continua a ser servida; `/api/` não é intercetado. O precache da casca inclui
os dois manifest comum (PT e EN).

Os testes que atrasam/abortam manifests usam `test.use({ serviceWorkers: 'block' })`: com o SW
a controlar a página, `page.route` não vê os pedidos que ele faz (cache-first).

`tests/helpers.ts` `stubVoz()` também faz `window.Audio` falhar (`play()` rejeitado): os testes
antigos verificam o caminho TTS/legenda e têm de cair no `synth.speak`. Os testes da biblioteca
registam o seu próprio stub de `Audio` depois de `stubVoz`, que prevalece.

Para correr só estes testes:

```bash
env -u PYTHONPATH npx playwright test tests/audio.spec.ts
```

## QA de conteúdo por ASR (JGP-48)

Verificação automática do **conteúdo** dos MP3 PT-PT com `faster-whisper large-v3` (int8, CPU)
empacotado em janelas de ~29 s com alinhamento DP dos segmentos. Relatório completo:
[`docs/audit/audio-asr-qa-2026-12-17.md`](audit/audio-asr-qa-2026-12-17.md) (transcrições por
MP3 em `docs/audit/audio-asr-2026-12-17.jsonl`, 6 841 linhas — reaproveitáveis).

- **Resultado (18/Dez):** 5 966 OK (87,2 %, similaridade ≥ 0,90), 779 SUSPEITO (11,4 %), 96 VAZIO
  (1,4 %); média normalizada 0,966. Nada foi apagado nem regravado.
- O que domina os SUSPEITO é ruído de ASR, não erro de áudio: paráfrases/números por extenso
  («dezoito» ⇄ `18`, `treze` → `três`/`3` em 16 de 66 clips com um só «treze») e nomes de letras.
- **VAZIO é sistemático em sílabas isoladas** (`C_juntar`: 46 dos 96) e em números soltos
  (`Z_numeros`: 9) — o ASR não valida clips de ~1 s, incluindo o «vé»/«vê» (ficaram VAZIO, não
  «Obrigado»). Para esses a verificação tem de ser escuta humana. `A_voz_pais` (voz clonada) só
  tem 50 % de OK — limitação da normalização em nomes de letras, não necessariamente do áudio.
- **Risco conhecido do limiar:** erros de palavra mínima passam como OK (similaridade ≥ 0,90).
  78 clips coincidem com a frase de outro clip; a maioria é benigna, mas `Junta as letras para
  escrever uva.` → «…ovo.» (0,94) e `Aí diz ba.` → «vá» (0,93) ficam para escuta amostral.
- **Ferramenta:** `tools/audio/asr_qa.py` — `run` transcreve (precisa de venv com `faster-whisper`;
  retomável), `relabel` recalcula `text/cat/ratio/cls` a partir do inventário sem voltar a correr
  o ASR, `report` gera o Markdown (`--ve`/`--notes` para as secções editadas à mão).
  ⚠️ Corrigido em 18/Dez: o mapeamento `sha1 → texto/categoria` usava o texto do último clip da
  janela para todos os clips (`by_h` apanhava `s`/`cat` do loop exterior) — o `relabel` repara
  jsonl antigos. O relatório lista top 100 suspeitos + top 60 «quase OK» + os VAZIO.
- **Proposta em aberto:** escuta amostral dos piores suspeitos de frase completa e dos casos de
  palavra mínima antes de decidir se algum MP3 precisa de regravação.

## Como regenerar (ex.: mudar textos ou voz)

1. **Inventário**: `node tools/audio/build_inventory.mjs` regenera
   `tools/audio/phrases_en.json` a partir do pack `id:'en'` e valida que o PT sai igual a
   `phrases_pt.json` (para PT, editar `phrases_pt.json` à mão ou atualizar o gerador se o pack
   PT mudar; `--check` falha se o EN estiver desatualizado).
2. **VoiceStudio (PT-PT, o caminho certo):** `vs_gpu.py --lease 300 with -- python3 tools/audio/gen_audio_omnivoice.py --workers 2`
   (idempotente: só gera os ficheiros que faltam; usar `--force` para refazer; o manifest é
   reescrito no fim; progresso em `~/.hermes/cache/scratch/sabichao-omni-progress.json`).
   Requer GPU: o `vs_gpu.py with` para o llama-swap e arranca o VoiceStudio (≈2 h para 6 841).
   O antigo `gen_audio.py` (llama-swap `voxcpm2-tts`) **só serve para pt-BR** — não usar para PT-PT.
3. **EN (JGP-47):** `uv run --with edge-tts python tools/audio/gen_audio_edge.py --inventory
   tools/audio/phrases_en.json --out assets/audio/en --workers 16` (idempotente, retomável,
   ~13 min a 16 workers; `--force` refaz; `--voice en-GB-HollieNeural` se a Sonia desaparecer).
   Confirmar contagens: `python3 tools/audio/gen_audio_edge.py` sem trabalho pendente imprime o
   total de MP3/bytes/manifest.
4. Confirmar o manifest e os ficheiros PT: `python3 tools/audio/gen_audio_omnivoice.py` sem trabalho
   pendente imprime a contagem final.
5. **Dividir o manifest por jogo (JGP-44/JGP-47):** `python3 tools/audio/split_manifest.py` (PT;
   idempotente, `--check` valida), `python3 tools/audio/split_manifest.py --inventory
   tools/audio/phrases_en.json --manifest assets/audio/en/manifest.json --out assets/audio/en`
   (EN, e `--check`) e `python3 -m unittest discover -s tools/audio -p 'test_*.py'`.
6. Subir `CACHE` em `sw.js` se a biblioteca mudou de forma visível (frases novas/regravadas) e
   sempre que `app.js`/`sw.js` mudam de comportamento; `sabichao-audio` não é versionada nem
   apagada nos bumps (`sabichao-v27` no JGP-47).
7. `python3 android-app/tool/sync_web_assets.py` e `--check` (o APK embute as bibliotecas — rebuild
   do APK se o áudio mudou; o APK 1.0.4 já tem PT 6 841 + EN 7 432).
8. QA: `env -u PYTHONPATH npx playwright test tests/audio.spec.ts` e a suite completa.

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
(`assets/audio/pt/<sha1>.mp3` + manifests), tal como os restantes assets. Desde o JGP-44 a app
**não descarrega o manifest completo no arranque**: carrega `manifest.comum.json` (pequeno) e
só pede `manifest.<jogo>.json` quando um jogo abre — ver [Manifest por jogo](#manifest-por-jogo-jgp-44).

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
  inventário; chaves = `sha1(frase)`, sem colisões); **738 831 bytes** — é o manifest completo,
  usado por QA/compatibilidade, e **nunca é pedido pela app** (ver abaixo);
- **6 841 ficheiros MP3** em `assets/audio/pt/`, **76 502 880 bytes** (~76,5 MB);
- duração estimada a 32 kbps: ~5,31 h.
- JGP-43: +44 frases `A_voz_pais` (letraFrase) geradas com VoiceStudio/OmniVoice (~81 s).
- JGP-44: manifest dividido em **15 parciais** — `manifest.comum.json` (62 entradas, 6 699 bytes)
  + um `manifest.<jogo>.json` por jogo (ver tabela abaixo; união == manifest completo).

## Manifest por jogo (JGP-44)

O manifest completo tinha **738 831 bytes** (195 KB gzip) e era descarregado **inteiro no
arranque**, antes de qualquer jogo. Agora é uma **partição** pelas categorias do inventário,
que correspondem 1-a-1 aos jogos (`tools/audio/split_manifest.py`, idempotente):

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

- **Carregamento por jogo (JGP-44)**: `loadManifest(nome)` pede
  `assets/audio/pt/manifest.<nome>.json` uma única vez (promessa em cache em `MANIFESTS`) e junta
  as entradas em `AUDIO` (mapa `sha1 → caminho`). No arranque carrega `comum`; `chooseGame()`,
  `startGame()` e `startCompanhia()` chamam `loadManifest(jogo)` ao abrir um jogo.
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
  bundle (`pubspec.yaml`: `assets/web/assets/audio/pt/`, que inclui os `manifest.*.json`);
  desde JGP-43 `android-app/assets/web/` tem os 6 841 MP3 (a 1.0.3 ainda embute 6 797 até ao
  rebuild do APK, card próprio).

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
  áudio persistente e o prefetch do jogo (JGP-45) e **`sabichao-v26`** com a velocidade da fala
  e o botão de silenciar (JGP-46).
- No `activate`, as versões antigas de `CACHE` são apagadas, mas **`sabichao-audio` nunca é**;
  o áudio que estava nas caches versionadas antigas (v24 e anteriores guardavam os MP3 na cache
  de casca) é copiado para `sabichao-audio` antes de a cache velha ser apagada.
- Os 6 841 MP3 **não** entram no `ASSETS` de precache: o handler de `fetch` (cache-first)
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

29 testes × 3 viewports (mobile/tablet/desktop) — JGP-44 acrescentou 6, JGP-45 acrescentou 4 e
JGP-46 acrescentou 4:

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
- ronda com áudio só faz pedidos same-origin, o SW `sabichao-v26` guarda o MP3 na cache de
  áudio, e o `manifest.json` completo nunca é pedido;
- axe 0 violações e 0 erros de consola no início e num jogo (relatórios em
  `docs/audit/axe-playwright-audio-{home,jogo}-<viewport>.json`).

`tests/pwa.spec.ts` cobre o próprio `sw.js` (JGP-45, harness Node `tests/sw-harness.ts` que corre
o ficheiro real com Cache Storage/`fetch` simulados, 3 testes novos): bump de `CACHE` entre duas
versões (v26→v27→v28) preserva `sabichao-audio`, migra o áudio que estava nas caches de casca
antigas e apaga-as; `Range` pede o ficheiro inteiro sem `Range`, guarda o 200 em
`sabichao-audio`, serve cache-first; um 206 parcial não é guardado; uma entrada antiga na
`CACHE` de casca continua a ser servida; `/api/` não é intercetado.

Os testes que atrasam/abortam manifests usam `test.use({ serviceWorkers: 'block' })`: com o SW
a controlar a página, `page.route` não vê os pedidos que ele faz (cache-first).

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
4. **Dividir o manifest por jogo (JGP-44):** `python3 tools/audio/split_manifest.py` (idempotente;
   `--check` valida) e `python3 -m unittest discover -s tools/audio -p 'test_*.py'`.
5. Subir `CACHE` em `sw.js` se a biblioteca mudou de forma visível (frases novas/regravadas) e
   sempre que `app.js`/`sw.js` mudam de comportamento; `sabichao-audio` não é versionada nem
   apagada nos bumps.
6. `python3 android-app/tool/sync_web_assets.py` e `--check` (o APK embute a biblioteca — rebuild
   do APK se a biblioteca mudou).
7. QA: `env -u PYTHONPATH npx playwright test tests/audio.spec.ts` e a suite completa.

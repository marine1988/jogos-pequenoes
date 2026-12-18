# QA — App Android (Flutter) + APK

## APK 1.0.4 — bibliotecas de áudio PT-PT (6 841) e EN (7 432) (JGP-49, 2026-12-18)

Rebuild a partir de `HEAD` `d20f2f4c` (`main`: JGP-47 — biblioteca de áudio EN em
`assets/audio/en/` com 7 432 MP3, inventário `tools/audio/phrases_en.json`, manifests por
idioma/jogo, `sw.js` `CACHE` `sabichao-v27`, `pubspec.yaml` com `assets/web/assets/audio/en/` e
`sabichao-audio` no SW; 702 testes Playwright verdes e 126 relatórios axe com 0 violações no
JGP-47). O site não mudou neste card: o diff tocou `android-app/` (`pubspec.yaml` versão 1.0.4+5
e comentário dos assets, `test/assets_test.dart` com o teste da biblioteca EN) e `docs/`. Sem
dispositivo nem emulador, como nas entregas anteriores: verificação estática + Dart/Node +
inspeção/hashes do APK.

### O que mudou

- `android-app/pubspec.yaml`: `version: 1.0.4+5` (versionCode 5); comentário dos assets atualizado
  (PT 6 841 + EN 7 432 MP3, `manifest.json` e `manifest.<nome>.json`). Os assets já tinham sido
  sincronizados pelo JGP-47 (`sync_web_assets.py --check` OK) e são os atuais do site.
- `android-app/test/assets_test.dart`: teste novo `a biblioteca de áudio EN está em assets/web e
  no bundle Flutter` — manifest EN com 7 432 entradas, cada MP3 em `assets/web/` >500 B,
  `manifest.comum.json` (94) e `manifest.letras.json` (1 247) lidos do `rootBundle`, e um MP3 EN
  do bundle byte a byte igual ao disco.
- `docs/audio.md` (secção Android), `docs/android-app.md`, `android-app/README.md`, `README.md`
  e este ficheiro: versão/APK 1.0.4, tamanho, hashes e contagens atualizadas.

### Ambiente

- Flutter 3.50.3 stable (Dart 3.14.3), OpenJDK 17.0.21.1 (Temurin)
- Android SDK: `platform-tools` 37.0.3, `platforms;android-36`, `build-tools;36.0.0`
- AGP 9.3.1, Gradle 9.5.0, Kotlin 2.4.20, Node v22
- Disco: **9,1 GB livres antes do build** (91 % usado; `android-app/build/` da 1.0.3 já existia,
  build incremental) e 8,1 GB depois
- NDK `28.2.13676358` com os 74 symlinks `llvm-*` para `~/tools/llvm21deb/root` (como nas
  entregas anteriores)

### Assets e análise

```
$ python3 android-app/tool/sync_web_assets.py --check
assets/web OK — 14317 ficheiros, 214038733 bytes, iguais ao site
(exit 0)

$ flutter analyze
Analyzing android-app...
No issues found! (ran in 3.0s)

$ flutter test
00:04 +39: All tests passed!
```

- `assets/web/` embutido: **14 317 ficheiros, 214 038 733 bytes** — `index.html`,
  `manifest.webmanifest`, `sw.js` e `assets/**` (PT: 6 841 MP3 + 16 JSON; EN: 7 432 MP3 + 16 JSON).
- 39 testes `flutter test` (38 anteriores + o teste novo da biblioteca EN; os 22 testes Node dos
  shims — 13 do TTS + 9 da API — correm dentro do `flutter test`).
- `git status` antes do commit: `android-app/pubspec.yaml`,
  `android-app/test/assets_test.dart` e 5 docs (`README.md`, `android-app/README.md`,
  `docs/android-app.md`, `docs/audio.md`, `docs/audit/android-app-qa.md`). Nada mais.

### Build

```
$ flutter build apk --release
Running Gradle task 'assembleRelease'...
✓ Built build/app/outputs/flutter-apk/app-release.apk (261.5MB)
```

Gradle `assembleRelease` incremental em **84,5 s** (aviso KGP do `flutter_tts` já conhecido das
entregas anteriores; `MaterialIcons-Regular.otf` tree-shaken 1645184 → 1264 B). O APK quase
duplica de tamanho face à 1.0.3 porque junta a biblioteca EN (134,0 MB de MP3 guardados sem
compressão no zip) à PT atual.

### APK

```
$ ls -l dist/sabichao-android-1.0.4.apk
-rw-rw-r-- 1 roger roger 261549003 Dec 18 06:37 dist/sabichao-android-1.0.4.apk

$ sha256sum dist/sabichao-android-1.0.4.apk
4404bb4e4944f79dee6dc6140421aa808d07cd824ce8d3f7e0abcc53f1ee93ea  dist/sabichao-android-1.0.4.apk
```

`aapt2 dump badging` (build-tools 36.0.0):

```
package: name='pt.sabichao.app' versionCode='5' versionName='1.0.4' platformBuildVersionName='16' platformBuildVersionCode='36' compileSdkVersion='36' compileSdkVersionCodename='16'
minSdkVersion:'24'
targetSdkVersion:'36'
uses-permission: name='android.permission.INTERNET'
uses-permission: name='pt.sabichao.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
application-label:'Sabichão'
```

`apksigner verify --print-certs -v`:

```
Verifies
Verified using v1 scheme (JAR signing): false
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): false
Verified using v3.1 scheme (APK Signature Scheme v3.1): false
Verified using v4 scheme (APK Signature Scheme v4): false
Number of signers: 1
Signer #1 certificate DN: C=US, O=Android, CN=Android Debug
Signer #1 certificate SHA-256 digest: c59d75595b671c5a9e6bb35d318eca82757a20bab4d42998536cdba792ae8f2b
```

(mesma keystore debug da 1.0.0–1.0.3)

### Conteúdo do APK (assets/web igual ao site, byte a byte)

Verificação com `~/.hermes/cache/scratch/jgp49_verify_apk.py` → `jgp49-apk-verify.json`
(`"ok": true`) e log em `jgp49-apk-verify.log`.

- ZIP: **14 690 entradas** (263 094 332 B descomprimidos / 257 667 961 B comprimidos); `.so`
  strippados: `arm64-v8a/libflutter.so` 11 346 624 B + `libapp.so` 3 867 608 B;
  `armeabi-v7a/libflutter.so` 8 458 756 B + `libapp.so` 4 244 040 B; `x86_64/libflutter.so`
  12 467 696 B + `libapp.so` 3 998 680 B.
- `assets/flutter_assets/assets/web/`: **14 317 ficheiros, 214 038 733 B** — os mesmos 14 317 do
  site (`index.html`, `manifest.webmanifest`, `sw.js` e `assets/**`): **0 em falta, 0 extra,
  0 diferenças**; para cada um, tamanho + CRC32 do ZIP + SHA-256 do conteúdo iguais ao site.
- **Biblioteca PT:** `assets/flutter_assets/assets/web/assets/audio/pt/manifest.json` (738 831 B,
  idêntico ao do site, **6 841 chaves**) + **6 841 MP3** (76 502 880 B) — os 6 841 com CRC32 no
  ZIP e MD5 iguais aos do site, guardados sem compressão (`ZIP_STORED`), 0 órfãos;
  **16 JSON** (`manifest.json` + 15 parciais) no APK, todos idênticos aos do site.
- **Biblioteca EN:** `assets/flutter_assets/assets/web/assets/audio/en/manifest.json` (802 659 B,
  idêntico ao do site, **7 432 chaves**) + **7 432 MP3** (134 008 800 B) — os 7 432 com CRC32 no
  ZIP e MD5 iguais aos do site, guardados sem compressão (`ZIP_STORED`), 0 órfãos;
  **16 JSON** (`manifest.json` + 15 parciais) no APK, todos idênticos aos do site.
- `AssetManifest.bin` lista os assets; o `flutter test` carrega os manifests (PT e EN) e um MP3 de
  cada biblioteca do `rootBundle`, byte a byte iguais ao disco.
- Shims em `assets/flutter_assets/assets/`: `api_shim.js` 2 554 B sha256
  `cd5f3aa7d0cd04c1f9c230eba28a583c60bda407699331107cca6ad0e1ce66c7` e `tts_shim.js` 7 919 B
  sha256 `c96158ae17255363c6f896028dbfe53ae7d93c054dd4a75a7cca3dd953246a42` — iguais aos
  ficheiros fonte em `android-app/assets/`.
- Conteúdo:
  - `sw.js` embutido: `const CACHE = 'sabichao-v27'`;
  - `app.js`: base da API relativa, `openRanking`, `/api/ranking?jogo=`, `/api/conta`,
    `/api/entrar`, `/api/pontuacao`, `loadManifest` por idioma
    (`'assets/audio/'+lang+'/manifest.'+nome+'.json'`), `MANIFEST_TIMEOUT`/`manifestReady`,
    `trocaIdiomaAudio`, `prefetchJogo`, `S.audio`/`S.velocidade`/`S.mudo`;
  - `index.html`: `#config`, `#rankBtn`, `#lingua` (`data-lang="pt"`/`"en"`), `#contaOnline`,
    `#ranking` + `#rankJogo`, `#velSeg`, `#mudoBtn`, `#mudoJogo`.

### Não testado

Instalação/execução em Android real ou emulador (sem dispositivo; emulador não instalado por
disco), como nas entregas 1.0.0–1.0.3: TTS nativo e ciclo de vida do WebView validados por código
+ testes Dart/Node. A biblioteca de áudio foi verificada no APK (hashes de todos os ficheiros e
manifestos) e no bundle (`rootBundle`, PT e EN), não com reprodução num telemóvel. A QA Playwright
não foi repetida neste card porque nenhum ficheiro do site mudou face a `d20f2f4c` (JGP-47 deixou
a suite completa em 702 passed e 126 relatórios axe com 0 violações).

## APK 1.0.3 — biblioteca de áudio PT-PT regenerada com OmniVoice (JGP-42, 2026-12-17)

Rebuild a partir de `HEAD` `62d189de` (`main`: biblioteca de áudio PT-PT regenerada com
VoiceStudio/OmniVoice, `sw.js` `CACHE` `sabichao-v22`, deploy verde da run 50185149452). O site
não mudou neste card: o diff tocou `android-app/` (cópia embutida `assets/web/` sincronizada —
6 797 MP3 novos + `sw.js` v22 — e `version` no `pubspec.yaml`) e `docs/`. Sem dispositivo nem
emulador, como nas entregas anteriores: verificação estática + Dart/Node + inspeção/hashes do
APK + QA Playwright.

### O que mudou

- `android-app/assets/web/assets/audio/pt/` (6 797 MP3 + `manifest.json`) e
  `android-app/assets/web/sw.js` ressincronizados a partir do site
  (`python3 android-app/tool/sync_web_assets.py`): a cópia embutida ainda era a biblioteca
  pt-BR/voxcpm2-tts da 1.0.2.
- `android-app/pubspec.yaml`: `version: 1.0.3+4` (versionCode 4).
- `docs/android-app.md`, `docs/audio.md`, `README.md`, `android-app/README.md`: versão/APK 1.0.3,
  tamanho, hashes e contagens atualizadas.

### Ambiente

- Flutter 3.50.3 stable (Dart 3.14.3), OpenJDK 17.0.21.1 (Temurin)
- Android SDK: `platform-tools` 37.0.3, `platforms;android-36`, `build-tools;36.0.0`
- AGP 9.3.1, Gradle 9.5.0, Kotlin 2.4.20, Node v22
- Disco: ~4,3 GB livres antes do build (96 % usado; `android-app/build/` já existia da 1.0.2,
  build incremental)
- NDK `28.2.13676358` com os 74 symlinks `llvm-*` para `~/tools/llvm21deb/root` (como na 1.0.2)

### Assets e análise

```
$ python3 android-app/tool/sync_web_assets.py
assets/web sincronizado — 6810 ficheiros, 77375135 bytes (copiados 0, atualizados 0, removidos 0)

$ python3 android-app/tool/sync_web_assets.py --check
assets/web OK — 6810 ficheiros, 77375135 bytes, iguais ao site

$ flutter analyze
Analyzing android-app...
No issues found! (ran in 3.9s)

$ flutter test
00:04 +38: All tests passed!

$ node tool/shim_test.mjs        # também corre dentro do flutter test
13 testes do shim passaram

$ node tool/api_shim_test.mjs    # também corre dentro do flutter test
9 testes do shim de API passaram
```

- Fonte: `assets/audio/pt/` tem 6 797 MP3 e `manifest.json` com 6 797 chaves; `sw.js` com
  `const CACHE = 'sabichao-v22'`. `git diff 9e738e2b~1 9e738e2b -- assets/audio/pt` = **6 797 M**
  (todos os ficheiros mudaram face à biblioteca pt-BR; nenhum reaproveitado).
- `git status` antes do commit: 6 797 MP3 de `android-app/assets/web/assets/audio/pt/` +
  `sw.js` + `pubspec.yaml` + 4 docs (`README.md`, `android-app/README.md`,
  `docs/android-app.md`, `docs/audio.md`). Nada mais.
- 38 testes `flutter test` (inclui `assets_test.dart`: manifest 6 797 + MP3 no disco/bundle +
  `sync_web_assets.py --check`) e 22 testes Node dos shims.

### Build

```
$ flutter build apk --release
Running Gradle task 'assembleRelease'...
✓ Built build/app/outputs/flutter-apk/app-release.apk (124.4MB)
```

(Aviso KGP do `flutter_tts` já conhecido das entregas anteriores; Gradle `assembleRelease`
incremental em 11,4 s porque o `build/` da 1.0.2 estava populado e só os assets mudaram.)

### APK

```
$ ls -l dist/sabichao-android-1.0.3.apk
-rw-rw-r-- 1 roger roger 124426065 Dec 17 23:51 dist/sabichao-android-1.0.3.apk

$ sha256sum dist/sabichao-android-1.0.3.apk
3663ba6bfd1e62bf0f5e1f6c17a69c126cee8f339d04d46c8cc0cac7966df332  dist/sabichao-android-1.0.3.apk
```

`aapt2 dump badging` (build-tools 36.0.0):

```
package: name='pt.sabichao.app' versionCode='4' versionName='1.0.3' platformBuildVersionName='16' platformBuildVersionCode='36' compileSdkVersion='36' compileSdkVersionCodename='16'
minSdkVersion:'24'
targetSdkVersion:'36'
uses-permission: name='android.permission.INTERNET'
uses-permission: name='pt.sabichao.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
application-label:'Sabichão'
launchable-activity: name='pt.sabichao.app.MainActivity'  label='' icon=''
native-code: 'arm64-v8a' 'armeabi-v7a' 'x86_64'
```

`apksigner verify --print-certs -v`:

```
Verifies
Verified using v1 scheme (JAR signing): false
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): false
Verified using v3.1 scheme (APK Signature Scheme v3.1): false
Verified using v4 scheme (APK Signature Scheme v4): false
Number of signers: 1
Signer #1 certificate DN: C=US, O=Android, CN=Android Debug
Signer #1 certificate SHA-256 digest: c59d75595b671c5a9e6bb35d318eca82757a20bab4d42998536cdba792ae8f2b
```

(mesma keystore debug da 1.0.0/1.0.1/1.0.2)

### Conteúdo do APK (assets/web igual ao site, byte a byte)

Verificação com `~/.hermes/cache/scratch/jgp42_verify_apk.py` → `jgp42-apk-verify.json`
(`"ok": true`) e log em `jgp42-apk-verify.log`.

- ZIP: 7 183 entradas (125 253 653 B descomprimidos / 122 517 820 B comprimidos); `.so`
  strippados: `arm64-v8a/libflutter.so` 11 346 624 B + `libapp.so` 3 867 608 B;
  `armeabi-v7a/libflutter.so` 8 458 756 B + `libapp.so` 4 244 040 B; `x86_64/libflutter.so`
  12 467 696 B + `libapp.so` 3 998 680 B.
- `assets/flutter_assets/assets/web/`: **6 810 ficheiros**, 77 375 135 B — os mesmos 6 810 do
  site (`index.html`, `manifest.webmanifest`, `sw.js` e `assets/**`): **0 em falta, 0 extra,
  0 diferenças**; para cada um, tamanho + CRC32 do ZIP + SHA-256 do conteúdo iguais ao site.
- **Biblioteca de áudio:** `assets/flutter_assets/assets/web/assets/audio/pt/manifest.json`
  (734 079 B, idêntico ao do site, 6 797 chaves) + **6 797 MP3** (76 207 104 B de MP3;
  76 941 183 B com o manifest) — os **6 797 com CRC32 no ZIP e MD5 iguais aos do site**,
  armazenados sem compressão no zip (`ZIP_STORED`, 76 207 104 B no APK). `AssetManifest.bin`
  lista-os e o `flutter test` carrega o manifest e um MP3 do `rootBundle`, byte a byte igual ao
  disco. Os MP3 novos são mais curtos que os pt-BR (76,2 MB vs 85,9 MB) — daí o APK ser
  124,4 MB em vez de 134,1 MB.
- Shims em `assets/flutter_assets/assets/`: `api_shim.js` 2 554 B sha256
  `cd5f3aa7d0cd04c1f9c230eba28a583c60bda407699331107cca6ad0e1ce66c7` e `tts_shim.js` 7 919 B
  sha256 `c96158ae17255363c6f896028dbfe53ae7d93c054dd4a75a7cca3dd953246a42` — iguais aos
  ficheiros fonte em `android-app/assets/`.
- Conteúdo:
  - `sw.js` embutido: `const CACHE = 'sabichao-v22'`;
  - `app.js`: base da API relativa, `openRanking`, `/api/ranking?jogo=`, `/api/conta`,
    `/api/entrar`, `/api/sair`, `/api/pontuacao`, `assets/audio/pt/manifest.json` + `sha1Hex`,
    `S.audio` (opção biblioteca/TTS);
  - `index.html`: `#config`, `#rankBtn`, `#lingua` (`data-lang="pt"`/`"en"`), `#contaOnline`,
    `#ranking` + `#rankJogo`.

### Áudio PT-PT (OmniVoice) — amostras

Todos os 6 797 MP3 são novos (`git diff 9e738e2b~1 9e738e2b`: 6 797 M) e o formato confere com o
gerador (`tools/audio/gen_audio_omnivoice.py`: VoiceStudio/OmniVoice, `language="Portuguese
(Portugal)"`, voz `dora`, MP3 32 kbps mono 48 kHz). `ffprobe` em 4 amostras:

| Ficheiro (site) | Frase | Formato | Duração |
| --- | --- | --- | --- |
| `assets/audio/pt/0a66934e39a451f1999a06a94cd47df3aa081a50.mp3` | «Muito bem!» | mp3 48 kHz mono, 33 kbps | 1,51 s |
| `assets/audio/pt/a709fc17ff4d99c1209cd4b6a9a01649fd03d0ff.mp3` | «Muito bem! São dezasseis maçãs.» | mp3 48 kHz mono, 33 kbps | 2,11 s (escolhida pela grafia PT-PT «dezasseis») |
| `assets/audio/pt/ee8961625023dc77d0efaa02cd67f9dae478c9bf.mp3` | «Muito bem! São catorze maçãs.» | mp3 48 kHz mono, 33 kbps | 2,07 s (PT-PT «catorze») |
| `assets/audio/pt/5d75aac8c1da8ae8163f003d5db8525d4d2bf9cd.mp3` | «Junta as letras para fazer pá, como em pato.» | mp3 48 kHz mono, 32 kbps | 2,87 s |

**Não ouvido pelo agente** (sem saída de áudio nem reconhecimento de fala no worker): as 4
amostras foram copiadas para `amostras-pt-pt/` na workspace e seguem como artefactos/anexos do
cartão para o Rogério confirmar de ouvido o sotaque PT-PT (é a única parte que só se valida a
ouvir).

### QA Playwright

```
$ npx playwright test tests/audio.spec.ts --reporter=list
  39 passed (44.4s)

$ npx playwright test --reporter=list
  615 passed (32.6m)
```

- `tests/audio.spec.ts`: **39 passed** (13 testes × 3 viewports) — manifest 6 797 chaves,
  ficheiros em disco (amostra ≥20 mono 32 kbps), amostra de 24 toca, `say()` usa `Audio`,
  fallbacks (`onerror`, manifest abortado, `play()` rejeitado, `S.audio='tts'`), `quiet()`,
  SW `sabichao-v22` guarda MP3 on-demand, ronda só same-origin, axe 0, 0 erros de consola.
- Suite completa: **615 passed (32,6 min)**, 0 falhas/saltados/flaky (205 testes × 3
  viewports, 19 ficheiros — inclui `apk-api.spec.ts` e `live-*.spec.ts` excluído pelo config).
- 120 relatórios axe regenerados com **0 violações**; os JSON de `docs/audit/` (só muda
  `timestamp`) foram restaurados no git.

### Não testado

Instalação/execução em Android real ou emulador (sem dispositivo; emulador não instalado por
disco), como nas entregas 1.0.0–1.0.2: TTS nativo e ciclo de vida do WebView validados por
código + testes Dart/Node + emulação Playwright. A biblioteca de áudio foi verificada no APK
(hashes) e no bundle (`rootBundle`), e o sotaque PT-PT das 4 amostras anexadas fica para
confirmação de ouvido do Rogério.

## APK 1.0.2 — biblioteca de áudio, definições novas e API de produção (JGP-35, 2026-12-17)

Rebuild a partir de `HEAD` `9c70800` (JGP-41: site publicado em produção com ranking, contas
online, idioma nas definições e biblioteca de áudio PT-PT). O site não mudou: o diff tocou
`android-app/` (bundle do áudio + `api_shim.js`), `tests/` (`apk-api.spec.ts`, `mockApi` com
CORS) e `docs/`. Sem dispositivo nem emulador, como nas entregas anteriores: verificação
estática + Dart/Node + inspeção/hashes do APK + emulação do WebView em Playwright.

### O que mudou

- `android-app/pubspec.yaml`: `assets/web/assets/audio/pt/` declarado à parte (o Flutter não
  desce a subdiretórios) → 6 797 MP3 + `manifest.json` no bundle; `assets/api_shim.js`;
  versão `1.0.2+3`.
- `android-app/assets/api_shim.js` (2 554 B): shim de `fetch` injetado em `AT_DOCUMENT_START`
  antes do `tts_shim.js`/`app.js` — reescreve só `fetch('/api/…')` da origem da página
  (`http://127.0.0.1:<porta>`) para `https://sabichao-jogos.vercel.app/api/…`. Sem isto o APK
  (servido pelo `HttpServer` local, não `file://`) levava `/api/…` ao servidor de assets → 404
  e contas/ranking ficavam sempre em erro. O site publicado não leva o shim.
- `android-app/lib/main.dart`: carrega e injeta o `api_shim.js` (UserScript, main frame, antes
  do shim de TTS).
- Testes: `android-app/tool/api_shim_test.mjs` (9 testes Node),
  `android-app/test/api_shim_test.dart`, `android-app/test/assets_test.dart` (+ áudio no
  disco/bundle, + shim no bundle), `tests/apk-api.spec.ts` (2 testes × 3 viewports) e
  `mockApi` com CORS/`OPTIONS` como a API real.

### Ambiente

- Flutter 3.50.3 stable (Dart 3.14.3), OpenJDK 17.0.21.1 (Temurin)
- Android SDK: `platform-tools` 37.0.3, `platforms;android-36`, `build-tools;36.0.0`
- AGP 9.3.1, Gradle 9.5.0, Kotlin 2.4.20, Node v22
- Disco: ~13 GB livres antes do build (88 % usado)
- NDK `28.2.13676358` (só `llvm-strip`): o LLVM 21 extraído na 1.0.1 estava em `/tmp/llvmdeb`
  (tmpfs) e desapareceu no reboot → o 1.º build falhou em `StripDebugSymbols` («A problem
  occurred starting process … llvm-strip»). Re-extraído (`apt-get download llvm-21
  llvm-21-tools` + `dpkg-deb -x`) para `~/tools/llvm21deb/root` (persistente) e os 74
  symlinks do NDK re-apontados para lá.

### Assets e análise

```
$ python3 android-app/tool/sync_web_assets.py --check
assets/web OK — 6810 ficheiros, 87044543 bytes, iguais ao site

$ flutter analyze
Analyzing android-app...
No issues found! (ran in 2.8s)

$ flutter test
00:04 +38: All tests passed!

$ node tool/shim_test.mjs        # também corre dentro do flutter test
13 testes do shim passaram

$ node tool/api_shim_test.mjs    # também corre dentro do flutter test
9 testes do shim de API passaram
```

- 38 testes `flutter test` = 35 anteriores + 3 novos: biblioteca de áudio (6 797 entradas do
  manifest, todos os MP3 no disco >500 B, manifest e um MP3 lidos do `rootBundle` iguais ao
  disco), `api_shim.js` no bundle, e o harness Node do shim de API.
- 9 testes Node do shim de API: GET/POST/DELETE reescritos para produção com `init` intacto,
  URL absoluto da própria página, ficheiros do site intactos, outras origens intactas, `URL` e
  `Request` objects, dupla injeção idempotente, fallbacks sem `fetch`/`URL`, e contrato com o
  `app.js` (`fetch(API+rota…)`, endpoints `/api/…`, base relativa).

### Build

```
$ flutter build apk --release
Running Gradle task 'assembleRelease'...                           10.3s
✓ Built build/app/outputs/flutter-apk/app-release.apk (134.1MB)
```

(Depois do 1.º build falhado pelo NDK — ver Ambiente — este foi incremental. Aviso KGP do
`flutter_tts` já conhecido das entregas anteriores.)

### APK

```
$ ls -l dist/sabichao-android-1.0.2.apk
-rw-rw-r-- 1 roger roger 134095473 Dec 17 06:59 dist/sabichao-android-1.0.2.apk

$ sha256sum dist/sabichao-android-1.0.2.apk
be50bdb434d7e1f49b7eeb0eafcaec2ee98e2a29e75116c6a4d9a6833550b338  dist/sabichao-android-1.0.2.apk
```

`aapt2 dump badging` (build-tools 36.0.0):

```
package: name='pt.sabichao.app' versionCode='3' versionName='1.0.2' platformBuildVersionName='16' platformBuildVersionCode='36' compileSdkVersion='36' compileSdkVersionCodename='16'
minSdkVersion:'24'
targetSdkVersion:'36'
uses-permission: name='android.permission.INTERNET'
uses-permission: name='pt.sabichao.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
application-label:'Sabichão'
launchable-activity: name='pt.sabichao.app.MainActivity'  label='' icon=''
native-code: 'arm64-v8a' 'armeabi-v7a' 'x86_64'
```

`apksigner verify --print-certs -v`:

```
Verifies
Verified using v1 scheme (JAR signing): false
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): false
Verified using v3.1 scheme (APK Signature Scheme v3.1): false
Verified using v4 scheme (APK Signature Scheme v4): false
Number of signers: 1
Signer #1 certificate DN: C=US, O=Android, CN=Android Debug
Signer #1 certificate SHA-256 digest: c59d75595b671c5a9e6bb35d318eca82757a20bab4d42998536cdba792ae8f2b
```

(mesma keystore debug da 1.0.0/1.0.1)

### Conteúdo do APK (assets/web igual ao site, byte a byte)

- ZIP: 7 183 entradas (134 923 061 B descomprimidos / 132 187 228 B comprimidos); `.so`
  strippados: `arm64-v8a/libflutter.so` 11 346 624 B + `libapp.so` 3 867 608 B;
  `armeabi-v7a/libflutter.so` 8 458 756 B + `libapp.so` 4 244 040 B; `x86_64/libflutter.so`
  12 467 696 B + `libapp.so` 3 998 680 B.
- `assets/flutter_assets/assets/web/`: **6 810 ficheiros**, 87 044 543 B — os mesmos 6 810 do
  site (`index.html`, `manifest.webmanifest`, `sw.js` e `assets/**`): **0 em falta, 0 extra,
  0 diferenças**; para cada um, tamanho + CRC32 do ZIP + SHA-256 do conteúdo iguais ao site
  (`~/.hermes/cache/scratch/jgp35_verify_apk.py` → `jgp35-apk-verify.json`, `"ok": true`).
- **Biblioteca de áudio:** `assets/flutter_assets/assets/web/assets/audio/pt/manifest.json`
  (734 079 B, idêntico ao do site, 6 797 chaves) + **6 797 MP3** (85 876 512 B de MP3;
  86 610 591 B com o manifest) — os **6 797 com CRC32 no ZIP e MD5 iguais aos do site**,
  armazenados sem compressão no zip (86 070 828 B no APK). `AssetManifest.bin` (1 068 724 B)
  lista-os (`assets/audio/pt/…`) e o `flutter test` carrega o manifest e um MP3 do
  `rootBundle`, byte a byte igual ao disco.
- Shims em `assets/flutter_assets/assets/`: `api_shim.js` 2 554 B sha256
  `cd5f3aa7d0cd04c1f9c230eba28a583c60bda407699331107cca6ad0e1ce66c7` e `tts_shim.js` 7 919 B
  sha256 `c96158ae17255363c6f896028dbfe53ae7d93c054dd4a75a7cca3dd953246a42` — iguais aos
  ficheiros fonte em `android-app/assets/`.
- Conteúdo:
  - `sw.js` embutido: `const CACHE = 'sabichao-v21'`;
  - `app.js`: base da API relativa (`location.protocol==='file:'?prod:''`), `openRanking`,
    `/api/ranking?jogo=`, `/api/conta`, `/api/entrar`, `/api/sair`, `/api/pontuacao`,
    `assets/audio/pt/manifest.json` + `sha1Hex`, `S.audio` (opção biblioteca/TTS);
  - `index.html`: `#config` (roda dentada), `#rankBtn` (troféu), `#lingua` com
    `data-lang="pt"`/`"en"`, `#contaOnline`, `#ranking` + `#rankJogo`.

### API de produção (contas e ranking no APK)

- Produção (17/12): `OPTIONS /api/ranking?jogo=geral` com `Origin: http://127.0.0.1:4173` →
  `204` com `access-control-allow-origin: *`, `access-control-allow-headers: Content-Type,
  Authorization`, `access-control-allow-methods: GET, POST, DELETE, OPTIONS`, `no-store`;
  `GET /api/ranking?jogo=geral` com a mesma origem → `200 {"jogo":"geral","top":[]}`.
- `tests/apk-api.spec.ts` (novo; 2 testes × 3 viewports = **6 passed**, 10,6 s) injeta o
  `api_shim.js` verdadeiro com `addInitScript` e serve a API falsa (`mockApi`, agora com os
  headers CORS da produção):
  - com rede: ranking (Geral e Letras), criar conta (POST `/api/conta`) e o envio de
    pontuações funcionam; todos os pedidos `/api/` saem para
    `https://sabichao-jogos.vercel.app` (0 same-origin, 0 fugas ao mock), 0 erros de consola;
  - sem rede (`route.abort()` só em produção): o Caça às Letras continua jogável e volta ao
    menu/início; `#ranking` mostra «Sem ligação. Tenta outra vez.» com «Tentar outra vez» (que
    volta a falhar); criar/entrar conta mostram «Sem ligação à internet. Tenta outra vez.» e
    nada fica ligado (`p.online` null); 0 erros de consola.
- `tests/ranking.spec.ts` re-corrido após os ajustes ao `mockApi` (CORS/`OPTIONS`):
  **27 passed** (20,5 s), incluindo service worker (`sabichao-v21`, nenhum `/api/` em cache) e
  offline.
- `tests/parents.spec.ts` + `tests/a11y.spec.ts` re-corridos (os dois usam o `mockApi`):
  **102 passed** (2,6 min); os 120 relatórios axe regenerados com **0 violações** (restaurados
  no git porque só mudava o `timestamp`).
- `npx playwright test --list`: **615 testes** (205 × 3 viewports) em 19 ficheiros — os 609 do
  JGP-40 + os 6 novos do `apk-api.spec.ts`.
- Os ficheiros do site são os mesmos de `9c70800` (JGP-40 tinha 609/609 testes verdes e os 120
  relatórios axe com 0 violações; nenhum ficheiro do site mudou neste diff, por isso a suite
  completa não foi repetida — correram todos os specs que tocam o `mockApi`, o novo spec do
  APK e o `flutter test`/Node do Android); `sw.js`, `assets/app.js`, `assets/app.css` e
  `assets/audio/pt/manifest.json` locais têm o mesmo SHA-256 que os servidos por
  `https://sabichao-jogos.vercel.app` (`/index.html` local = `/` publicado).

### Não testado

Instalação/execução em Android real ou emulador (sem dispositivo; emulador não instalado por
disco), como nas entregas 1.0.0/1.0.1: TTS nativo e o ciclo de vida do WebView no aparelho
continuam validados por código + testes Dart/Node + emulação Playwright. A biblioteca de áudio
foi verificada no APK (hashes) e no bundle (`rootBundle`), não com reprodução num telemóvel.

## APK 1.0.1 — fluxo jogo → modo e revisão (JGP-27, 2026-12-16)

Rebuild a partir de `HEAD` `a3dde0d` (JGP-25..31 concluídos: fluxo jogo → modo, ecrã de modo
sem «Contas»/Duelo antigo, onboarding 1–4 crianças, textos revistos, QA web 480/480 PASS).
Sem dispositivo nem emulador, como na entrega 1.0.0: verificação estática + Dart/Node +
inspeção do APK. Substitui o `sabichao-android-1.0.1.apk` obsoleto (01:42, assets de `3b46efa`).

### Ambiente

- Flutter 3.50.3 stable (Dart 3.14.3), OpenJDK 17.0.21.1 (Temurin)
- Android SDK: `platform-tools` 37.0.3, `platforms;android-36`, `build-tools;36.0.0`
- AGP 9.3.1, Gradle 9.5.0, Kotlin 2.4.20, Node v22
- Disco: ~1,8 GB livres antes do build após limpar `android-app/build/` antigo (857 MB);
  a 99 % no fim (build ocupa ~900 MB). Nada de utilizador apagado; `dist/` preservado.

### Assets e análise

```
$ python3 android-app/tool/sync_web_assets.py --check
assets/web OK — 12 ficheiros, 399560 bytes, iguais ao site

$ flutter analyze
Analyzing android-app...
No issues found! (ran in 3.4s)

$ flutter test
00:04 +35: All tests passed!
```

### Build

```
$ flutter build apk --release
Running Gradle task 'assembleRelease'...                           50.1s
✓ Built build/app/outputs/flutter-apk/app-release.apk (46.0MB)
```

(Aviso de KGP do `flutter_tts` já conhecido na 1.0.0; não impede o build.)

### APK

```
$ ls -l dist/sabichao-android-1.0.1.apk
-rw-rw-r-- 1 roger roger 45965988 Dec 16 09:17 dist/sabichao-android-1.0.1.apk

$ sha256sum dist/sabichao-android-1.0.1.apk
c6aef9b569c70d349e9d153682d14686e9cb23e3247c20fc7122446187fbe7bd  dist/sabichao-android-1.0.1.apk
```

`aapt2 dump badging` (build-tools 36.0.0):

```
package: name='pt.sabichao.app' versionCode='2' versionName='1.0.1' platformBuildVersionName='16' platformBuildVersionCode='36' compileSdkVersion='36' compileSdkVersionCodename='16'
minSdkVersion:'24'
targetSdkVersion:'36'
uses-permission: name='android.permission.INTERNET'
uses-permission: name='pt.sabichao.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
application-label:'Sabichão'
native-code: 'arm64-v8a' 'armeabi-v7a' 'x86_64'
```

`apksigner verify --print-certs`: `Verifies`, v2 true, `CN=Android Debug`, SHA-256
`c59d75595b671c5a9e6bb35d318eca82757a20bab4d42998536cdba792ae8f2b` (mesma keystore da 1.0.0).

### Conteúdo do APK (assets embutidos iguais byte a byte ao site)

| Ficheiro | MD5 no APK | MD5 no site | Igual |
| --- | --- | --- | --- |
| `assets/flutter_assets/assets/web/index.html` | `31272b98f7f9de907c3d0d671addf569` | `31272b98f7f9de907c3d0d671addf569` | sim |
| `assets/flutter_assets/assets/web/assets/app.js` | `0595e71be06552fbda9c4bbc91f59854` | `0595e71be06552fbda9c4bbc91f59854` | sim |
| `assets/flutter_assets/assets/web/assets/app.css` | `d821a42b00105e0137f98bf1a229dcae` | `d821a42b00105e0137f98bf1a229dcae` | sim |
| `assets/flutter_assets/assets/web/sw.js` | `07eba38ddacb8c0ad588c8203d3ff30e` | `07eba38ddacb8c0ad588c8203d3ff30e` | sim |
| `assets/flutter_assets/assets/web/manifest.webmanifest` | `c8ee70004942345a764b3cb220fe93ba` | `c8ee70004942345a764b3cb220fe93ba` | sim |

- 12 ficheiros web no APK (`assets/flutter_assets/assets/web/`).
- `sw.js` embutido: `const CACHE = 'sabichao-v17'`.
- `assets/app.js` embutido: 41 ocorrências de `companhia` (fluxo jogo → modo presente);
  0 ocorrências de `Contas` em `app.js` e em `index.html` (ecrã de modo antigo removido).

### Não testado

Instalação/execução em Android real ou emulador (sem dispositivo; emulador por falta de disco),
como na 1.0.0. Testes Playwright da web não re-corridos aqui: HEAD `a3dde0d` já tinha QA
480/480 PASS + 90 relatórios axe com 0 violações e nenhum ficheiro web foi alterado neste rebuild.

## Entrega 1.0.0 (JGP-22, 2026-12-15)

Registo da verificação da entrega **JGP-22** em 2026-12-15. Sem dispositivo nem emulador
(não havia telemóvel ligado e o emulador não foi instalado por falta de disco): a verificação
é estática, Dart/Node e de inspeção do APK. Os testes Playwright da web continuam a ser a
fonte de verdade dos jogos (nenhum ficheiro web foi tocado nesta entrega).

## Ambiente

- Flutter 3.50.3 stable (Dart 3.14.3, DevTools 2.61.0)
- OpenJDK 17.0.21.1 (Temurin)
- Android SDK: `platform-tools` 37.0.3, `platforms;android-36`, `build-tools;36.0.0`
- AGP 9.3.1, Gradle 9.5.0, Kotlin 2.4.20
- Node v22 (só para o teste do shim)

## Análise e testes

```
$ python3 android-app/tool/sync_web_assets.py --check
assets/web OK — 12 ficheiros, 392840 bytes, iguais ao site

$ flutter analyze
Analyzing android-app...
No issues found! (ran in 5.3s)

$ flutter test
00:04 +35: All tests passed!

$ node android-app/tool/shim_test.mjs
...
13 testes do shim passaram
```

Os 35 testes `flutter test` cobrem:

- `test/asset_server_test.dart` — servidor HTTP local a sério (HttpClient/Socket): rotas, MIME,
  404/405, travessia de diretórios, pedidos em paralelo;
- `test/assets_test.dart` — assets completos, cópia `assets/web/` sincronizada com o site e
  bundle Flutter (`rootBundle`);
- `test/tts_bridge_test.dart` — ponte TTS com MethodChannel falso: idiomas/fallback, taxa,
  erros, substituição, cancelamento, confirmação única por `id`;
- `test/tts_shim_test.dart` — corre `tool/shim_test.mjs` (13 testes Node do shim Web Speech).

## Build

```
$ flutter build apk --release
Running Gradle task 'assembleRelease'...                           97.9s
✓ Built build/app/outputs/flutter-apk/app-release.apk (46.0MB)
```

## APK

```
$ ls -l dist/sabichao-android-1.0.0.apk
-rw-rw-r-- 1 roger roger 45964212 Dec 15 04:10 dist/sabichao-android-1.0.0.apk

$ sha256sum dist/sabichao-android-1.0.0.apk
15f3f5e50f9af4e5955d367b94179f47ffb904de7b9b8d54b4c31f5700a8defb  dist/sabichao-android-1.0.0.apk
```

`aapt2 dump badging` (build-tools 36.0.0):

```
package: name='pt.sabichao.app' versionCode='1' versionName='1.0.0' platformBuildVersionName='16' platformBuildVersionCode='36' compileSdkVersion='36' compileSdkVersionCodename='16'
minSdkVersion:'24'
targetSdkVersion:'36'
uses-permission: name='android.permission.INTERNET'
uses-permission: name='pt.sabichao.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
application-label:'Sabichão'
launchable-activity: name='pt.sabichao.app.MainActivity'  label='' icon=''
native-code: 'arm64-v8a' 'armeabi-v7a' 'x86_64'
```

`apksigner verify --print-certs`:

```
Verifies
Verified using v1 scheme (JAR signing): false
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): false
Signer #1 certificate DN: C=US, O=Android, CN=Android Debug
Signer #1 certificate SHA-256 digest: c59d75595b671c5a9e6bb35d318eca82757a20bab4d42998536cdba792ae8f2b
```

## Conteúdo do APK

- `.so` (stripped): `arm64-v8a/libflutter.so` 11 346 624 B, `armeabi-v7a/libflutter.so` 8 458 756 B,
  `x86_64/libflutter.so` 12 467 696 B + `libapp.so` (~3,9–4,2 MB por ABI).
- `AndroidManifest.xml`: `<queries>` com `TTS_SERVICE` e `PROCESS_TEXT`, `usesCleartextTraffic=true`,
  `applicationLabel` Sabichão.
- `assets/flutter_assets/assets/web/` — 12 ficheiros, comparados byte a byte com o site (0 diferenças):
  `index.html` (30 210 B), `sw.js` (2 142 B), `manifest.webmanifest` (976 B),
  `assets/app.js` (152 720 B), `assets/app.css` (49 144 B), `assets/favicon.svg`,
  `assets/icon-192.png`, `assets/icon-512.png`, `assets/fonts/{baloo2,nunito}.woff2` e
  `assets/fonts/OFL-{baloo2,nunito}.txt`.
- `assets/flutter_assets/assets/tts_shim.js` (7 919 B).

## O que não foi testado

- Instalação/execução num Android real ou emulador (sem dispositivo ligado; emulador não
  instalado por disco). Em particular: áudio do `flutter_tts` num aparelho, safe areas e botão
  voltar físico foram validados por revisão de código e testes Dart, não em runtime Android.
- Testes Playwright da web: não corridos porque nenhum ficheiro web foi alterado nesta entrega.

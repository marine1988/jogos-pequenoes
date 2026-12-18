# App Android (Flutter) — Sabichão

Embrulho Android do Sabichão: a **mesma app web** (os 14 jogos, menu, painel dos pais,
PT/EN, biblioteca de áudio PT-PT, contas online e ranking) corre dentro de um WebView, com os
ficheiros embutidos no APK e **sem rede** para jogar. Só Android — iPhone fica para depois.
Contas e ranking (opcionais) usam a API de produção por HTTPS.

- **Package:** `pt.sabichao.app`
- **Versão:** `1.0.4` (versionCode `5`)
- **Nome no launcher:** Sabichão
- **Código:** [`android-app/`](../android-app)
- **APK:** `dist/sabichao-android-1.0.4.apk` (261 549 003 bytes / ~261,5 MB, fora do git — ver [Instalar](#instalar) e [APK entregue](#apk-entregue))

## Decisões

| Decisão | Porquê |
| --- | --- |
| **Flutter + WebView** (`flutter_inappwebview` 6.1.5) | Não se reescrevem os jogos: o site é a fonte de verdade. Um WebView sobre os assets do próprio APK garante o mesmo comportamento dos testes Playwright. |
| **Servidor HTTP local** (`HttpServer` em `127.0.0.1`, porta aleatória) | O `file://` dá origem opaca (sem `localStorage` fiável, caminhos e `fetch` diferentes). Com `http://127.0.0.1:<porta>/` os caminhos relativos, o `localStorage` (`caca-letras-v1`) e o service worker funcionam como no site, e nada sai do aparelho. O servidor só escuta no loopback e serve exclusivamente os ficheiros embutidos em `assets/web/` (sem travessia de diretórios; testado). |
| **Cópia dos assets em `android-app/assets/web/`** | O `pubspec` do Flutter só embute ficheiros dentro do pacote. `tool/sync_web_assets.py` copia `index.html`, `manifest.webmanifest`, `sw.js` e `assets/**` do site (incluindo os 6 841 MP3 PT e os 7 432 MP3 EN e os manifests por idioma/jogo) e tem modo `--check` (usado num teste) para apanhar cópias dessincronizadas. |
| **Biblioteca de áudio embutida** | `pubspec.yaml` lista também `assets/web/assets/audio/pt/` e `assets/web/assets/audio/en/` — o Flutter não desce a subdiretórios automaticamente, por isso cada pasta de assets é declarada à parte. Os 6 841 MP3 PT (~76,5 MB) + 7 432 MP3 EN (~134,0 MB) e os seus manifests entram no APK: o jogo fala com as vozes gravadas PT-PT e EN mesmo sem rede; fora do inventário (nomes de jogadores, Começa Por) cai no TTS nativo. |
| **API de produção no APK (`assets/api_shim.js`)** | Como o WebView serve o site de `http://127.0.0.1:<porta>/`, os pedidos relativos `/api/…` de contas/ranking bateriam no `HttpServer` local (que só serve assets). Um shim de `fetch` injetado em `AT_DOCUMENT_START` (antes do `app.js`, ao lado do shim de TTS) reescreve só os pedidos `/api/…` da própria origem para `https://sabichao-jogos.vercel.app/api/…` (o backend responde com CORS `*` e `no-store`). Tudo o resto continua local; sem rede os pedidos falham e a app mostra «Sem ligação…» sem bloquear o jogo. O site publicado não leva o shim (continua relativo). |
| **Shim de TTS em JS** (`assets/tts_shim.js`) injetado com `AT_DOCUMENT_START` | O Android System WebView não tem `window.speechSynthesis`. O shim (antes do `app.js`) define `SpeechSynthesisUtterance` e `speechSynthesis` (`speak`, `cancel`, `getVoices`, `addEventListener('voiceschanged')`), encaminha `speak` por JSON para `callHandler('sabichaoTTS')` e recebe `window.__sabichaoTTS.onEnd(id, ok)` do Dart, que dispara `onend`/`onerror` para o `say()` de `app.js` resolver e as rondas avançarem. Sem bridge, termina com `onerror` de imediato (o jogo nunca fica à espera). |
| **Voz nativa** (`flutter_tts` 4.2.5) | Fala com o motor TTS do Android; `pt-PT` por omissão e `en-GB` no pack inglês, com cadeia de fallback (`pt-PT → pt-BR → pt`; `en-GB → en-US → en`) verificado com `isLanguageAvailable`. A taxa 0,85 do Web Speech é convertida para a escala do plugin (`× 0,5` → 0,425, onde 0,5 é o normal). Cada `id` é confirmado exatamente uma vez (fim, erro, cancelamento ou substituição). |
| **Plugin Android vendorizado** (`third_party/flutter_inappwebview_android`) | O `flutter_inappwebview_android` 1.1.3 publicado não compila com AGP 9 (`getDefaultProguardFile('proguard-android.txt')` foi removido, `lintOptions` também, e traz um `buildscript` com AGP 8.0.1). Copiou-se o pacote para `third_party/` e adaptou-se **só** o `android/build.gradle` (detalhe em `third_party/flutter_inappwebview_android/NOTICE.md`), ligado por `dependency_overrides` no `pubspec.yaml`. O Dart do plugin não foi tocado. |
| **Tema índigo noturno** | `--noite` `#1B2A4A` na janela, ecrã de arranque (`launch_background`), barra de estado/navegação e splash Flutter; sem flash branco. |
| **Ícone** | `assets/icon-full.png` = `assets/icon-512.png` do site achatado sobre `#1B2A4A` (o original tem cantos arredondados transparentes). `flutter_launcher_icons` gera mipmaps legacy e ícone adaptativo (fundo `#1B2A4A`). |
| **Orientações e safe areas** | Sem bloqueio de orientação (o site tem layout próprio para landscape, testado a 844×390); o WebView vive dentro de `SafeArea` e a app usa edge-to-edge com barras transparentes/índigo. |
| **Botão voltar** | `PopScope(canPop: false)`: com histórico (hash `#letras`) faz `goBack()`; sem histórico mas com hash dentro de um jogo faz `goHome()`; no ecrã inicial pede **dois toques em 2 s** («Toca outra vez em voltar para sair»). Nunca sai da app por engano a meio de um jogo. |
| **Permissões mínimas** | `INTERNET` (só para o loopback; nenhum pedido sai do aparelho), `usesCleartextTraffic` (HTTP em `127.0.0.1`), `<queries>` para `TTS_SERVICE` (Android 11+) e `PROCESS_TEXT` (plugin de texto do Flutter). Sem armazenamento, câmara, localização nem contas. |
| **Navegação fechada** | `shouldOverrideUrlLoading` só deixa passar `127.0.0.1:<porta>` da instância e `about:`/`data:`/`blob:`; tudo o resto é cancelado. |
| **Versão e package** | `1.0.1+2`, `pt.sabichao.app` (namespace e `applicationId`), JDK 17, **AGP 9.3.1 + Gradle 9.5.0 + Kotlin 2.4.20** — o par do template do Flutter 3.50.3 (o plugin Gradle do Flutter exige Gradle ≥ 9.3.1 e falha com AGP 8.13). O `ndkVersion` não é fixado pelo projeto; o toolchain do Flutter aponta para o NDK `28.2.13676358`, usado apenas para `llvm-strip` das `.so` (motor Flutter/plugins) — ver [Nota do host](#nota-do-host-disco-apertado). |
| **minSdk / targetSdk** | `minSdk 24` (Android 7.0+) e `targetSdk 36` (via `flutter.minSdkVersion`/`flutter.targetSdkVersion` do Flutter 3.50.3). |

## Estrutura

```
android-app/
  pubspec.yaml                    deps, assets embutidos (web + áudio + shims), config do ícone
  lib/main.dart                   app Flutter: arranque, WebView, shims, botão voltar, tema, erros
  lib/src/asset_server.dart       servidor HTTP local + fontes de assets (bundle/disco) + MIME
  lib/src/tts_bridge.dart         ponte flutter_tts ↔ shim (idioma, taxa, confirmação única)
  assets/tts_shim.js              shim Web Speech API para o WebView
  assets/api_shim.js              shim de fetch: /api/… → API de produção (contas e ranking)
  assets/icon-full.png            ícone quadrado para o launcher
  assets/web/                     cópia do site (gerada por tool/sync_web_assets.py), com áudio
  third_party/
    flutter_inappwebview_android/ cópia do plugin 1.1.3 com android/build.gradle adaptado ao AGP 9 (NOTICE.md)
  tool/sync_web_assets.py         copia/verifica os ficheiros do site
  tool/shim_test.mjs              13 testes Node do shim de TTS
  tool/api_shim_test.mjs          9 testes Node do shim de API
  test/asset_server_test.dart     servidor local a sério (HttpClient/Socket): rotas, MIME, 404/405, travessia, paralelo
  test/assets_test.dart           assets completos, cópia sincronizada, bundle Flutter, áudio e shims
  test/tts_bridge_test.dart       ponte TTS com MethodChannel falso: idiomas, taxa, erros, substituição, cancelamento
  test/tts_shim_test.dart         corre tool/shim_test.mjs dentro do flutter test
  test/api_shim_test.dart         corre tool/api_shim_test.mjs dentro do flutter test
  android/                        projeto Android (manifest, ícones, estilos, MainActivity em pt/sabichao/app)
```

## Como construir

Pré-requisitos (versões usadas nesta entrega):

| Ferramenta | Versão |
| --- | --- |
| Flutter | 3.50.3 stable (Dart 3.14.3) |
| JDK | Temurin 17 (OpenJDK 17.0.21.1) |
| Android SDK | `platform-tools` 37.0.3, `platforms;android-36`, `build-tools;36.0.0`, NDK `28.2.13676358` (só `llvm-strip`; o Flutter instala-o sozinho se faltar) |
| Node.js | só para o teste do shim (v22 no host) |

Sem Android Studio e sem emulador: `cmdline-tools` + licenças aceites (`yes | sdkmanager --licenses`).

```bash
# 1. (se o site mudou) sincronizar os assets embutidos — tem de dar "OK"
python3 android-app/tool/sync_web_assets.py
python3 android-app/tool/sync_web_assets.py --check

# 2. (só se o ícone mudou) regenerar mipmaps/ícone adaptativo
cd android-app && dart run flutter_launcher_icons

# 3. análise e testes
cd android-app
flutter analyze
flutter test

# 4. APK de release (universal: arm64-v8a + armeabi-v7a + x86_64)
flutter build apk --release
# -> build/app/outputs/flutter-apk/app-release.apk

# 5. copiar para dist/ (fora do git)
mkdir -p ../dist && cp build/app/outputs/flutter-apk/app-release.apk ../dist/sabichao-android-1.0.4.apk
```

A variável de ambiente usada localmente para o toolchain (não é preciso install global):

```bash
export JAVA_HOME="$HOME/tools/jdk17"
export ANDROID_HOME="$HOME/tools/android-sdk"
export PATH="$JAVA_HOME/bin:$HOME/tools/flutter-sdk/flutter/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
```

### Nota do host (disco apertado)

O build foi feito neste servidor com ~12 GB livres (o disco está a ~88 %). O Flutter 3.50.3
exige o NDK `28.2.13676358` — só para o `llvm-strip` das `.so` do motor Flutter, que sem
strip ficam com ~150 MB cada (APK de ~154 MB em vez de ~46 MB). Descarregar o NDK completo
(~700 MB de zip + ~2,5 GB descompactado) não cabia, por isso:

- `~/tools/android-sdk/ndk/28.2.13676358/` tem um `source.properties` mínimo (marca o NDK
  como instalado para o `flutter build` não correr o `sdkmanager`);
- `.../toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-*` são symlinks para o LLVM 21 do
  Ubuntu extraído em `~/tools/llvm21deb/root` (`apt-get download llvm-21 llvm-21-tools` +
  `dpkg-deb -x`). **Nota:** na 1.0.1 o `root` estava em `/tmp/llvmdeb` (tmpfs), que é apagado
  no reboot — num rebuild seguinte o `llvm-strip` falha em `StripDebugSymbols`; agora vive em
  `~/tools/llvm21deb` (persistente) e os 74 symlinks do NDK apontam para lá.

Nada disto está no repositório: numa máquina normal o Flutter instala o NDK sozinho e o
build é o mesmo (`flutter build apk --release`). No host, antes do build, foram limpos
`~/.npm` (706 MB), `~/.cache/uv` (165 MB), a cache antiga do Gradle 8.14.3 e `build/`.

Antes de chegar ao AGP 9 tentou-se AGP 8.13.0 + Gradle 8.14.3 para evitar o NDK: o plugin
Gradle do Flutter 3.50.3 rejeita Gradle < 9.3.1 e, com o flag
`--android-skip-build-dependency-validation`, rebenta na API do AGP (`getDefaultConfig()`).
O par AGP 9.3.1/Gradle 9.5.0 do template é o caminho suportado.

## Instalar

O APK **não é commitado** (está em `dist/`, ignorado pelo git). Com `adb` e o telemóvel/tablet
em depuração USB:

```bash
adb install -r dist/sabichao-android-1.0.4.apk
```

Sem computador: copiar `dist/sabichao-android-1.0.4.apk` para o aparelho (cabo USB, Drive,
Telegram para si próprio…) e abrir; o Android pede para permitir «instalar aplicações
desconhecidas» para essa app (Definições → Segurança → Instalar origens desconhecidas).

Requisitos do aparelho: **Android 7.0+** (minSdk 24). Recomendado ter o
motor de TTS do Android com voz **pt-PT** instalada (Definições → Sistema → Idiomas →
Saída de texto para voz). Com as bibliotecas de áudio embutidas, as frases do inventário PT-PT e
EN tocam sempre (mesmo sem voz do sistema); as restantes (nomes de jogadores, Começa Por) usam o
TTS e, sem voz instalada, continuam com as frases escritas (o `say()` de `app.js` tem
tempo limite próprio e o shim confirma de imediato). Contas online e ranking precisam de
ligação à internet; sem rede mostram «Sem ligação…» e os jogos continuam.

## APK entregue

Versão **1.0.4** (versionCode 5, 2026-12-18): primeiro rebuild com as **duas bibliotecas de áudio
atuais** — PT-PT OmniVoice (**6 841 MP3** + `manifest.json` + 15 parciais, 76 502 880 B) e EN Edge
TTS `en-GB-SoniaNeural` (**7 432 MP3** + `manifest.json` + 15 parciais, 134 008 800 B) — e `sw.js`
com `CACHE` `sabichao-v27` (app.js com `loadManifest` por idioma, `trocaIdiomaAudio`, prefetch do
jogo, `S.velocidade`/`S.mudo`). Frente à 1.0.3 (6 797 MP3 PT, nenhum EN, `sabichao-v22`), o APK
passa de ~124 MB para ~261 MB (quase todo o crescimento é a biblioteca EN, guardada sem compressão
no zip). Resto igual à 1.0.3/1.0.2: roda dentada no topo com conta de adulto, opção de **áudio**
(biblioteca vs voz do aparelho), **idioma** nas definições (bandeiras PT/EN), **contas online**,
**pontuações na nuvem**, ecrã de **ranking** («Geral» + 14 jogos, top 20) e `/api/…` reescritos
para produção pelo `api_shim.js`. Inclui tudo o que já vinha na 1.0.1 (fluxo jogo → modo,
onboarding 1–4 crianças, textos revistos).

| Campo | Valor |
| --- | --- |
| Caminho | `/home/roger/projetos/jogos-pequenoes/dist/sabichao-android-1.0.4.apk` |
| Tamanho | 261 549 003 bytes (aprox. 261,5 MB; o `flutter build` reporta 261.5MB) |
| `sha256` | `4404bb4e4944f79dee6dc6140421aa808d07cd824ce8d3f7e0abcc53f1ee93ea` |
| Package / versão | `pt.sabichao.app` / `1.0.4` (versionCode `5`) |
| Label | Sabichão |
| SDKs | minSdk 24 (Android 7.0), target/compileSdk 36 |
| ABIs | `arm64-v8a`, `armeabi-v7a`, `x86_64` (APK universal) |
| Assinatura | debug keystore do template (`CN=Android Debug`), APK Signature Scheme v2 — `apksigner verify` OK |
| Permissões | `INTERNET` (+ `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` gerada pelo AndroidX) |
| Conteúdo web | 14 317 ficheiros idênticos ao site (CRC32/MD5/SHA-256); áudio PT: 6 841 MP3 (76 502 880 B) + 16 JSON; áudio EN: 7 432 MP3 (134 008 800 B) + 16 JSON |

Versões anteriores: 1.0.3 (124 426 065 B, sha256 `3663ba6b…966df332`, biblioteca PT-PT OmniVoice
com 6 797 MP3, `sabichao-v22`), 1.0.2 (134 095 473 B, sha256 `be50bdb4…550b338`, biblioteca de
áudio pt-BR/voxcpm2-tts, contas/ranking e API de produção), 1.0.1 (45 965 988 B, sha256
`c6aef9b5…7fbe7bd`, fluxo jogo → modo) e 1.0.0 (45 964 212 B, sha256 `15f3f5e5…70a8defb`).

## Assinatura

O APK de release é assinado com a **keystore de debug do template Flutter**
(`signingConfigs.getByName("debug")` em `android/app/build.gradle.kts`), o que é aceitável
para **sideload** e testes: qualquer Android instala, mas:

- não serve para o Google Play;
- cada máquina que construir gera outra keystore de debug — para atualizar um APK instalado
  por cima de outro é preciso usar a mesma keystore (ou desinstalar antes).

Para uma chave própria de release:

```bash
keytool -genkeypair -v -keystore ~/sabichao-release.jks -keyalg RSA -keysize 2048 \
  -validity 10000 -alias sabichao -storepass '...' -keypass '...'
```

Criar `android-app/android/key.properties` (`storeFile`, `storePassword`, `keyAlias`,
`keyPassword` — já no `.gitignore`) e apontar `buildTypes.release.signingConfig` para ela.
A chave nunca vai para o repositório.

## Limitações conhecidas

- **Só Android** (iPhone/iPad fica para depois; a hipótese PWA/web app para iOS vê-se mais tarde).
- **Não foi instalado num dispositivo nem emulador** nesta entrega (não há telemóvel ligado e
  o emulador não foi instalado por falta de disco). A verificação foi estática + Dart/Node
  (39 testes `flutter test`, 22 testes Node dos shims: 13 do TTS + 9 da API) + inspeção do APK
  (`aapt2 dump badging`, `apksigner verify`, 14 317 ficheiros web, 6 841 MP3 PT e 7 432 MP3 EN
  comparados por CRC32/MD5/SHA-256 com o site) + emulação do WebView em Playwright
  (`tests/apk-api.spec.ts`, com o shim de API real injetado). Os testes Playwright da web
  continuam a ser a fonte de verdade dos jogos.
- **Tamanho do APK:** ~261 MB por causa das bibliotecas de áudio embutidas (+~76,5 MB de MP3 PT e
  +~134 MB de MP3 EN); o Android instala-o por sideload sem problema, mas não serve para o Google
  Play (assinatura debug).
- **Contas e ranking precisam de rede:** os pedidos vão para
  `https://sabichao-jogos.vercel.app` (HTTPS, CORS `*`); offline a app mostra «Sem ligação…»
  no ranking e nos diálogos de conta, sem bloquear jogos nem progresso local.
- **Voz depende do sistema** para o que não está na biblioteca: o timbre e a disponibilidade da
  voz pt-PT variam por aparelho (motor Google TTS ou outro). Se só houver `pt-BR`, o bridge
  usa-a como fallback.
- **Assinatura debug** (ver acima).
- **Service worker** registra-se também em `127.0.0.1` (origem segura); é inofensivo (cache
  local dos mesmos assets embutidos) e mantém o comportamento do site offline.
- O `localStorage` vive dentro do WebView e é limpo se o utilizador limpar os dados da app.
- Cada atualização do site obriga a repetir `sync_web_assets.py` + rebuild + subir
  `version` no `pubspec.yaml` (o Android só aceita `versionCode` maior para atualizar).

## Como isto foi verificado

Comandos e resultados desta entrega em [`docs/audit/android-app-qa.md`](audit/android-app-qa.md)
(análise, 39 testes Dart/Flutter, 22 testes Node dos shims, `aapt2 dump badging`, conteúdo do
APK, tamanho/sha256, verificação de hashes dos 14 317 ficheiros web e dos 6 841 MP3 PT + 7 432 MP3
EN).

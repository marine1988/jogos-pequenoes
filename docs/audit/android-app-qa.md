# QA — App Android (Flutter) + APK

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

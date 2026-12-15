# QA — App Android (Flutter) + APK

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

# Sabichão — app Android (Flutter)

Embrulho Android do site do Sabichão: WebView sobre os assets embutidos, servidos por um
`HttpServer` local em `127.0.0.1`, com voz nativa (`flutter_tts`) através de um shim de
`speechSynthesis` injetado antes do `app.js`. As bibliotecas de áudio PT-PT (6 841 MP3 + manifests)
e EN (7 432 MP3 + manifests) vão embutidas no APK; contas online e ranking usam a API de produção
via HTTPS (o shim
`assets/api_shim.js` reescreve `fetch('/api/…')` para `https://sabichao-jogos.vercel.app`).
Documentação completa (decisões, build, instalação, assinatura, limitações):
[`../docs/android-app.md`](../docs/android-app.md).

```bash
# assets do site -> assets/web/ (correr sempre que o site mudar)
python3 tool/sync_web_assets.py
python3 tool/sync_web_assets.py --check

cd android-app   # (esta pasta)
flutter analyze
flutter test
flutter build apk --release
# APK: build/app/outputs/flutter-apk/app-release.apk (~261 MB com as bibliotecas de áudio PT+EN)
```

- Package `pt.sabichao.app` · versão `1.0.4+5` · Flutter 3.50.3 / Dart 3.14.3 / JDK 17 /
  Android SDK platform 36 + build-tools 36.0.0 · AGP 9.3.1 / Gradle 9.5.0 / Kotlin 2.4.20.
- `assets/web/assets/audio/pt/` e `assets/web/assets/audio/en/` estão listados à parte no
  `pubspec.yaml`: o Flutter não desce a subdiretórios automaticamente.
- `assets/api_shim.js` é injetado em `AT_DOCUMENT_START` antes do `tts_shim.js`/`app.js`;
  reescreve só `fetch('/api/…')` da origem da página (`http://127.0.0.1:<porta>`) para a API de
  produção. O resto dos pedidos continua local.
- `third_party/flutter_inappwebview_android/` é o plugin 1.1.3 com o `android/build.gradle`
  adaptado ao AGP 9 (ver `NOTICE.md`), ligado por `dependency_overrides` no `pubspec.yaml`.
- Testes: `test/asset_server_test.dart` (servidor HTTP real), `test/assets_test.dart`
  (assets + sincronização + bundle + áudio + shims), `test/tts_bridge_test.dart` (ponte TTS),
  `test/tts_shim_test.dart` (corre `tool/shim_test.mjs` em Node, 13 testes),
  `test/api_shim_test.dart` (corre `tool/api_shim_test.mjs` em Node, 9 testes).

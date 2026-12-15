# Sabichão — app Android (Flutter)

Embrulho Android do site do Sabichão: WebView sobre os assets embutidos, servidos por um
`HttpServer` local em `127.0.0.1`, com voz nativa (`flutter_tts`) através de um shim de
`speechSynthesis` injetado antes do `app.js`. Documentação completa (decisões, build,
instalação, assinatura, limitações): [`../docs/android-app.md`](../docs/android-app.md).

```bash
# assets do site -> assets/web/ (correr sempre que o site mudar)
python3 tool/sync_web_assets.py

cd android-app   # (esta pasta)
flutter analyze
flutter test
flutter build apk --release
# APK: build/app/outputs/flutter-apk/app-release.apk
```

- Package `pt.sabichao.app` · versão `1.0.0+1` · Flutter 3.50.3 / Dart 3.14.3 / JDK 17 /
  Android SDK platform 36 + build-tools 36.0.0 · AGP 9.3.1 / Gradle 9.5.0 / Kotlin 2.4.20.
- `third_party/flutter_inappwebview_android/` é o plugin 1.1.3 com o `android/build.gradle`
  adaptado ao AGP 9 (ver `NOTICE.md`), ligado por `dependency_overrides` no `pubspec.yaml`.
- Testes: `test/asset_server_test.dart` (servidor HTTP real), `test/assets_test.dart`
  (assets + sincronização + bundle), `test/tts_bridge_test.dart` (ponte TTS),
  `test/tts_shim_test.dart` (corre `tool/shim_test.mjs` em Node).

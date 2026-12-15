# third_party/flutter_inappwebview_android

Cópia local do pacote [`flutter_inappwebview_android`](https://pub.dev/packages/flutter_inappwebview_android)
**1.1.3** (licença MIT, ver `LICENSE`, © Lorenzo Pichilli), sobreposta em `pubspec.yaml`
via `dependency_overrides` porque a versão publicada não compila com o toolchain do
Flutter 3.50.3 (AGP 9.3.1 + Gradle 9.5.0).

## Alterações em relação ao original

- `android/build.gradle`:
  - `getDefaultProguardFile('proguard-android.txt')` → `proguard-android-optimize.txt`
    (o AGP 9 deixou de aceitar `proguard-android.txt`);
  - `lintOptions` → `lint` (DSL removido no AGP 9);
  - removido o bloco `buildscript` com `com.android.tools.build:gradle:8.0.1` (passa a
    usar o AGP do projeto);
  - `compileSdk 34` → `36`, `minSdkVersion 19` → `24` (alinhado com o app);
  - bloco `dependencies` movido para fora de `android {}` e `compileOptions` Java 17.
- `example/` e `test/` do pacote original não foram copiados (não fazem parte do build).

Sem alterações em `lib/` (Dart) nem em `android/src/` (Kotlin/Java).

Quando o upstream publicar uma versão compatível com AGP 9, remover esta pasta e o
`dependency_overrides`.

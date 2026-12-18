import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('assets/web tem todos os ficheiros do site', () {
    const required = [
      'index.html',
      'manifest.webmanifest',
      'sw.js',
      'assets/app.css',
      'assets/app.js',
      'assets/favicon.svg',
      'assets/icon-192.png',
      'assets/icon-512.png',
      'assets/fonts/baloo2.woff2',
      'assets/fonts/nunito.woff2',
      'assets/audio/pt/manifest.json',
      'assets/audio/pt/manifest.comum.json',
    ];
    for (final rel in required) {
      expect(File('assets/web/$rel').existsSync(), isTrue, reason: 'falta assets/web/$rel');
      expect(File('assets/web/$rel').lengthSync(), greaterThan(0), reason: '$rel está vazio');
    }
  });

  test('assets/web está sincronizado com o site (correr tool/sync_web_assets.py)', () {
    final root = Directory.current.parent;
    expect(File('${root.path}/index.html').existsSync(), isTrue,
        reason: 'o teste espera correr dentro de jogos-pequenoes/android-app');
    final sources = <String, File>{
      'index.html': File('${root.path}/index.html'),
      'manifest.webmanifest': File('${root.path}/manifest.webmanifest'),
      'sw.js': File('${root.path}/sw.js'),
    };
    final assetsDir = Directory('${root.path}/assets');
    for (final entity in assetsDir.listSync(recursive: true).whereType<File>()) {
      final rel = 'assets/${entity.path.substring(assetsDir.path.length + 1).replaceAll(Platform.pathSeparator, '/')}';
      sources[rel] = entity;
    }
    for (final entry in sources.entries) {
      final copy = File('assets/web/${entry.key}');
      expect(copy.existsSync(), isTrue, reason: 'falta a cópia assets/web/${entry.key}');
      expect(
        base64.encode(copy.readAsBytesSync()),
        base64.encode(entry.value.readAsBytesSync()),
        reason: 'assets/web/${entry.key} está diferente do site — correr python3 android-app/tool/sync_web_assets.py',
      );
    }
    final copied = Directory('assets/web').listSync(recursive: true).whereType<File>().map((f) {
      return f.path.replaceAll(Platform.pathSeparator, '/');
    }).toSet();
    for (final rel in copied) {
      final inner = rel.substring('assets/web/'.length);
      expect(sources.containsKey(inner), isTrue, reason: 'extra em assets/web: $inner');
    }
  });

  test('index.html referencia ficheiros locais que existem', () {
    final html = File('assets/web/index.html').readAsStringSync();
    final refs = <String>[];
    for (final m in RegExp(r'''(?:href|src)="([^"#]+)"''').allMatches(html)) {
      final ref = m.group(1)!;
      if (ref.startsWith('http') || ref.startsWith('data:') || ref.startsWith('mailto:')) continue;
      if (ref.startsWith('//')) continue;
      refs.add(ref.startsWith('/') ? ref.substring(1) : ref);
    }
    expect(refs, isNotEmpty);
    for (final ref in refs) {
      expect(File('assets/web/$ref').existsSync(), isTrue, reason: 'index.html pede $ref');
    }
  });

  test('o bundle Flutter inclui index.html, app.js, app.css, sw.js e o shim', () async {
    for (final key in [
      'assets/web/index.html',
      'assets/web/assets/app.js',
      'assets/web/assets/app.css',
      'assets/web/sw.js',
      'assets/web/manifest.webmanifest',
      'assets/web/assets/fonts/baloo2.woff2',
      'assets/tts_shim.js',
    ]) {
      final data = await rootBundle.load(key);
      expect(data.lengthInBytes, greaterThan(0), reason: key);
    }
    final shim = await rootBundle.loadString('assets/tts_shim.js');
    expect(shim, contains('__sabichaoTTS'));
    expect(shim, contains('speechSynthesis'));
    final index = await rootBundle.loadString('assets/web/index.html');
    expect(index, contains('Sabichão'));
  });

  test('a biblioteca de áudio PT-PT está em assets/web e no bundle Flutter', () async {
    // manifest no disco: 6 841 entradas = 6 841 MP3 existentes (>500 bytes)
    final manifest =
        jsonDecode(File('assets/web/assets/audio/pt/manifest.json').readAsStringSync())
            as Map<String, dynamic>;
    expect(manifest.length, 6841, reason: 'entradas do manifest');
    for (final entry in manifest.entries) {
      final rel = entry.value as String;
      expect(rel, startsWith('assets/audio/pt/'), reason: 'caminho relativo ao site');
      final f = File('assets/web/$rel');
      expect(f.existsSync(), isTrue, reason: 'falta assets/web/$rel');
      expect(f.lengthSync(), greaterThan(500), reason: '$rel vazio');
    }
    // no bundle Flutter (é isto que vai para o APK): manifest legível e um MP3 real
    final bundled = await rootBundle.loadString('assets/web/assets/audio/pt/manifest.json');
    expect(jsonDecode(bundled), isA<Map<String, dynamic>>());
    // manifests por jogo (JGP-44) também no bundle: comum + letras
    final comum = jsonDecode(
      await rootBundle.loadString('assets/web/assets/audio/pt/manifest.comum.json'),
    ) as Map<String, dynamic>;
    expect(comum.length, 62, reason: 'manifest comum no bundle');
    final letras = jsonDecode(
      await rootBundle.loadString('assets/web/assets/audio/pt/manifest.letras.json'),
    ) as Map<String, dynamic>;
    expect(letras.length, 965, reason: 'manifest de letras no bundle');
    for (final parcial in [comum, letras]) {
      for (final rel in parcial.values) {
        expect(File('assets/web/$rel').existsSync(), isTrue, reason: 'falta assets/web/$rel');
      }
    }
    final chave = manifest.keys.first;
    final audio = await rootBundle.load('assets/web/${manifest[chave]}');
    final onDisk = File('assets/web/${manifest[chave]}').readAsBytesSync();
    expect(audio.lengthInBytes, onDisk.length, reason: 'MP3 do bundle difere do disco');
    expect(audio.buffer.asUint8List(audio.offsetInBytes, audio.lengthInBytes), onDisk);
  });

  test('a biblioteca de áudio EN está em assets/web e no bundle Flutter', () async {
    // manifest EN no disco: 7 432 entradas = 7 432 MP3 existentes (>500 bytes)
    final manifest =
        jsonDecode(File('assets/web/assets/audio/en/manifest.json').readAsStringSync())
            as Map<String, dynamic>;
    expect(manifest.length, 7432, reason: 'entradas do manifest EN');
    for (final entry in manifest.entries) {
      final rel = entry.value as String;
      expect(rel, startsWith('assets/audio/en/'), reason: 'caminho relativo ao site');
      final f = File('assets/web/$rel');
      expect(f.existsSync(), isTrue, reason: 'falta assets/web/$rel');
      expect(f.lengthSync(), greaterThan(500), reason: '$rel vazio');
    }
    // no bundle Flutter (é isto que vai para o APK): manifests por jogo EN + um MP3 real
    final comum = jsonDecode(
      await rootBundle.loadString('assets/web/assets/audio/en/manifest.comum.json'),
    ) as Map<String, dynamic>;
    expect(comum.length, 94, reason: 'manifest comum EN no bundle');
    final letras = jsonDecode(
      await rootBundle.loadString('assets/web/assets/audio/en/manifest.letras.json'),
    ) as Map<String, dynamic>;
    expect(letras.length, 1247, reason: 'manifest de letras EN no bundle');
    final chave = manifest.keys.first;
    final audio = await rootBundle.load('assets/web/${manifest[chave]}');
    final onDisk = File('assets/web/${manifest[chave]}').readAsBytesSync();
    expect(audio.lengthInBytes, onDisk.length, reason: 'MP3 EN do bundle difere do disco');
    expect(audio.buffer.asUint8List(audio.offsetInBytes, audio.lengthInBytes), onDisk);
  });

  test('o shim de API vai no bundle e manda /api/ para produção', () async {
    final shim = await rootBundle.loadString('assets/api_shim.js');
    expect(shim, contains('__SABICHAO_API_SHIM__'));
    expect(shim, contains("https://sabichao-jogos.vercel.app"));
    expect(shim, contains('/api/'));
    expect(shim, contains('root.fetch = function'));
  });

  test('o shim de TTS é injetado antes do app.js (o app.js usa speechSynthesis no boot)', () {
    final shim = File('assets/tts_shim.js').readAsStringSync();
    final app = File('assets/web/assets/app.js').readAsStringSync();
    // o app.js depende de window.speechSynthesis e de SpeechSynthesisUtterance
    expect(app, contains('speechSynthesis'));
    expect(app, contains('SpeechSynthesisUtterance'));
    // o shim define ambos e expõe o callback de fim
    expect(shim, contains('SpeechSynthesisUtterance'));
    expect(shim, contains('speechSynthesis'));
    expect(shim, contains('__sabichaoTTS'));
    expect(shim, contains('callHandler'));
    expect(shim, contains('sabichaoTTS'));
    expect(shim, contains('voiceschanged'));
  });
}

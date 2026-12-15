import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Corre o harness Node do shim de TTS (tool/shim_test.mjs): valida o contrato
/// entre o shim JS injetado no WebView, o `say()` de app.js e o bridge Dart.
void main() {
  test('shim de TTS passa os testes em Node (tool/shim_test.mjs)', () async {
    ProcessResult result;
    try {
      result = await Process.run(
        'node',
        ['tool/shim_test.mjs'],
        workingDirectory: Directory.current.path,
      );
    } on ProcessException catch (e) {
      markTestSkipped('node não está instalado: $e');
      return;
    }
    final out = '${result.stdout}'.trim();
    final err = '${result.stderr}'.trim();
    expect(result.exitCode, 0, reason: 'shim_test.mjs falhou\n$out\n$err');
    expect(out, contains('testes do shim passaram'));
    final passed = RegExp(r'^ok - ', multiLine: true).allMatches(out).length;
    expect(passed, greaterThanOrEqualTo(12), reason: out);
  });
}

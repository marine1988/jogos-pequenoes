import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Corre o harness Node do shim de API do APK (tool/api_shim_test.mjs): valida
/// que `fetch('/api/…')` no WebView é reescrito para a API de produção.
void main() {
  test('shim de API passa os testes em Node (tool/api_shim_test.mjs)', () async {
    ProcessResult result;
    try {
      result = await Process.run(
        'node',
        ['tool/api_shim_test.mjs'],
        workingDirectory: Directory.current.path,
      );
    } on ProcessException catch (e) {
      markTestSkipped('node não está instalado: $e');
      return;
    }
    final out = '${result.stdout}'.trim();
    final err = '${result.stderr}'.trim();
    expect(result.exitCode, 0, reason: 'api_shim_test.mjs falhou\n$out\n$err');
    expect(out, contains('testes do shim de API passaram'));
    final passed = RegExp(r'^ok - ', multiLine: true).allMatches(out).length;
    expect(passed, greaterThanOrEqualTo(9), reason: out);
  });
}

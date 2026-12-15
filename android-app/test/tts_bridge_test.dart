import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:sabichao/src/tts_bridge.dart';

/// Plataforma `flutter_tts` falsa: regista as chamadas e controla respostas.
class FakeTtsPlatform {
  final List<MethodCall> calls = <MethodCall>[];
  final Set<String> available = <String>{'pt-PT', 'en-GB', 'en-US', 'pt', 'en'};
  final List<int> onEndLog = <int>[];
  final List<bool> onEndOk = <bool>[];

  bool holdSpeak = false;
  Completer<void>? _speakGate;
  int speakResult = 1;
  bool throwOnSpeak = false;

  Future<dynamic> handle(MethodCall call) async {
    calls.add(call);
    switch (call.method) {
      case 'isLanguageAvailable':
        return available.contains(call.arguments.toString());
      case 'speak':
        if (holdSpeak) {
          _speakGate ??= Completer<void>();
          await _speakGate!.future;
        }
        if (throwOnSpeak) throw PlatformException(code: 'TTS', message: 'falhou');
        return speakResult;
      default:
        return 1;
    }
  }

  void releaseSpeak() {
    holdSpeak = false;
    final gate = _speakGate;
    _speakGate = null;
    if (gate != null && !gate.isCompleted) gate.complete();
  }

  List<MethodCall> where(String method) => calls.where((c) => c.method == method).toList();

  int count(String method) => where(method).length;

  void onEnd(int id, bool ok) {
    onEndLog.add(id);
    onEndOk.add(ok);
  }
}

Future<void> waitFor(bool Function() predicate, {int tries = 200}) async {
  for (var i = 0; i < tries; i++) {
    if (predicate()) return;
    await Future<void>.delayed(const Duration(milliseconds: 1));
  }
  fail('condição não se cumpriu a tempo');
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const channel = MethodChannel('flutter_tts');
  late FakeTtsPlatform fake;
  late FlutterTts tts;
  late TtsBridge bridge;

  setUp(() {
    fake = FakeTtsPlatform();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) => fake.handle(call));
    tts = FlutterTts();
    bridge = TtsBridge(onEnd: (id, ok) async => fake.onEnd(id, ok), tts: tts);
  });

  tearDown(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(channel, null);
  });

  test('ttsSpeechRate: 1.0 do Web Speech é 0.5 no flutter_tts', () {
    expect(TtsBridge.ttsSpeechRate(1.0), 0.5);
    expect(TtsBridge.ttsSpeechRate(0.85), closeTo(0.425, 1e-9));
    expect(TtsBridge.ttsSpeechRate(0.3), closeTo(0.15, 1e-9));
    expect(TtsBridge.ttsSpeechRate(0.05), 0.1); // mínimo
    expect(TtsBridge.ttsSpeechRate(4.0), 1.0); // máximo
    expect(TtsBridge.ttsSpeechRate(double.nan), 0.5); // NaN -> normal
  });

  test('normalizeLanguage e languageCandidates', () {
    expect(TtsBridge.normalizeLanguage('pt_pt'), 'pt-PT');
    expect(TtsBridge.normalizeLanguage('pt-BR'), 'pt-BR');
    expect(TtsBridge.normalizeLanguage('EN'), 'en');
    expect(TtsBridge.normalizeLanguage('  en_gb '), 'en-GB');
    expect(TtsBridge.normalizeLanguage(null), isNull);
    expect(TtsBridge.normalizeLanguage(''), isNull);
    expect(TtsBridge.languageCandidates('pt-PT'), ['pt-PT', 'pt-BR', 'pt']);
    expect(TtsBridge.languageCandidates('en-GB'), ['en-GB', 'en-US', 'en']);
    expect(TtsBridge.languageCandidates('en-US'), ['en-US', 'en-GB', 'en']);
    expect(TtsBridge.languageCandidates(null), ['pt-PT', 'pt-BR', 'pt']);
    expect(TtsBridge.languageCandidates('fr-FR').take(1), ['fr-FR']);
  });

  test('handlePayload fala em pt-PT e confirma o id uma vez no fim', () async {
    await bridge.handlePayload('{"id":7,"text":"Quantos são?","lang":"pt-PT","rate":0.85}');

    final methods = fake.calls.map((c) => c.method).toList();
    expect(methods, containsAllInOrder(['stop', 'awaitSpeakCompletion', 'setLanguage', 'setSpeechRate', 'speak']));
    expect(fake.where('awaitSpeakCompletion').single.arguments, true);
    expect(fake.where('setLanguage').single.arguments, 'pt-PT');
    expect(fake.where('setSpeechRate').single.arguments, closeTo(0.425, 1e-9));
    expect(fake.where('speak').single.arguments, 'Quantos são?'); // em Linux o plugin passa string
    expect(fake.onEndLog, [7]);
    expect(fake.onEndOk, [true]);
    // volume e pitch fixados uma só vez
    expect(fake.count('setVolume'), 1);
    expect(fake.count('setPitch'), 1);
  });

  test('en-GB é usado quando pedido (idioma do pack inglês)', () async {
    await bridge.handlePayload('{"id":2,"text":"Which one?","lang":"en-GB","rate":1}');
    expect(fake.where('setLanguage').single.arguments, 'en-GB');
    expect(fake.where('setSpeechRate').single.arguments, 0.5);
    expect(fake.onEndLog, [2]);
    expect(fake.onEndOk, [true]);
  });

  test('idioma indisponível cai para o primeiro parecido e memoriza', () async {
    fake.available
      ..clear()
      ..addAll({'pt-BR', 'pt'});
    await bridge.handlePayload('{"id":1,"text":"olá","lang":"pt-PT","rate":1}');
    expect(fake.where('setLanguage').single.arguments, 'pt-BR');
    expect(fake.where('isLanguageAvailable').map((c) => c.arguments), ['pt-PT', 'pt-BR']);

    await bridge.handlePayload('{"id":2,"text":"adeus","lang":"pt-PT","rate":1}');
    // cache: não voltou a perguntar ao sistema
    expect(fake.count('isLanguageAvailable'), 2);
    expect(fake.where('setLanguage').map((c) => c.arguments), ['pt-BR', 'pt-BR']);
    expect(fake.onEndLog, [1, 2]);
  });

  test('payload inválido é ignorado sem falar nem confirmar', () async {
    for (final payload in ['não é json', '[]', '{}', '{"id":1}', '{"text":"x"}', '{"id":"1","text":"x"}', '{"id":1,"text":42}']) {
      await bridge.handlePayload(payload);
    }
    expect(fake.calls, isEmpty);
    expect(fake.onEndLog, isEmpty);
  });

  test('texto vazio ou só espaços confirma sem falar', () async {
    await bridge.speak(id: 3, text: '   ');
    expect(fake.count('speak'), 0);
    expect(fake.onEndLog, [3]);
    expect(fake.onEndOk, [true]);
  });

  test('erro do motor (resultado 0) confirma ok=false', () async {
    fake.speakResult = 0;
    await bridge.speak(id: 4, text: 'olá');
    expect(fake.onEndLog, [4]);
    expect(fake.onEndOk, [false]);
  });

  test('exceção do plugin confirma ok=false sem rebentar', () async {
    fake.throwOnSpeak = true;
    await bridge.speak(id: 5, text: 'olá');
    expect(fake.onEndLog, [5]);
    expect(fake.onEndOk, [false]);
  });

  test('callback speak.onError do plugin confirma ok=false uma vez', () async {
    fake.holdSpeak = true;
    final f = bridge.speak(id: 9, text: 'olá');
    await waitFor(() => fake.count('speak') == 1);
    await tts.platformCallHandler(const MethodCall('speak.onError', 'boom'));
    await waitFor(() => fake.onEndLog.isNotEmpty);
    expect(fake.onEndLog, [9]);
    expect(fake.onEndOk, [false]);
    fake.releaseSpeak();
    await f;
    expect(fake.onEndLog, [9]); // não repetiu
  });

  test('fala nova interrompe a anterior e confirma ambos uma vez', () async {
    fake.holdSpeak = true;
    final f1 = bridge.speak(id: 1, text: 'primeira');
    await waitFor(() => fake.count('speak') == 1);
    final f2 = bridge.speak(id: 2, text: 'segunda');
    await waitFor(() => fake.onEndLog.isNotEmpty);
    expect(fake.onEndLog, [1]);
    expect(fake.onEndOk, [false]);
    await waitFor(() => fake.count('speak') == 2);
    fake.releaseSpeak();
    await Future.wait([f1, f2]);
    expect(fake.onEndLog, [1, 2]);
    expect(fake.onEndOk, [false, true]);
    expect(fake.count('stop'), greaterThanOrEqualTo(2));
  });

  test('cancel() confirma a fala em curso uma vez e chama stop', () async {
    fake.holdSpeak = true;
    final f = bridge.speak(id: 11, text: 'longa');
    await waitFor(() => fake.count('speak') == 1);
    await bridge.cancel();
    expect(fake.onEndLog, [11]);
    expect(fake.onEndOk, [true]);
    await bridge.cancel();
    expect(fake.onEndLog, [11]);
    fake.releaseSpeak();
    await f;
    expect(fake.onEndLog, [11]);
    expect(fake.count('stop'), greaterThanOrEqualTo(2));
  });

  test('dispose() cancela a fala em curso', () async {
    fake.holdSpeak = true;
    final f = bridge.speak(id: 12, text: 'longa');
    await waitFor(() => fake.count('speak') == 1);
    await bridge.dispose();
    expect(fake.onEndLog, [12]);
    fake.releaseSpeak();
    await f;
  });

  test('sequência de rondas: cada fala recebe o seu onEnd pela ordem certa', () async {
    for (var i = 1; i <= 5; i++) {
      await bridge.handlePayload('{"id":$i,"text":"frase $i","lang":"pt-PT","rate":0.85}');
    }
    expect(fake.onEndLog, [1, 2, 3, 4, 5]);
    expect(fake.onEndOk, everyElement(isTrue));
    expect(fake.count('speak'), 5);
  });
}

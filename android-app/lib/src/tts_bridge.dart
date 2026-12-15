import 'dart:async';
import 'dart:convert';

import 'package:flutter_tts/flutter_tts.dart';

/// Ponte entre o shim de TTS do WebView (`assets/tts_shim.js`) e o TTS nativo
/// do Android (`flutter_tts`).
///
/// O JS envia `{"id", "text", "lang", "rate"}`; aqui fala-se com o motor do
/// sistema e, no fim (ou em erro/cancelamento), chama-se `onEnd(id, ok)` para o
/// JS disparar `onend`/`onerror` e o `say()` de app.js resolver.
///
/// Garantia: cada `id` recebido é confirmado exatamente uma vez, mesmo que
/// chegue outra fala pelo meio (a anterior é interrompida e confirmada).
class TtsBridge {
  TtsBridge({
    required this.onEnd,
    FlutterTts? tts,
  }) : _tts = tts ?? FlutterTts() {
    _tts.setErrorHandler((_) {
      final active = _active;
      if (active != null) unawaited(_complete(active, false));
    });
  }

  final FlutterTts _tts;

  /// Chamado no fim de cada fala (ou erro/cancelamento) com o `id` do JS.
  final Future<void> Function(int id, bool ok) onEnd;

  _Active? _active;
  int _gen = 0;
  bool _configured = false;
  final Map<String, bool> _languageCache = <String, bool>{};

  /// Converte a taxa do Web Speech (1.0 = normal) para o `setSpeechRate` do
  /// flutter_tts, onde 0.5 é o normal (o plugin Android multiplica por 2).
  static double ttsSpeechRate(double webRate) {
    final rate = webRate.isFinite ? webRate : 1.0;
    return (rate * 0.5).clamp(0.1, 1.0).toDouble();
  }

  /// Normaliza `pt_pt`/`pt-pt` para `pt-PT`; devolve null se não houver idioma.
  static String? normalizeLanguage(String? raw) {
    if (raw == null) return null;
    final parts = raw.trim().replaceAll('_', '-').split('-').where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return null;
    if (parts.length == 1) return parts.first.toLowerCase();
    return '${parts[0].toLowerCase()}-${parts[1].toUpperCase()}';
  }

  /// Idiomas a tentar por ordem, do pedido para o mais parecido.
  static List<String> languageCandidates(String? requested) {
    final want = normalizeLanguage(requested) ?? 'pt-PT';
    final primary = want.split('-').first;
    final list = <String>[want];
    if (primary == 'pt') {
      list.addAll(const ['pt-PT', 'pt-BR', 'pt']);
    } else if (primary == 'en') {
      list.addAll(const ['en-GB', 'en-US', 'en']);
    } else {
      list.addAll(const ['en-GB', 'en-US', 'en', 'pt-PT', 'pt']);
    }
    final seen = <String>{};
    return list.where(seen.add).toList();
  }

  /// Ponto de entrada do lado Dart: recebe o JSON enviado pelo JS.
  Future<void> handlePayload(String payload) async {
    dynamic data;
    try {
      data = jsonDecode(payload);
    } catch (_) {
      return;
    }
    if (data is! Map) return;
    final idRaw = data['id'];
    final textRaw = data['text'];
    if (idRaw is! num || textRaw is! String) return;
    final langRaw = data['lang'];
    final rateRaw = data['rate'];
    await speak(
      id: idRaw.toInt(),
      text: textRaw,
      lang: langRaw is String ? langRaw : null,
      rate: rateRaw is num ? rateRaw.toDouble() : 1.0,
    );
  }

  /// Fala [text] e confirma [id] quando terminar.
  Future<void> speak({
    required int id,
    required String text,
    String? lang,
    double rate = 1.0,
  }) async {
    final gen = ++_gen;
    final prev = _active;
    _active = null;
    if (prev != null) await _safeOnEnd(prev.id, false);
    if (text.trim().isEmpty) {
      await _safeOnEnd(id, true);
      return;
    }

    // Cala o motor antes de registar a fala nova: o `onStop` do plugin não
    // pode ser confundido com o fim desta utterance.
    try {
      await _tts.stop();
    } catch (_) {}
    if (gen != _gen) {
      // Chegou outra fala enquanto parávamos; o JS já cancelou esta.
      await _safeOnEnd(id, false);
      return;
    }

    final active = _Active(id, gen);
    _active = active;
    try {
      await _ensureConfigured();
      final picked = await _resolveLanguage(lang);
      await _tts.setLanguage(picked);
      await _tts.setSpeechRate(ttsSpeechRate(rate));
      if (!identical(_active, active)) return; // substituída entretanto
      final result = await _tts.speak(text);
      await _complete(active, _isSuccess(result));
    } catch (_) {
      await _complete(active, false);
    }
  }

  /// Interrompe a fala em curso e confirma o id pendente (o `quiet()` de app.js
  /// também incrementa o `sayId`, por isso a confirmação é inofensiva).
  Future<void> cancel() async {
    _gen++;
    final prev = _active;
    _active = null;
    if (prev != null) await _safeOnEnd(prev.id, true);
    try {
      await _tts.stop();
    } catch (_) {}
  }

  Future<void> dispose() async {
    await cancel();
  }

  Future<void> _ensureConfigured() async {
    if (_configured) return;
    _configured = true;
    try {
      await _tts.awaitSpeakCompletion(true);
      await _tts.setVolume(1.0);
      await _tts.setPitch(1.0);
    } catch (_) {
      _configured = false;
      rethrow;
    }
  }

  Future<String> _resolveLanguage(String? requested) async {
    final candidates = languageCandidates(requested);
    for (final candidate in candidates) {
      final available = _languageCache[candidate] ??= await _isLanguageAvailable(candidate);
      if (available) return candidate;
    }
    return candidates.first; // nenhuma confirmada: fica a preferida do pedido
  }

  Future<bool> _isLanguageAvailable(String language) async {
    try {
      final result = await _tts.isLanguageAvailable(language);
      return result == true || result == 1 || result == '1';
    } catch (_) {
      return false;
    }
  }

  static bool _isSuccess(dynamic result) {
    if (result == null) return true;
    if (result == false) return false;
    if (result is num) return result != 0;
    if (result is String) return result != '0' && result.isNotEmpty;
    return true;
  }

  Future<void> _complete(_Active active, bool ok) async {
    if (!identical(_active, active)) return; // já confirmada ou substituída
    _active = null;
    await _safeOnEnd(active.id, ok);
  }

  Future<void> _safeOnEnd(int id, bool ok) async {
    try {
      await onEnd(id, ok);
    } catch (_) {
      // A página pode já não existir (WebView fechado durante a fala).
    }
  }
}

class _Active {
  _Active(this.id, this.gen);
  final int id;
  final int gen;
}

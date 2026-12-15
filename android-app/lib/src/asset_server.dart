import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/services.dart' show AssetBundle, rootBundle;

/// Fonte de bytes para o servidor local: mapeia um caminho relativo
/// (ex.: `assets/app.js`) para o conteúdo, ou `null` se não existir.
abstract class WebAssetSource {
  Future<Uint8List?> load(String path);
}

/// Lê os ficheiros do disco (testes e ferramentas de linha de comandos).
class DirectoryWebAssetSource implements WebAssetSource {
  DirectoryWebAssetSource(this.root);

  final Directory root;

  @override
  Future<Uint8List?> load(String path) async {
    final segments = path.split('/');
    if (segments.isEmpty || segments.any((s) => s.isEmpty || s == '.' || s == '..' || s.contains('\\'))) {
      return null;
    }
    final file = File('${root.path}${Platform.pathSeparator}${segments.join(Platform.pathSeparator)}');
    try {
      if (!await file.exists()) return null;
      final type = await FileSystemEntity.type(file.path, followLinks: false);
      if (type != FileSystemEntityType.file) return null;
      return await file.readAsBytes();
    } catch (_) {
      return null;
    }
  }
}

/// Lê os ficheiros embutidos no APK (`assets/web/...`), sem rede.
///
/// Guarda em memória o que já leu: a app inteira tem menos de 1 MB e assim
/// cada pedido repetido do WebView não volta a descodificar o bundle.
class BundleWebAssetSource implements WebAssetSource {
  BundleWebAssetSource({AssetBundle? bundle, this.prefix = 'assets/web/'})
      : bundle = bundle ?? rootBundle;

  final AssetBundle bundle;
  final String prefix;
  final Map<String, Uint8List?> _cache = <String, Uint8List?>{};

  @override
  Future<Uint8List?> load(String path) async {
    final key = '$prefix$path';
    if (_cache.containsKey(key)) return _cache[key];
    try {
      final data = await bundle.load(key);
      final bytes = data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes);
      _cache[key] = bytes;
      return bytes;
    } catch (_) {
      _cache[key] = null;
      return null;
    }
  }
}

/// Tipo MIME pelo sufixo do ficheiro.
String mimeTypeFor(String path) {
  final dot = path.lastIndexOf('.');
  final ext = dot == -1 ? '' : path.substring(dot + 1).toLowerCase();
  switch (ext) {
    case 'html':
    case 'htm':
      return 'text/html; charset=utf-8';
    case 'js':
    case 'mjs':
      return 'text/javascript; charset=utf-8';
    case 'css':
      return 'text/css; charset=utf-8';
    case 'json':
      return 'application/json; charset=utf-8';
    case 'webmanifest':
      return 'application/manifest+json; charset=utf-8';
    case 'svg':
      return 'image/svg+xml';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'ico':
      return 'image/x-icon';
    case 'woff2':
      return 'font/woff2';
    case 'woff':
      return 'font/woff';
    case 'ttf':
      return 'font/ttf';
    case 'txt':
      return 'text/plain; charset=utf-8';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
    default:
      return 'application/octet-stream';
  }
}

/// Servidor HTTP mínimo preso a `127.0.0.1` (porta aleatória por defeito) que
/// serve os ficheiros do site embutidos no APK.
///
/// Porquê um servidor e não `file://`: o WebView precisa de uma origem
/// `http://127.0.0.1:<porta>` própria para o `localStorage`, o service worker
/// e os caminhos relativos funcionarem exatamente como no site, e para nada
/// depender da rede.
class LocalWebServer {
  LocalWebServer(this.source);

  final WebAssetSource source;

  HttpServer? _server;
  StreamSubscription<HttpRequest>? _sub;

  bool get isRunning => _server != null;

  int get port {
    final server = _server;
    if (server == null) throw StateError('servidor não iniciado');
    return server.port;
  }

  Uri get baseUri => Uri.parse('http://127.0.0.1:$port/');

  /// Arranca o servidor em `127.0.0.1`. Com [port] = 0 o sistema escolhe uma
  /// porta livre (o normal, para nunca colidir com outra app ou instância).
  Future<void> start({int port = 0}) async {
    if (_server != null) return;
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, port);
    _server = server;
    _sub = server.listen((HttpRequest request) {
      unawaited(_handle(request));
    }, onError: (_) {}, cancelOnError: false);
  }

  Future<void> stop() async {
    final sub = _sub;
    final server = _server;
    _sub = null;
    _server = null;
    if (sub != null) {
      try {
        await sub.cancel();
      } catch (_) {}
    }
    if (server != null) {
      try {
        await server.close(force: true);
      } catch (_) {}
    }
  }

  Future<void> _handle(HttpRequest request) async {
    final response = request.response;
    try {
      if (request.method != 'GET' && request.method != 'HEAD') {
        response.statusCode = HttpStatus.methodNotAllowed;
        response.headers.set(HttpHeaders.allowHeader, 'GET, HEAD');
        response.headers.contentType = ContentType('text', 'plain', charset: 'utf-8');
        const body = '405 Method Not Allowed';
        response.contentLength = body.length;
        if (request.method != 'HEAD') response.write(body);
        await response.close();
        return;
      }

      // `request.uri.path` já vem descodificado (%20 -> espaço, %2F -> /).
      final rawPath = request.uri.path;
      if (rawPath.contains('\u0000') || rawPath.contains('\\')) {
        await _sendText(request, HttpStatus.badRequest, '400 Bad Request');
        return;
      }
      final segments = rawPath.split('/').where((s) => s.isNotEmpty).toList();
      if (segments.any((s) => s == '.' || s == '..')) {
        await _sendText(request, HttpStatus.forbidden, '403 Forbidden');
        return;
      }
      if (segments.isEmpty) segments.add('index.html');
      final path = segments.join('/');

      final data = await source.load(path);
      if (data == null) {
        await _sendText(request, HttpStatus.notFound, '404 Not Found');
        return;
      }

      response.statusCode = HttpStatus.ok;
      response.headers.contentType = ContentType.parse(mimeTypeFor(path));
      response.headers.set('X-Content-Type-Options', 'nosniff');
      response.headers.set(HttpHeaders.cacheControlHeader, 'no-cache');
      response.contentLength = data.length;
      if (request.method == 'GET' && data.isNotEmpty) response.add(data);
      await response.close();
    } catch (_) {
      try {
        response.statusCode = HttpStatus.internalServerError;
        response.headers.contentType = ContentType('text', 'plain', charset: 'utf-8');
        const body = '500 Internal Server Error';
        response.contentLength = body.length;
        response.write(body);
        await response.close();
      } catch (_) {
        // Nada mais a fazer: o cliente já pode ter fechado a ligação.
      }
    }
  }

  Future<void> _sendText(HttpRequest request, int status, String body) async {
    final response = request.response;
    response.statusCode = status;
    response.headers.contentType = ContentType('text', 'plain', charset: 'utf-8');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    final bytes = Uint8List.fromList(body.codeUnits);
    response.contentLength = bytes.length;
    if (request.method != 'HEAD') response.add(bytes);
    await response.close();
  }
}

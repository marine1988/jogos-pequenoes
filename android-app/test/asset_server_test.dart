import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:sabichao/src/asset_server.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() {
    // O flutter_test substitui o HttpClient global por um falso que não fala
    // com sockets reais; aqui queremos testar o servidor HTTP a sério.
    HttpOverrides.global = null;
  });

  late LocalWebServer server;

  setUp(() async {
    server = LocalWebServer(DirectoryWebAssetSource(Directory('assets/web')));
    await server.start();
  });

  tearDown(() async {
    await server.stop();
  });

  Future<_Resp> request(String path, {String method = 'GET'}) async {
    final client = HttpClient();
    try {
      final req = await client.openUrl(method, Uri.parse('http://127.0.0.1:${server.port}$path'));
      final res = await req.close();
      final body = await res.fold<List<int>>(<int>[], (acc, chunk) => acc..addAll(chunk));
      final headers = <String, String>{};
      res.headers.forEach((name, values) => headers[name] = values.join(','));
      return _Resp(res.statusCode, headers, Uint8List.fromList(body));
    } finally {
      client.close(force: true);
    }
  }

  Future<String> rawRequest(String rawPath) async {
    final socket = await Socket.connect('127.0.0.1', server.port);
    socket.write('GET $rawPath HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n');
    await socket.flush();
    final bytes = await socket.fold<List<int>>(<int>[], (acc, chunk) => acc..addAll(chunk));
    socket.destroy();
    return utf8.decode(bytes, allowMalformed: true);
  }

  test('liga só em 127.0.0.1 com porta aleatória', () {
    expect(server.isRunning, isTrue);
    expect(server.port, greaterThan(0));
    expect(server.baseUri.scheme, 'http');
    expect(server.baseUri.host, '127.0.0.1');
    expect(server.baseUri.port, server.port);
  });

  test('GET / serve index.html com o tipo e o conteúdo exatos', () async {
    final expected = await File('assets/web/index.html').readAsBytes();
    final res = await request('/');
    expect(res.status, 200);
    expect(res.headers['content-type'], 'text/html; charset=utf-8');
    expect(res.headers['content-length'], '${expected.length}');
    expect(res.headers['x-content-type-options'], 'nosniff');
    expect(res.body, expected);
    expect(utf8.decode(res.body), contains('<!doctype html>'));
  });

  test('GET /index.html e query string', () async {
    final a = await request('/index.html');
    final b = await request('/index.html?utm=1');
    expect(a.status, 200);
    expect(b.status, 200);
    expect(a.body, b.body);
  });

  test('assets do jogo: app.js, app.css, sw.js, manifest, fontes e ícones', () async {
    final cases = <String, String>{
      'assets/app.js': 'text/javascript; charset=utf-8',
      'assets/app.css': 'text/css; charset=utf-8',
      'sw.js': 'text/javascript; charset=utf-8',
      'manifest.webmanifest': 'application/manifest+json; charset=utf-8',
      'assets/fonts/baloo2.woff2': 'font/woff2',
      'assets/fonts/nunito.woff2': 'font/woff2',
      'assets/icon-192.png': 'image/png',
      'assets/icon-512.png': 'image/png',
      'assets/favicon.svg': 'image/svg+xml',
    };
    for (final entry in cases.entries) {
      final expected = await File('assets/web/${entry.key}').readAsBytes();
      final res = await request('/${entry.key}');
      expect(res.status, 200, reason: entry.key);
      expect(res.headers['content-type'], entry.value, reason: entry.key);
      expect(res.body.length, expected.length, reason: entry.key);
      expect(res.body, expected, reason: entry.key);
    }
  });

  test('sw.js lista os ficheiros que o servidor serve', () async {
    final sw = await File('assets/web/sw.js').readAsString();
    final paths = RegExp(r"'\./([^']*)'").allMatches(sw).map((m) => m.group(1)!).where((p) => p.isNotEmpty);
    expect(paths, isNotEmpty);
    for (final p in paths) {
      final res = await request('/$p');
      expect(res.status, 200, reason: 'sw.js pede ./$p');
    }
  });

  test('404 para ficheiro inexistente e para diretórios', () async {
    for (final path in ['/nao-existe.js', '/assets/', '/assets', '/assets/fonts/', '/assets/app.js/x']) {
      final res = await request(path);
      expect(res.status, 404, reason: path);
      expect(utf8.decode(res.body), contains('404'));
      expect(res.headers['content-type'], startsWith('text/plain'));
    }
  });

  test('405 para POST/PUT/DELETE com Allow', () async {
    for (final method in ['POST', 'PUT', 'DELETE']) {
      final res = await request('/', method: method);
      expect(res.status, 405, reason: method);
      expect(res.headers['allow'], 'GET, HEAD');
    }
  });

  test('HEAD devolve cabeçalhos sem corpo', () async {
    final expected = await File('assets/web/assets/app.js').length();
    final res = await request('/assets/app.js', method: 'HEAD');
    expect(res.status, 200);
    expect(res.headers['content-length'], '$expected');
    expect(res.body, isEmpty);
  });

  test('não deixa sair da raiz (path traversal)', () async {
    for (final raw in [
      '/assets/%2e%2e/pubspec.yaml',
      '/assets/%2e%2e/%2e%2e/README.md',
      '/%2e%2e/pubspec.yaml',
      '/assets/..%5cpubspec.yaml',
    ]) {
      final text = await rawRequest(raw);
      final firstLine = text.split('\r\n').first;
      expect(
        firstLine.contains(' 403 ') || firstLine.contains(' 400 ') || firstLine.contains(' 404 '),
        isTrue,
        reason: '$raw -> $firstLine',
      );
      expect(text, isNot(contains('name: sabichao')));
    }
  });

  test('pedidos em paralelo (20) respondem todos bem', () async {
    final futures = List<Future<_Resp>>.generate(20, (i) {
      return request(i.isEven ? '/assets/app.js' : '/index.html');
    });
    final results = await Future.wait(futures);
    for (final r in results) {
      expect(r.status, 200);
      expect(r.body, isNotEmpty);
    }
  });

  test('stop() para o servidor e start() volta a arrancar noutra porta', () async {
    final oldPort = server.port;
    await server.stop();
    expect(server.isRunning, isFalse);
    await server.stop(); // idempotente
    await server.start();
    expect(server.isRunning, isTrue);
    final res = await request('/');
    expect(res.status, 200);
    // a porta pode ou não ser a mesma (o SO pode reutilizá-la); o importante é servir
    expect(server.port, greaterThan(0));
    expect(oldPort, greaterThan(0));
  });

  test('start() duas vezes não rebenta', () async {
    final port = server.port;
    await server.start();
    expect(server.port, port);
  });

  test('mimeTypeFor cobre os tipos usados pelo site', () {
    expect(mimeTypeFor('index.html'), 'text/html; charset=utf-8');
    expect(mimeTypeFor('assets/app.js'), 'text/javascript; charset=utf-8');
    expect(mimeTypeFor('a.woff2'), 'font/woff2');
    expect(mimeTypeFor('manifest.webmanifest'), 'application/manifest+json; charset=utf-8');
    expect(mimeTypeFor('sem-extensao'), 'application/octet-stream');
  });

  test('BundleWebAssetSource lê do asset bundle (sem rede)', () async {
    final source = BundleWebAssetSource();
    final bytes = await source.load('index.html');
    expect(bytes, isNotNull);
    expect(utf8.decode(bytes!), contains('Sabichão'));
    // segunda leitura usa a cache em memória
    final again = await source.load('index.html');
    expect(identical(bytes, again), isTrue);
    expect(await source.load('nao-existe.txt'), isNull);
  });

  test('DirectoryWebAssetSource recusa caminhos estranhos', () async {
    final source = DirectoryWebAssetSource(Directory('assets/web'));
    expect(await source.load('../tts_shim.js'), isNull);
    expect(await source.load('assets'), isNull); // diretório
    expect(await source.load('assets/app.js'), isNotNull);
  });
}

class _Resp {
  _Resp(this.status, this.headers, this.body);
  final int status;
  final Map<String, String> headers;
  final Uint8List body;
}

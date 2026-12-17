import 'dart:async';
import 'dart:collection';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:material_ui/material_ui.dart';

import 'src/asset_server.dart';
import 'src/tts_bridge.dart';

/// Céu índigo do Sabichão (o mesmo `--noite` de assets/app.css).
const Color kNoite = Color(0xFF1B2A4A);
const Color kTeal = Color(0xFF2EC4B6);
const Color kAreia = Color(0xFFF4EBDD);

const SystemUiOverlayStyle kOverlay = SystemUiOverlayStyle(
  statusBarColor: Colors.transparent,
  statusBarIconBrightness: Brightness.light,
  statusBarBrightness: Brightness.dark,
  systemNavigationBarColor: kNoite,
  systemNavigationBarIconBrightness: Brightness.light,
);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  SystemChrome.setSystemUIOverlayStyle(kOverlay);
  runApp(const SabichaoApp());
}

class SabichaoApp extends StatelessWidget {
  const SabichaoApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Sabichão',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        scaffoldBackgroundColor: kNoite,
        colorScheme: const ColorScheme.dark(
          primary: kTeal,
          onPrimary: Color(0xFF0D1B33),
          secondary: Color(0xFFFFD479),
          surface: kNoite,
          onSurface: kAreia,
        ),
      ),
      home: const WebHomePage(),
    );
  }
}

class WebHomePage extends StatefulWidget {
  const WebHomePage({super.key});

  @override
  State<WebHomePage> createState() => _WebHomePageState();
}

class _WebHomePageState extends State<WebHomePage> with WidgetsBindingObserver {
  final LocalWebServer _server = LocalWebServer(BundleWebAssetSource());

  late final TtsBridge _tts;
  InAppWebViewController? _controller;

  String _shimSource = '';
  String _apiShimSource = '';
  Uri? _url;
  String? _error;
  bool _loading = true;
  double _progress = 0;
  DateTime? _lastBackAt;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _tts = TtsBridge(onEnd: _notifyTtsEnd);
    unawaited(_boot());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    unawaited(_tts.dispose());
    unawaited(_server.stop());
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused || state == AppLifecycleState.detached) {
      unawaited(_tts.cancel());
    }
  }

  Future<void> _boot() async {
    try {
      final shim = await rootBundle.loadString('assets/tts_shim.js');
      final apiShim = await rootBundle.loadString('assets/api_shim.js');
      await _server.start();
      if (!mounted) return;
      setState(() {
        _shimSource = shim;
        _apiShimSource = apiShim;
        _url = _server.baseUri;
        _loading = true;
        _progress = 0;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Não foi possível arrancar os jogos.\n$e';
      });
    }
  }

  Future<void> _retry() async {
    setState(() {
      _error = null;
      _loading = true;
      _progress = 0;
      _url = null;
      _controller = null;
    });
    await _tts.cancel();
    await _server.stop();
    if (!mounted) return;
    await _boot();
  }

  Future<void> _notifyTtsEnd(int id, bool ok) async {
    final controller = _controller;
    if (controller == null) return;
    try {
      await controller.evaluateJavascript(
        source: 'window.__sabichaoTTS&&window.__sabichaoTTS.onEnd($id,${ok ? 'true' : 'false'});',
      );
    } catch (_) {
      // WebView fechado ou página em navegação: o say() tem tempo limite próprio.
    }
  }

  void _attach(InAppWebViewController controller) {
    _controller = controller;
    controller.addJavaScriptHandler(
      handlerName: 'sabichaoTTS',
      callback: (args) async {
        final payload = args.isEmpty ? null : args.first;
        if (payload is String) {
          await _tts.handlePayload(payload);
        } else if (payload != null) {
          try {
            await _tts.handlePayload(jsonEncode(payload));
          } catch (_) {}
        }
        return null;
      },
    );
  }

  Future<NavigationActionPolicy> _shouldOverrideUrlLoading(
    InAppWebViewController controller,
    NavigationAction action,
  ) async {
    final uri = action.request.url;
    if (uri == null) return NavigationActionPolicy.CANCEL;
    if (uri.scheme == 'about' || uri.scheme == 'data' || uri.scheme == 'blob') {
      return NavigationActionPolicy.ALLOW;
    }
    final currentPort = _url?.port;
    if (uri.host == '127.0.0.1' && uri.port == currentPort) {
      return NavigationActionPolicy.ALLOW;
    }
    // Os jogos são 100% locais: nada de navegar para fora da app.
    return NavigationActionPolicy.CANCEL;
  }

  void _onReceivedError(InAppWebViewController controller, WebResourceRequest request, WebResourceError error) {
    if (request.isForMainFrame != true) return;
    if (!mounted) return;
    setState(() {
      _loading = false;
      _error = 'Não foi possível abrir os jogos.\n${error.description}';
    });
  }

  Future<void> _handleBack() async {
    final controller = _controller;
    if (controller != null) {
      try {
        if (await controller.canGoBack()) {
          await controller.goBack();
          return;
        }
        final hash = await controller.evaluateJavascript(source: 'location.hash');
        final current = hash?.toString().replaceAll('"', '').trim() ?? '';
        if (current.isNotEmpty) {
          // Sem histórico mas dentro de um jogo/duelo: volta ao ecrã inicial.
          await controller.evaluateJavascript(source: 'try{goHome();}catch(e){location.hash="";}');
          return;
        }
      } catch (_) {}
    }
    final now = DateTime.now();
    if (_lastBackAt != null && now.difference(_lastBackAt!) < const Duration(seconds: 2)) {
      await SystemNavigator.pop();
      return;
    }
    _lastBackAt = now;
    _showExitHint();
  }

  void _showExitHint() {
    final messenger = ScaffoldMessenger.of(context);
    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(
      const SnackBar(
        content: Text('Toca outra vez em voltar para sair'),
        duration: Duration(seconds: 2),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, Object? result) {
        if (didPop) return;
        unawaited(_handleBack());
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: kOverlay,
        child: Scaffold(
          backgroundColor: kNoite,
          body: SafeArea(child: _body()),
        ),
      ),
    );
  }

  Widget _body() {
    if (_error != null) return _errorView(_error!);
    if (_url == null) return _splash();

    final settings = InAppWebViewSettings(
      javaScriptEnabled: true,
      domStorageEnabled: true,
      databaseEnabled: true,
      cacheEnabled: true,
      useShouldOverrideUrlLoading: true,
      mediaPlaybackRequiresUserGesture: false,
      javaScriptCanOpenWindowsAutomatically: false,
      supportMultipleWindows: false,
      supportZoom: false,
      builtInZoomControls: false,
      displayZoomControls: false,
      disableContextMenu: true,
      allowFileAccess: false,
      allowContentAccess: false,
      allowFileAccessFromFileURLs: false,
      allowUniversalAccessFromFileURLs: false,
      verticalScrollBarEnabled: true,
      horizontalScrollBarEnabled: false,
      overScrollMode: OverScrollMode.NEVER,
      allowsBackForwardNavigationGestures: false,
      safeBrowsingEnabled: false,
      useHybridComposition: true,
      transparentBackground: false,
      underPageBackgroundColor: kNoite,
      isInspectable: kDebugMode,
      mixedContentMode: MixedContentMode.MIXED_CONTENT_NEVER_ALLOW,
    );

    return Stack(
      children: [
        InAppWebView(
          key: ValueKey<String>(_url.toString()),
          initialUrlRequest: URLRequest(url: WebUri(_url.toString())),
          initialSettings: settings,
          initialUserScripts: UnmodifiableListView<UserScript>([
            // A API de contas/ranking vive em produção: o servidor local só serve assets.
            UserScript(
              source: _apiShimSource,
              injectionTime: UserScriptInjectionTime.AT_DOCUMENT_START,
              forMainFrameOnly: true,
            ),
            UserScript(
              source: _shimSource,
              injectionTime: UserScriptInjectionTime.AT_DOCUMENT_START,
              forMainFrameOnly: true,
            ),
          ]),
          onWebViewCreated: _attach,
          shouldOverrideUrlLoading: _shouldOverrideUrlLoading,
          onReceivedError: _onReceivedError,
          onConsoleMessage: (controller, message) {
            if (kDebugMode) debugPrint('[web ${message.messageLevel}] ${message.message}');
          },
          onProgressChanged: (controller, progress) {
            if (!mounted) return;
            setState(() => _progress = (progress / 100).clamp(0.0, 1.0));
          },
          onLoadStop: (controller, url) {
            if (!mounted) return;
            setState(() {
              _loading = false;
              _progress = 1;
            });
          },
        ),
        if (_loading)
          Positioned.fill(
            child: IgnorePointer(
              child: Container(
                color: kNoite,
                alignment: Alignment.center,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Image.asset('assets/web/assets/icon-512.png', width: 132, height: 132),
                    const SizedBox(height: 20),
                    SizedBox(
                      width: 120,
                      child: LinearProgressIndicator(
                        value: _progress > 0 && _progress < 1 ? _progress : null,
                        color: kTeal,
                        backgroundColor: Colors.white24,
                        minHeight: 4,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _splash() {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Image.asset('assets/web/assets/icon-512.png', width: 132, height: 132),
          const SizedBox(height: 20),
          const SizedBox(
            width: 120,
            child: LinearProgressIndicator(color: kTeal, backgroundColor: Colors.white24, minHeight: 4),
          ),
        ],
      ),
    );
  }

  Widget _errorView(String message) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.cloud_off_rounded, color: kAreia, size: 56),
            const SizedBox(height: 16),
            const Text(
              'Sabichão',
              style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: kAreia),
            ),
            const SizedBox(height: 10),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 15, color: kAreia),
            ),
            const SizedBox(height: 22),
            FilledButton(
              onPressed: _retry,
              style: FilledButton.styleFrom(backgroundColor: kTeal, foregroundColor: const Color(0xFF0D1B33)),
              child: const Text('Tentar outra vez'),
            ),
          ],
        ),
      ),
    );
  }
}

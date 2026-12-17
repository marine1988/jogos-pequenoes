/* Sabichão — shim de API para o WebView Android (APK).
 *
 * No APK os ficheiros do site são servidos por um HttpServer local em
 * http://127.0.0.1:<porta>/ (ver lib/src/asset_server.dart). Os pedidos de
 * contas, pontuações e ranking de `assets/app.js` são relativos (`/api/…`) e,
 * sem isto, bateriam nesse servidor local (que só serve assets e responderia
 * 404). Este ficheiro é injetado no início do documento (antes do app.js) e
 * reescreve `fetch('/api/…')` para a API de produção:
 *
 *   https://sabichao-jogos.vercel.app/api/…
 *
 * A API responde com `Access-Control-Allow-Origin: *` e `Cache-Control:
 * no-store` (aceita ser chamada de http://127.0.0.1:<porta>).
 *
 * Fora de `/api/` nada muda: os jogos, o áudio e o progresso continuam 100%
 * locais. Sem rede, os pedidos à API falham como sempre e a app mostra o erro
 * habitual («Sem ligação…») sem bloquear o jogo.
 */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  if (root.__SABICHAO_API_SHIM__) return;
  root.__SABICHAO_API_SHIM__ = true;
  if (typeof root.fetch !== 'function') return;

  var BASE = 'https://sabichao-jogos.vercel.app';
  var orig = root.fetch;

  function pageHref() {
    try {
      return (root.location && root.location.href) || 'http://127.0.0.1/';
    } catch (e) {
      return 'http://127.0.0.1/';
    }
  }

  /* URL de produção se `raw` for um pedido à API na origem da página (relativo
     ou absoluto); null para tudo o resto. */
  function mapUrl(raw) {
    var u;
    try {
      u = new URL(String(raw), pageHref());
    } catch (e) {
      return null;
    }
    if (u.pathname !== '/api' && u.pathname.indexOf('/api/') !== 0) return null;
    try {
      if (u.origin !== new URL(pageHref()).origin) return null;
    } catch (e) {
      return null;
    }
    return BASE + u.pathname + u.search;
  }

  root.fetch = function (input, init) {
    try {
      if (typeof input === 'string' || (typeof URL !== 'undefined' && input instanceof URL)) {
        var to = mapUrl(input.toString());
        if (to) return orig.call(root, to, init);
      } else if (typeof Request !== 'undefined' && input instanceof Request) {
        var rto = mapUrl(input.url);
        if (rto) return orig.call(root, new Request(rto, input), init);
      } else if (input && typeof input.url === 'string') {
        var oto = mapUrl(input.url);
        if (oto) return orig.call(root, oto, init);
      }
    } catch (e) {}
    return orig.call(root, input, init);
  };
})();

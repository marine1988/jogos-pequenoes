/* Sabichão — shim de Speech Synthesis para o WebView Android.
 *
 * O Android System WebView não expõe `speechSynthesis` (Web Speech API), por isso
 * `assets/app.js` ficaria sem voz. Este ficheiro é injetado no início do documento
 * (antes do app.js) e dá à página uma implementação mínima de:
 *
 *   - window.SpeechSynthesisUtterance (text, lang, rate, pitch, volume, voice,
 *     onstart/onend/onerror, addEventListener/removeEventListener/dispatchEvent);
 *   - window.speechSynthesis (speak, cancel, pause, resume, getVoices,
 *     addEventListener/removeEventListener incl. 'voiceschanged');
 *
 * `speak()` envia o texto por JSON para o lado Dart:
 *
 *   window.flutter_inappwebview.callHandler('sabichaoTTS', '{"id":1,...}')
 *
 * O Dart fala com `flutter_tts` e, quando acaba (ou falha), chama de volta
 * `window.__sabichaoTTS.onEnd(id, ok)`, que dispara `onend`/`onerror` da
 * utterance e permite ao `say()` de app.js resolver a promessa e avançar a ronda.
 *
 * Sem bridge (browser normal, testes), `speak()` termina de imediato com `onerror`
 * (o `say()` de app.js trata `onend` e `onerror` da mesma forma) para o jogo nunca
 * ficar parado à espera de voz.
 */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  if (root.__SABICHAO_TTS_SHIM__) return;
  root.__SABICHAO_TTS_SHIM__ = true;

  var VOICES = [
    { name: 'Sabichão Português (Portugal)', lang: 'pt-PT', voiceURI: 'sabichao:pt-PT', default: true, localService: true },
    { name: 'Sabichão English (United Kingdom)', lang: 'en-GB', voiceURI: 'sabichao:en-GB', default: false, localService: true },
    { name: 'Sabichão English (United States)', lang: 'en-US', voiceURI: 'sabichao:en-US', default: false, localService: true }
  ];

  var listeners = { voiceschanged: [], start: [], end: [], error: [] };
  var active = null; // { id, utterance }
  var seq = 0;

  function safeCall(fn, thisArg, args) {
    if (typeof fn !== 'function') return;
    try { fn.apply(thisArg, args || []); } catch (e) { setTimeout(function () { throw e; }, 0); }
  }

  function addEventListener(type, fn) {
    if (!fn) return;
    if (!listeners[type]) listeners[type] = [];
    if (listeners[type].indexOf(fn) === -1) listeners[type].push(fn);
  }

  function removeEventListener(type, fn) {
    var list = listeners[type];
    if (!list) return;
    var i = list.indexOf(fn);
    if (i !== -1) list.splice(i, 1);
  }

  function emit(target, type, event) {
    if (!event) event = {};
    if (!event.type) event.type = type;
    if (target) event.target = event.target || target;
    var list = (listeners[type] || []).slice();
    for (var i = 0; i < list.length; i++) safeCall(list[i], null, [event]);
    var prop = target && target['on' + type];
    if (typeof prop === 'function') safeCall(prop, target, [event]);
  }

  /* ===== SpeechSynthesisUtterance ===== */
  function SpeechSynthesisUtterance(text) {
    if (!(this instanceof SpeechSynthesisUtterance)) return new SpeechSynthesisUtterance(text);
    this.text = text === undefined || text === null ? '' : String(text);
    this.lang = '';
    this.voice = null;
    this.volume = 1;
    this.rate = 1;
    this.pitch = 1;
    this.onstart = null;
    this.onend = null;
    this.onerror = null;
    this.addEventListener = addEventListener;
    this.removeEventListener = removeEventListener;
    this.dispatchEvent = function (ev) {
      emit(this, (ev && ev.type) || 'end', ev);
      return true;
    };
    this.__done = true;
    this.__id = 0;
  }

  function finish(utterance, ok, reason) {
    if (!utterance || utterance.__done) return;
    utterance.__done = true;
    var type = ok ? 'end' : 'error';
    var ev = { type: type, utterance: utterance, cancelable: true };
    if (!ok) ev.error = reason || 'synthesis-failed';
    emit(utterance, type, ev);
  }

  function cancelActive(ok) {
    var a = active;
    active = null;
    synth.speaking = false;
    synth.pending = false;
    if (a) finish(a.utterance, ok !== false);
  }

  /* Chamado pelo Dart: window.__sabichaoTTS.onEnd(id, ok) */
  function onEnd(id, ok) {
    var a = active;
    if (!a || a.id !== id) return; // utterance já cancelada/substituída
    active = null;
    synth.speaking = false;
    synth.pending = false;
    finish(a.utterance, ok !== false, 'tts-error');
  }

  function speak(utterance) {
    if (!utterance || typeof utterance !== 'object') return;
    if (typeof utterance.text !== 'string') utterance.text = String(utterance.text === undefined ? '' : utterance.text);
    if (utterance.__done === undefined) utterance.__done = true;
    // Se já há uma fala em curso, ela é interrompida (como no Web Speech).
    cancelActive(true);
    if (!utterance.text.trim()) {
      utterance.__done = false;
      setTimeout(function () { finish(utterance, true); }, 0);
      return;
    }
    seq += 1;
    var id = seq;
    utterance.__id = id;
    utterance.__done = false;
    active = { id: id, utterance: utterance };
    synth.speaking = true;
    synth.pending = true;

    var payload = {
      id: id,
      text: utterance.text,
      lang: utterance.lang || (utterance.voice && utterance.voice.lang) || navigatorLanguage(),
      rate: typeof utterance.rate === 'number' && isFinite(utterance.rate) ? utterance.rate : 1,
      pitch: typeof utterance.pitch === 'number' && isFinite(utterance.pitch) ? utterance.pitch : 1
    };

    setTimeout(function () {
      if (active && active.id === id) emit(utterance, 'start', { type: 'start', utterance: utterance });
    }, 0);

    var sent = false;
    try {
      var bridge = root.flutter_inappwebview;
      if (bridge && typeof bridge.callHandler === 'function') {
        var ret = bridge.callHandler('sabichaoTTS', JSON.stringify(payload));
        if (ret && typeof ret.catch === 'function') ret.catch(function () {});
        sent = true;
      }
    } catch (e) {
      sent = false;
    }
    if (!sent) {
      // Sem TTS nativo disponível: liberta o say() sem esperar.
      setTimeout(function () { onEnd(id, false); }, 0);
    }
  }

  function navigatorLanguage() {
    try {
      return (root.navigator && root.navigator.language) || 'pt-PT';
    } catch (e) {
      return 'pt-PT';
    }
  }

  function getVoices() {
    return VOICES.map(function (v) {
      return {
        name: v.name, lang: v.lang, voiceURI: v.voiceURI,
        'default': v.default, localService: true
      };
    });
  }

  var synth = {
    speaking: false,
    pending: false,
    paused: false,
    onvoiceschanged: null,
    speak: speak,
    cancel: function () { cancelActive(true); },
    pause: function () { synth.paused = true; },
    resume: function () { synth.paused = false; },
    getVoices: getVoices,
    addEventListener: addEventListener,
    removeEventListener: removeEventListener,
    dispatchEvent: function (ev) {
      emit(null, (ev && ev.type) || 'voiceschanged', ev);
      return true;
    }
  };

  var api = { onEnd: onEnd, speak: speak, cancel: function () { cancelActive(true); }, getVoices: getVoices };
  api.voices = VOICES;
  api.listeners = listeners;
  api.pendingId = function () { return active ? active.id : null; };

  function install() {
    root.SpeechSynthesisUtterance = SpeechSynthesisUtterance;
    try { root.speechSynthesis = synth; } catch (e) {
      try {
        Object.defineProperty(root, 'speechSynthesis', { value: synth, configurable: true, writable: true });
      } catch (e2) { /* último recurso: fica a definição anterior */ }
    }
    root.__sabichaoTTS = api;
    // Alguns código esperam 'voiceschanged' depois de ouvir a lista de vozes.
    setTimeout(function () {
      emit(null, 'voiceschanged', { type: 'voiceschanged' });
      var cb = synth.onvoiceschanged;
      if (typeof cb === 'function') safeCall(cb, synth, [{ type: 'voiceschanged' }]);
    }, 0);
  }

  install();
})();

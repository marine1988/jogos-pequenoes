#!/usr/bin/env node
/* Testes do shim de TTS (assets/tts_shim.js) sem browser nem dispositivo.
   Corre com: node tool/shim_test.mjs
   Simula o WebView Android (window + flutter_inappwebview + navigator) num
   contexto vm e verifica o contrato com o app.js e com o lado Dart. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shimPath = path.join(here, '..', 'assets', 'tts_shim.js');
const shimSrc = fs.readFileSync(shimPath, 'utf8');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('ok -', name);
}

function makeEnv({ bridge } = {}) {
  const calls = [];
  const root = {
    navigator: { language: 'pt-PT' },
    setTimeout,
    clearTimeout,
    console,
  };
  let handler = null;
  if (bridge !== false) {
    root.flutter_inappwebview = {
      callHandler(name, payload) {
        calls.push({ name, payload: JSON.parse(payload) });
        if (handler) return Promise.resolve(handler(name, payload));
        return Promise.resolve(null);
      },
    };
  }
  root.window = root;
  const ctx = vm.createContext(root);
  vm.runInContext(shimSrc, ctx, { filename: 'tts_shim.js' });
  return {
    root,
    calls,
    setHandler(fn) { handler = fn; },
    run(src) { return vm.runInContext(src, ctx); },
  };
}

const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms));

async function main() {
  test('define SpeechSynthesisUtterance e speechSynthesis', () => {
    const { root } = makeEnv();
    assert.equal(typeof root.SpeechSynthesisUtterance, 'function');
    assert.equal(typeof root.speechSynthesis.speak, 'function');
    assert.equal(typeof root.speechSynthesis.cancel, 'function');
    assert.equal(typeof root.speechSynthesis.getVoices, 'function');
    for (const m of ['addEventListener', 'removeEventListener']) {
      assert.equal(typeof root.speechSynthesis[m], 'function');
    }
    const u = new root.SpeechSynthesisUtterance('olá');
    assert.equal(u.text, 'olá');
    assert.equal(u.rate, 1);
    assert.equal(u.lang, '');
  });

  test('getVoices devolve pt-PT e en-GB', () => {
    const { root } = makeEnv();
    const voices = root.speechSynthesis.getVoices();
    assert.ok(voices.some((v) => v.lang === 'pt-PT'));
    assert.ok(voices.some((v) => v.lang === 'en-GB'));
    // regexes usados por app.js (P.vozes)
    assert.ok(voices.some((v) => /^pt[-_]PT/i.test(v.lang)));
    assert.ok(voices.some((v) => /^en[-_]GB/i.test(v.lang)));
    assert.ok(voices.every((v) => typeof v.name === 'string' && typeof v.lang === 'string'));
  });

  test('speak envia texto/lang/rate para o bridge e onend resolve', async () => {
    const { root, calls, setHandler } = makeEnv();
    let ended = 0;
    setHandler((name, payload) => {
      const data = JSON.parse(payload);
      root.__sabichaoTTS.onEnd(data.id, true);
    });
    const u = new root.SpeechSynthesisUtterance('Bom dia!');
    u.lang = 'pt-PT';
    u.rate = 0.85;
    u.onend = () => { ended += 1; };
    root.speechSynthesis.speak(u);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].name, 'sabichaoTTS');
    assert.equal(calls[0].payload.text, 'Bom dia!');
    assert.equal(calls[0].payload.lang, 'pt-PT');
    assert.equal(calls[0].payload.rate, 0.85);
    assert.equal(typeof calls[0].payload.id, 'number');
    await tick();
    assert.equal(ended, 1);
    assert.equal(root.speechSynthesis.speaking, false);
  });

  test('onEnd com id errado ou repetido não dispara onend duas vezes', async () => {
    const { root, calls } = makeEnv();
    let ended = 0;
    const u = new root.SpeechSynthesisUtterance('x');
    u.onend = () => { ended += 1; };
    root.speechSynthesis.speak(u);
    const id = calls[0].payload.id;
    root.__sabichaoTTS.onEnd(id + 99, true);
    assert.equal(ended, 0);
    root.__sabichaoTTS.onEnd(id, true);
    root.__sabichaoTTS.onEnd(id, true);
    await tick();
    assert.equal(ended, 1);
  });

  test('onerror dispara quando o Dart devolve ok=false', async () => {
    const { root, calls } = makeEnv();
    let onerror = 0, onend = 0;
    const u = new root.SpeechSynthesisUtterance('x');
    u.onend = () => { onend += 1; };
    u.onerror = () => { onerror += 1; };
    root.speechSynthesis.speak(u);
    root.__sabichaoTTS.onEnd(calls[0].payload.id, false);
    await tick();
    assert.equal(onerror, 1);
    assert.equal(onend, 0);
  });

  test('cancel dispara onend da utterance em curso e ignora callbacks tardios', async () => {
    const { root, calls } = makeEnv();
    let ended = 0;
    const u = new root.SpeechSynthesisUtterance('x');
    u.onend = () => { ended += 1; };
    root.speechSynthesis.speak(u);
    const id = calls[0].payload.id;
    root.speechSynthesis.cancel();
    assert.equal(ended, 1);
    root.__sabichaoTTS.onEnd(id, true);
    await tick();
    assert.equal(ended, 1);
    assert.equal(root.speechSynthesis.speaking, false);
  });

  test('speak novo cancela o anterior (ids distintos)', async () => {
    const { root, calls } = makeEnv();
    const endedIds = [];
    const a = new root.SpeechSynthesisUtterance('um');
    a.onend = () => endedIds.push('a');
    const b = new root.SpeechSynthesisUtterance('dois');
    b.onend = () => endedIds.push('b');
    root.speechSynthesis.speak(a);
    const idA = calls[0].payload.id;
    root.speechSynthesis.speak(b);
    const idB = calls[1].payload.id;
    assert.notEqual(idA, idB);
    root.__sabichaoTTS.onEnd(idA, true); // tardio: ignorado
    root.__sabichaoTTS.onEnd(idB, true);
    await tick();
    assert.deepEqual(endedIds, ['a', 'b']);
  });

  test('sem bridge, speak termina sozinho (onerror) para o jogo não parar', async () => {
    const { root } = makeEnv({ bridge: false });
    let ended = 0, errored = 0;
    const u = new root.SpeechSynthesisUtterance('olá');
    u.onend = () => { ended += 1; };
    u.onerror = () => { errored += 1; };
    root.speechSynthesis.speak(u);
    assert.equal(errored, 0, 'onerror deve ser assíncrono');
    await tick();
    assert.equal(errored, 1);
    assert.equal(ended, 0);
    assert.equal(root.speechSynthesis.speaking, false);
  });

  test('texto vazio termina imediatamente sem chamar o bridge', async () => {
    const { root, calls } = makeEnv();
    let ended = 0;
    const u = new root.SpeechSynthesisUtterance('   ');
    u.onend = () => { ended += 1; };
    root.speechSynthesis.speak(u);
    assert.equal(calls.length, 0);
    await tick();
    assert.equal(ended, 1);
  });

  test('addEventListener voiceschanged é chamado e removeEventListener funciona', async () => {
    const { root } = makeEnv();
    let n = 0;
    const fn = () => { n += 1; };
    root.speechSynthesis.addEventListener('voiceschanged', fn);
    // o evento inicial é emitido no fim do shim; testar um novo dispatch
    root.speechSynthesis.dispatchEvent({ type: 'voiceschanged' });
    assert.equal(n, 1);
    root.speechSynthesis.removeEventListener('voiceschanged', fn);
    root.speechSynthesis.dispatchEvent({ type: 'voiceschanged' });
    assert.equal(n, 1);
  });

  test('addEventListener("end") em utterance é chamado', async () => {
    const { root, calls } = makeEnv();
    let n = 0;
    const u = new root.SpeechSynthesisUtterance('x');
    u.addEventListener('end', () => { n += 1; });
    root.speechSynthesis.speak(u);
    root.__sabichaoTTS.onEnd(calls[0].payload.id, true);
    await tick();
    assert.equal(n, 1);
  });

  test('fluxo do say()/fala() de app.js resolve e avança (220 ms)', async () => {
    const { root, calls, setHandler } = makeEnv();
    let ttsRecords = [];
    setHandler((name, payload) => {
      const data = JSON.parse(payload);
      ttsRecords.push(data);
      setTimeout(() => root.__sabichaoTTS.onEnd(data.id, true), 5);
    });
    // réplica mínima do say() de app.js (voice já escolhida por findVoice)
    const voice = { lang: 'pt-PT' };
    const fala = (t) => {
      const u = new root.SpeechSynthesisUtterance(t);
      u.lang = (voice && voice.lang) || 'pt-PT';
      u.voice = voice;
      u.rate = 0.85;
      return u;
    };
    let sayId = 0;
    const say = (msg, min = 40) => {
      const id = ++sayId;
      const t0 = Date.now();
      return new Promise((res) => {
        let done = false;
        const fin = () => { if (done) return; done = true; setTimeout(res, Math.max(0, min - (Date.now() - t0))); };
        setTimeout(fin, 4000);
        root.speechSynthesis.cancel();
        const u = fala(msg);
        u.onend = () => { if (id === sayId) fin(); };
        u.onerror = () => { if (id === sayId) fin(); };
        root.speechSynthesis.speak(u);
      });
    };
    const t0 = Date.now();
    await say('Quantos são?');
    const dt = Date.now() - t0;
    assert.ok(dt < 300, `say() demorou ${dt} ms`);
    assert.equal(ttsRecords.length, 1);
    assert.equal(ttsRecords[0].text, 'Quantos são?');
    assert.equal(ttsRecords[0].lang, 'pt-PT');
    assert.equal(ttsRecords[0].rate, 0.85);
    // botão «Ouvir outra vez»: segunda chamada a meio da primeira
    const p1 = say('Ouvir outra vez', 30);
    const p2 = say('Outra frase', 30);
    await Promise.all([p1, p2]);
    assert.equal(ttsRecords.length, 3);
  });

  test('shim é idempotente (injetar duas vezes não estraga nada)', () => {
    const { root, run } = makeEnv();
    const first = root.speechSynthesis;
    run(shimSrc);
    assert.equal(root.speechSynthesis, first);
  });

  console.log(`\n${passed} testes do shim passaram`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

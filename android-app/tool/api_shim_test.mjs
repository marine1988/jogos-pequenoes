#!/usr/bin/env node
/* Testes do shim de API do APK (assets/api_shim.js) sem browser nem dispositivo.
   Corre com: node tool/api_shim_test.mjs
   Simula o WebView (window, location em 127.0.0.1:<porta>, fetch falso) num
   contexto vm e verifica o contrato com o app.js: só /api/ na origem da página
   é reescrito para a API de produção; tudo o resto fica igual. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shimPath = path.join(here, '..', 'assets', 'api_shim.js');
const shimSrc = fs.readFileSync(shimPath, 'utf8');
const appPath = path.join(here, '..', '..', 'assets', 'app.js');
const appSrc = fs.readFileSync(appPath, 'utf8');

const PROD = 'https://sabichao-jogos.vercel.app';
const PAGE = 'http://127.0.0.1:4567/';

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log('ok -', name);
}

function makeEnv({ href = PAGE, noFetch = false, noUrl = false, noRequest = false } = {}) {
  const calls = [];
  const root = {
    location: { href },
    console,
    URL,
    Request,
    fetch(input, init) {
      calls.push({ input, init });
      return Promise.resolve({ ok: true, status: 200 });
    },
  };
  if (noUrl) delete root.URL;
  if (noRequest) delete root.Request;
  if (noFetch) delete root.fetch;
  root.window = root;
  const ctx = vm.createContext(root);
  vm.runInContext(shimSrc, ctx, { filename: 'api_shim.js' });
  return {
    root,
    calls,
    run(src) {
      return vm.runInContext(src, ctx);
    },
  };
}

await test('reescreve GET /api/ranking para a API de produção', () => {
  const e = makeEnv();
  e.root.fetch('/api/ranking?jogo=geral', { method: 'GET', headers: { Accept: 'application/json' } });
  assert.equal(e.calls.length, 1);
  assert.equal(e.calls[0].input, `${PROD}/api/ranking?jogo=geral`);
  assert.equal(e.calls[0].init.method, 'GET');
  assert.equal(e.calls[0].init.headers.Accept, 'application/json');
});

await test('preserva init (método, headers com token, body e signal) em POST/DELETE', () => {
  const e = makeEnv();
  const signal = { aborted: false };
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer abc123' },
    body: '{"nome":"Lia","pin":"4821"}',
    signal,
  };
  e.root.fetch('/api/conta', init);
  assert.equal(e.calls[0].input, `${PROD}/api/conta`);
  assert.equal(e.calls[0].init, init, 'o mesmo init, sem cópia nem alterações');
  e.root.fetch('/api/conta', { method: 'DELETE', headers: { Authorization: 'Bearer abc123' } });
  assert.equal(e.calls[1].input, `${PROD}/api/conta`);
  assert.equal(e.calls[1].init.method, 'DELETE');
});

await test('reescreve o URL absoluto da própria página (http://127.0.0.1:<porta>/api/...)', () => {
  const e = makeEnv();
  e.root.fetch(`${PAGE}api/entrar`, { method: 'POST' });
  assert.equal(e.calls[0].input, `${PROD}/api/entrar`);
});

await test('deixa passar os ficheiros do site (sem /api/) tal e qual', () => {
  const e = makeEnv();
  for (const u of [
    '/',
    '/index.html',
    '/assets/app.js',
    '/assets/audio/pt/manifest.json',
    '/assets/audio/pt/d529eaea4efe5eb1efea7d172724c7915823bb36.mp3',
    '/sw.js',
    '/apix/ranking',
    '/api-docs',
  ]) {
    e.root.fetch(u, { method: 'GET' });
    assert.equal(e.calls.at(-1).input, u, `não pode reescrever ${u}`);
  }
});

await test('não reescreve URLs absolutos de outra origem (incluindo a própria produção)', () => {
  const e = makeEnv();
  for (const u of [
    `${PROD}/api/ranking?jogo=geral`,
    'https://exemplo.pt/api/ranking',
    'http://192.168.1.5:8082/v1/audio/speech',
  ]) {
    e.root.fetch(u);
    assert.equal(e.calls.at(-1).input, u, `não pode reescrever ${u}`);
  }
});

await test('aceita URL object e Request object (mantém método/headers/body)', async () => {
  const e = makeEnv();
  e.root.fetch(new URL('/api/pontuacao', PAGE), { method: 'POST' });
  assert.equal(e.calls[0].input, `${PROD}/api/pontuacao`);
  const req = new Request(`${PAGE}api/conta`, {
    method: 'POST',
    headers: { Authorization: 'Bearer tok' },
    body: '{"pontuacoes":{"letras":3}}',
  });
  e.root.fetch(req);
  const enviado = e.calls[1].input;
  assert.ok(enviado instanceof Request, 'continua a ser um Request');
  assert.equal(enviado.url, `${PROD}/api/conta`);
  assert.equal(enviado.method, 'POST');
  assert.equal(enviado.headers.get('authorization'), 'Bearer tok');
  assert.equal(await enviado.text(), '{"pontuacoes":{"letras":3}}');
});

await test('dupla injeção é idempotente (não embrulha fetch duas vezes)', () => {
  const e = makeEnv();
  const wrapped = e.root.fetch;
  e.run(shimSrc);
  assert.equal(e.root.fetch, wrapped);
  e.root.fetch('/api/ranking?jogo=geral');
  assert.equal(e.calls.length, 1);
  assert.equal(e.calls[0].input, `${PROD}/api/ranking?jogo=geral`);
});

await test('sem fetch não lança nem define nada; sem URL não reescreve', () => {
  const semFetch = makeEnv({ noFetch: true });
  assert.equal(semFetch.root.fetch, undefined);
  const semUrl = makeEnv({ noUrl: true });
  semUrl.root.fetch('/api/ranking');
  assert.equal(semUrl.calls[0].input, '/api/ranking', 'fallback seguro: deixa o pedido como estava');
});

await test('contrato com o app.js: a API é relativa e os endpoints começam por /api/', () => {
  assert.match(
    appSrc,
    /const API=location\.protocol==='file:'\?'https:\/\/sabichao-jogos\.vercel\.app':'';/,
    'API do app.js mudou: rever o shim',
  );
  assert.ok(appSrc.includes('fetch(API+rota'), 'o app.js tem de pedir sempre fetch(API+rota,…)');
  for (const rota of ['/api/ranking?jogo=', '/api/conta', '/api/entrar', '/api/sair', '/api/pontuacao']) {
    assert.ok(appSrc.includes(`'${rota}`), `o app.js tem de chamar ${rota}`);
  }
  assert.ok(!appSrc.includes(`${PROD}/api/`), 'o app.js não deve ter URLs absolutos da API');
});

console.log(`${passed} testes do shim de API passaram`);

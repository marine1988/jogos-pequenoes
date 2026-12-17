// Testes do backend do ranking (JGP-38) contra a base Neon real.
// Sem dependências novas: node:test + mock mínimo de req/res.
//
// Uso: node --test tools/ranking/test-api.mjs
// Todas as contas de teste têm nome `qa-<aleatório>` (o LIKE 'qa_%' apanha-as porque
// '_' é wildcard em SQL) e são apagadas no fim.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { carregarEnv, sql } from './db.mjs';

carregarEnv();

const require = createRequire(import.meta.url);
const api = {
  conta: require('../../api/conta.js'),
  entrar: require('../../api/entrar.js'),
  sair: require('../../api/sair.js'),
  pontuacao: require('../../api/pontuacao.js'),
  ranking: require('../../api/ranking.js'),
};

const PREFIXO = 'qa-';
let seq = 0;
const nomesCriados = new Set();

function nomeNovo(tag = '') {
  seq += 1;
  // qa-<tag><4 hex><seq base36> — sempre <= 12 caracteres
  const aleatorio = crypto.randomBytes(2).toString('hex');
  const sufixo = `${tag}${aleatorio}${seq.toString(36)}`.slice(0, 7);
  const nome = `${PREFIXO}${sufixo}`;
  nomesCriados.add(nome.toLowerCase());
  return nome;
}

function mockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    ended: false,
  };
  res.setHeader = (k, v) => {
    res.headers[k.toLowerCase()] = v;
  };
  res.getHeader = (k) => res.headers[k.toLowerCase()];
  res.end = (chunk) => {
    if (chunk !== undefined) res.body = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
    res.ended = true;
  };
  return res;
}

async function chamar(handlerFn, { method = 'GET', url = '/', headers = {}, body, query } = {}) {
  const req = { method, url, headers: { ...headers } };
  if (query) req.query = query;
  if (body !== undefined) req.body = typeof body === 'string' ? body : JSON.stringify(body);
  const res = mockRes();
  await handlerFn(req, res);
  let json;
  if (res.body) {
    try {
      json = JSON.parse(res.body);
    } catch {
      json = undefined;
    }
  }
  return { status: res.statusCode, headers: res.headers, json, raw: res.body };
}

const auth = (token) => ({ authorization: `Bearer ${token}` });

async function criarConta(extra = {}) {
  const nome = extra.nome || nomeNovo();
  const pin = extra.pin || '1234';
  const r = await chamar(api.conta, {
    method: 'POST',
    body: { nome, pin, ...(extra.avatar !== undefined ? { avatar: extra.avatar } : {}) },
  });
  return { nome, pin, token: r.json && r.json.token, conta: r.json && r.json.conta, ...r };
}

function semCamposSensiveis(raw) {
  for (const campo of ['pin_hash', 'pin_salt', 'token_hash']) {
    assert.ok(!String(raw).includes(campo), `resposta não pode conter ${campo}`);
  }
}

after(async () => {
  // limpeza: contas de teste (LIKE 'qa_%' apanhafe qa-* porque _ é wildcard)
  await sql(`delete from sabichao_contas where nome like 'qa_%' or nome_norm like 'qa-%'`);
  const rest = await sql(`select count(*)::int as n from sabichao_contas where nome like 'qa_%'`);
  assert.equal(rest[0].n, 0, 'ficaram contas qa_ na base');
});

test('POST /api/conta cria conta + sessão (201) e nunca devolve segredos', async () => {
  const nome = nomeNovo('a');
  const r = await chamar(api.conta, { method: 'POST', body: { nome, pin: '4821', avatar: '🦉' } });
  assert.equal(r.status, 201);
  assert.equal(typeof r.json.token, 'string');
  assert.ok(r.json.token.length >= 40);
  assert.match(r.json.token, /^[A-Za-z0-9_-]+$/);
  assert.equal(r.json.conta.nome, nome);
  assert.equal(r.json.conta.avatar, '🦉');
  assert.ok(r.json.conta.id);
  semCamposSensiveis(r.raw);
  assert.equal(r.headers['cache-control'], 'no-store');

  // na base só existe hash do PIN e hash do token
  const [row] = await sql(`select pin_hash, pin_salt from sabichao_contas where id = $1`, [r.json.conta.id]);
  assert.ok(row.pin_hash && row.pin_hash.length === 64);
  assert.ok(row.pin_salt && row.pin_salt.length === 32);
  assert.ok(!r.raw.includes(row.pin_hash));
  const sessoes = await sql(`select token_hash, expira_em from sabichao_sessoes where conta_id = $1`, [r.json.conta.id]);
  assert.equal(sessoes.length, 1);
  assert.ok(sessoes[0].token_hash.length === 64);
  assert.ok(!r.raw.includes(sessoes[0].token_hash));
  const [exp] = await sql(`select (expira_em > now() + interval '179 days') as ok from sabichao_sessoes where conta_id = $1`, [r.json.conta.id]);
  assert.equal(exp.ok, true, 'sessão deve valer ~180 dias');
});

test('POST /api/conta rejeita nome repetido sem distinguir maiúsculas (409)', async () => {
  const { nome, status } = await criarConta();
  assert.equal(status, 201);
  const rep = await chamar(api.conta, { method: 'POST', body: { nome: nome.toUpperCase(), pin: '9999' } });
  assert.equal(rep.status, 409);
  assert.deepEqual(rep.json, { erro: 'nome_existe' });
});

test('POST /api/conta valida nome, PIN, avatar e nomes proibidos (400)', async () => {
  const casos = [
    [{ nome: 'ab', pin: '1234' }, 'nome'],
    [{ nome: 'abcdefghijklm', pin: '1234' }, 'nome'], // 13
    [{ nome: 'qa_bad!', pin: '1234' }, 'nome'],
    [{ nome: 'nome;drop', pin: '1234' }, 'nome'],
    [{ nome: 12345, pin: '1234' }, 'nome'],
    [{ nome: 'qa-bom1', pin: '123' }, 'pin_formato'],
    [{ nome: 'qa-bom2', pin: '12a4' }, 'pin_formato'],
    [{ nome: 'qa-bom3', pin: 1234 }, 'pin_formato'],
    [{ nome: 'merda', pin: '1234' }, 'nome_proibido'],
    [{ nome: 'Admin', pin: '1234' }, 'nome_proibido'],
    [{ nome: 'FUCK', pin: '1234' }, 'nome_proibido'],
    [{ nome: 'qa-bom4', pin: '1234', avatar: 42 }, 'avatar'],
    [{ nome: 'qa-bom5', pin: '1234', avatar: 'x'.repeat(40) }, 'avatar'],
  ];
  for (const [body, erro] of casos) {
    const r = await chamar(api.conta, { method: 'POST', body });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.json.erro, erro, JSON.stringify(body));
  }
  // nome válido com acentos, espaços e hífen (3–12 caracteres); também com prefixo qa-
  const unico = `qa-Zé-${crypto.randomBytes(2).toString('hex')}`; // 10 caracteres
  nomesCriados.add(unico.toLowerCase());
  const ok = await chamar(api.conta, { method: 'POST', body: { nome: unico, pin: '0000' } });
  assert.equal(ok.status, 201, JSON.stringify(ok.json));
  assert.equal(ok.json.conta.nome, unico);
});

test('GET /api/conta devolve conta e pontuações; sem/invalid auth → 401', async () => {
  const { nome, token, status } = await criarConta({ avatar: '🐣' });
  assert.equal(status, 201);

  const sem = await chamar(api.conta, { method: 'GET' });
  assert.equal(sem.status, 401);
  assert.deepEqual(sem.json, { erro: 'sessao' });
  const lixo = await chamar(api.conta, { method: 'GET', headers: auth('nao-e-um-token-valido-1234567890') });
  assert.equal(lixo.status, 401);
  const basico = await chamar(api.conta, { method: 'GET', headers: { authorization: 'Basic abc' } });
  assert.equal(basico.status, 401);

  const r = await chamar(api.conta, { method: 'GET', headers: auth(token) });
  assert.equal(r.status, 200);
  assert.equal(r.json.conta.nome, nome);
  assert.equal(r.json.conta.avatar, '🐣');
  assert.deepEqual(r.json.pontuacoes, {});
  semCamposSensiveis(r.raw);
});

test('POST /api/entrar: certo (200), errado (401), conta inexistente (401), formato (400)', async () => {
  const { nome, pin, token } = await criarConta();
  const ok = await chamar(api.entrar, { method: 'POST', body: { nome: nome.toUpperCase(), pin } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.conta.nome, nome);
  assert.notEqual(ok.json.token, token, 'novo token a cada login');
  semCamposSensiveis(ok.raw);

  const errado = await chamar(api.entrar, { method: 'POST', body: { nome, pin: '0001' } });
  assert.equal(errado.status, 401);
  assert.deepEqual(errado.json, { erro: 'pin' });

  const inexistente = await chamar(api.entrar, { method: 'POST', body: { nome: nomeNovo('z'), pin: '1234' } });
  assert.equal(inexistente.status, 401);
  assert.deepEqual(inexistente.json, { erro: 'pin' });

  const mauFormato = await chamar(api.entrar, { method: 'POST', body: { nome, pin: '12' } });
  assert.equal(mauFormato.status, 400);
  assert.equal(mauFormato.json.erro, 'pin_formato');

  const semNome = await chamar(api.entrar, { method: 'POST', body: { pin: '1234' } });
  assert.equal(semNome.status, 400);
});

test('POST /api/entrar bloqueia 5 min ao 5.º erro e limpa as tentativas no sucesso', async () => {
  const { nome, pin } = await criarConta();
  let erros = 0;
  let bloqueio;
  for (let i = 1; i <= 5; i += 1) {
    const r = await chamar(api.entrar, { method: 'POST', body: { nome, pin: '9999' } });
    if (i < 5) {
      assert.equal(r.status, 401, `tentativa ${i}`);
      assert.equal(r.json.erro, 'pin');
      erros += 1;
    } else {
      assert.equal(r.status, 429, '5.ª tentativa bloqueia');
      assert.equal(r.json.erro, 'bloqueado');
      assert.ok(r.json.segundos > 0 && r.json.segundos <= 300, `segundos=${r.json.segundos}`);
      bloqueio = r;
    }
  }
  assert.equal(erros, 4);

  const [row] = await sql(
    `select tentativas_falhadas, (bloqueado_ate > now()) as bloqueado from sabichao_contas where nome = $1`,
    [nome]
  );
  assert.equal(row.tentativas_falhadas, 5);
  assert.equal(row.bloqueado, true);

  // PIN certo durante o bloqueio também é 429
  const durante = await chamar(api.entrar, { method: 'POST', body: { nome, pin } });
  assert.equal(durante.status, 429);
  assert.equal(durante.json.erro, 'bloqueado');

  // simular fim do bloqueio
  await sql(
    `update sabichao_contas set bloqueado_ate = now() - interval '1 second' where nome = $1`,
    [nome]
  );
  const depois = await chamar(api.entrar, { method: 'POST', body: { nome, pin } });
  assert.equal(depois.status, 200);
  const [row2] = await sql(
    `select tentativas_falhadas, bloqueado_ate from sabichao_contas where nome = $1`,
    [nome]
  );
  assert.equal(row2.tentativas_falhadas, 0);
  assert.equal(row2.bloqueado_ate, null);
  assert.ok(bloqueio.json.segundos >= 290);
});

test('token expirado → 401 e sessão removida', async () => {
  const { token, status, json } = await criarConta();
  assert.equal(status, 201);
  const contaId = json.conta.id;

  const cru = crypto.randomBytes(32).toString('base64url');
  const hash = crypto.createHash('sha256').update(cru).digest('hex');
  await sql(
    `insert into sabichao_sessoes (token_hash, conta_id, expira_em)
     values ($1, $2, now() - interval '1 minute')`,
    [hash, contaId]
  );

  const r = await chamar(api.conta, { method: 'GET', headers: auth(cru) });
  assert.equal(r.status, 401);
  assert.deepEqual(r.json, { erro: 'sessao' });

  const ainda = await sql(`select 1 from sabichao_sessoes where token_hash = $1`, [hash]);
  assert.equal(ainda.length, 0, 'sessão expirada deve ser apagada');

  // o token válido original continua a funcionar
  const ok = await chamar(api.conta, { method: 'GET', headers: auth(token) });
  assert.equal(ok.status, 200);
});

test('POST /api/pontuacao faz upsert com máximo e valida jogos/níveis', async () => {
  const { token, nome } = await criarConta();

  const p1 = await chamar(api.pontuacao, {
    method: 'POST',
    headers: auth(token),
    body: { pontuacoes: { letras: 2, contar: 1 } },
  });
  assert.equal(p1.status, 200);
  assert.deepEqual(p1.json, { pontuacoes: { letras: 2, contar: 1 } });

  // valor mais baixo não desce
  const p2 = await chamar(api.pontuacao, {
    method: 'POST',
    headers: auth(token),
    body: { pontuacoes: { letras: 1 } },
  });
  assert.equal(p2.status, 200);
  assert.deepEqual(p2.json, { pontuacoes: { letras: 2, contar: 1 } });

  // valor mais alto sobe
  const p3 = await chamar(api.pontuacao, {
    method: 'POST',
    headers: auth(token),
    body: { pontuacoes: { letras: 4, falta: 5 } },
  });
  assert.equal(p3.status, 200);
  assert.deepEqual(p3.json, { pontuacoes: { letras: 4, contar: 1, falta: 5 } });

  // vazio: não rebenta e devolve o estado atual
  const vazio = await chamar(api.pontuacao, { method: 'POST', headers: auth(token), body: { pontuacoes: {} } });
  assert.equal(vazio.status, 200);
  assert.deepEqual(vazio.json, { pontuacoes: { letras: 4, contar: 1, falta: 5 } });

  // jogos/níveis inválidos
  const invalidos = [
    [{ pontuacoes: { xadrez: 1 } }, 'jogo'],
    [{ pontuacoes: { letras: 5 } }, 'nivel'],
    [{ pontuacoes: { letras: 0 } }, 'nivel'],
    [{ pontuacoes: { letras: 1.5 } }, 'nivel'],
    [{ pontuacoes: { letras: '3' } }, 'nivel'],
    [{ pontuacoes: { falta: 6 } }, 'nivel'],
    [{}, 'pontuacoes'],
    [{ pontuacoes: [1, 2] }, 'pontuacoes'],
  ];
  for (const [body, erro] of invalidos) {
    const r = await chamar(api.pontuacao, { method: 'POST', headers: auth(token), body });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.json.erro, erro, JSON.stringify(body));
  }

  // sem auth
  const semAuth = await chamar(api.pontuacao, { method: 'POST', body: { pontuacoes: { letras: 1 } } });
  assert.equal(semAuth.status, 401);

  // GET /api/conta reflete o estado
  const conta = await chamar(api.conta, { method: 'GET', headers: auth(token) });
  assert.equal(conta.status, 200);
  assert.equal(conta.json.conta.nome, nome);
  assert.deepEqual(conta.json.pontuacoes, { letras: 4, contar: 1, falta: 5 });

  // corpo > 8 KB → 413
  const grande = JSON.stringify({ pontuacoes: { letras: 1 }, lixo: 'a'.repeat(9000) });
  const g = await chamar(api.pontuacao, { method: 'POST', headers: auth(token), body: grande });
  assert.equal(g.status, 413);
  assert.equal(g.json.erro, 'corpo');

  // JSON inválido → 400
  const mau = await chamar(api.pontuacao, { method: 'POST', headers: auth(token), body: '{nope' });
  assert.equal(mau.status, 400);
  assert.equal(mau.json.erro, 'json');
});

test('GET /api/ranking por jogo e geral: ordem, posições, empate por chegada e validação', async () => {
  const a = await criarConta({ avatar: '🦁' });
  const b = await criarConta();
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);

  // a chega primeiro ao nível 4 de letras
  const ra1 = await chamar(api.pontuacao, {
    method: 'POST',
    headers: auth(a.token),
    body: { pontuacoes: { letras: 4, contar: 3 } },
  });
  assert.equal(ra1.status, 200);
  await new Promise((r) => setTimeout(r, 60));
  const rb1 = await chamar(api.pontuacao, {
    method: 'POST',
    headers: auth(b.token),
    body: { pontuacoes: { letras: 4 } },
  });
  assert.equal(rb1.status, 200);
  await new Promise((r) => setTimeout(r, 60));
  // terceiro com nível mais baixo
  const c = await criarConta();
  const rc = await chamar(api.pontuacao, {
    method: 'POST',
    headers: auth(c.token),
    body: { pontuacoes: { letras: 2 } },
  });
  assert.equal(rc.status, 200);

  const rj = await chamar(api.ranking, { method: 'GET', url: '/api/ranking?jogo=letras', query: { jogo: 'letras' } });
  assert.equal(rj.status, 200);
  assert.equal(rj.json.jogo, 'letras');
  const top = rj.json.top;
  assert.ok(top.length >= 3);
  assert.ok(top.length <= 20);
  top.forEach((item, i) => {
    assert.equal(item.posicao, i + 1);
    assert.equal(typeof item.nome, 'string');
    assert.ok('avatar' in item);
    assert.equal(typeof item.nivel, 'number');
    assert.ok(!('total' in item));
    if (i > 0) assert.ok(top[i - 1].nivel >= item.nivel, 'ordem desc por nível');
  });

  const naoQa = await sql(
    `select count(*)::int as n from sabichao_contas where nome not like 'qa_%'`
  );
  if (naoQa[0].n < 15) {
    const idxA = top.findIndex((x) => x.nome === a.nome);
    const idxB = top.findIndex((x) => x.nome === b.nome);
    const idxC = top.findIndex((x) => x.nome === c.nome);
    assert.ok(idxA >= 0 && idxB >= 0 && idxC >= 0, 'contas qa devem aparecer no top 20');
    assert.ok(idxA < idxB, 'empate a 4: quem chegou primeiro (a) fica à frente');
    assert.ok(idxB < idxC, 'nível 4 fica à frente de nível 2');
    assert.equal(top[idxA].nivel, 4);
    assert.equal(top[idxA].avatar, '🦁');
    assert.equal(top[idxC].nivel, 2);
  }

  const rg = await chamar(api.ranking, { method: 'GET', url: '/api/ranking?jogo=geral', query: { jogo: 'geral' } });
  assert.equal(rg.status, 200);
  assert.equal(rg.json.jogo, 'geral');
  const tg = rg.json.top;
  tg.forEach((item, i) => {
    assert.equal(item.posicao, i + 1);
    assert.equal(typeof item.total, 'number');
    assert.ok(!('nivel' in item));
    if (i > 0) assert.ok(tg[i - 1].total >= item.total, 'ordem desc por total');
  });
  if (naoQa[0].n < 15) {
    const igA = tg.findIndex((x) => x.nome === a.nome);
    const igB = tg.findIndex((x) => x.nome === b.nome);
    assert.ok(igA >= 0 && igB >= 0, 'contas qa devem aparecer no geral');
    assert.equal(tg[igA].total, 7, 'a = letras 4 + contar 3');
    assert.equal(tg[igB].total, 4);
    assert.ok(igA < igB, 'geral ordena por total desc');
  }

  // jogo inválido / em falta
  const inval = await chamar(api.ranking, { method: 'GET', url: '/api/ranking?jogo=xadrez', query: { jogo: 'xadrez' } });
  assert.equal(inval.status, 400);
  assert.equal(inval.json.erro, 'jogo');
  const falta = await chamar(api.ranking, { method: 'GET', url: '/api/ranking' });
  assert.equal(falta.status, 400);
  assert.equal(falta.json.erro, 'jogo');
  const metodo = await chamar(api.ranking, { method: 'POST', url: '/api/ranking?jogo=letras', query: { jogo: 'letras' } });
  assert.equal(metodo.status, 405);
  assert.equal(metodo.json.erro, 'metodo');
});

test('POST /api/sair apaga a sessão (204) e o token deixa de valer', async () => {
  const { token, status } = await criarConta();
  assert.equal(status, 201);

  const sair = await chamar(api.sair, { method: 'POST', headers: auth(token) });
  assert.equal(sair.status, 204);
  assert.equal(sair.raw, undefined);

  const depois = await chamar(api.conta, { method: 'GET', headers: auth(token) });
  assert.equal(depois.status, 401);

  const semToken = await chamar(api.sair, { method: 'POST' });
  assert.equal(semToken.status, 401);
});

test('DELETE /api/conta apaga conta, sessões e pontuações (204)', async () => {
  const { token, status, json } = await criarConta();
  assert.equal(status, 201);
  const contaId = json.conta.id;
  await chamar(api.pontuacao, {
    method: 'POST',
    headers: auth(token),
    body: { pontuacoes: { letras: 3, memoria: 2 } },
  });

  const del = await chamar(api.conta, { method: 'DELETE', headers: auth(token) });
  assert.equal(del.status, 204);

  const depois = await chamar(api.conta, { method: 'GET', headers: auth(token) });
  assert.equal(depois.status, 401);

  const contas = await sql(`select 1 from sabichao_contas where id = $1`, [contaId]);
  const sessoes = await sql(`select 1 from sabichao_sessoes where conta_id = $1`, [contaId]);
  const pontos = await sql(`select 1 from sabichao_pontuacoes where conta_id = $1`, [contaId]);
  assert.equal(contas.length, 0);
  assert.equal(sessoes.length, 0, 'cascade nas sessões');
  assert.equal(pontos.length, 0, 'cascade nas pontuações');
});

test('CORS, OPTIONS (204), Cache-Control no-store e 405', async () => {
  const opt = await chamar(api.ranking, { method: 'OPTIONS', url: '/api/ranking' });
  assert.equal(opt.status, 204);
  assert.equal(opt.headers['access-control-allow-origin'], '*');
  assert.equal(
    opt.headers['access-control-allow-headers'],
    'Content-Type, Authorization'
  );
  assert.equal(opt.headers['access-control-allow-methods'], 'GET, POST, DELETE, OPTIONS');
  assert.equal(opt.headers['cache-control'], 'no-store');

  const o2 = await chamar(api.conta, { method: 'OPTIONS' });
  assert.equal(o2.status, 204);

  const m = await chamar(api.conta, { method: 'PUT', body: {} });
  assert.equal(m.status, 405);
  assert.equal(m.json.erro, 'metodo');
  assert.equal(m.headers['cache-control'], 'no-store');

  const m2 = await chamar(api.sair, { method: 'GET' });
  assert.equal(m2.status, 405);

  const m3 = await chamar(api.pontuacao, { method: 'GET' });
  assert.equal(m3.status, 405);
});

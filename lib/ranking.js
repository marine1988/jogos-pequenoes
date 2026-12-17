'use strict';

// Código partilhado das Vercel Functions do ranking (JGP-38).
// Sem dependências npm: fetch global + node:crypto.
// Nunca registar nem devolver PIN, pin_hash, pin_salt ou token_hash.

const crypto = require('node:crypto');

// Mesmos 14 jogos de GIDS em assets/app.js e limites de nível (GAMES[k].nv).
const NV = Object.freeze({
  letras: 4,
  juntar: 5,
  contar: 3,
  numeros: 4,
  mais: 4,
  somar: 3,
  memoria: 3,
  formas: 3,
  palmas: 4,
  comeca: 3,
  rimar: 3,
  ler: 4,
  pontinhos: 4,
  falta: 5,
});
const JOGOS = Object.freeze(Object.keys(NV));

const CORPO_MAX = 8 * 1024; // 8 KB
const SESSAO_DIAS = 180;
const PIN_TENTATIVAS = 5;
const BLOQUEIO_MINUTOS = 5;
const RANKING_MAX = 20;
const NOME_MIN = 3;
const NOME_MAX = 12;
const AVATAR_MAX = 32;

// Lista mínima de nomes/palavras proibidas (PT e EN), comparada por token
// (sem acentos, minúsculas) e também com o nome todo sem separadores.
const PROIBIDOS = new Set([
  'admin', 'administrador', 'moderador', 'moderator', 'sabichao', 'professor',
  'merda', 'caralho', 'foda', 'foder', 'cona', 'pila', 'piroca', 'puta', 'puto',
  'vadia', 'cabrao', 'boceta', 'xoxota', 'broche', 'sexo', 'sex', 'porn',
  'porno', 'pornografia', 'penis', 'vagina', 'cu',
  'fuck', 'fucking', 'shit', 'bitch', 'asshole', 'dick', 'cock', 'pussy',
  'whore', 'slut', 'bastard', 'nazi', 'hitler', 'nigger', 'nigga', 'faggot',
  'rape',
]);

// ---------------------------------------------------------------- Erros HTTP

function httpError(status, erro, extra) {
  const e = new Error(erro);
  e.http = true;
  e.status = status;
  e.erro = erro;
  if (extra) e.extra = extra;
  return e;
}

// ------------------------------------------------------------------ Respostas

function headersBase(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
}

function json(res, status, corpo) {
  headersBase(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.statusCode = status;
  res.end(JSON.stringify(corpo));
}

function semCorpo(res, status = 204) {
  headersBase(res);
  res.statusCode = status;
  res.end();
}

function responderErro(res, err) {
  if (err && err.http === true) {
    json(res, err.status, Object.assign({ erro: err.erro }, err.extra || {}));
    return;
  }
  console.error('[ranking] erro interno:', (err && err.message ? err.message : String(err)).slice(0, 300));
  json(res, 500, { erro: 'servidor' });
}

// Envolve o handler: trata OPTIONS (204), erros HTTP e 500 inesperados.
function handler(fn) {
  return async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        headersBase(res);
        res.statusCode = 204;
        res.end();
        return;
      }
      await fn(req, res);
    } catch (err) {
      responderErro(res, err);
    }
  };
}

function exigirMetodo(req, metodos) {
  if (!metodos.includes(req.method)) {
    throw httpError(405, 'metodo');
  }
}

// ----------------------------------------------------------------------- Base

async function sql(query, params = []) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL em falta');
  const host = new URL(url).hostname;
  const r = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': url },
    body: JSON.stringify({ query, params }),
  });
  if (!r.ok) {
    const texto = await r.text();
    throw new Error('db ' + r.status + ' ' + texto.slice(0, 200));
  }
  return (await r.json()).rows;
}

// ------------------------------------------------------------------ Body JSON

async function lerCorpo(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
      const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body;
      if (Buffer.byteLength(raw) > CORPO_MAX) throw httpError(413, 'corpo');
      if (!raw.trim()) return {};
      try {
        return JSON.parse(raw);
      } catch {
        throw httpError(400, 'json');
      }
    }
    if (typeof req.body === 'object') {
      if (Buffer.byteLength(JSON.stringify(req.body)) > CORPO_MAX) throw httpError(413, 'corpo');
      return req.body;
    }
    throw httpError(400, 'json');
  }
  if (typeof req[Symbol.asyncIterator] !== 'function') return {};
  const partes = [];
  let total = 0;
  for await (const pedaco of req) {
    const b = Buffer.isBuffer(pedaco) ? pedaco : Buffer.from(pedaco);
    total += b.length;
    if (total > CORPO_MAX) throw httpError(413, 'corpo');
    partes.push(b);
  }
  const raw = Buffer.concat(partes).toString('utf8');
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw httpError(400, 'json');
  }
}

function objetoPlano(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// ---------------------------------------------------------------- Validação

function semAcentos(s) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function validarNome(valor) {
  if (typeof valor !== 'string') throw httpError(400, 'nome');
  const nome = valor.trim().normalize('NFC').replace(/\s+/g, ' ');
  const len = Array.from(nome).length;
  if (len < NOME_MIN || len > NOME_MAX) throw httpError(400, 'nome');
  // letras (com acentos), números, espaços e hífen
  if (!/^[\p{L}\p{M}\p{N} -]+$/u.test(nome)) throw httpError(400, 'nome');
  const norm = nome.toLowerCase();
  const simples = semAcentos(norm);
  const tokens = simples.split(/[^a-z0-9]+/).filter(Boolean);
  const colado = simples.replace(/[^a-z0-9]/g, '');
  if (tokens.some((t) => PROIBIDOS.has(t)) || PROIBIDOS.has(colado)) {
    throw httpError(400, 'nome_proibido');
  }
  return { nome, norm };
}

function validarPin(valor) {
  if (typeof valor !== 'string' || !/^[0-9]{4}$/.test(valor)) {
    throw httpError(400, 'pin_formato');
  }
  return valor;
}

function validarAvatar(valor) {
  if (valor === undefined || valor === null) return null;
  if (typeof valor !== 'string') throw httpError(400, 'avatar');
  const avatar = valor.trim();
  if (avatar === '') return null;
  if (Array.from(avatar).length > AVATAR_MAX) throw httpError(400, 'avatar');
  if (/[\u0000-\u001f\u007f]/.test(avatar)) throw httpError(400, 'avatar');
  return avatar;
}

// ---------------------------------------------------------------- PIN / tokens

function hashPin(pin, saltHex) {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const hash = crypto.scryptSync(pin, salt, 32).toString('hex');
  return { hash, salt: salt.toString('hex') };
}

function pinConfere(pin, hashHex, saltHex) {
  let esperado;
  try {
    esperado = Buffer.from(String(hashHex), 'hex');
  } catch {
    return false;
  }
  const obtido = crypto.scryptSync(pin, Buffer.from(String(saltHex), 'hex'), 32);
  if (esperado.length !== obtido.length) return false;
  return crypto.timingSafeEqual(esperado, obtido);
}

// scrypt com um salt fixo quando a conta não existe (tempo de resposta igual).
const SALT_FALSO = Buffer.alloc(16, 7);
function gastarTempoPin(pin) {
  crypto.scryptSync(typeof pin === 'string' ? pin : '', SALT_FALSO, 32);
}

function novoToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function criarSessao(contaId) {
  const token = novoToken();
  await sql(
    `insert into sabichao_sessoes (token_hash, conta_id, expira_em)
     values ($1, $2, now() + ($3::int * interval '1 day'))`,
    [hashToken(token), contaId, SESSAO_DIAS]
  );
  return token;
}

function tokenDoPedido(req) {
  const h = req.headers && (req.headers.authorization || req.headers.Authorization);
  if (typeof h !== 'string') return null;
  const m = /^Bearer\s+([A-Za-z0-9_-]{16,200})\s*$/i.exec(h);
  return m ? m[1] : null;
}

// Devolve {id, nome, avatar, tokenHash} da sessão válida ou lança 401 'sessao'.
async function autenticar(req) {
  const token = tokenDoPedido(req);
  if (!token) throw httpError(401, 'sessao');
  const tokenHash = hashToken(token);
  const rows = await sql(
    `select c.id, c.nome, c.avatar, (s.expira_em <= now()) as expirada
       from sabichao_sessoes s
       join sabichao_contas c on c.id = s.conta_id
      where s.token_hash = $1`,
    [tokenHash]
  );
  if (!rows.length) throw httpError(401, 'sessao');
  if (rows[0].expirada === true) {
    await sql('delete from sabichao_sessoes where token_hash = $1', [tokenHash]);
    throw httpError(401, 'sessao');
  }
  const { id, nome, avatar } = rows[0];
  return { id, nome, avatar: avatar == null ? null : avatar, tokenHash };
}

async function pontuacoesDaConta(contaId) {
  const rows = await sql(
    'select jogo, nivel from sabichao_pontuacoes where conta_id = $1 order by jogo',
    [contaId]
  );
  const out = {};
  for (const r of rows) out[r.jogo] = r.nivel;
  return out;
}

function contaPublica(c) {
  return { id: c.id, nome: c.nome, avatar: c.avatar == null ? null : c.avatar };
}

module.exports = {
  NV,
  JOGOS,
  CORPO_MAX,
  RANKING_MAX,
  SESSAO_DIAS,
  PIN_TENTATIVAS,
  BLOQUEIO_MINUTOS,
  PROIBIDOS,
  httpError,
  handler,
  exigirMetodo,
  json,
  semCorpo,
  sql,
  lerCorpo,
  objetoPlano,
  validarNome,
  validarPin,
  validarAvatar,
  hashPin,
  pinConfere,
  gastarTempoPin,
  novoToken,
  hashToken,
  criarSessao,
  tokenDoPedido,
  autenticar,
  pontuacoesDaConta,
  contaPublica,
};

'use strict';

// POST /api/sair — apaga a sessão do token recebido → 204.

const R = require('../lib/ranking.js');

module.exports = R.handler(async (req, res) => {
  R.exigirMetodo(req, ['POST']);
  const token = R.tokenDoPedido(req);
  if (!token) throw R.httpError(401, 'sessao');
  await R.sql('delete from sabichao_sessoes where token_hash = $1', [R.hashToken(token)]);
  R.semCorpo(res, 204);
});

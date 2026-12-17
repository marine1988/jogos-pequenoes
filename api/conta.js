'use strict';

// POST /api/conta    — cria conta de jogador (nome + PIN) e abre sessão
// GET  /api/conta    — conta + pontuações (Authorization: Bearer <token>)
// DELETE /api/conta  — apaga a conta (cascade em sessões e pontuações)

const R = require('../lib/ranking.js');

module.exports = R.handler(async (req, res) => {
  if (req.method === 'POST') {
    const corpo = await R.lerCorpo(req);
    if (!R.objetoPlano(corpo)) throw R.httpError(400, 'pedido');
    const { nome, norm } = R.validarNome(corpo.nome);
    const pin = R.validarPin(corpo.pin);
    const avatar = R.validarAvatar(corpo.avatar);
    const { hash, salt } = R.hashPin(pin);

    const rows = await R.sql(
      `insert into sabichao_contas (nome, nome_norm, pin_hash, pin_salt, avatar)
       values ($1, $2, $3, $4, $5)
       on conflict (nome_norm) do nothing
       returning id, nome, avatar`,
      [nome, norm, hash, salt, avatar]
    );
    if (!rows.length) throw R.httpError(409, 'nome_existe');

    const token = await R.criarSessao(rows[0].id);
    R.json(res, 201, { token, conta: R.contaPublica(rows[0]) });
    return;
  }

  if (req.method === 'GET') {
    const sessao = await R.autenticar(req);
    const pontuacoes = await R.pontuacoesDaConta(sessao.id);
    R.json(res, 200, { conta: R.contaPublica(sessao), pontuacoes });
    return;
  }

  if (req.method === 'DELETE') {
    const sessao = await R.autenticar(req);
    await R.sql('delete from sabichao_contas where id = $1', [sessao.id]);
    R.semCorpo(res, 204);
    return;
  }

  throw R.httpError(405, 'metodo');
});

'use strict';

// GET /api/ranking?jogo=<id|geral> — público, sem auth.
// Top 20: {jogo, top:[{posicao, nome, avatar, nivel}]} (em «geral» o campo é `total`).
// Ordem: valor desc; empate por quem chegou primeiro (atualizado_em asc).

const R = require('../lib/ranking.js');

function lerJogo(req) {
  let jogo;
  if (req.query && typeof req.query === 'object' && req.query.jogo !== undefined) {
    jogo = Array.isArray(req.query.jogo) ? req.query.jogo[0] : req.query.jogo;
  } else if (typeof req.url === 'string') {
    try {
      jogo = new URL(req.url, 'http://localhost').searchParams.get('jogo');
    } catch {
      jogo = undefined;
    }
  }
  return typeof jogo === 'string' ? jogo.trim() : '';
}

module.exports = R.handler(async (req, res) => {
  R.exigirMetodo(req, ['GET']);

  const jogo = lerJogo(req);
  if (!jogo) throw R.httpError(400, 'jogo');

  if (jogo === 'geral') {
    const rows = await R.sql(
      `select c.nome, c.avatar, sum(p.nivel)::int as total, max(p.atualizado_em) as chegada
         from sabichao_pontuacoes p
         join sabichao_contas c on c.id = p.conta_id
        group by c.id, c.nome, c.avatar
        order by total desc, chegada asc, c.nome asc
        limit ${R.RANKING_MAX}`
    );
    const top = rows.map((r, i) => ({
      posicao: i + 1,
      nome: r.nome,
      avatar: r.avatar == null ? null : r.avatar,
      total: r.total,
    }));
    R.json(res, 200, { jogo: 'geral', top });
    return;
  }

  if (!Object.prototype.hasOwnProperty.call(R.NV, jogo)) throw R.httpError(400, 'jogo');

  const rows = await R.sql(
    `select c.nome, c.avatar, p.nivel, p.atualizado_em as chegada
       from sabichao_pontuacoes p
       join sabichao_contas c on c.id = p.conta_id
      where p.jogo = $1
      order by p.nivel desc, p.atualizado_em asc, c.nome asc
      limit ${R.RANKING_MAX}`,
    [jogo]
  );
  const top = rows.map((r, i) => ({
    posicao: i + 1,
    nome: r.nome,
    avatar: r.avatar == null ? null : r.avatar,
    nivel: r.nivel,
  }));
  R.json(res, 200, { jogo, top });
});

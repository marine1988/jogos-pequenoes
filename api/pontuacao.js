'use strict';

// POST /api/pontuacao — {pontuacoes:{jogo:nivel}} → upsert com greatest(existente, novo)
// Devolve sempre as pontuações todas da conta: {pontuacoes:{…}}.

const R = require('../lib/ranking.js');

module.exports = R.handler(async (req, res) => {
  R.exigirMetodo(req, ['POST']);
  const sessao = await R.autenticar(req);

  const corpo = await R.lerCorpo(req);
  if (!R.objetoPlano(corpo) || !R.objetoPlano(corpo.pontuacoes)) {
    throw R.httpError(400, 'pontuacoes');
  }

  const entradas = Object.entries(corpo.pontuacoes);
  const jogos = [];
  const niveis = [];
  for (const [jogo, nivel] of entradas) {
    if (!Object.prototype.hasOwnProperty.call(R.NV, jogo)) throw R.httpError(400, 'jogo');
    if (!Number.isInteger(nivel) || nivel < 1 || nivel > R.NV[jogo]) {
      throw R.httpError(400, 'nivel');
    }
    jogos.push(jogo);
    niveis.push(nivel);
  }

  if (jogos.length) {
    await R.sql(
      `insert into sabichao_pontuacoes (conta_id, jogo, nivel)
       select $1::uuid, j, n from unnest($2::text[], $3::int[]) as t(j, n)
       on conflict (conta_id, jogo) do update
          set nivel = greatest(sabichao_pontuacoes.nivel, excluded.nivel),
              atualizado_em = case
                when excluded.nivel > sabichao_pontuacoes.nivel then now()
                else sabichao_pontuacoes.atualizado_em
              end`,
      [sessao.id, jogos, niveis]
    );
  }

  const pontuacoes = await R.pontuacoesDaConta(sessao.id);
  R.json(res, 200, { pontuacoes });
});

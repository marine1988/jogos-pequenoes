'use strict';

// POST /api/entrar — {nome, pin} → {token, conta}
// 401 {erro:'pin'} no PIN errado; 5 falhas seguidas → bloqueio de 5 min (429).

const R = require('../lib/ranking.js');

module.exports = R.handler(async (req, res) => {
  R.exigirMetodo(req, ['POST']);

  const corpo = await R.lerCorpo(req);
  if (!R.objetoPlano(corpo)) throw R.httpError(400, 'pedido');
  if (typeof corpo.nome !== 'string') throw R.httpError(400, 'nome');
  const nome = corpo.nome.trim().normalize('NFC').replace(/\s+/g, ' ');
  if (!nome || Array.from(nome).length > 64) throw R.httpError(400, 'nome');
  const pin = R.validarPin(corpo.pin);
  const norm = nome.toLowerCase();

  const rows = await R.sql(
    `select id, nome, avatar, pin_hash, pin_salt,
            (bloqueado_ate is not null and bloqueado_ate > now()) as bloqueado,
            coalesce(ceil(extract(epoch from (bloqueado_ate - now()))), 0)::int as segundos
       from sabichao_contas
      where nome_norm = $1`,
    [norm]
  );

  if (!rows.length) {
    R.gastarTempoPin(pin);
    throw R.httpError(401, 'pin');
  }
  const conta = rows[0];

  if (conta.bloqueado === true) {
    throw R.httpError(429, 'bloqueado', { segundos: Math.max(1, conta.segundos || 1) });
  }

  if (!R.pinConfere(pin, conta.pin_hash, conta.pin_salt)) {
    // Conta o erro em SQL (atómico): se o bloqueio anterior já expirou, recomeça em 1.
    const upd = await R.sql(
      `update sabichao_contas
          set tentativas_falhadas =
                case when bloqueado_ate is not null and bloqueado_ate <= now() then 1
                     else tentativas_falhadas + 1 end,
              bloqueado_ate =
                case when (case when bloqueado_ate is not null and bloqueado_ate <= now() then 1
                                else tentativas_falhadas + 1 end) >= $2
                     then now() + ($3::int * interval '1 minute')
                     else null end
        where id = $1
       returning (bloqueado_ate is not null and bloqueado_ate > now()) as bloqueado,
                 coalesce(ceil(extract(epoch from (bloqueado_ate - now()))), 0)::int as segundos`,
      [conta.id, R.PIN_TENTATIVAS, R.BLOQUEIO_MINUTOS]
    );
    const depois = upd[0] || {};
    if (depois.bloqueado === true) {
      throw R.httpError(429, 'bloqueado', { segundos: Math.max(1, depois.segundos || 1) });
    }
    throw R.httpError(401, 'pin');
  }

  await R.sql(
    `update sabichao_contas
        set tentativas_falhadas = 0, bloqueado_ate = null, ultimo_login = now()
      where id = $1`,
    [conta.id]
  );
  const token = await R.criarSessao(conta.id);
  R.json(res, 200, { token, conta: R.contaPublica(conta) });
});

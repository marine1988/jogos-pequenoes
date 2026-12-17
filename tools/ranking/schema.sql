-- Schema do ranking do Sabichão (JGP-38).
-- Só tabelas novas com prefixo sabichao_; as tabelas antigas da base e neon_auth
-- nunca são tocadas. Todo o schema é idempotente (correr várias vezes é seguro).

create table if not exists sabichao_contas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  nome_norm text not null unique,
  pin_hash text not null,
  pin_salt text not null,
  avatar text,
  criado_em timestamptz not null default now(),
  tentativas_falhadas int not null default 0,
  bloqueado_ate timestamptz,
  ultimo_login timestamptz
);

create table if not exists sabichao_sessoes (
  token_hash text primary key,
  conta_id uuid not null references sabichao_contas(id) on delete cascade,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null
);

create index if not exists sabichao_sessoes_conta_id_idx on sabichao_sessoes (conta_id);

create table if not exists sabichao_pontuacoes (
  conta_id uuid not null references sabichao_contas(id) on delete cascade,
  jogo text not null,
  nivel int not null,
  atualizado_em timestamptz not null default now(),
  primary key (conta_id, jogo)
);

create index if not exists sabichao_pontuacoes_jogo_nivel_idx on sabichao_pontuacoes (jogo, nivel desc);

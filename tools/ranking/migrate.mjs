// Migração idempotente do ranking (JGP-38): aplica tools/ranking/schema.sql
// Só cria/actualiza as tabelas sabichao_*; nunca toca em tabelas antigas.
//
// Uso: node tools/ranking/migrate.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarEnv, sql } from './db.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));

export function statementsDoSchema() {
  const texto = fs.readFileSync(path.join(aqui, 'schema.sql'), 'utf8');
  // tirar comentários ANTES de dividir por ';' (os comentários podem ter ';')
  const semComentarios = texto
    .split(/\r?\n/)
    .map((linha) => (linha.trim().startsWith('--') ? '' : linha))
    .join('\n');
  return semComentarios
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function migrar() {
  carregarEnv();
  const statements = statementsDoSchema();
  for (const [i, st] of statements.entries()) {
    await sql(st);
    const primeira = st.split('\n')[0].trim().slice(0, 72);
    console.log(`ok ${String(i + 1).padStart(2)} — ${primeira}`);
  }
  const tabelas = await sql(
    `select tablename from pg_tables where schemaname = 'public' and tablename like 'sabichao_%' order by 1`
  );
  console.log('tabelas sabichao_*:', tabelas.map((r) => r.tablename).join(', '));
  return statements.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const n = await migrar();
    console.log(`migração ok (${n} instruções)`);
  } catch (err) {
    console.error('migração falhou:', err && err.message ? err.message : err);
    process.exit(1);
  }
}

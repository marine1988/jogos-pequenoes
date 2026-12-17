// Ligação à base Neon para os scripts de ferramenta (migrate + testes).
// Usa a mesma receita HTTP sem dependências do api/ (lib/ranking.js).
// NUNCA imprimir DATABASE_URL nem parâmetros.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function carregarEnv() {
  if (process.env.DATABASE_URL) return;
  const candidatos = [
    process.env.SABICHAO_ENV_FILE,
    path.join(os.homedir(), '.hermes', 'cache', 'scratch', 'sabichao.env'),
  ].filter(Boolean);
  for (const f of candidatos) {
    if (!fs.existsSync(f)) continue;
    for (const linha of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(linha.trim());
      if (!m) continue;
      let v = m[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (process.env[m[1]] === undefined) process.env[m[1]] = v;
    }
    if (process.env.DATABASE_URL) return;
  }
  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL em falta: corre `set -a; . ~/.hermes/cache/scratch/sabichao.env; set +a` ' +
        '(ou define SABICHAO_ENV_FILE) antes de correr este script.'
    );
  }
}

export async function sql(query, params = []) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL em falta');
  const host = new URL(url).hostname;
  const r = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': url },
    body: JSON.stringify({ query, params }),
  });
  if (!r.ok) throw new Error('db ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return (await r.json()).rows;
}

# Ranking do Sabichão — backend (contas + pontuações)

API online para **contas de jogador** (nome + PIN) e **pontuações** por jogo, que
alimenta o ecrã público de ranking. Sem dados pessoais: só o nome de jogador
(nickname), o PIN (guardado só como hash) e as pontuações. Nada de emails, nomes
reais, IPs guardados ou perfis.

Corre como **Vercel Functions** (`api/*.js`, Node runtime, CommonJS) contra
**Neon Postgres 17** (projeto Vercel `sabichao`, base `neondb`, região `fra1`,
variável `DATABASE_URL` ligada em production/preview/development pelo store
`neon-apricot-ladder`). Sem dependências npm novas: `fetch` global + `node:crypto`.

> **A base é partilhada com tabelas antigas** (`public.users`,
> `public.certifications`, `public.skills`, `public.follows`,
> `public.experiences`, `public.educations`, `neon_auth.*`). Este backend **não
> lhes toca**: todas as tabelas novas têm o prefixo `sabichao_`.

## Ficheiros

| Ficheiro | Papel |
| --- | --- |
| `tools/ranking/schema.sql` | Schema idempotente (`create table if not exists`…) |
| `tools/ranking/migrate.mjs` | Aplica o schema (correr várias vezes é seguro) |
| `tools/ranking/db.mjs` | Ligação HTTP à Neon para os scripts (`migrate` e testes) |
| `tools/ranking/test-api.mjs` | Testes `node:test` contra a base real (contas `qa-*`) |
| `lib/ranking.js` | Validação, PIN/tokens, sessões, SQL, CORS e erros (partilhado) |
| `api/conta.js` | `POST`/`GET`/`DELETE /api/conta` |
| `api/entrar.js` | `POST /api/entrar` |
| `api/sair.js` | `POST /api/sair` |
| `api/pontuacao.js` | `POST /api/pontuacao` |
| `api/ranking.js` | `GET /api/ranking` |

## Schema (`sabichao_*`)

```sql
create table if not exists sabichao_contas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  nome_norm text not null unique,      -- lower(trim(nome)): unicidade sem maiúsculas
  pin_hash text not null,              -- scrypt(pin, salt, 32) em hex
  pin_salt text not null,              -- 16 bytes em hex
  avatar text,                         -- opcional (emoji/símbolo), <= 32 caracteres
  criado_em timestamptz not null default now(),
  tentativas_falhadas int not null default 0,
  bloqueado_ate timestamptz,
  ultimo_login timestamptz
);

create table if not exists sabichao_sessoes (
  token_hash text primary key,         -- sha256(token) em hex; o token em claro nunca é guardado
  conta_id uuid not null references sabichao_contas(id) on delete cascade,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null       -- 180 dias
);

create table if not exists sabichao_pontuacoes (
  conta_id uuid not null references sabichao_contas(id) on delete cascade,
  jogo text not null,
  nivel int not null,
  atualizado_em timestamptz not null default now(),
  primary key (conta_id, jogo)
);
create index if not exists sabichao_pontuacoes_jogo_nivel_idx
  on sabichao_pontuacoes (jogo, nivel desc);
```

Apagar uma conta (`delete from sabichao_contas`) apaga em cascata as sessões e as
pontuações.

### Migrar

```bash
node tools/ranking/migrate.mjs
```

Lê `DATABASE_URL` do ambiente; se não estiver definida, tenta
`~/.hermes/cache/scratch/sabichao.env` (ou `SABICHAO_ENV_FILE`). Para puxar o env
de produção para esse ficheiro (nunca o commitar):

```bash
set -a; . /home/roger/.hermes/.env; set +a
npx --yes vercel@latest env pull ~/.hermes/cache/scratch/sabichao.env \
  --environment production --yes --token "$VERCEL_TOKEN"
```

## Convenções da API

- JSON sempre; `Cache-Control: no-store` em todas as respostas.
- CORS aberto: `Access-Control-Allow-Origin: *`,
  `Access-Control-Allow-Headers: Content-Type, Authorization`,
  `Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS`; `OPTIONS` → `204`.
- Corpo máximo **8 KB** (acima → `413 {erro:'corpo'}`); JSON inválido →
  `400 {erro:'json'}`; método errado → `405 {erro:'metodo'}`.
- Erros são sempre `{ "erro": "<chave>" }` (chaves legíveis em PT; o frontend
  traduz). Erro inesperado → `500 {erro:'servidor'}`.
- Autenticação: `Authorization: Bearer <token>`. Token ausente, inválido ou sessão
  expirada → `401 {erro:'sessao'}`.
- Nunca saem (nem para os logs) `pin_hash`, `pin_salt` ou `token_hash`.

### Chaves de erro

| Status | `erro` | Quando |
| --- | --- | --- |
| 400 | `nome`, `nome_proibido`, `pin_formato`, `avatar`, `pedido`, `json`, `jogo`, `nivel`, `pontuacoes` | Validação |
| 401 | `pin` / `sessao` | PIN errado (ou conta inexistente) / token inválido ou expirado |
| 405 | `metodo` | Verbo HTTP não suportado |
| 409 | `nome_existe` | Nome já usado (sem distinguir maiúsculas) |
| 413 | `corpo` | Corpo > 8 KB |
| 429 | `bloqueado` (+ `segundos`) | 5 PIN errados seguidos: bloqueio de 5 min |
| 500 | `servidor` | Falha inesperada |

## Endpoints

Base em produção: `https://sabichao-jogos.vercel.app`; em preview, o URL do
deployment. No site os pedidos são relativos (`/api/…`). No APK Android (WebView sobre
`http://127.0.0.1:<porta>/`) o `android-app/assets/api_shim.js`, injetado em
`AT_DOCUMENT_START`, reescreve `fetch('/api/…')` para
`https://sabichao-jogos.vercel.app/api/…` (o backend responde com CORS `*`); sem rede os
pedidos falham e a app mostra «Sem ligação…».

### `POST /api/conta` — criar conta

Corpo `{nome, pin, avatar?}`.

- `nome`: 3–12 caracteres, letras (com acentos), números, espaços e hífen; único
  sem distinguir maiúsculas (`nome_norm = lower(trim(nome))`); nomes/palavras
  proibidas (PT e EN, por token) → `400 {erro:'nome_proibido'}`.
- `pin`: exatamente 4 dígitos (`400 {erro:'pin_formato'}`).
- `avatar`: opcional, string ≤ 32 caracteres (sem caracteres de controlo).

`201 {token, conta:{id, nome, avatar}}` (abre já uma sessão) ou
`409 {erro:'nome_existe'}`.

```bash
curl -s -X POST https://sabichao-jogos.vercel.app/api/conta \
  -H 'Content-Type: application/json' \
  -d '{"nome":"Lia","pin":"4821","avatar":"🦉"}'
# 201 {"token":"…","conta":{"id":"…","nome":"Lia","avatar":"🦉"}}
```

### `POST /api/entrar` — iniciar sessão

Corpo `{nome, pin}` (o nome é comparado sem maiúsculas). `200 {token, conta}`;

- PIN errado ou conta inexistente → `401 {erro:'pin'}` (a mesma resposta para os
  dois casos, para não revelar contas; o PIN da conta inexistente gasta o mesmo
  tempo de scrypt).
- Ao **5.º erro seguido** → `bloqueado_ate = now() + 5 min` e
  `429 {erro:'bloqueado', segundos}`. Durante o bloqueio, mesmo o PIN certo dá
  `429`. Passado o bloqueio, a contagem recomeça em 1.
- Sucesso → limpa `tentativas_falhadas` e `bloqueado_ate`, grava `ultimo_login`.

```bash
curl -s -X POST https://sabichao-jogos.vercel.app/api/entrar \
  -H 'Content-Type: application/json' \
  -d '{"nome":"Lia","pin":"4821"}'
# 200 {"token":"…","conta":{"id":"…","nome":"Lia","avatar":"🦉"}}
```

### `GET /api/conta` — conta e pontuações (auth)

```bash
curl -s https://sabichao-jogos.vercel.app/api/conta -H "Authorization: Bearer $TOKEN"
# 200 {"conta":{"id":"…","nome":"Lia","avatar":"🦉"},"pontuacoes":{"letras":3}}
```

### `DELETE /api/conta` — apagar conta (auth)

Apaga a conta, as sessões e as pontuações (cascade) → `204` sem corpo.

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X DELETE \
  https://sabichao-jogos.vercel.app/api/conta -H "Authorization: Bearer $TOKEN"
# 204
```

### `POST /api/sair` — terminar sessão (auth)

Apaga apenas a sessão do token enviado → `204` (o token deixa de valer).

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST \
  https://sabichao-jogos.vercel.app/api/sair -H "Authorization: Bearer $TOKEN"
# 204
```

### `POST /api/pontuacao` — enviar pontuações (auth)

Corpo `{pontuacoes:{<jogo>: <nível>}}`. Jogos válidos (os 14 `GIDS`):

| Jogo | Nível máximo | | Jogo | Nível máximo |
| --- | ---: | --- | --- | ---: |
| `letras` | 4 | | `formas` | 3 |
| `juntar` | 5 | | `palmas` | 4 |
| `contar` | 3 | | `comeca` | 3 |
| `numeros` | 4 | | `rimar` | 3 |
| `mais` | 4 | | `ler` | 4 |
| `somar` | 3 | | `pontinhos` | 4 |
| `memoria` | 3 | | `falta` | 5 |

Nível inteiro entre 1 e o máximo do jogo (`400 {erro:'jogo'}` /
`400 {erro:'nivel'}`). O upsert guarda o **maior** valor:
`nivel = greatest(existente, novo)`; `atualizado_em` só avança quando o nível
sobe (é a chegada ao nível que desempata o ranking). Vários jogos numa só chamada
(`unnest`); objeto vazio devolve o estado atual sem escrever. Resposta
`200 {pontuacoes:{jogo:nivel,…}}` com **todas** as pontuações da conta.

```bash
curl -s -X POST https://sabichao-jogos.vercel.app/api/pontuacao \
  -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" \
  -d '{"pontuacoes":{"letras":3,"contar":2}}'
# 200 {"pontuacoes":{"contar":2,"letras":3}}
```

### `GET /api/ranking?jogo=<id|geral>` — ranking público (sem auth)

Top 20. `jogo` em falta ou desconhecido → `400 {erro:'jogo'}`.

- `jogo=<id>`: `{jogo, top:[{posicao, nome, avatar, nivel}]}` — só contas com
  pontuação nesse jogo.
- `jogo=geral`: `{jogo:'geral', top:[{posicao, nome, avatar, total}]}` — `total` =
  soma dos níveis dos 14 jogos (só contas com pelo menos um jogo); o campo é
  `total` em vez de `nivel`.

Ordem: valor **descendente**; empate por **quem chegou primeiro**
(`atualizado_em asc` no jogo; `max(atualizado_em) asc` no geral); desempate final
por `nome` para a ordem ser determinística.

```bash
curl -s 'https://sabichao-jogos.vercel.app/api/ranking?jogo=letras'
# 200 {"jogo":"letras","top":[{"posicao":1,"nome":"Lia","avatar":"🦉","nivel":4}]}
curl -s 'https://sabichao-jogos.vercel.app/api/ranking?jogo=geral'
# 200 {"jogo":"geral","top":[{"posicao":1,"nome":"Lia","avatar":"🦉","total":11}]}
```

O service worker **não** guarda `/api/` em cache (passa direto à rede).

## Segurança

- **PIN**: `crypto.scryptSync(pin, salt, 32)` (salt aleatório de 16 bytes por
  conta); comparação com `crypto.timingSafeEqual`; nunca é guardado em claro nem
  registado. Login de conta inexistente gasta um scrypt com salt fixo para o tempo
  de resposta não revelar se o nome existe.
- **Tokens**: 32 bytes aleatórios em base64url (256 bits). Na base fica só o
  `sha256` (`sabichao_sessoes.token_hash`); validade **180 dias**; sessão expirada
  → `401` e a linha é apagada. Sair apaga a linha; apagar a conta apaga todas.
- **Rate limit de PIN**: 5 falhas seguidas → bloqueio de 5 min na conta
  (`tentativas_falhadas` + `bloqueado_ate`), contado em SQL (atómico). Não há
  rate limit por IP (as funções são stateless); o bloqueio por conta é a defesa
  mínima para um PIN de 4 dígitos.
- **CORS** `*` (API pública de leitura; escrita só com token no header
  `Authorization`, que não é enviado automaticamente pelo browser).
- **Entrada**: corpo limitado a 8 KB, JSON estrito, nomes/PIN/avatar validados por
  allow-list (`\p{L}`, `\p{M}`, `\p{N}`, espaço, hífen), parâmetros sempre
  ligados por `$1…` (sem interpolação de SQL).
- **Sem dados pessoais**: nome de jogador, avatar opcional e pontuações. Apagar a
  conta remove tudo.

## Limites e decisões

- Top 20 por jogo/geral; 14 jogos fixos (alinhados com `GIDS`/`GAMES[k].nv` em
  `assets/app.js` — se um jogo novo entrar lá, actualizar `NV` em
  `lib/ranking.js` e a tabela acima).
- Nome único sem distinguir maiúsculas; espaços múltiplos colapsam num só.
- `atualizado_em` de uma pontuação não muda em upserts iguais ou mais baixos.
- O ranking não é paginado nem filtrável além de `jogo`.

## Frontend (JGP-39)

O jogo fala com esta API a partir de `assets/app.js`:

- Base: `API = location.protocol === 'file:' ? 'https://sabichao-jogos.vercel.app' : ''` —
  no site são caminhos relativos (`/api/…`); no APK o WebView serve o site de
  `http://127.0.0.1:<porta>/` e o shim `assets/api_shim.js` (injetado antes do `app.js`)
  reescreve `fetch('/api/…')` para `https://sabichao-jogos.vercel.app/api/…` (CORS `*`).
  Todos os pedidos usam `Authorization: Bearer <token>`, JSON e `AbortController` com 8 s;
  falham em silêncio (nunca lançam nem bloqueiam o jogo).
- Ranking: troféu `#rankBtn` no topo do `#inicio` abre `#ranking` (também por hash) com
  «Geral» + os 14 jogos, top 20 (posição, avatar, nome, «Nível X de Y» ou «X pontos»),
  estado `role="status"` (a carregar), vazio, erro + tentar outra vez e Voltar.
- Conta: `p.online = {token, nome, avatar}` em cada criança (validado em `fixP()`/`limpa()`);
  secção «Conta online» no `#pais` (criar/entrar/sair/apagar com confirmação) e diálogos
  `#dlgCriar`/`#dlgEntrar`. Criar/entrar envia `POST /api/pontuacao` com o progresso local,
  depois `GET /api/conta` e funde o máximo nos dois idiomas (`g` e `ge`, considerando também
  os níveis fixados e o máximo do jogo).
- Pontuações: `pontuacoesDe(p)` = máximo por jogo (clamp a `GAMES[k].nv`); `save()` agenda
  (debounce 1,2 s) `POST /api/pontuacao`, guarda um resumo por token para não repetir
  pedidos iguais e tenta de novo no próximo `save()`/arranque. No arranque, `GET /api/conta`
  por criança com token (em paralelo); 401 limpa `p.online` e o painel avisa «A sessão
  terminou. Entra outra vez.». Sair = `POST /api/sair`; apagar = `DELETE /api/conta`.
- Service worker: `if (url.pathname.startsWith('/api/')) return;` — `/api/` vai sempre
  direto à rede e nunca entra na cache (`CACHE = 'sabichao-v21'`).
- Testes: `tests/ranking.spec.ts` e a secção «Conta online (JGP-39)» em
  `tests/parents.spec.ts`, com a API falsa `mockApi` (`page.route('**/api/**')`, sem rede).
  O `mockApi` conta os PIN errados seguidos (ao 5.º responde `429 {erro:'bloqueado', segundos:300}`,
  como o backend) e responde com os headers CORS da API real (`Access-Control-Allow-Origin: *`,
  `OPTIONS` 204), para servir também os pedidos cross-origin do APK. Cobre também teclado no
  ranking, service worker (só `sabichao-v21` na cache, nenhum URL `/api/` em cache) e a app sem
  API (`route.abort()`: continua jogável, ranking e contas mostram «Sem ligação…», 0 erros de
  consola). `tests/apk-api.spec.ts` (JGP-35) emula o APK: injeta
  `android-app/assets/api_shim.js` com `addInitScript`, confirma que os pedidos `/api/` vão só
  para `https://sabichao-jogos.vercel.app` (ranking, contas e pontuação funcionam com o mock) e
  que sem rede o ranking e as contas mostram o erro com o jogo a continuar.
- E2E ao vivo (JGP-40): `tests/live-ranking.spec.ts` + `playwright.live.config.ts` (sem
  webServer; o `playwright.config.ts` local ignora `tests/live-*.spec.ts`). Só corre com
  `PREVIEW_URL` e fala com a API real do deployment:

  ```bash
  PREVIEW_URL=https://<deployment>.vercel.app \
    env -u PYTHONPATH npx playwright test --config playwright.live.config.ts --reporter=list
  ```

  Cria `qa-e2e-<4>` pela UI, sobe um nível a jogar (3 acertos à primeira no Caça às Letras),
  confirma o máximo guardado (enviar 1 não baixa o 2), o ranking por jogo e geral, o empate
  resolvido pela chegada (outra conta `qa-e2e-<4>b` ao mesmo nível), entrar noutro contexto
  (funde o nível do servidor), sair (token → 401), apagar (204, sai do ranking) e limpa a
  conta empatada. Depois do ensaio, `delete from sabichao_contas where nome like 'qa_%'`
  (o teste já não deixa lixo).

## Testes

```bash
node --test tools/ranking/test-api.mjs
```

- 12 testes `node:test`, sem dependências novas: importam os handlers de `api/`
  com um mock mínimo de `req`/`res` e falam com a base Neon real (mesma receita
  HTTP de `lib/ranking.js`).
- Contas de teste com nome `qa-<aleatório>` (≤ 12 caracteres; `LIKE 'qa_%'`
  apanha-as porque `_` é wildcard em SQL) e limpeza no fim
  (`delete from sabichao_contas where nome like 'qa_%' …`) — não fica lixo.
- Cobre: criar conta, nome repetido, nome inválido (tamanho/caracteres/proibidos),
  PIN/avatar inválidos, login certo/errado/inexistente, bloqueio ao 5.º erro e
  fim do bloqueio, token inválido e expirado, upsert com máximo, validação de
  jogos/níveis, corpo > 8 KB, JSON inválido, ranking por jogo e geral (posições,
  ordem, empate por chegada, campo `total`), sair, apagar conta (cascade), CORS,
  `OPTIONS` 204, `Cache-Control: no-store`, 405 e ausência de campos sensíveis
  nas respostas.

## Deploy

O `vercel.json` mantém `cleanUrls: true`; as funções em `api/` continuam
disponíveis em `/api/<nome>` (têm precedência sobre ficheiros estáticos).
`.vercelignore` exclui `tools/`, `docs/`, `tests/`, `android-app/` e `dist/` — o
`lib/ranking.js` e `api/*.js` vão no deploy.

Preview (não promove para produção):

```bash
set -a; . /home/roger/.hermes/.env; set +a
npx --yes vercel@latest deploy --yes --archive=tgz --token "$VERCEL_TOKEN"
```

`--archive=tgz` é obrigatório neste projeto (Hobby: 5 000 uploads/dia; com os
~6 800 MP3 do áudio o upload ficheiro-a-ficheiro falha com `api-upload-free`).
Para publicar em produção usa-se `--prod` (ou o push para `main` via GitHub
Actions), depois de o frontend estar ligado.

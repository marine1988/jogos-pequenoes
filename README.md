# Sabichão

**Jogos para miúdos curiosos.** Catorze minijogos educativos em português para crianças
dos **3 aos 7 anos**. Corre no browser, funciona **offline** e instala-se como app
(PWA) no telemóvel ou no tablet.

Minijogos: **Caça às Letras**, **Juntar Letras**, **Contar**, **Encontrar Números**,
**Mais ou Menos**, **Somar**, **Memória**, **Formas**, **Bater Palmas**, **Começa Por…**,
**Rimar**, **Lê e Escolhe**, **Pontinhos** e **Qual Falta?**. Cada jogo abre primeiro um
ecrã de modo: **sozinho** ou **com companhia** (2 a 4 jogadores, por turnos). Na
primeira utilização a app faz **três perguntas** (quantas crianças, como se chamam e que
idades têm) e ajusta a dificuldade — sem contas e sem servidor. Tem voz (síntese de fala
do próprio browser), dois idiomas (PT/EN, com o idioma do browser como ponto de partida e
a escolha nas definições), painel dos pais (roda dentada no topo do ecrã inicial, com uma
conta de adulto à entrada) com idioma, jogadores, níveis, letras, voz, áudio (biblioteca
gravada ou voz do aparelho, velocidade da fala normal/devagar e botão de silenciar) e número de
rondas, e vários jogadores no mesmo aparelho.

Os seis jogos de apoio à aprendizagem da Fase 1 (Bater Palmas, Começa Por…, Rimar,
Lê e Escolhe, Pontinhos e Qual Falta?) seguem o plano e as ideias de
[`docs/ideias-jogos-apoio-aprendizagem.md`](docs/ideias-jogos-apoio-aprendizagem.md).

## Identidade

| | |
| --- | --- |
| Nome | **Sabichão** |
| Lema | *Jogos para miúdos curiosos* |
| Mascote | um mocho — `#mocho` em `index.html`, ícone em `assets/favicon.svg` |
| Tema | noite cósmica: céu índigo `#1B2A4A`, estrelas, lua e colinas escuras |
| Paleta | índigo `#1B2A4A` · teal `#2EC4B6` · amarelo quente `#FFD479` · coral `#FF8A6B` |
| Tipos de letra | **Baloo 2** (títulos) e **Nunito** (texto e letras), locais |

O nome e o lema vivem em duas constantes no topo de `assets/app.js`
(`APP_NAME`, `APP_TAGLINE`): o título do documento, o `<h1>`, as meta tags de
partilha e o lema do ecrã inicial vêm de lá. Para mudar de nome outra vez, é só
mexer nessas linhas e no `manifest.webmanifest` (que o browser lê antes de o
JavaScript correr).

Cada jogo tinge a noite da sua cor: a lista `cor` em `GAMES` (`assets/app.js`) tem
`[céu, colina da frente, colina de trás, acento]` e a função `tema()` aplica-a.

## Como correr

```bash
python3 -m http.server 4173
```

Abrir <http://localhost:4173>. (Ou `python3 scripts/serve.py 4173 .`, o mesmo
servidor em multi-thread usado para gerar as capturas.)

Não é preciso build nem dependências: é HTML, CSS e JavaScript simples. O service
worker só se regista por `http(s)`; abrir o `index.html` diretamente por `file://`
também funciona, mas sem instalação como app.

## App Android

Há uma app Android nativa em **Flutter** que embrulha o site num WebView, com os ficheiros
embutidos no APK (incluindo as bibliotecas de áudio PT-PT e EN) e sem rede: voz nativa (`flutter_tts`)
com um shim de `speechSynthesis`, tema índigo, ícone do mocho e botão voltar que não sai da app
por engano. As contas online e o ranking usam a API de produção por HTTPS (um shim de `fetch`
no WebView reescreve `/api/…` para `https://sabichao-jogos.vercel.app`); sem rede mostram o erro
habitual e o jogo continua. O código está em [`android-app/`](android-app/); decisões, build,
instalação, assinatura e limitações em [`docs/android-app.md`](docs/android-app.md). O APK de
sideload fica em `dist/sabichao-android-1.0.4.apk` (fora do git; ~261 MB com as bibliotecas de
áudio PT-PT e EN). Os testes Playwright da web continuam a ser a fonte de verdade dos jogos.

Depois de alterar ficheiros do site, sincronizar a cópia embutida na app Android:

```bash
python3 android-app/tool/sync_web_assets.py          # copia index.html, sw.js, manifest e assets/
python3 android-app/tool/sync_web_assets.py --check  # só verifica (usado nos testes)
```

## Testes

End-to-end com Playwright (chromium) em três viewports: mobile 390×844, tablet
768×1024 e desktop 1440×900. A config serve a própria pasta em 4173 (`webServer`),
por isso os testes correm contra os ficheiros reais, sem build.

```bash
npm install
npx playwright install chromium
npm test
```

A suite cobre: fumo (nome, lema, cartões sem idade e sem Duelo, consola limpa), identidade visual
(`--noite`, mocho, tipos de letra carregados), ausência do nome antigo na
interface, os 14 jogos, **onboarding** (três passos, uma a quatro crianças, nomes, idades,
Saltar, persistência, teclado e nomes escapados),
**Memória** e **Formas** (`tests/novos-jogos.spec.ts`: pares iguais e diferentes,
volta a virar aos 800 ms, teclado, níveis 1–3, formas rodadas, PT/EN e a
demonstração da lâmpada), os seis jogos de apoio à aprendizagem
(`tests/palmas.spec.ts`, `tests/comeca.spec.ts`, `tests/rimar.spec.ts`,
`tests/ler.spec.ts`, `tests/pontinhos.spec.ts`, `tests/falta.spec.ts`: regras,
níveis, resposta errada e certa, demonstração, PT/EN e teclado), **fluxo jogo → modo
e modo companhia** (`tests/companhia.spec.ts`: ecrã inicial sem etiquetas de idade nem
cartão de Duelo, ecrã de modo só com «Sozinho» e «Com companhia» nos 14 jogos (PT/EN),
«Sozinho» como antes e escolha de criança com 4 crianças, companhia 2–4 jogadores por turnos,
arranque com 4 crianças em cada um dos 13 jogos (cada um ao seu nível, progresso intacto),
jogos completos a 2, 3 e 4 jogadores com ranking e «Jogar outra vez»,
botão **Adicionar criança** em «Quem joga?» (some às 4), nomes por omissão no feminino,
histórico do último jogo com companhia no painel dos pais,
5 rondas cada, os 13 jogos, Memória com tabuleiro partilhado ao nível mais baixo dos dois,
progresso guardado intacto, PT/EN), **revisão geral** (`tests/revisao.spec.ts`: paridade das
chaves PT/EN, troca PT→EN em início, modo, companhia, jogo, fim e painel dos pais, hash
`#duelo` e hashes desconhecidos a cair no início, demonstração `#ajuda` nos seis jogos
originais), painel dos pais
(roda dentada no topo, conta de adulto certa/errada, foco de volta à roda, jogadores 1–4 com
remover e voltar a adicionar, dificuldade por criança/jogo, letras, voz, áudio da biblioteca
vs voz do aparelho com persistência, rondas, apagar progresso e a regressão de foco/clique),
**conta online** (`tests/parents.spec.ts`: criar conta 201 ligada à criança e persistente,
nome já existe 409, nome curto/longo (campo a 12 + validação local), PIN não numérico, PINs
diferentes, PIN errado 401, bloqueio ao 5.º erro seguido (429 com o PIN certo também travado),
entrar com fusão de níveis nos dois idiomas, sair, apagar com confirmação, sessão expirada no
arranque, conta ligada à criança certa, envio de pontuações com debounce e payload máximo dos
dois idiomas/níveis fixados, PT/EN e estado antigo sem `online` ou inválido), **ranking
público** (`tests/ranking.spec.ts`: botão do topo e `#ranking` direto pelo hash, top 20 com
avatar e valor legível, mudar de jogo, a carregar/vazio/erro/retry, teclado, PT/EN e nomes dos
jogos conforme o idioma, service worker (só `sabichao-v21`, nenhum `/api/` em cache) e a app
offline sem API (continua jogável, 0 erros de consola, ranking e contas com a mensagem de
erro)), **APK Android** (`tests/apk-api.spec.ts`: o shim de `fetch` do WebView injetado como
no APK, pedidos `/api/` só para a API de produção, ranking/contas a funcionar com a API falsa
e, sem rede, erro visível com o jogo a continuar),
biblioteca de áudio PT-PT e EN (`tests/audio.spec.ts`: inventário EN, manifests por jogo e
por idioma, MP3, fallbacks TTS, `quiet()`, cache do service worker, prefetch do jogo,
reprodução offline da cache, velocidade `playbackRate`/`rate`, mudo, troca PT↔EN da
biblioteca sem recarregar e axe em EN), idioma nas definições e por omissão pelo browser
(`tests/i18n.spec.ts`: bandeiras fora do topo e dentro do painel, troca no painel com
foco/scroll/persistência, teclado, browser `en-US` → inglês e `pt-PT`/`fr-FR`/`es-ES` →
português, `?lang` com prioridade), PWA (manifest,
ícones, service worker) e acessibilidade com `@axe-core/playwright` em todos os
viewports.

A suite tem **234 testes por viewport** — **702 no total** com mobile, tablet e
desktop —, todos verdes na última execução completa.

O E2E ao vivo contra um deployment de preview (API real e Neon real) vive em
`tests/live-ranking.spec.ts` e tem config próprio, `playwright.live.config.ts` (a suite
local ignora `tests/live-*.spec.ts`):

```bash
PREVIEW_URL=https://<deployment>.vercel.app \
  env -u PYTHONPATH npx playwright test --config playwright.live.config.ts --reporter=list
```

Cria uma conta `qa-e2e-<4>` pela UI, sobe um nível a jogar, confirma o máximo guardado, o
ranking por jogo e geral, o empate pela ordem de chegada, entrar noutro contexto, sair e
apagar; limpa a base no fim (`delete from sabichao_contas where nome like 'qa_%'`).

Capturas novas (questionário, página inicial, ranking, menu, jogo, modo, companhia,
resultado, conta de adulto, painel dos pais, secção de idioma do painel, secção de áudio do
painel, secção da conta online, diálogos de criar conta e de entrar, e ecrã final nos três
viewports):

```bash
python3 scripts/serve.py 4173 . &
BASE=http://127.0.0.1:4173 node scripts/shots.mjs docs/audit
```

Ficam em `docs/audit/sabichao-*.png`; o script também falha se houver erros de
consola ou pedidos falhados.

Para confirmar o site publicado (questionário, os catorze jogos, a Memória, os seis
jogos novos, o ecrã de modo e a companhia a 390x844 e 1440x900, sem erros de consola),
há um segundo script:

```bash
node scripts/live-check.mjs https://sabichao-jogos.vercel.app docs/audit
# → OK ... 2 viewports, catorze jogos (14), memória, 6 jogos novos, modo e companhia, 0 erros de consola
# capturas: docs/audit/live-sabichao-*.png
```

## Estrutura

```
index.html              markup, meta tags, símbolos SVG (mocho, jogos, animais)
manifest.webmanifest    identidade da app (nome, cores, ícones, standalone)
sw.js                   service worker: cache-first para uso offline
api/                    Vercel Functions do ranking online (conta, entrar, sair, pontuacao, ranking) — docs/ranking.md
lib/                    código partilhado das funções (validação, PIN, tokens, SQL)
assets/
  app.css               todos os estilos (paleta, cenário, ecrãs, animações)
  app.js                toda a lógica do jogo (estado, jogos, voz, textos PT/EN)
  fonts/                Baloo 2 e Nunito (woff2 variáveis, OFL) + licenças
  favicon.svg           ícone em SVG (fonte dos PNG)
  icon-192.png          ícone PWA 192x192
  icon-512.png          ícone PWA 512x512
scripts/
  serve.py              servidor estático multi-thread (dev e capturas)
  shots.mjs             capturas em docs/audit + verificação da consola
  live-check.mjs        verifica o site publicado (14 jogos, onboarding, modo, companhia, consola)
tests/                  suite Playwright (smoke, onboarding, companhia, jogos, novos-jogos, palmas, comeca, rimar, ler, pontinhos, falta, pais, ranking, idiomas, PWA, axe)
tools/ranking/          schema.sql, migrate.mjs e testes node:test do backend do ranking — docs/ranking.md
playwright.config.ts    viewports, webServer em 4173, reporter list + html
playwright.live.config.ts  E2E ao vivo contra PREVIEW_URL (sem webServer; tests/live-ranking.spec.ts)
docs/audit/             capturas de ecrã e relatórios do axe
android-app/            app Android em Flutter (WebView + assets embutidos) — docs/android-app.md
dist/                   APKs gerados (ignorado pelo git)
```

Os ícones PNG geram-se a partir do SVG:

```bash
cd assets
rsvg-convert -w 192 -h 192 favicon.svg -o icon-192.png
rsvg-convert -w 512 -h 512 favicon.svg -o icon-512.png
```

## Primeira utilização: o questionário

A primeira vez que a app abre mostra **"Vamos começar?"**, com três passos:

1. **Quantas crianças vão jogar** — uma, duas, três ou quatro.
2. **Como se chamam** — até 12 letras, com acentos; os nomes são sempre escritos
   como texto (nunca interpretados como HTML). Ao lado de cada nome escolhe-se
   **menino/menina**, que só muda o artigo da voz ("O Xavier ganhou!" / "A Maria
   ganhou!"; nos nomes por omissão, «Criança N», o artigo é feminino: «Vez da
   Criança 1», «A Criança 1 ganhou!").
3. **Que idades têm** — 3 a 4, 5 a 6 ou 7+. A idade dá o ponto de partida da
   dificuldade de cada jogo (nível 1, 2 ou 3, limitado aos níveis que o jogo tem).

**Saltar** usa os valores por omissão (duas crianças sem nome, 5–6 anos). Tudo fica
no aparelho: a marca do questionário em `sabichao-onb-v1` e os nomes/idade no
estado do jogo (`caca-letras-v1`). Nomes, menino/menina e idade voltam a ser
editáveis na secção **Jogadores** do painel dos pais.

## Escolher o jogo e depois o modo

O ecrã inicial tem **catorze cartões**, só com o ícone e o nome (a etiqueta das idades
saiu dos cartões e do menu). Tocar num jogo abre o ecrã **«Quem vai jogar?»**:

- **Sozinho** — o modo de sempre, com o progresso e os níveis por jogador (com mais de
  uma criança pergunta primeiro qual delas joga).
- **Com companhia** — **2 a 4 jogadores** escolhidos entre as crianças registadas (mínimo
  2, máximo 4; com uma só criança o botão explica o que falta e abre o ecrã «Quem joga?»).
  Nesse ecrã, enquanto houver menos de 4 crianças registadas, o botão **Adicionar criança**
  acrescenta uma com os valores por omissão (nome «Criança N», 5–6 anos), já escolhida e
  selecionável; com 4 o botão desaparece. Ao fechar o painel dos pais a lista e a seleção
  são atualizadas.
- **Voltar** ao início.

O ecrã de modo tem só estes dois botões: **Sozinho** e **Com companhia**.

O endereço direto continua a funcionar: `#letras`, `#contar`… abrem o jogo no modo
sozinho.

### Modo companhia (2–4 jogadores)

Rondas do jogo escolhido, **5 por jogador**, **por turnos** (J1, J2, J1, J2… e o mesmo
ciclo para 3 ou 4), **uma tentativa por ronda** — quem erra perde a ronda, vê a resposta
certa e passa a vez. A voz anuncia quem joga (*«Vez do Xavier»*) e o placar à cabeça do
palco mostra todos. Cada jogador joga ao seu nível, mas **o modo companhia não altera os
níveis nem o progresso guardado**. A **Memória** é um tabuleiro partilhado, com turnos:
par encontrado é ponto e mantém a vez, falha passa ao seguinte; o nível do tabuleiro é o
mais baixo entre os jogadores. O ecrã final tem um ranking com a pontuação de cada um
(X/5, ou pares/4 na Memória), vencedor ou empate, e o resultado fica no progresso local
de cada jogador (`players[i].companhia`, últimos 10).

## Memória e Formas

**Memória** (`#memoria`) é um tabuleiro de pares: **4 pares no nível 1, 6 no nível 2 e 8
no nível 3**, com os desenhos que a casa já usa nas outras atividades. As cartas começam
viradas para baixo; ao tocar, a carta vira e a voz diz o nome do objeto. Duas iguais ficam
à vista (com um visto desenhado), duas diferentes voltam a virar ao fim de **800 ms**. No
fim: *"Encontraste todos os pares!"* e o botão de jogar outra vez. Cada carta é um
`<button>` com nome acessível (*"carta virada para baixo"* → *"maçã"*, depois
*"maçã, par encontrado"*), por isso o jogo faz-se todo com o teclado.

**Formas** (`#formas`) mostra formas geométricas desenhadas em **SVG** (nunca emoji),
sempre com a mesma cor por forma: no nível 1 são três (círculo, quadrado e triângulo), no
nível 2 juntam-se o retângulo e a estrela, e no nível 3 há quatro opções, algumas
**rodadas e em tamanhos diferentes**. A voz pergunta *"Onde está o triângulo?"*; o cartão
certo ganha um visto e o errado uma cruz, ambos desenhados, além da frase de ajuda
(*"Aí está o círculo. Procura o triângulo."*).

Nenhum dos dois depende só da cor: o estado das cartas é dito no nome acessível e
anunciado na região `aria-live`, e as marcas de certo/errado são desenhos.

## Bater Palmas

**Bater Palmas** (`#palmas`) treina a consciência silábica: a imagem e a palavra
aparecem em minúscula, a voz pergunta *"Quantas palmas tem sapato?"* e a criança escolhe
entre quatro botões com **1 a 4 palmas desenhadas** (👏), cada um com nome acessível
(*"1 palma"*, *"2 palmas"*, …). A resposta certa mostra a palavra dividida em sílabas
(`sa · pa · to`), a voz diz *"Sa-pa-to: três palmas!"* e a ronda fecha; a errada fica
desativada, a voz dá a dica (*"Ouve outra vez: sa-pa-to"*) e a criança tenta outra vez.
O cartão certo ganha um visto e o errado uma cruz, ambos desenhados.

Os quatro níveis são: **1–2 sílabas** (`pé`, `sol`, `bola`, `gato`), **3 sílabas**
(`sapato`, `janela`, `banana`), **4 sílabas** (`borboleta`, `bicicleta`, `elefante`) e
**1 a 4 sílabas misturadas**. No nível 4, uma em cada duas rondas é uma **comparação**:
duas imagens lado a lado e a pergunta *"Qual tem mais sílabas: gato ou borboleta?"*; no
fim mostra-se a divisão das duas palavras.

O banco de palavras vive em `PACKS.pt.PAL` e `PACKS.en.PAL` (23 palavras por língua,
cobrindo 1, 2, 3 e 4 sílabas, cada uma com imagem e divisão silábica). Em português
europeu os dígrafos `rr`/`ss` separam-se ao meio (`car-ro`, `di-nos-sau-ro`); em inglês
a divisão é a inglesa (`but-ter-fly`, `wa-ter-mel-on`). A lâmpada mostra uma
demonstração adaptada ao nível: no nível 4 demonstra a comparação.

## Começa Por…

**Começa Por…** (`#comeca`) treina a consciência fonémica e a correspondência som-letra.
As opções mostram **só a imagem** (o nome ouve-se), e a resposta certa aparece com a
palavra e a **primeira letra destacada** — nos dígrafos destaca-se o grafema inteiro
(`ch` em `chave`, `sh` em `ship`).

Os três níveis são: **1)** três imagens, sem letra, e a voz diz os nomes antes de
perguntar *«Qual começa como gato?»* (modelo auditivo); **2)** a letra aparece em
minúscula, grande, e ouve-se o **som** (não o nome da letra): *«Qual começa pelo som
desta letra? Sss, como em sapo.»*; **3)** quatro imagens e mais sons, incluindo `c`
(`casa`), `g` (`gato`), `j` (`janela`) e `ch` (`chave`) — em inglês também `k`, `j`,
`ch` e `sh`. O modelo do som nunca é uma das opções dessa ronda: a resposta certa é
outra palavra com o mesmo som inicial, e os distratores começam todos por sons
diferentes.

A resposta certa diz *«Sapo começa por s»*; a errada fica desactivada e a voz dá a dica
*«Ouve outra vez: sss, como em sapo»*. O banco `SOM` vive em `PACKS.pt.SOM` (14 sons)
e `PACKS.en.SOM` (15 sons), com pelo menos quatro palavras e imagem por som; cada som
tem uma forma escrita pronunciável para a voz (`mmm`, `sss`, `fff`, …) e os plosivos
apoiam-se no modelo, porque a síntese de fala lê mal consoantes isoladas. A lâmpada
mostra uma demonstração adaptada ao nível.

## Rimar

**Rimar** (`#rimar`) treina a consciência de rima: a palavra-alvo aparece no palco com
imagem e palavra (ex.: `gato` 🐱) e a voz pergunta *«Qual rima com gato? Pato, bola ou
peixe.»*, lendo as três opções pela ordem em que estão no ecrã. As três cartas mostram
sempre **imagem + palavra**. A criança toca na que rima: a certa ganha um visto, o
**final** fica destacado nas duas palavras e aparece a comparação (`gato + pato → -ato`),
enquanto a voz diz *«Gato e pato rimam: os dois acabam em -ato.»*. A errada fica
desativada com uma cruz, a voz repete as opções (*«Ouve outra vez: pato, bola ou peixe.
Qual rima com gato?»*) e a criança tenta outra vez.

Os três níveis são: **1)** rimas claras e palavras conhecidas (`gato`/`pato`, `pão`/`mão`,
`sol`/`caracol`, `uva`/`chuva`); **2)** os distratores começam pelo **mesmo som** da
palavra-alvo (`gato`/`galo`/`guitarra`), para obrigar a ouvir o fim e não o início;
**3)** rimas de **duas sílabas** (`janela`/`panela`, `menino`/`sino`, `cavalo`/`galo`,
`caneta`/`bicicleta`).

O banco `RIM` vive em `PACKS.pt.RIM` (20 conjuntos) e `PACKS.en.RIM` (30 conjuntos, 20 de
rimas claras e 10 de duas sílabas como `flower`/`shower`, `carrot`/`parrot`,
`wizard`/`lizard`, `cupcake`/`pancake`, `teapot`/`robot`). Cada conjunto tem a palavra-alvo
com imagem, o final escrito (`ato`, `ão`, `ela`, `at`, `ake`, `air`, …), a **única** opção
que rima e os distratores (`no` para os níveis 1 e 3; `mesmo` para o nível 2). Em português
europeu a rima é pelo som (nunca quase-rimas); no inglês britânico também
(`bear`/`chair` rimam em `-air`). A lâmpada mostra uma demonstração adaptada ao nível, com
uma resposta errada e a certa.

## Lê e Escolhe

**Lê e Escolhe** (`#ler`) treina a leitura por descodificação: uma **imagem grande** no
palco e 2 a 4 botões com palavras escritas em **minúsculas** (sem imagem), para a criança
juntar as letras e escolher a palavra que corresponde à imagem. A pergunta é sempre *«Lê e
escolhe a palavra que está na imagem.»*; no **nível 1** a voz diz também a palavra-alvo
(duas opções muito diferentes, como `gato`/`casa`), e nos **níveis 2–4** a voz lê só a
pergunta — dizer a palavra daria a resposta.

Ao acertar, as **letras acendem-se uma a uma** e a voz diz a palavra (*«Muito bem! Gato.»*);
ao errar, a opção fica desativada com uma cruz, aparece a leitura devagar com a primeira
letra destacada (`ga-to`) e a voz diz *«Quase. Lê devagar: ga-to.»*. O cartão certo ganha um
visto desenhado, além do destaque das letras (nada depende só da cor).

Os quatro níveis são: **1)** duas opções muito diferentes, com a palavra dita; **2)** três
opções, sem ouvir a palavra; **3)** **pares mínimos** (`gato`/`pato`/`rato`,
`bola`/`bolo`/`bala`, `casa`/`cama`/`capa`); **4)** palavras com **dígrafos** e 5–6 letras
(`carro`, `peixe`, `coelho`, `janela`, `chave`, `folha`).

O banco `LER` vive em `PACKS.pt.LER` e `PACKS.en.LER` (12 rondas por nível e por língua, 48
por língua). Cada ronda define a imagem (emoji), a palavra certa em minúsculas, as sílabas
da leitura devagar e as opções (a certa e os distratores), o que permite controlar a
qualidade de cada distractor. Em português europeu os níveis 1–2 usam só palavras
regulares (sem `h` mudo, sem `que`/`qui` e sem `c`/`g` brandos); o inglês tem palavras
próprias, não traduzidas. A lâmpada mostra uma demonstração adaptada ao nível, com uma
resposta errada e a certa.

## Pontinhos

**Pontinhos** (`#pontinhos`) treina a **subitização** — reconhecer uma quantidade de
relance, sem contar um a um. O palco mostra um cartão com **pontos desenhados em
HTML/CSS** (nunca emoji), sempre em disposição **estruturada**: no **padrão de dado**
(grelha 3×3, 1 a 6) ou num **ten-frame** (duas filas de 5 casas, 5 a 10). A voz pergunta
*«Quantos pontos? Olha bem.»* e a criança escolhe entre **três botões com números**
(`7`, com o nome acessível «7, sete»). **Sem cronómetro**: quem quiser contar um a um
também acerta — o padrão é que ensina a ver grupos.

Ao acertar, os **pontos acendem em grupos** (o grupo de cima acende primeiro, o resto
depois) e a voz diz a divisão: *«Sete pontos: cinco e dois.»*; ao errar, a opção fica
desativada com uma cruz, aparece a divisão à vista (`5 + 2`) e a voz dá a dica *«Olha
para os grupos: cinco e mais dois.»*. O cartão certo ganha um visto desenhado, além do
destaque dos pontos (nada depende só da cor).

Os quatro níveis são: **1)** 1 a 3 pontos, em dado; **2)** 1 a 5, em dado; **3)** 1 a 6,
em dado; **4)** **5 a 10 num ten-frame** (duas filas de 5 casas). Os grupos são: no dado,
4 = duas filas de 2, 5 = quatro cantos e o do meio, 6 = duas colunas de 3; no ten-frame,
a fila de cima (5) e o resto. A lâmpada mostra uma demonstração adaptada ao nível (no
nível 4, o sete = cinco e dois), com uma resposta errada e a certa.

## Qual Falta?

**Qual Falta?** (`#falta`) treina a ordem dos números, o antes e o depois e a contagem
para a frente e para trás. O palco mostra uma **fila de 4 ou 5 cartões** com números e um
cartão com **«?»** sempre no meio (nunca no primeiro nem no último, para haver pistas dos
dois lados); a voz lê a sequência com uma pausa no espaço e pergunta *«Um, dois… quatro,
cinco. Qual falta?»*. A criança escolhe entre **três botões com números** (cada um com o
nome acessível «3, três»).

Ao acertar, o **«?» passa a mostrar o número** (com visto) e a voz confirma *«Faltava o
três.»*; ao errar, a opção fica desativada com uma cruz, aparece a dica à vista (*«O número
que falta está entre 2 e 4.»*) e a voz repete a sequência com essa dica. Os distratores
são números próximos da resposta certa e cada sequência só tem uma resposta possível.

Os cinco níveis são: **1)** 1–5 a contar para a frente; **2)** 1–10; **3)** 1–20; **4)**
contagem para trás, de 10 a 1; **5)** **saltos de 2, 5 e 10** (`2, 4, ?, 8, 10`; `5, 10, ?,
20`; `10, 20, 30, ?, 50`) — os saltos de 10 vão até 50 e o cartão do nível avisa. Nunca
sai a mesma sequência em duas rondas seguidas. A lâmpada mostra uma demonstração adaptada
ao nível, com uma resposta errada e a certa.

## Painel dos pais: roda dentada e conta de adulto

O painel dos pais deixou de se abrir pelo botão do fundo do ecrã inicial: agora há uma
**roda dentada** (`#config`, canto superior direito do ecrã inicial; no topo vive também o
troféu do ranking, à esquerda da roda; alvos de 44×44 px ou mais com nome acessível PT/EN).
Ao carregar na roda aparece uma **conta de adulto**
— uma multiplicação com fatores de 3 a 9 (ex.: «Para entrar, resolve: 6 × 7») num diálogo
modal com `input` numérico, **Entrar** e **Cancelar**:

- só a resposta certa abre o painel; `Cancelar` ou `Escape` fecham o diálogo e devolvem o
  foco à roda dentada;
- uma resposta errada mostra «Tenta outra vez.» e sorteia uma conta nova (nada fica
  guardado: a conta é pedida sempre);
- ao fechar o painel o foco volta à roda dentada.

No painel, a secção **Conta online** permite, por criança, **Criar conta** (nome de jogador
3–12 caracteres + PIN de 4 dígitos repetido) ou **Entrar** (nome + PIN) numa conta de
jogador; com conta ligada os botões passam a **Sair** e **Apagar conta** (com confirmação).
Os diálogos seguem o padrão do `#conta` (modal, foco preso, Escape fecha) e explicam em
PT/EN o que se guarda: nome de jogador, PIN e pontuações — nada de emails. O estado fica em
`p.online = {token, nome, avatar}` (validado em `limpa()`/`fixP()`); sem conta tudo funciona
como antes. Os detalhes da sincronização estão em
[`docs/ranking.md`](docs/ranking.md).

No painel, a secção **Áudio** escolhe entre **Áudio da biblioteca** (por omissão: as
gravações em `assets/audio/pt/` em português e `assets/audio/en/` em inglês — voz Edge TTS
`en-GB-SoniaNeural`, com fallback para a voz do aparelho) e **Voz do
aparelho (TTS)** (`speechSynthesis`). O estado vive em `S.audio` (`'lib'` | `'tts'`),
valida-se em `limpa()` e vale logo na fala seguinte — ver [`docs/audio.md`](docs/audio.md).
O service worker guarda o áudio numa cache própria (`sabichao-audio`) que sobrevive aos bumps
de `CACHE`; ao entrar num jogo, os MP3 desse jogo são prefetched em segundo plano (sem bloquear
o jogo, e sem prefetch em ligações poupadas ou 2g).

Na mesma secção **Áudio** escolhe-se a **velocidade da fala** (`S.velocidade`: `Normal` ou
`Devagar` — `playbackRate = 0.8` no MP3 e `u.rate = 0.68` no TTS; `Normal` mantém `1×`/`0.85`)
e o botão **Silenciar** (`S.mudo`: não toca MP3 nem TTS, mas mantém a legenda e a região
`aria-live`; o `say()` resolve no `min`). Há também um botão redondo de silenciar no topo do
ecrã do jogo (`#mudoJogo`), com o mesmo estado e `aria-pressed` sincronizado com o painel
(JGP-46; `CACHE` `sabichao-v26`).

## Idioma: nas definições e pelo browser

O seletor de idioma saiu do topo do ecrã inicial: as duas bandeiras (`#lingua`, grupo de
botões `Português`/`English`, com `aria-pressed` na língua ativa e `lang` em cada botão)
vivem na primeira secção das definições (`#pais`), logo a seguir ao título. Trocar ali muda
o jogo todo na hora — ecrã inicial, jogos, voz e o próprio painel — sem fechar o painel,
com o foco de volta ao botão escolhido e sem o scroll saltar para o topo.

No arranque o idioma segue esta ordem: `?lang=pt|en` no endereço > escolha guardada neste
aparelho (`localStorage['sabichao-lingua']`) > idioma do browser > português. Só o inglês
é apanhado pelo browser (`navigator.language` começado por `en` → inglês); qualquer outro
idioma (`pt-PT`, `fr-FR`, `es-ES`…) arranca em português. O que se escolher nas definições
fica guardado e ganha nos arranques seguintes; o idioma do browser não é gravado.

## Progresso: fica no aparelho (e, se quiseres, na conta online)

As definições e o progresso de cada jogador são guardados em **localStorage**, ou
seja, **só neste browser e neste aparelho**. Sem conta não há servidor, não sai nada
do dispositivo. Limpar os dados do site (ou o botão *Apagar progresso* no
painel dos pais) apaga o progresso; noutro aparelho começa-se do zero.

Se o adulto ligar uma **conta online** a uma criança no painel dos pais, o progresso local
continua a ser a fonte de verdade offline e passa a ser sincronizado em segundo plano: ao
criar/entrar envia-se o progresso local, lê-se o da conta e funde-se o **maior** nível de
cada jogo nos dois idiomas (máximo também dos níveis fixados, limitado ao máximo do jogo);
durante o jogo, cada `save()` agenda (debounce ~1,2 s) um envio das pontuações, sem repetir
pedidos iguais e sem bloquear o jogo. Sem rede os envios falham em silêncio e são repetidos
no próximo `save()`/arranque.

## Acessibilidade

O jogo é usado por crianças e por pais, muitas vezes em tablets, por isso a
interface segue as WCAG 2.2 AA no que o axe consegue verificar automaticamente
(`docs/audit/axe-playwright-*.json`: **0 violações** nos 126 relatórios — página
inicial sem bandeiras, roda dentada e conta de adulto, painel dos pais com a secção
Idioma, secção Conta online (sem conta e com conta ligada), diálogos de criar conta e
entrar, ranking com dados, vazio e erro, os três passos do questionário
(duas e quatro crianças), ecrã de modo, escolha de jogadores (2 e 4 crianças), ronda de
companhia (2 e 4 jogadores), resultado de companhia, memória, memória com duas cartas abertas,
formas, Bater Palmas, Começa Por…, Rimar, Lê e Escolhe, Pontinhos e Qual Falta?
(estes seis últimos com a ronda normal e uma resposta errada), nos três
viewports).

- **Estrutura**: um `<main>` com os ecrãs, `<h1>` em todas as telas (nas de jogo é
  só para leitores de ecrã, com o nome do jogo), `lang` a acompanhar o idioma.
- **Contraste**: texto claro (`#EDF2FF`) sobre a noite (`#1B2A4A` em diante) e
  tinta escura (`#101D33`) sobre os cartões de papel (`#FBF7EC`); as etiquetas de
  idade usam a cor do jogo com tinta escura por cima.
- **Anúncios**: uma única região `aria-live="polite"` (`#vivo`) recebe a pergunta
  atual, o "muito bem" e os erros; a legenda à vista mostra o mesmo texto.
- **Modais** (demonstração, nível, conta de adulto e painel dos pais): foco preso dentro
  do diálogo, `Escape` fecha e o foco volta ao botão que abriu; o resto da página fica
  `inert`.
- **Teclado**: todos os controlos são botões e ligações nativos, com foco visível
  em dois tons (anel dourado com halo escuro, legível sobre papel e sobre a noite);
  os botões de "manter premido" abrem com `Enter` ou `Espaço`; no questionário o
  foco entra no controlo já escolhido de cada passo e o `Enter` avança.
- **Toque**: alvos com pelo menos 44x44 px (incluindo as bolinhas do nível e os
  botões só com ícone, que têm nome acessível).
- **Ecrã**: `env(safe-area-inset-*)` respeitado, sem scroll horizontal a 320 px de
  largura nem a 200% de zoom, e jogável em landscape 844x390.
- **Movimento**: `prefers-reduced-motion` desliga animações e transições (CSS) e a
  chuva de confetes (JS).
- Sem pedidos externos: os dois tipos de letra são ficheiros locais em
  `assets/fonts/`, ícones e imagens todos locais.

## Publicar

**Em produção:** <https://sabichao-jogos.vercel.app> — projeto Vercel `sabichao`
(equipa `marine1988s-projects`), deploy automático por GitHub Actions a cada push
para `main` (`.github/workflows/deploy-vercel.yml`, secrets `VERCEL_TOKEN`,
`VERCEL_ORG_ID` e `VERCEL_PROJECT_ID`). Repositório:
<https://github.com/marine1988/sabichao> (o nome antigo do repositório e o domínio
antigo continuam a redirecionar para o domínio novo; o registo do rebrand está em
`docs/audit/rebrand-sabichao.md`).

O domínio `sabichao.vercel.app` **não está disponível**: pertence a outra conta
Vercel (projeto alheio, «Sabichão — O Vidente Mágico»). Por isso o domínio de
produção é `sabichao-jogos.vercel.app`.

Deploy manual, a partir da raiz:

```bash
npx --yes vercel@latest --prod --yes --token "$VERCEL_TOKEN"
```

Verificação rápida depois de publicar:

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://sabichao-jogos.vercel.app/
curl -s https://sabichao-jogos.vercel.app/ | grep -c 'Sabichão'
```

Serve qualquer outro alojamento de ficheiros estáticos (GitHub Pages, Netlify, um
`nginx` na rede de casa). Basta servir a raiz do projeto em **HTTPS** (ou
`localhost`) para o service worker e a instalação como app funcionarem.

## Ranking online (backend e frontend)

As contas de jogador (nome + PIN) e as pontuações vivem em Vercel Functions
(`api/*.js`) sobre Neon Postgres (`sabichao_contas`, `sabichao_sessoes`,
`sabichao_pontuacoes`), com um ranking público em `/api/ranking?jogo=<id|geral>`.
Schema, endpoints, exemplos `curl`, segurança e testes estão em
[`docs/ranking.md`](docs/ranking.md). Migrar: `node tools/ranking/migrate.mjs`;
testar: `node --test tools/ranking/test-api.mjs`.

No jogo, o troféu no topo do ecrã inicial (`#rankBtn`) abre o ecrã **Ranking** (`#ranking`,
também acessível pelo hash): seletor «Geral» + os 14 jogos, top 20 com posição, avatar, nome
e valor legível («Nível X de Y» por jogo, «X pontos» no geral), linha de estado
`role="status"` (a carregar), estado vazio, estado de erro com «Tentar outra vez» e Voltar
para o início. O service worker **nunca guarda `/api/`**: esses pedidos vão direitos à rede.
No site a base da API é relativa (`/api/…`); no APK (WebView sobre
`http://127.0.0.1:<porta>`) o shim `android-app/assets/api_shim.js` reescreve os
pedidos `/api/…` para `https://sabichao-jogos.vercel.app` (o backend responde com
CORS `*`). Todos os pedidos têm timeout de ~8 s e falham sem
bolhas nem erros de consola. O jogo continua a funcionar offline sem conta.

As `og:image` e `og:url` no `index.html` já apontam para URLs absolutas do domínio
de produção (as redes sociais não resolvem caminhos relativos); se o domínio mudar,
atualizam-se essas duas linhas.

## Atualizar a versão publicada

O service worker serve tudo a partir da cache. Depois de alterar ficheiros, subir o
número em `CACHE` no início do `sw.js` (por exemplo `sabichao-v7` → `sabichao-v8`);
caso contrário quem já tem a app instalada continua a ver a versão antiga.

## Tipos de letra

`assets/fonts/` tem dois ficheiros variáveis, servidos localmente (sem pedidos
externos, funcionam offline):

- **Baloo 2** (400–800) — títulos, nomes dos jogos, botões.
- **Nunito** (200–1000) — texto corrido, letras e números dos jogos.

Ambos são SIL Open Font License 1.1; o texto da licença está em
`assets/fonts/OFL-baloo2.txt` e `assets/fonts/OFL-nunito.txt`.

## Origem

Esta app nasceu de um artefacto público do Claude criado por um colega do Rogério:

<https://claude.ai/artifact/LUgxRbJtiqBvdDPnuKCKQL>

A extração (2026-12-12) removeu o shell/frame-runtime do Claude
(`window.__FRAME_PREAMBLE`, scripts de boot do frame) e o bloco de sincronização
remota que não fazia nada fora do Claude (`window.claude`, `initRemote`, `flush`,
`adopt`, variáveis `REM*`), ficando apenas o conteúdo do jogo. O código, as regras e
os textos dos jogos continuam a ser do autor original; a identidade visual, o nome,
o lema, a tipografia, o tema noturno e o mocho são novos (2026-12-13). Esta nota de
origem fica aqui, fora da interface, por uma questão ética e de crédito.

Não alterar as regras nem os textos dos jogos sem pedido explícito.

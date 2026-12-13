# Sabichão

**Jogos para miúdos curiosos.** Seis minijogos educativos em português para crianças
dos **3 aos 7 anos**. Corre no browser, funciona **offline** e instala-se como app
(PWA) no telemóvel ou no tablet.

Minijogos: **Caça às Letras**, **Juntar Letras**, **Contar**, **Encontrar Números**,
**Mais ou Menos** e **Somar**, mais um **Duelo** a dois. Na primeira utilização a app
faz **três perguntas** (quantas crianças, como se chamam e que idades têm) e ajusta a
dificuldade — sem contas e sem servidor. Tem voz (síntese de fala do próprio browser),
dois idiomas (PT/EN), painel dos pais (manter premido o botão) com níveis, letras, voz
e número de rondas, e vários jogadores no mesmo aparelho.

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

## Testes

End-to-end com Playwright (chromium) em três viewports: mobile 390×844, tablet
768×1024 e desktop 1440×900. A config serve a própria pasta em 4173 (`webServer`),
por isso os testes correm contra os ficheiros reais, sem build.

```bash
npm install
npx playwright install chromium
npm test
```

A suite cobre: fumo (nome, lema, cartões, consola limpa), identidade visual
(`--noite`, mocho, tipos de letra carregados), ausência do nome antigo na
interface, os 6 jogos, **onboarding** (três passos, nomes, idades, Saltar,
persistência, teclado e nomes escapados), **Duelo 1v1** (5+5 perguntas, turnos,
empate, voz do vencedor verificada com um espião em `speechSynthesis`),
painel dos pais (incluindo a regressão de foco/clique), idiomas PT/EN, PWA
(manifest, ícones, service worker) e acessibilidade com `@axe-core/playwright`
em todos os viewports.

Capturas novas (questionário, página inicial, menu, jogo, duelo, resultado, painel
dos pais e ecrã final nos três viewports):

```bash
python3 scripts/serve.py 4173 . &
BASE=http://127.0.0.1:4173 node scripts/shots.mjs docs/audit
```

Ficam em `docs/audit/sabichao-*.png`; o script também falha se houver erros de
consola ou pedidos falhados.

## Estrutura

```
index.html              markup, meta tags, símbolos SVG (mocho, jogos, animais)
manifest.webmanifest    identidade da app (nome, cores, ícones, standalone)
sw.js                   service worker: cache-first para uso offline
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
tests/                  suite Playwright (smoke, onboarding, duelo, jogos, pais, idiomas, PWA, axe)
playwright.config.ts    viewports, webServer em 4173, reporter list + html
docs/audit/             capturas de ecrã e relatórios do axe
```

Os ícones PNG geram-se a partir do SVG:

```bash
cd assets
rsvg-convert -w 192 -h 192 favicon.svg -o icon-192.png
rsvg-convert -w 512 -h 512 favicon.svg -o icon-512.png
```

## Primeira utilização: o questionário

A primeira vez que a app abre mostra **"Vamos começar?"**, com três passos:

1. **Quantas crianças vão jogar** — uma ou duas.
2. **Como se chamam** — até 12 letras, com acentos; os nomes são sempre escritos
   como texto (nunca interpretados como HTML). Ao lado de cada nome escolhe-se
   **menino/menina**, que só muda o artigo da voz ("O Xavier ganhou!" / "A Maria
   ganhou!").
3. **Que idades têm** — 3 a 4, 5 a 6 ou 7+. A idade dá o ponto de partida da
   dificuldade de cada jogo (nível 1, 2 ou 3, limitado aos níveis que o jogo tem)
   e as perguntas do Duelo.

**Saltar** usa os valores por omissão (duas crianças sem nome, 5–6 anos). Tudo fica
no aparelho: a marca do questionário em `sabichao-onb-v1` e os nomes/idade no
estado do jogo (`caca-letras-v1`). Nomes, menino/menina e idade voltam a ser
editáveis na secção **Jogadores** do painel dos pais.

## Duelo 1v1

Um cartão no menu (só aparece quando há dois jogadores): cada criança responde a
**cinco perguntas de matemática**, à vez, com o nome de quem joga à vista ("Vez do
Xavier"). Três opções por pergunta, **uma tentativa**, feedback imediato (visual e
falado). As perguntas saem da faixa de idade — somas e subtrações até 10, até 20 ou
até 30 —, nunca se repetem entre as duas crianças e têm sempre pelo menos uma soma
e uma subtração. No fim há placar (X/5), vencedor ou empate, confetes (desligados
com `prefers-reduced-motion`) e o anúncio falado: *"O Xavier ganhou!"*, *"A Maria
ganhou!"* ou *"Empate!"*. O resultado fica no progresso local, por jogador
(`players[i].duelos`, últimos 10), e o painel dos pais mostra o último duelo.

## Progresso: fica no aparelho

As definições e o progresso de cada jogador são guardados em **localStorage**, ou
seja, **só neste browser e neste aparelho**. Não há contas, não há servidor, não
sai nada do dispositivo. Limpar os dados do site (ou o botão *Apagar progresso* no
painel dos pais) apaga o progresso; noutro aparelho começa-se do zero.

## Acessibilidade

O jogo é usado por crianças e por pais, muitas vezes em tablets, por isso a
interface segue as WCAG 2.2 AA no que o axe consegue verificar automaticamente
(`docs/audit/axe-playwright-*.json`: **0 violações** nos 24 relatórios — página
inicial, painel dos pais, os três passos do questionário, duelo, duelo com uma
resposta errada e ecrã de resultado, nos três viewports).

- **Estrutura**: um `<main>` com os ecrãs, `<h1>` em todas as telas (nas de jogo é
  só para leitores de ecrã, com o nome do jogo), `lang` a acompanhar o idioma.
- **Contraste**: texto claro (`#EDF2FF`) sobre a noite (`#1B2A4A` em diante) e
  tinta escura (`#101D33`) sobre os cartões de papel (`#FBF7EC`); as etiquetas de
  idade usam a cor do jogo com tinta escura por cima.
- **Anúncios**: uma única região `aria-live="polite"` (`#vivo`) recebe a pergunta
  atual, o "muito bem" e os erros; a legenda à vista mostra o mesmo texto.
- **Modais** (demonstração, nível e painel dos pais): foco preso dentro do diálogo,
  `Escape` fecha e o foco volta ao botão que abriu; o resto da página fica `inert`.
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

Serve qualquer alojamento de ficheiros estáticos (GitHub Pages, Netlify, um
`nginx` na rede de casa). Basta servir a raiz do projeto em **HTTPS** (ou
`localhost`) para o service worker e a instalação como app funcionarem.

Ao publicar num domínio público, trocar `og:image` e `og:url` no `index.html` por
URLs absolutas (as redes sociais não resolvem caminhos relativos):

```html
<meta property="og:url" content="https://exemplo.pt/sabichao/">
<meta property="og:image" content="https://exemplo.pt/sabichao/assets/icon-512.png">
```

## Atualizar a versão publicada

O service worker serve tudo a partir da cache. Depois de alterar ficheiros, subir o
número em `CACHE` no início do `sw.js` (`sabichao-v2` → `sabichao-v3`); caso
contrário quem já tem a app instalada continua a ver a versão antiga.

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

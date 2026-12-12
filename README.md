# Jogos Pequenões

Seis minijogos educativos em português para crianças dos **3 aos 7 anos**. Corre no
browser, funciona **offline** e instala-se como app (PWA) no telemóvel ou no tablet.

Minijogos: **Caça às Letras**, **Juntar Letras**, **Contar**, **Encontrar Números**,
**Mais ou Menos** e **Somar**. Tem voz (síntese de fala do próprio browser), dois
idiomas (PT/EN), painel dos pais (manter premido o botão) com níveis, letras, voz e
número de rondas, e vários jogadores no mesmo aparelho.

## Como correr

```bash
python3 -m http.server 4173
```

Abrir <http://localhost:4173>.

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

O log da última execução completa fica em `docs/audit/playwright.log` e os
relatórios do axe em `docs/audit/axe-playwright-*.json`.

## Estrutura

```
index.html              markup, meta tags e ligação ao CSS/JS
manifest.webmanifest    identidade da app (nome, cores, ícones, standalone)
sw.js                   service worker: cache-first para uso offline
assets/
  app.css               todos os estilos (cores, cenário, ecrãs, animações)
  app.js                toda a lógica do jogo (estado, jogos, voz, textos PT/EN)
  favicon.svg           ícone em SVG (fonte dos PNG)
  icon-192.png          ícone PWA 192x192
  icon-512.png          ícone PWA 512x512
tests/                  suite Playwright (smoke, jogos, pais, idiomas, PWA, axe)
playwright.config.ts    viewports, webServer em 4173, reporter list + html
docs/audit/             capturas de ecrã e relatórios do axe (320, 390, 844 e 1440 de largura)
```

Os ícones PNG geram-se a partir do SVG:

```bash
cd assets
rsvg-convert -w 192 -h 192 favicon.svg -o icon-192.png
rsvg-convert -w 512 -h 512 favicon.svg -o icon-512.png
```

## Progresso: fica no aparelho

As definições e o progresso de cada jogador são guardados em **localStorage**, ou
seja, **só neste browser e neste aparelho**. Não há contas, não há servidor, não
sai nada do dispositivo. Limpar os dados do site (ou o botão *Apagar progresso* no
painel dos pais) apaga o progresso; noutro aparelho começa-se do zero.

## Acessibilidade

O jogo é usado por crianças pequenas e por pais, muitas vezes em tablets, por isso a
interface segue as WCAG 2.2 AA no que o axe consegue verificar automaticamente
(`docs/audit/axe-depois.json`: **0 violações** nas 8 páginas testadas; o estado
anterior está em `axe-antes.json`).

- **Estrutura**: um `<main>` com os ecrãs, `<h1>` em todas as telas (nas de jogo é
  só para leitores de ecrã, com o nome do jogo), `lang` a acompanhar o idioma.
- **Anúncios**: uma única região `aria-live="polite"` (`#vivo`) recebe a pergunta
  atual, o "muito bem" e os erros; a legenda à vista mostra o mesmo texto.
- **Modais** (demonstração, nível e painel dos pais): foco preso dentro do diálogo,
  `Escape` fecha e o foco volta ao botão que abriu; o resto da página fica `inert`.
- **Teclado**: todos os controlos são botões e ligações nativos, com foco visível
  (`:focus-visible`); os botões de "manter premido" abrem com `Enter` ou `Espaço`.
- **Toque**: alvos com pelo menos 44x44 px (incluindo as bolinhas do nível e os
  botões só com ícone, que têm nome acessível).
- **Ecrã**: `env(safe-area-inset-*)` respeitado, sem scroll horizontal a 320 px de
  largura nem a 200% de zoom, e jogável em landscape 844x390.
- **Movimento**: `prefers-reduced-motion` desliga animações e transições (CSS) e a
  chuva de confetes (JS).
- Sem pedidos externos: tipos de letra do sistema, ícones e imagens todos locais.

## Publicar

Serve qualquer alojamento de ficheiros estáticos (GitHub Pages, Netlify, um
`nginx` na rede de casa). Basta servir a raiz do projeto em **HTTPS** (ou
`localhost`) para o service worker e a instalação como app funcionarem.

Ao publicar num domínio público, trocar `og:image` e `og:url` no `index.html` por
URLs absolutas (as redes sociais não resolvem caminhos relativos):

```html
<meta property="og:url" content="https://exemplo.pt/jogos-pequenoes/">
<meta property="og:image" content="https://exemplo.pt/jogos-pequenoes/assets/icon-512.png">
```

## Atualizar a versão publicada

O service worker serve tudo a partir da cache. Depois de alterar ficheiros, subir o
número em `CACHE` no início do `sw.js` (`jogos-pequenoes-v1` → `v2`); caso contrário
quem já tem a app instalada continua a ver a versão antiga.

## Origem

Extraído de um artefacto público do Claude criado por um colega do Rogério:

<https://claude.ai/artifact/LUgxRbJtiqBvdDPnuKCKQL>

A extração (2026-12-12) removeu o shell/frame-runtime do Claude
(`window.__FRAME_PREAMBLE`, scripts de boot do frame) e o bloco de sincronização
remota que não fazia nada fora do Claude (`window.claude`, `initRemote`, `flush`,
`adopt`, variáveis `REM*`), ficando apenas o conteúdo do jogo. O código, as regras e
os textos dos jogos são do autor original; esta versão só reorganiza o projeto e
acrescenta PWA, meta tags e documentação.

Não alterar as regras nem os textos dos jogos sem pedido explícito.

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
docs/audit/             capturas de ecrã de verificação (390x844, 768x1024, 1440x900)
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

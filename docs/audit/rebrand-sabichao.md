# Rebrand Sabichão — relatório de QA (JGP-5)

Data: 2026-12-13 · Workspace: `/home/roger/projetos/jogos-pequenoes`

## O que mudou

| Antes | Agora |
| --- | --- |
| "Jogos Pequenões" | **Sabichão** — *Jogos para miúdos curiosos* |
| Dia de sol no campo: céu claro, nuvens, colinas verdes, lupa amarela | Noite cósmica: céu índigo `#1B2A4A`, estrelas, lua, colinas escuras |
| Paleta `#dff1f7` / `#cfecc1` / `#ffc83a` | Índigo `#1B2A4A` · teal `#2EC4B6` · amarelo quente `#FFD479` · coral `#FF8A6B` |
| `Fredoka` / `Andika` (não servidos) com recurso a fontes do sistema | **Baloo 2** + **Nunito** servidos localmente (`assets/fonts/*.woff2`, OFL) |
| Cartões redondos com disco de cor e ícone em "lupa" | Cartões "autocolante" (cantos opostos cortados, inclinação alternada, barra da cor do jogo), ícones de jogo redesenhados em azulejo noturno |
| Sem mascote | Mocho `#mocho` no cabeçalho, no menu, no ecrã final e em marca de água no jogo |
| Ícone PWA: três círculos | Ícone PWA: mocho na noite (SVG novo + PNG regenerados com `rsvg-convert`) |
| Cache SW `jogos-pequenoes-v2` | Cache SW `sabichao-v1` (+ os dois `woff2` na lista de assets) |

Nome e lema estão centralizados em `APP_NAME` / `APP_TAGLINE` no topo de
`assets/app.js`; `aplicaMarca()` escreve-os no `<title>`, no `<h1>`, nas meta tags
de partilha e o lema entra no texto do ecrã inicial dos dois idiomas.

## QA executado

### Testes Playwright

```
npm test (BASE_URL=http://127.0.0.1:4173 npx playwright test)
57 passed (52.9s)  — 19 testes × 3 viewports (390×844, 768×1024, 1440×900)
```

Cobrem: fumo (nome, lema, 6 cartões, consola/rede limpas), identidade visual
(`--noite` = `#1B2A4A`, variável `--fundo` antiga ausente, mocho presente, `Baloo 2`
e `Nunito` carregados), ausência do nome antigo no `body` da página inicial, do
menu e do jogo, os 6 jogos, painel dos pais (incluindo a regressão de foco/clique),
idiomas PT/EN, PWA (manifest, ícones, service worker) e axe nos 3 viewports.

### Acessibilidade (axe-core, tags wcag2a/2aa/21a/21aa)

| Relatório | Violações |
| --- | --- |
| `axe-playwright-home-mobile.json` | 0 (25 regras a passar) |
| `axe-playwright-home-tablet.json` | 0 (25) |
| `axe-playwright-home-desktop.json` | 0 (25) |
| `axe-playwright-pais-mobile.json` | 0 (25) |
| `axe-playwright-pais-tablet.json` | 0 (25) |
| `axe-playwright-pais-desktop.json` | 0 (25) |

### Nome antigo e paleta antiga

```bash
grep -ri "pequen" index.html assets/ manifest.webmanifest sw.js   # 0 resultados
grep -ri "dff1f7\|cfecc1" index.html assets/ manifest.webmanifest sw.js  # 0 resultados
```

Nota: o lema/comparativo "mais pequeno" do jogo *Mais ou Menos* passou a "menor"
para não deixar qualquer ocorrência de `pequen` nos ficheiros da app.

### Consola e rede

`scripts/shots.mjs` abre os três viewports, percorre início → jogo → menu → painel
dos pais → ecrã final e termina com **sem erros de consola nem pedidos falhados**.

## Capturas (este rebrand)

`sabichao-home-{390x844,768x1024,1440x900}.png`, `sabichao-menu-*`,
`sabichao-jogo-*`, `sabichao-pais-*`, `sabichao-fim-*` — todas em `docs/audit/`,
geradas por `scripts/shots.mjs`.

As capturas `home-*`, `jogo-letras-*`, `pais-*`, `falha-pais-tab-foco-*` e
`live-*` são anteriores (JGP-2/JGP-3, tema antigo) e ficam como histórico.

## Notas

- **Armadilha de SVG (custou uma iteração):** os ícones dos jogos são gerados por
  `des(id)` em `assets/app.js` como `<svg class="des"><use href="#…"/></svg>`, **sem
  `viewBox`** — o `viewBox` está no `<symbol>`. Sem altura declarada em CSS, um `<svg>`
  sem `viewBox` cai nos **150 px por omissão** e transborda por cima do nome do jogo
  (o layout não acusa, mas vê-se na captura). Por isso `.jogos .av .des` tem largura
  *e* altura explícitas. Os mochos do HTML têm `viewBox="0 0 64 64"` e não sofrem disto.
- `.vercel/project.json` mantém `projectName: jogos-pequenoes` (o projeto na Vercel
  é identificado por id; renomear obrigaria a re-ligar o deploy).
- O estado guardado no aparelho muda de chaves com prefixo antigo para
  `sabichao-lingua` / `sabichao-voz-*`: quem já tinha a app instalada volta ao
  idioma e à pronúncia por omissão (o progresso dos jogos não muda de chave).

import { expect, test, type Page } from '@playwright/test'
import { falado, gotoHome, longPress, startGame, stubVoz } from './helpers'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Ronda de Pontinhos: quantidade, padrão, pontos desenhados e opções de número. */
type Ronda = {
  n: number
  padrao: string
  nivel: string
  pontos: number
  casas: number
  cheias: number
  /** data-g de cada ponto, pela ordem do DOM. */
  grupos: string[]
  tabAriaHidden: string | null
  tabClasse: string
  ops: { n: number; certo: boolean; label: string; texto: string; tag: string }[]
}

/** Lê a ronda atual direto do DOM (um só round-trip: cartão e opções são da mesma ronda). */
async function lerRonda(page: Page): Promise<Ronda> {
  return page.evaluate(() => {
    const cartao = document.querySelector('#cena .pontosCartao')
    const tab = cartao?.querySelector('.pontosTab') ?? null
    const pontos = [...(cartao?.querySelectorAll('.ponto') ?? [])]
    const casas = [...(cartao?.querySelectorAll('.pontoCasa') ?? [])]
    const ops = [...document.querySelectorAll('#opcoes .pontosOpt')]
    return {
      n: Number(cartao?.getAttribute('data-n') ?? '0'),
      padrao: cartao?.getAttribute('data-padrao') ?? '',
      nivel: cartao?.getAttribute('data-nivel') ?? '',
      pontos: pontos.length,
      casas: casas.length,
      cheias: casas.filter((c) => c.classList.contains('cheia')).length,
      grupos: pontos.map((p) => p.getAttribute('data-g') ?? ''),
      tabAriaHidden: tab?.getAttribute('aria-hidden') ?? null,
      tabClasse: tab?.className ?? '',
      ops: ops.map((e) => ({
        n: Number(e.getAttribute('data-n') ?? '0'),
        certo: e.getAttribute('data-certo') === '1',
        label: e.getAttribute('aria-label') ?? '',
        texto: (e.querySelector('.letra')?.textContent ?? e.textContent ?? '').trim(),
        tag: e.tagName,
      })),
    }
  })
}

/** Banco de nomes dos números em uso (o próprio `PACKS.<lang>.NUM` da app). */
async function lerNum(page: Page, lang: 'pt' | 'en'): Promise<string[]> {
  return page.evaluate((l) => {
    const packs = (0, eval)('PACKS') as Record<string, { NUM: string[] }>
    return packs[l].NUM
  }, lang)
}

/** Agrupamento dos pontos, igual às regras do jogo (dado: DADO_G; ten-frame: 5 + resto). */
function gruposDe(n: number, padrao: string): number[] {
  if (padrao === 'tenframe') return n <= 5 ? [n] : [5, n - 5]
  const DADO: Record<number, number[]> = {
    1: [1],
    2: [2],
    3: [3],
    4: [2, 2],
    5: [4, 1],
    6: [3, 3],
  }
  return DADO[n]
}

/** Quantos pontos há em cada grupo (pelo data-g), pela ordem dos grupos. */
function contarGrupos(r: Ronda): number[] {
  const cont = new Map<string, number>()
  for (const g of r.grupos) cont.set(g, (cont.get(g) ?? 0) + 1)
  return [...cont.keys()]
    .sort((a, b) => Number(a) - Number(b))
    .map((g) => cont.get(g) ?? 0)
}

const PROMPT_PT = 'Quantos pontos? Olha bem.'
const PROMPT_EN = 'How many dots? Look carefully.'
const DICA_1_PT = 'Olha bem para os pontos e conta devagar.'
const DICA_1_EN = 'Look carefully at the dots and count slowly.'

/** Confirmação da resposta certa (PT), com a divisão em grupos quando há dois. */
const okPT = (r: Ronda, NUM: string[]) => {
  const g = gruposDe(r.n, r.padrao)
  return g.length > 1
    ? `${cap(NUM[r.n])} pontos: ${NUM[g[0]]} e ${NUM[g[1]]}.`
    : `${cap(NUM[r.n])}${r.n === 1 ? ' ponto.' : ' pontos.'}`
}

/** Confirmação da resposta certa (EN). */
const okEN = (r: Ronda, NUM: string[]) => {
  const g = gruposDe(r.n, r.padrao)
  return g.length > 1
    ? `${cap(NUM[r.n])} dots: ${NUM[g[0]]} and ${NUM[g[1]]}.`
    : `${cap(NUM[r.n])}${r.n === 1 ? ' dot.' : ' dots.'}`
}

/** Dica depois de uma resposta errada (PT): a divisão dos grupos, quando há dois. */
const dicaPT = (r: Ronda, NUM: string[]) => {
  const g = gruposDe(r.n, r.padrao)
  return g.length > 1
    ? `Olha para os grupos: ${NUM[g[0]]} e mais ${NUM[g[1]]}.`
    : DICA_1_PT
}

/** Dica depois de uma resposta errada (EN). */
const dicaEN = (r: Ronda, NUM: string[]) => {
  const g = gruposDe(r.n, r.padrao)
  return g.length > 1
    ? `Look at the groups: ${NUM[g[0]]} and ${NUM[g[1]]} more.`
    : DICA_1_EN
}

const certa = (r: Ronda) => r.ops.find((o) => o.certo)?.n ?? -1
const erradas = (r: Ronda) => r.ops.filter((o) => !o.certo)

/** Gerador determinístico: os sorteios do jogo deixam de ser aleatórios entre execuções. */
async function fixarSorteio(page: Page, seed = 8): Promise<void> {
  await page.addInitScript((s) => {
    let a = s >>> 0
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }, seed)
}

/** Acerta na ronda e espera que a ronda seguinte chegue (o número nunca repete o anterior). */
async function acertarEProxima(page: Page, n: number): Promise<void> {
  await page.locator('#opcoes .pontosOpt[data-certo="1"]').click()
  await expect(page.locator('#opcoes .pontosOpt.ok')).toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('#cena .pontosCartao')).not.toHaveAttribute('data-n', String(n), {
    timeout: 15_000,
  })
}

/** Abre o painel rápido do nível (toque longo nas bolinhas) e escolhe um dos quatro níveis. */
async function abrirNivel(page: Page, nivel: 1 | 2 | 3 | 4): Promise<void> {
  await longPress(page, page.locator('#nivel'))
  await expect(page.locator('#nivelPainel')).toBeVisible()
  await expect(page.locator('#nivelLista button')).toHaveCount(4)
  await page.locator('#nivelLista button').nth(nivel - 1).click()
  await expect(page.locator('#nivelPainel')).toBeHidden()
}

/** Verifica a estrutura do cartão de pontos e as três opções de número de uma ronda. */
function verificarRonda(r: Ronda, NUM: string[], nivel: number): void {
  const dado = nivel <= 3
  const padrao = dado ? 'dado' : 'tenframe'
  const [lo, hi] = nivel === 1 ? [1, 3] : nivel === 2 ? [1, 5] : nivel === 3 ? [1, 6] : [5, 10]

  expect(r.nivel, 'data-nivel do cartão').toBe(String(nivel))
  expect(r.padrao, 'padrão do nível').toBe(padrao)
  expect(r.n, 'quantidade dentro do nível').toBeGreaterThanOrEqual(lo)
  expect(r.n, 'quantidade dentro do nível').toBeLessThanOrEqual(hi)

  // pontos desenhados em HTML/CSS: um .ponto por ponto, dentro de células (9 dado, 10 ten-frame)
  expect(r.tabAriaHidden, 'os pontos são decorativos (a voz diz a quantidade)').toBe('true')
  expect(r.tabClasse, 'classe do tabuleiro').toContain(padrao)
  expect(r.casas, dado ? '9 casas no dado' : '10 casas no ten-frame').toBe(dado ? 9 : 10)
  expect(r.pontos, 'um ponto por unidade').toBe(r.n)
  expect(r.cheias, 'células com ponto').toBe(r.n)

  // agrupamento: 1–3 grupo único; 4 = 2+2; 5 = 4+1; 6 = 3+3; ten-frame = 5 + resto
  const esperado = gruposDe(r.n, r.padrao)
  expect(contarGrupos(r), `grupos de ${r.n} em ${padrao}`).toEqual(esperado)
  for (const g of r.grupos) {
    expect(Number(g), 'data-g é o índice do grupo').toBeGreaterThanOrEqual(0)
    expect(Number(g), 'data-g é o índice do grupo').toBeLessThan(esperado.length)
  }

  // três opções de número, distintas, uma só certa (a quantidade de pontos)
  expect(r.ops, 'três opções').toHaveLength(3)
  expect(new Set(r.ops.map((o) => o.n)).size, 'números distintos').toBe(3)
  expect(r.ops.filter((o) => o.certo), 'uma única opção certa').toHaveLength(1)
  expect(certa(r), 'a certa é a quantidade de pontos').toBe(r.n)
  for (const o of r.ops) {
    expect(o.n, 'opção dentro do intervalo do nível').toBeGreaterThanOrEqual(lo)
    expect(o.n, 'opção dentro do intervalo do nível').toBeLessThanOrEqual(hi)
    expect(o.label, `nome acessível de ${o.n}`).toBe(`${o.n}, ${NUM[o.n]}`)
    expect(o.texto, `algarismo visível de ${o.n}`).toBe(String(o.n))
  }
}

test.describe('Pontinhos', () => {
  test('abre pelo menu em PT: pergunta, #vivo, 3 opções de número e alvos ≥44 px', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await expect(page.locator('#entrada a[href="#pontinhos"]')).toContainText('Pontinhos')
    await startGame(page, 'pontinhos')

    await expect(page.locator('#jogoTitulo')).toHaveText('Pontinhos')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 1 de 4/)

    const NUM = await lerNum(page, 'pt')
    await expect(page.locator('#opcoes .pontosOpt')).toHaveCount(3)
    await expect(page.locator('#opcoes')).toHaveAttribute('data-n', '3')

    const r = await lerRonda(page)
    verificarRonda(r, NUM, 1)
    expect(r.grupos.length, 'pontos visíveis no palco').toBeGreaterThan(0)

    // o cartão com os pontos está no palco, e as opções são botões com o algarismo à vista
    await expect(page.locator('#cena .pontosCartao')).toBeVisible()
    await expect(page.locator('#cena .pontosCartao .pontosTab')).toBeVisible()
    for (const o of r.ops) {
      expect(o.tag, 'a opção tem de ser um botão').toBe('BUTTON')
    }

    // pergunta na legenda, na região aria-live e na voz
    await expect(page.locator('#legenda')).toHaveText(PROMPT_PT)
    await expect(page.locator('#vivo')).toHaveText(PROMPT_PT)
    expect((await falado(page)).join(' | ')).toContain(PROMPT_PT)

    // alvos ≥44 px (esperar que a animação de entrada das cartas assente)
    await page.waitForTimeout(900)
    for (const o of r.ops) {
      const caixa = await page.locator(`#opcoes .pontosOpt[data-n="${o.n}"]`).boundingBox()
      expect(caixa?.width ?? 0, `largura de ${o.n}`).toBeGreaterThanOrEqual(44)
      expect(caixa?.height ?? 0, `altura de ${o.n}`).toBeGreaterThanOrEqual(44)
    }
  })

  test('resposta errada desativa a opção e dá a dica dos grupos (5 + 3)', async ({ page }) => {
    await fixarSorteio(page)
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'pontinhos')
    await abrirNivel(page, 4)

    const NUM = await lerNum(page, 'pt')
    const r = await lerRonda(page)
    verificarRonda(r, NUM, 4)
    expect(r.n, 'ten-frame com dois grupos (5 + resto)').toBeGreaterThanOrEqual(6)
    const [prim, seg] = gruposDe(r.n, r.padrao)
    expect([prim, seg]).toEqual([5, r.n - 5])

    const errada = erradas(r)[0]
    const errado = page.locator(`#opcoes .pontosOpt[data-n="${errada.n}"]`)
    await errado.click()

    // a opção errada fica marcada (cruz) e desativada; a certa continua disponível
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#opcoes .pontosOpt.no')).toHaveCount(1)
    await expect(page.locator('#opcoes .pontosOpt.ok')).toHaveCount(0)
    await expect(page.locator('#opcoes .pontosOpt')).toHaveCount(3)

    // dica à vista no palco: a divisão dos grupos (p.ex. «5 + 3»)
    const dicaEl = page.locator('#cena .pontosDica')
    await expect(dicaEl).toHaveCount(1)
    await expect(dicaEl).toHaveAttribute('data-n', String(r.n))
    await expect(dicaEl).toHaveText(`${prim} + ${seg}`)

    // dica na legenda, na região aria-live e na voz
    const dica = dicaPT(r, NUM)
    expect(dica).toBe(`Olha para os grupos: ${NUM[prim]} e mais ${NUM[seg]}.`)
    await expect(page.locator('#legenda')).toHaveText(dica)
    await expect(page.locator('#vivo')).toHaveText(dica)
    expect((await falado(page)).join(' | ')).toContain(dica)

    // voltar a tocar na opção desativada não faz nada
    const antes = (await falado(page)).length
    await errado.click({ force: true })
    await page.waitForTimeout(300)
    expect((await falado(page)).length, 'a opção errada não volta a falar').toBe(antes)
    await expect(page.locator('#opcoes .pontosOpt.no')).toHaveCount(1)
    await expect(page.locator('#cena .pontosDica')).toHaveCount(1)
    await expect(page.locator('#legenda')).toHaveText(dica)

    // a certa continua disponível e as outras erradas também
    await expect(page.locator('#opcoes .pontosOpt[data-certo="1"]')).not.toHaveClass(/no/)
    await expect(page.locator('#opcoes .pontosOpt[data-certo="1"]')).toBeEnabled()
    await expect(page.locator('#opcoes .pontosOpt[data-certo="0"]:not(.no)')).toHaveCount(1)
  })

  test('resposta certa fecha a ronda, acende os pontos em grupos e diz «cinco e três»', async ({
    page,
  }) => {
    await fixarSorteio(page)
    await stubVoz(page)
    // sem movimento: os pontos acendem de imediato (a ronda fecha ~0,9 s depois do clique)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await gotoHome(page)
    await startGame(page, 'pontinhos')
    await abrirNivel(page, 4)

    const NUM = await lerNum(page, 'pt')
    const r = await lerRonda(page)
    expect(r.n, 'ten-frame com dois grupos').toBeGreaterThanOrEqual(6)
    const grupos = gruposDe(r.n, r.padrao)

    // cor do destaque (var(--estrela)) e cor de repouso dos pontos
    const cores = await page.evaluate(() => {
      const sonda = document.createElement('span')
      sonda.style.color = 'var(--estrela)'
      document.body.append(sonda)
      const estrela = getComputedStyle(sonda).color
      sonda.remove()
      const pontos = [...document.querySelectorAll('#cena .pontosCartao .ponto')]
      return { estrela, repouso: pontos.map((p) => getComputedStyle(p).backgroundColor) }
    })
    expect(new Set(cores.repouso).size, 'pontos apagados antes de responder').toBe(1)
    expect(cores.repouso[0]).not.toBe(cores.estrela)

    // primeiro uma resposta errada: aparece a dica com a divisão dos grupos
    const errada = erradas(r)[0]
    await page.locator(`#opcoes .pontosOpt[data-n="${errada.n}"]`).click()
    await expect(page.locator('#cena .pontosDica')).toHaveText(grupos.join(' + '))

    // depois a certa: botão marcado, pontos acesos (todos com a cor da estrela) e dica fora
    const certo = page.locator('#opcoes .pontosOpt[data-certo="1"]')
    await certo.click()
    await expect(certo).toHaveClass(/ok/)
    const cartao = page.locator('#cena .pontosCartao')
    await expect(cartao).toHaveClass(/ok/)
    await expect(page.locator('#cena .pontosDica')).toHaveCount(0)

    const acesos = await page
      .locator('#cena .pontosCartao.ok .ponto')
      .evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor))
    expect(acesos, 'todos os pontos acesos').toHaveLength(r.n)
    for (let i = 0; i < acesos.length; i++) {
      expect(acesos[i], `ponto ${i + 1} aceso`).toBe(cores.estrela)
    }

    // os pontos acendem em grupos: a dica e a voz dizem a divisão (5 e 3)
    const msg = okPT(r, NUM)
    expect(msg).toBe(`${cap(NUM[r.n])} pontos: ${NUM[grupos[0]]} e ${NUM[grupos[1]]}.`)
    await expect(page.locator('#legenda')).toHaveText(msg)
    await expect(page.locator('#vivo')).toHaveText(msg)
    expect((await falado(page)).join(' | ')).toContain(msg)

    // a ronda fecha sozinha: chega uma ronda nova com outra quantidade
    await expect(page.locator('#opcoes .pontosOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.locator('#opcoes .pontosOpt')).toHaveCount(3)
    await expect(page.locator('#cena .pontosCartao')).toHaveCount(1)
    const nova = await lerRonda(page)
    expect(nova.n, 'a quantidade não repete a da ronda anterior').not.toBe(r.n)
    await expect(page.locator('#legenda')).toHaveText(PROMPT_PT)
    await expect(page.locator('#cena .pontosDica')).toHaveCount(0)
  })

  test('os 4 níveis: dado (1–3, 1–5, 1–6) e ten-frame (5–10), com a quantidade certa de pontos', async ({
    page,
  }) => {
    await fixarSorteio(page)
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'pontinhos')

    const NUM = await lerNum(page, 'pt')

    // nível 1: 1–3 pontos em dado, grupo único
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 1 de 4/)
    const n1 = await lerRonda(page)
    verificarRonda(n1, NUM, 1)
    expect(n1.n, 'nível 1: 1 a 3').toBeLessThanOrEqual(3)
    expect(gruposDe(n1.n, n1.padrao), 'dado de 1–3: grupo único').toHaveLength(1)
    await acertarEProxima(page, n1.n)

    // nível 2: 1–5 em dado
    await abrirNivel(page, 2)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 2 de 4/)
    for (let i = 0; i < 2; i++) {
      const r = await lerRonda(page)
      verificarRonda(r, NUM, 2)
      expect(r.n, 'nível 2: 1 a 5').toBeGreaterThanOrEqual(1)
      expect(r.n, 'nível 2: 1 a 5').toBeLessThanOrEqual(5)
      if (i === 0) await acertarEProxima(page, r.n)
    }

    // nível 3: 1–6 em dado (5 = 4+1, 6 = 3+3, padrão estruturado)
    await abrirNivel(page, 3)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 3 de 4/)
    for (let i = 0; i < 2; i++) {
      const r = await lerRonda(page)
      verificarRonda(r, NUM, 3)
      expect(r.n, 'nível 3: 1 a 6').toBeGreaterThanOrEqual(1)
      expect(r.n, 'nível 3: 1 a 6').toBeLessThanOrEqual(6)
      // o dado nunca usa mais do que 2 grupos (1–3: um; 4–6: dois)
      expect(contarGrupos(r).length, 'grupos do dado').toBeLessThanOrEqual(2)
      if (i === 0) await acertarEProxima(page, r.n)
    }

    // nível 4: 5–10 em ten-frame (duas filas de 5 casas; 5 = fila de cima, 6–10 = 5 + resto)
    await abrirNivel(page, 4)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 4 de 4/)
    const vistos: number[] = []
    for (let i = 0; i < 3; i++) {
      const r = await lerRonda(page)
      verificarRonda(r, NUM, 4)
      expect(r.n, 'nível 4: 5 a 10').toBeGreaterThanOrEqual(5)
      expect(r.n, 'nível 4: 5 a 10').toBeLessThanOrEqual(10)
      // ten-frame: 5 casas na fila de cima; os pontos do grupo 0 estão sempre nas primeiras 5 casas
      const primeiraFila = await page.evaluate(() =>
        [...document.querySelectorAll('#cena .pontosTab.tenframe .pontoCasa')]
          .slice(0, 5)
          .filter((c) => c.classList.contains('cheia')).length,
      )
      expect(primeiraFila, `ten-frame ${r.n}: fila de cima cheia até 5`).toBe(Math.min(r.n, 5))
      vistos.push(r.n)
      if (i < 2) await acertarEProxima(page, r.n)
    }
    expect(new Set(vistos).size, 'quantidades diferentes entre rondas').toBeGreaterThan(1)
  })

  test('demonstração: #ajuda abre #demo, mostra erro com dica e acerto, e fecha', async ({
    page,
  }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'pontinhos')
    const r = await lerRonda(page)

    // nível 1: demonstra 3 pontos (grupo único), erro e acerto
    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    await expect(page.locator('#demoCena .pontosCartao')).toHaveCount(1)
    await expect(page.locator('#demoCena .pontosCartao')).toHaveAttribute('data-n', '3')
    await expect(page.locator('#demoCena .pontosCartao')).toHaveAttribute('data-padrao', 'dado')
    await expect(page.locator('#demoCena .ponto')).toHaveCount(3)
    await expect(page.locator('#demoCena .pontosOpt')).toHaveCount(3)
    await expect(page.locator('#demoCena .pontosOpt[data-certo="1"]')).toHaveCount(1)
    await expect(page.locator('#demoLegenda')).toContainText('Quantos pontos?')

    await expect(page.locator('#demoCena .pontosOpt.no')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoCena .pontosDica')).toHaveCount(0)
    await expect(page.locator('#demoLegenda')).toHaveText(DICA_1_PT)
    await expect(page.locator('#demoCena .pontosOpt.ok')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoCena .pontosCartao.ok')).toHaveCount(1)
    await expect(page.locator('#demoLegenda')).toHaveText('Três pontos.')

    const dito = (await falado(page)).join(' | ')
    expect(dito).toContain(PROMPT_PT)
    expect(dito).toContain(DICA_1_PT)
    expect(dito).toContain('Três pontos.')

    // fechar volta ao jogo com a ronda inteira
    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#cena .pontosCartao')).toHaveAttribute('data-n', String(r.n))
    await expect(page.locator('#opcoes .pontosOpt')).toHaveCount(3)

    // nível 4: demonstra 7 = cinco e dois, com a dica à vista «5 + 2»
    await abrirNivel(page, 4)
    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    await expect(page.locator('#demoCena .pontosCartao')).toHaveAttribute('data-n', '7')
    await expect(page.locator('#demoCena .pontosCartao')).toHaveAttribute('data-padrao', 'tenframe')
    await expect(page.locator('#demoCena .ponto')).toHaveCount(7)
    await expect(page.locator('#demoCena .pontoCasa')).toHaveCount(10)
    await expect(page.locator('#demoCena .pontosOpt.no')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoCena .pontosDica')).toHaveText('5 + 2')
    await expect(page.locator('#demoLegenda')).toHaveText('Olha para os grupos: cinco e mais dois.')
    await expect(page.locator('#demoCena .pontosOpt.ok')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoCena .pontosCartao.ok')).toHaveCount(1)
    await expect(page.locator('#demoLegenda')).toHaveText('Sete pontos: cinco e dois.')

    const dito4 = (await falado(page)).join(' | ')
    expect(dito4).toContain('Olha para os grupos: cinco e mais dois.')
    expect(dito4).toContain('Sete pontos: cinco e dois.')

    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#opcoes .pontosOpt')).toHaveCount(3)
    expect(erros, 'sem erros de JavaScript na demonstração').toEqual([])
  })

  test('em inglês (?lang=en): nome, pergunta, dica e resposta em inglês', async ({ page }) => {
    await stubVoz(page)
    await page.addInitScript(() => {
      try {
        localStorage.setItem('sabichao-onb-v1', '1')
      } catch {
        /* sem localStorage: o teste falha à vista */
      }
    })
    await page.goto('/?lang=en', { waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#entrada a[href="#pontinhos"]')).toContainText('Dots')

    await startGame(page, 'pontinhos')
    await expect(page.locator('#jogoTitulo')).toHaveText('Dots')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Level 1 of 4/)

    const NUM = await lerNum(page, 'en')
    const r = await lerRonda(page)
    verificarRonda(r, NUM, 1)
    await expect(page.locator('#legenda')).toHaveText(PROMPT_EN)
    await expect(page.locator('#vivo')).toHaveText(PROMPT_EN)
    expect((await falado(page)).join(' | ')).toContain(PROMPT_EN)

    // resposta errada em inglês
    const errada = erradas(r)[0]
    const errado = page.locator(`#opcoes .pontosOpt[data-n="${errada.n}"]`)
    await errado.click()
    await expect(errado).toBeDisabled()
    const dica = dicaEN(r, NUM)
    expect(dica).toBe(DICA_1_EN)
    await expect(page.locator('#legenda')).toHaveText(dica)
    await expect(page.locator('#vivo')).toHaveText(dica)
    expect((await falado(page)).join(' | ')).toContain(dica)

    // resposta certa em inglês
    await page.locator('#opcoes .pontosOpt[data-certo="1"]').click()
    const ok = okEN(r, NUM)
    await expect(page.locator('#legenda')).toHaveText(ok)
    await expect(page.locator('#vivo')).toHaveText(ok)
    expect((await falado(page)).join(' | ')).toContain(ok)
    await expect(page.locator('#opcoes .pontosOpt.ok')).toHaveCount(0, { timeout: 15_000 })

    // instruções dos níveis em inglês no painel do nível
    await longPress(page, page.locator('#nivel'))
    await expect(page.locator('#nivelPainel')).toBeVisible()
    await expect(page.locator('#nivelJogo')).toContainText('Dots')
    await expect(page.locator('#nivelLista button')).toHaveCount(4)
    await expect(page.locator('#nivelLista button').first()).toContainText('1 to 3 dots')
    await expect(page.locator('#nivelLista button').nth(3)).toContainText('5 to 10 dots, in a ten-frame')
    await page.keyboard.press('Escape')
    await expect(page.locator('#nivelPainel')).toBeHidden()
  })

  test('teclado: responder com Enter e com Espaço', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'pontinhos')

    const NUM = await lerNum(page, 'pt')
    const r = await lerRonda(page)

    // Enter na opção certa
    const certo = page.locator('#opcoes .pontosOpt[data-certo="1"]')
    await certo.focus()
    await expect(certo).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(certo).toHaveClass(/ok/)
    await expect(page.locator('#legenda')).toHaveText(okPT(r, NUM))

    // nova ronda: Espaço numa opção errada
    await expect(page.locator('#opcoes .pontosOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    const nova = await lerRonda(page)
    const errada = erradas(nova)[0]
    const errado = page.locator(`#opcoes .pontosOpt[data-n="${errada.n}"]`)
    await errado.focus()
    await expect(errado).toBeFocused()
    await page.keyboard.press(' ')
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#legenda')).toHaveText(dicaPT(nova, NUM))
  })
})

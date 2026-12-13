import { expect, test, type Page } from '@playwright/test'
import { falado, gotoHome, longPress, openParents, startGame, stubVoz } from './helpers'

/** Cartas do tabuleiro da memória: índice e objeto de cada uma (data-item). */
async function lerCartas(page: Page): Promise<{ i: number; item: string }[]> {
  return page.locator('#opcoes .memCarta').evaluateAll((els) =>
    els.map((e, i) => ({ i, item: e.getAttribute('data-item') ?? '' })),
  )
}

/** Agrupa os índices das cartas por objeto (cada objeto aparece duas vezes). */
function pares(cartas: { i: number; item: string }[]): Map<string, number[]> {
  const m = new Map<string, number[]>()
  for (const c of cartas) m.set(c.item, [...(m.get(c.item) ?? []), c.i])
  return m
}

test.describe('Memória', () => {
  test('nível 1: 4 pares virados para baixo, com nome acessível e alvos ≥44 px', async ({ page }) => {
    await gotoHome(page)
    await startGame(page, 'memoria')

    const cartas = page.locator('#opcoes .memCarta')
    await expect(cartas).toHaveCount(8)
    await expect(page.locator('#legenda')).toContainText('Encontra os pares iguais')
    await expect(page.locator('#vivo')).toContainText('Encontra os pares iguais')

    // todas começam viradas para baixo, e o nome acessível diz isso
    for (const c of await cartas.all()) {
      await expect(c).toHaveAttribute('aria-label', 'carta virada para baixo')
    }

    // quatro objetos distintos, dois de cada
    const cartasLidas = await lerCartas(page)
    expect(cartasLidas).toHaveLength(8)
    expect(new Set(cartasLidas.map((c) => c.item)).size).toBe(4)
    for (const [, idx] of pares(cartasLidas)) expect(idx).toHaveLength(2)

    // alvo de toque com pelo menos 44x44
    const caixa = await cartas.first().boundingBox()
    expect(caixa?.width ?? 0).toBeGreaterThanOrEqual(44)
    expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44)

    // a carta é um botão (funciona por teclado, ver teste próprio)
    expect(await cartas.first().evaluate((e) => e.tagName)).toBe('BUTTON')
  })

  test('revelar diz o nome; o par igual fica e o par diferente volta a virar', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'memoria')

    const cartas = page.locator('#opcoes .memCarta')
    const lidas = await lerCartas(page)
    const item = lidas[0].item
    const iguais = (pares(lidas).get(item) ?? []).slice()
    const outro = lidas.find((c) => c.item !== item)
    expect(iguais).toHaveLength(2)
    expect(outro, 'o tabuleiro tem de ter mais do que um objeto').toBeTruthy()

    // 1.ª carta: vira e a voz diz o nome
    await cartas.nth(iguais[0]).click()
    await expect(cartas.nth(iguais[0])).toHaveClass(/vista/)
    await expect(cartas.nth(iguais[0])).toHaveAttribute('aria-label', item)
    expect((await falado(page)).join(' | '), 'a voz tem de dizer o objeto').toContain(item)

    // 2.ª carta, diferente: as duas viram ao fim de ~800 ms
    await cartas.nth(outro!.i).click()
    await expect(cartas.nth(outro!.i)).toHaveClass(/vista/)
    await expect(cartas.nth(iguais[0])).not.toHaveClass(/vista/, { timeout: 3000 })
    await expect(cartas.nth(outro!.i)).not.toHaveClass(/vista/)
    await expect(cartas.nth(iguais[0])).toHaveAttribute('aria-label', 'carta virada para baixo')
    await expect(page.locator('#legenda')).toContainText('Não é par')

    // o par igual fica à vista e ganha o estado "par encontrado"
    await cartas.nth(iguais[0]).click()
    await cartas.nth(iguais[1]).click()
    await expect(cartas.nth(iguais[0])).toHaveClass(/par/)
    await expect(cartas.nth(iguais[1])).toHaveClass(/par/)
    await expect(cartas.nth(iguais[0])).toHaveAttribute('aria-label', `${item}, par encontrado`)
    await expect(cartas.nth(iguais[1])).toHaveAttribute('aria-label', `${item}, par encontrado`)
    // e o par não volta a virar
    await page.waitForTimeout(1200)
    await expect(cartas.nth(iguais[0])).toHaveClass(/vista/)
  })

  test('completa o tabuleiro, anuncia o fim e o botão repetir abre um novo', async ({ page }) => {
    await gotoHome(page)
    await startGame(page, 'memoria')

    const cartas = page.locator('#opcoes .memCarta')
    for (const [, idx] of pares(await lerCartas(page))) {
      await cartas.nth(idx[0]).click()
      await cartas.nth(idx[1]).click()
      await expect(cartas.nth(idx[0])).toHaveClass(/par/)
      await expect(cartas.nth(idx[1])).toHaveClass(/par/)
    }

    await expect(page.locator('#fim')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('#fimTitulo')).toHaveText('Encontraste todos os pares!')
    await expect(page.locator('#vivo')).toHaveText('Encontraste todos os pares!')
    // sem erros, a estrela da ronda é cheia
    await expect(page.locator('#premio span')).toHaveCount(1)

    // repetir = um tabuleiro novo, todo virado para baixo
    await page.locator('#outra').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#opcoes .memCarta')).toHaveCount(8)
    await expect(page.locator('#opcoes .memCarta.par')).toHaveCount(0)
    await expect(page.locator('#opcoes .memCarta.vista')).toHaveCount(0)
  })

  test('abre cartas pelo teclado', async ({ page }) => {
    await gotoHome(page)
    await startGame(page, 'memoria')

    const cartas = page.locator('#opcoes .memCarta')
    await cartas.first().focus()
    await expect(cartas.first()).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(cartas.first()).toHaveClass(/vista/)

    await cartas.nth(1).focus()
    await page.keyboard.press(' ')
    await expect(cartas.nth(1)).toHaveClass(/vista/)
  })
})

test.describe('Formas', () => {
  test('nível 1: três formas, erro dá feedback e o acerto fecha a ronda', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'formas')

    const cartoes = page.locator('#opcoes .formaCarta')
    await expect(cartoes).toHaveCount(3)
    await expect(page.locator('#opcoes')).toHaveAttribute('data-formas', 'circulo quadrado triangulo')

    // a pergunta nomeia uma das formas que estão à vista
    const pergunta = (await page.locator('#legenda').textContent())?.trim() ?? ''
    expect(pergunta).toMatch(/^Onde está (o|a) /)
    const nomes = await cartoes.evaluateAll((els) =>
      els.map((e) => e.getAttribute('aria-label') ?? ''),
    )
    expect([...nomes].sort()).toEqual(['círculo', 'quadrado', 'triângulo'])
    const alvo = nomes.findIndex((n) => pergunta.includes(n))
    expect(alvo, `a pergunta "${pergunta}" tem de nomear uma das formas à vista`).toBeGreaterThanOrEqual(0)

    // resposta errada: cartão marcado, frase de ajuda e o jogo continua
    const errado = alvo === 0 ? 1 : 0
    await cartoes.nth(errado).click()
    await expect(cartoes.nth(errado)).toHaveClass(/no/)
    await expect(page.locator('#legenda')).toContainText('Procura')
    await expect(cartoes.nth(alvo)).not.toHaveClass(/no/)

    // resposta certa: cartão marcado e a ronda seguinte chega sozinha
    await cartoes.nth(alvo).click()
    await expect(cartoes.nth(alvo)).toHaveClass(/ok/)
    await expect(page.locator('#opcoes .formaCarta.ok')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.locator('#opcoes .formaCarta')).toHaveCount(3)
  })

  test('nível 2 junta retângulo e estrela; nível 3 mostra formas rodadas', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'formas')

    // nível 2: o conjunto passa a ter as cinco formas
    await longPress(page, page.locator('#nivel'))
    await expect(page.locator('#nivelPainel')).toBeVisible()
    await expect(page.locator('#nivelLista button')).toHaveCount(3)
    await page.locator('#nivelLista button').nth(1).click()
    await expect(page.locator('#opcoes')).toHaveAttribute(
      'data-formas',
      'circulo quadrado triangulo retangulo estrela',
    )
    await expect(page.locator('#opcoes .formaCarta')).toHaveCount(3)

    // nível 3: quatro opções, rodadas e em tamanhos diferentes
    await longPress(page, page.locator('#nivel'))
    await page.locator('#nivelLista button').nth(2).click()
    const cartoes = page.locator('#opcoes .formaCarta')
    await expect(cartoes).toHaveCount(4)
    const ids = await cartoes.evaluateAll((els) => els.map((e) => e.getAttribute('data-forma')))
    expect(new Set(ids).size).toBe(4)
    const transformacoes = await cartoes.evaluateAll((els) =>
      els.map((e) => e.querySelector('svg g')?.getAttribute('transform') ?? ''),
    )
    for (const t of transformacoes) {
      expect(t, 'cada forma do nível 3 tem de estar rodada ou redimensionada').toMatch(
        /rotate\(-?\d+\) scale\(0?\.\d+\)/,
      )
    }
    await expect(page.locator('#legenda')).toContainText('rodadas')

    // e as quatro continuam a ser alvos ≥44 px
    const caixa = await cartoes.first().boundingBox()
    expect(caixa?.width ?? 0).toBeGreaterThanOrEqual(44)
    expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44)
  })

  test('em inglês: Memory e Shapes com textos e nomes acessíveis em inglês', async ({ page }) => {
    await stubVoz(page)
    await page.addInitScript(() => {
      try {
        localStorage.setItem('sabichao-lingua', 'en')
      } catch {
        /* sem localStorage: o teste falha à vista */
      }
    })
    await gotoHome(page)

    await expect(page.locator('#entrada a[href="#memoria"]')).toContainText('Memory')
    await startGame(page, 'memoria')
    await expect(page.locator('#opcoes .memCarta').first()).toHaveAttribute(
      'aria-label',
      'card face down',
    )
    await expect(page.locator('#legenda')).toContainText('Find the matching pairs')
    await page.locator('#opcoes .memCarta').first().click()
    await expect(page.locator('#opcoes .memCarta').first()).not.toHaveAttribute(
      'aria-label',
      'card face down',
    )

    // Shapes
    await page.locator('#casa').click()
    await expect(page.locator('#menu')).toBeVisible()
    await page.locator('#jogos button[data-jogo="formas"]').click()
    await expect(page.locator('#jogo')).toBeVisible()
    const nomes = await page
      .locator('#opcoes .formaCarta')
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
    expect([...(nomes as string[])].sort()).toEqual(['circle', 'square', 'triangle'])
    await expect(page.locator('#legenda')).toContainText('Where is the ')
  })

  test('a lâmpada (demonstração) funciona nos dois jogos novos', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await gotoHome(page)

    for (const id of ['memoria', 'formas'] as const) {
      await startGame(page, id)
      await page.locator('#ajuda').click()
      await expect(page.locator('#demo')).toBeVisible()
      // o palco da demonstração desenha as cartas/formas do jogo (SVG não conta como texto)
      await expect(page.locator('#demoCena .carta')).not.toHaveCount(0)
      await page.locator('#demoFechar').click()
      await expect(page.locator('#demo')).toBeHidden()
      await expect(page.locator('#jogo')).toBeVisible()
      await page.locator('#casa').click()
      await expect(page.locator('#menu')).toBeVisible()
      await page.locator('#menuVoltar').click()
      await expect(page.locator('#inicio')).toBeVisible()
    }
    expect(erros, 'sem erros de JavaScript na demonstração').toEqual([])
  })
})

test.describe('Integração dos jogos novos', () => {
  test('os níveis dos dois jogos aparecem no painel dos pais', async ({ page }) => {
    await gotoHome(page)
    await openParents(page)

    await expect(page.locator('#dif')).toContainText('Memória')
    await expect(page.locator('#dif')).toContainText('Formas')
    for (const id of ['memoria', 'formas']) {
      // automático + três níveis
      await expect(page.locator(`#dif-${id}-0 option`)).toHaveCount(4)
      await expect(page.locator(`#dif-${id}-0`)).toHaveValue('0')
    }
  })
})

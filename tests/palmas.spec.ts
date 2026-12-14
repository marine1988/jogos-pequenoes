import { expect, test, type Page } from '@playwright/test'
import { falado, gotoHome, longPress, startGame, stubVoz } from './helpers'

/** Abre o painel rápido do nível (toque longo nas bolinhas) e escolhe um dos quatro níveis. */
async function abrirNivel(page: Page, nivel: 1 | 2 | 3 | 4): Promise<void> {
  await longPress(page, page.locator('#nivel'))
  await expect(page.locator('#nivelPainel')).toBeVisible()
  await expect(page.locator('#nivelLista button')).toHaveCount(4)
  await page.locator('#nivelLista button').nth(nivel - 1).click()
  await expect(page.locator('#nivelPainel')).toBeHidden()
}

/** Número de sílabas da palavra da ronda normal (atributo data-silabas do cartão). */
async function silabasDaRonda(page: Page): Promise<string> {
  const n = await page.locator('#cena .palmasPalavra').getAttribute('data-silabas')
  if (!n) throw new Error('a ronda não tem palavra com data-silabas')
  return n
}

/** O cartão de resposta certo: o que tem o número de palmas igual às sílabas da palavra. */
function cartaoCerto(page: Page, n: string) {
  return page.locator(`#opcoes .palmaNum[data-palmas="${n}"]`)
}

test.describe('Bater Palmas', () => {
  test('abre pelo menu em PT: pergunta e 4 opções 1–4 com nomes acessíveis e alvos ≥44 px', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await expect(page.locator('#entrada a[href="#palmas"]')).toContainText('Bater Palmas')
    await startGame(page, 'palmas')

    await expect(page.locator('#jogoTitulo')).toHaveText('Bater Palmas')

    // cartão da palavra com imagem, palavra e a divisão (escondida até ao acerto)
    const palavra = page.locator('#cena .palmasPalavra')
    await expect(palavra).toHaveCount(1)
    const w = (await palavra.getAttribute('data-palavra')) ?? ''
    const silabas = await silabasDaRonda(page)
    expect(w.length).toBeGreaterThan(0)
    expect(['1', '2', '3', '4']).toContain(silabas)

    // a pergunta está na legenda, na região aria-live e foi dita pela voz
    const pergunta = `Quantas palmas tem ${w}?`
    await expect(page.locator('#legenda')).toHaveText(pergunta)
    await expect(page.locator('#vivo')).toHaveText(pergunta)
    expect((await falado(page)).join(' | ')).toContain(pergunta)

    // quatro botões 1–4, cada um com o número de palmas desenhado e nome acessível
    const ops = page.locator('#opcoes .palmaNum')
    await expect(ops).toHaveCount(4)
    const lidos = await ops.evaluateAll((els) =>
      els.map((e) => ({
        n: e.getAttribute('data-palmas') ?? '',
        label: e.getAttribute('aria-label') ?? '',
        tag: e.tagName,
        palmas: e.querySelectorAll('.palmas [aria-hidden="true"]').length,
      })),
    )
    expect(lidos.map((o) => o.n).sort()).toEqual(['1', '2', '3', '4'])
    const nomes: Record<string, string> = { '1': '1 palma', '2': '2 palmas', '3': '3 palmas', '4': '4 palmas' }
    for (const o of lidos) {
      expect(o.tag, 'a opção tem de ser um botão').toBe('BUTTON')
      expect(o.label, `nome acessível da opção ${o.n}`).toBe(nomes[o.n])
      expect(o.palmas, `palmas desenhadas na opção ${o.n}`).toBe(Number(o.n))
    }

    // alvos ≥44 px (esperar que a animação de entrada das cartas assente)
    await page.waitForTimeout(900)
    for (const o of lidos) {
      const caixa = await cartaoCerto(page, o.n).boundingBox()
      expect(caixa?.width ?? 0, `largura da opção ${o.n}`).toBeGreaterThanOrEqual(44)
      expect(caixa?.height ?? 0, `altura da opção ${o.n}`).toBeGreaterThanOrEqual(44)
    }
  })

  test('resposta errada desativa a opção e dá a dica', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'palmas')

    const palavra = page.locator('#cena .palmasPalavra')
    await expect(palavra).toBeVisible()
    const silabas = await silabasDaRonda(page)
    const divisao = ((await palavra.locator('.silabas').textContent()) ?? '').trim()
    expect(divisao.split(' · ')).toHaveLength(Number(silabas))
    const hifenizada = divisao.split(' · ').join('-')

    const errado = page.locator(`#opcoes .palmaNum:not([data-palmas="${silabas}"])`).first()
    await errado.click()

    // a opção errada fica marcada (cruz desenhada) e já não responde
    await expect(errado).toHaveClass(/no/)
    await expect(page.locator('#opcoes .palmaNum.no')).toHaveCount(1)
    await expect(page.locator('#opcoes .palmaNum.ok')).toHaveCount(0)

    // dica na legenda, na região aria-live e na voz
    const dica = `Ouve outra vez: ${hifenizada}.`
    await expect(page.locator('#legenda')).toHaveText(dica)
    await expect(page.locator('#vivo')).toHaveText(dica)
    expect((await falado(page)).join(' | ')).toContain(dica)

    // a divisão ainda não está à vista: a ronda continua aberta
    await expect(palavra.locator('.silabas')).toBeHidden()

    // voltar a tocar na opção desativada não faz nada
    const antes = (await falado(page)).length
    await errado.click()
    await page.waitForTimeout(300)
    expect((await falado(page)).length, 'a opção errada não volta a falar').toBe(antes)
    await expect(page.locator('#opcoes .palmaNum.no')).toHaveCount(1)
    await expect(page.locator('#legenda')).toHaveText(dica)

    // o cartão certo continua disponível
    await expect(cartaoCerto(page, silabas)).not.toHaveClass(/no/)
  })

  test('resposta certa fecha a ronda e mostra a divisão em sílabas', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'palmas')

    const palavra = page.locator('#cena .palmasPalavra')
    await expect(palavra).toBeVisible()
    const w = (await palavra.getAttribute('data-palavra')) ?? ''
    const silabas = await silabasDaRonda(page)
    const n = Number(silabas)
    const syl = ((await palavra.locator('.silabas').textContent()) ?? '').trim().split(' · ')
    expect(syl).toHaveLength(n)

    const certo = cartaoCerto(page, silabas)
    await certo.click()

    // cartão marcado como certo e a palavra dividida em sílabas à vista
    await expect(certo).toHaveClass(/ok/)
    await expect(palavra).toHaveClass(/ver/)
    const divisao = palavra.locator('.silabas')
    await expect(divisao).toBeVisible()
    await expect(divisao).toHaveText(syl.join(' · '))
    // a palavra inteira sai e fica a divisão
    await expect(palavra.locator('.palavra-p')).toBeHidden()

    // voz e legenda dizem a divisão e o número de palmas
    const PALN = ['', 'uma', 'duas', 'três', 'quatro']
    const hifenizada = syl.join('-')
    const msg =
      hifenizada.charAt(0).toUpperCase() +
      hifenizada.slice(1) +
      ': ' +
      PALN[n] +
      (n === 1 ? ' palma!' : ' palmas!')
    await expect(page.locator('#legenda')).toHaveText(msg)
    await expect(page.locator('#vivo')).toHaveText(msg)
    expect((await falado(page)).join(' | ')).toContain(msg)

    // a ronda fecha sozinha e chega uma palavra nova, com a pergunta outra vez
    await expect(page.locator('#opcoes .palmaNum.ok')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.locator('#opcoes .palmaNum')).toHaveCount(4)
    await expect(page.locator('#cena .palmasPalavra')).not.toHaveAttribute('data-palavra', w)
    await expect(page.locator('#legenda')).toContainText('Quantas palmas tem ')
  })

  test('quatro níveis: 1–2, 3, 4 sílabas e no nível 4 a comparação «qual tem mais?»', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'palmas')

    const palavra = page.locator('#cena .palmasPalavra')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 1 de 4/)

    // nível 1: palavras de 1 e 2 sílabas
    expect(['1', '2']).toContain(await silabasDaRonda(page))

    // nível 2: só palavras de 3 sílabas
    await abrirNivel(page, 2)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 2 de 4/)
    await expect(palavra).toHaveAttribute('data-silabas', '3')
    await expect(page.locator('#opcoes .palmaNum')).toHaveCount(4)

    // nível 3: só palavras de 4 sílabas
    await abrirNivel(page, 3)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 3 de 4/)
    await expect(palavra).toHaveAttribute('data-silabas', '4')
    await expect(page.locator('#opcoes .palmaNum')).toHaveCount(4)

    // nível 4: primeira ronda é normal (1 a 4 sílabas)
    await abrirNivel(page, 4)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 4 de 4/)
    await expect(page.locator('#opcoes .palmaNum')).toHaveCount(4)
    expect(Number(await silabasDaRonda(page))).toBeGreaterThanOrEqual(1)
    const silabas = await silabasDaRonda(page)
    expect(Number(silabas)).toBeLessThanOrEqual(4)

    // acertar leva à ronda de comparação: duas palavras, «Qual tem mais sílabas: A ou B?»
    await cartaoCerto(page, silabas).click()
    const opts = page.locator('#opcoes .palmaOpt')
    await expect(opts).toHaveCount(2, { timeout: 15_000 })
    await expect(page.locator('#opcoes .palmaNum')).toHaveCount(0)
    await expect(page.locator('#cena .palmasPalavra')).toHaveCount(0)

    const cartas = await opts.evaluateAll((els) =>
      els.map((e) => ({
        palavra: e.getAttribute('data-palavra') ?? '',
        silabas: Number(e.getAttribute('data-silabas')),
        label: e.getAttribute('aria-label') ?? '',
        tag: e.tagName,
      })),
    )
    expect(new Set(cartas.map((c) => c.palavra)).size).toBe(2)
    expect(cartas[0].silabas, 'as duas palavras têm números de sílabas diferentes').not.toBe(
      cartas[1].silabas,
    )
    for (const c of cartas) {
      expect(c.tag).toBe('BUTTON')
      expect(c.label, 'nome acessível = palavra visível').toBe(c.palavra)
    }

    const a = cartas[0].palavra
    const b = cartas[1].palavra
    const pergunta = `Qual tem mais sílabas: ${a} ou ${b}?`
    await expect(page.locator('#legenda')).toHaveText(pergunta)
    await expect(page.locator('#vivo')).toHaveText(pergunta)
    expect((await falado(page)).join(' | ')).toContain(pergunta)

    // a mais longa e a mais curta; resposta errada dá dica e não fecha
    const mais = cartas[0].silabas > cartas[1].silabas ? cartas[0] : cartas[1]
    const menos = mais === cartas[0] ? cartas[1] : cartas[0]
    const cMais = page.locator(`#opcoes .palmaOpt[data-palavra="${mais.palavra}"]`)
    const cMenos = page.locator(`#opcoes .palmaOpt[data-palavra="${menos.palavra}"]`)
    await cMenos.click()
    await expect(cMenos).toHaveClass(/no/)
    await expect(cMais).not.toHaveClass(/no/)
    await expect(page.locator('#legenda')).toContainText('Procura a que tem mais.')
    await expect(page.locator('#cena .palmasSplit')).toHaveCount(0)

    // resposta certa: visto, divisão das duas palavras e a voz a dizer as palmas
    await cMais.click()
    await expect(cMais).toHaveClass(/ok/)
    const split = page.locator('#cena .palmasSplit')
    await expect(split).toBeVisible()
    await expect(split.locator('p')).toHaveCount(2)
    const partes = await split.locator('p').evaluateAll((els) =>
      els.map((e) => ({
        palavra: e.querySelector('b')?.textContent ?? '',
        silabas: e.querySelector('span')?.textContent ?? '',
      })),
    )
    expect(partes.map((x) => x.palavra).sort()).toEqual([a, b].sort())
    const comDivisao = [mais, menos].filter((c) => c.silabas > 1).length
    expect(partes.filter((x) => x.silabas.length > 0)).toHaveLength(comDivisao)

    const PALN = ['', 'uma', 'duas', 'três', 'quatro']
    const falaOk = `${mais.palavra.charAt(0).toUpperCase()}${mais.palavra.slice(1)} tem ${PALN[mais.silabas]}${
      mais.silabas === 1 ? ' palma' : ' palmas'
    }: `
    await expect(page.locator('#legenda')).toContainText(falaOk)
    expect((await falado(page)).join(' | ')).toContain(falaOk)
  })

  test('demonstração: #ajuda abre #demo com conteúdo e fecha (níveis 1 e 4)', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'palmas')

    // nível 1: palavra, quatro opções com palmas e a divisão
    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    await expect(page.locator('#demoCena .palmasPalavra')).toHaveCount(1)
    await expect(page.locator('#demoCena .palmaNum')).toHaveCount(4)
    await expect(page.locator('#demoLegenda')).toContainText('Quantas palmas tem ')
    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#legenda')).toContainText('Quantas palmas tem ')

    // nível 4: a demonstração é a comparação entre duas palavras
    await abrirNivel(page, 4)
    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    await expect(page.locator('#demoCena .palmaOpt')).toHaveCount(2)
    await expect(page.locator('#demoCena .palmaNum')).toHaveCount(0)
    await expect(page.locator('#demoLegenda')).toContainText('Qual tem mais sílabas: ')
    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()

    expect(erros, 'sem erros de JavaScript na demonstração').toEqual([])
  })

  test('em inglês (?lang=en): nome, pergunta e instruções em inglês', async ({ page }) => {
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
    await expect(page.locator('#entrada a[href="#palmas"]')).toContainText('Clap the Syllables')

    await startGame(page, 'palmas')
    await expect(page.locator('#jogoTitulo')).toHaveText('Clap the Syllables')

    const palavra = page.locator('#cena .palmasPalavra')
    const w = (await palavra.getAttribute('data-palavra')) ?? ''
    const pergunta = `How many claps does ${w} have?`
    await expect(page.locator('#legenda')).toHaveText(pergunta)
    await expect(page.locator('#vivo')).toHaveText(pergunta)
    expect((await falado(page)).join(' | ')).toContain(pergunta)

    const lidos = await page.locator('#opcoes .palmaNum').evaluateAll((els) =>
      els.map((e) => ({ n: e.getAttribute('data-palmas') ?? '', label: e.getAttribute('aria-label') ?? '' })),
    )
    expect(lidos.map((o) => o.n).sort()).toEqual(['1', '2', '3', '4'])
    const nomes: Record<string, string> = { '1': '1 clap', '2': '2 claps', '3': '3 claps', '4': '4 claps' }
    for (const o of lidos) expect(o.label, `nome acessível da opção ${o.n}`).toBe(nomes[o.n])

    // instruções dos níveis em inglês no painel do nível
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Level 1 of 4/)
    await longPress(page, page.locator('#nivel'))
    await expect(page.locator('#nivelPainel')).toBeVisible()
    await expect(page.locator('#nivelJogo')).toContainText('Clap the Syllables')
    await expect(page.locator('#nivelLista button')).toHaveCount(4)
    await expect(page.locator('#nivelLista button').first()).toContainText('Words with 1 and 2 syllables')
    await expect(page.locator('#nivelLista button').nth(3)).toContainText('which has more?')
    await page.keyboard.press('Escape')
    await expect(page.locator('#nivelPainel')).toBeHidden()
  })

  test('teclado: focar uma opção e responder com Enter e com Espaço', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'palmas')

    // Enter na opção certa
    const palavra = page.locator('#cena .palmasPalavra')
    await expect(palavra).toBeVisible()
    const silabas = await silabasDaRonda(page)
    const certo = cartaoCerto(page, silabas)
    await certo.focus()
    await expect(certo).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(certo).toHaveClass(/ok/)

    // nova ronda: Espaço numa opção errada
    await expect(page.locator('#opcoes .palmaNum.ok')).toHaveCount(0, { timeout: 15_000 })
    const silabas2 = await silabasDaRonda(page)
    const errado = page.locator(`#opcoes .palmaNum:not([data-palmas="${silabas2}"])`).first()
    await errado.focus()
    await expect(errado).toBeFocused()
    await page.keyboard.press(' ')
    await expect(errado).toHaveClass(/no/)
    await expect(page.locator('#legenda')).toContainText('Ouve outra vez:')
  })
})

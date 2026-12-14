import { expect, test, type Page } from '@playwright/test'
import { falado, gotoHome, longPress, startGame, stubVoz } from './helpers'

/** Como a voz diz cada som (banco SOM de assets/app.js): o modelo auditivo do jogo. */
const FALA_PT: Record<string, string> = {
  m: 'mmm',
  s: 'sss',
  f: 'ffff',
  l: 'lll',
  v: 'vvv',
  r: 'rrr',
  b: 'b',
  d: 'd',
  p: 'p',
  t: 't',
  g: 'g',
  c: 'c',
  j: 'j',
  ch: 'chhh',
}

/** Como a voz diz cada som em inglês (banco SOM do pack EN). */
const FALA_EN: Record<string, string> = {
  m: 'mmm',
  s: 'sss',
  f: 'fff',
  l: 'lll',
  v: 'vvv',
  r: 'rrr',
  b: 'buh',
  d: 'duh',
  p: 'puh',
  t: 'tuh',
  g: 'guh',
  k: 'kuh',
  j: 'juh',
  ch: 'chuh',
  sh: 'shh',
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Abre o painel rápido do nível (toque longo nas bolinhas) e escolhe um dos três níveis. */
async function abrirNivel(page: Page, nivel: 1 | 2 | 3): Promise<void> {
  await longPress(page, page.locator('#nivel'))
  await expect(page.locator('#nivelPainel')).toBeVisible()
  await expect(page.locator('#nivelLista button')).toHaveCount(3)
  await page.locator('#nivelLista button').nth(nivel - 1).click()
  await expect(page.locator('#nivelPainel')).toBeHidden()
}

/** A ronda atual: som-alvo, palavra-modelo e as palavras das opções pela ordem do ecrã. */
async function lerRonda(
  page: Page,
): Promise<{ som: string; modelo: string; nomes: string[]; cartas: number }> {
  const ops = page.locator('#opcoes .somCarta')
  const nomes = await ops.evaluateAll((els) =>
    els.map((e) => e.getAttribute('data-palavra') ?? ''),
  )
  const som = (await page.locator('#opcoes').getAttribute('data-som')) ?? ''
  const modelo = (await page.locator('#opcoes').getAttribute('data-modelo')) ?? ''
  return { som, modelo, nomes, cartas: nomes.length }
}

/** O botão da opção certa: o que tem o mesmo som inicial que o alvo da ronda. */
function cartaCerta(page: Page, som: string) {
  return page.locator(`#opcoes .somCarta[data-som="${som}"]`)
}

/** Responde certo e espera que a ronda seguinte chegue (o som-alvo nunca repete o anterior). */
async function acertarEProxima(page: Page, som: string): Promise<void> {
  await cartaCerta(page, som).click()
  await expect(page.locator('#opcoes .somCarta.ok')).toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('#opcoes')).not.toHaveAttribute('data-som', som, { timeout: 15_000 })
}

test.describe('Começa Por…', () => {
  test('abre pelo menu em PT: pergunta, #vivo e 3 opções ≥44 px sem letra à vista', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await expect(page.locator('#entrada a[href="#comeca"]')).toContainText('Começa Por…')
    await startGame(page, 'comeca')

    await expect(page.locator('#jogoTitulo')).toHaveText('Começa Por…')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 1 de 3/)

    const { som, modelo, nomes, cartas } = await lerRonda(page)
    expect(som.length).toBeGreaterThan(0)
    expect(modelo.length).toBeGreaterThan(0)

    // nível 1: 3 imagens, sem letra à vista (o modelo é auditivo)
    expect(cartas).toBe(3)
    await expect(page.locator('#opcoes')).toHaveAttribute('data-n', '3')
    await expect(page.locator('#cena .lupa')).toHaveCount(0)

    // cada opção é um botão com a imagem (aria-hidden) e a palavra escondida até responder
    const lidos = await page.locator('#opcoes .somCarta').evaluateAll((els) =>
      els.map((e) => ({
        tag: e.tagName,
        palavra: e.getAttribute('data-palavra') ?? '',
        som: e.getAttribute('data-som') ?? '',
        label: e.getAttribute('aria-label') ?? '',
        imagem: e.querySelector('.emoji')?.getAttribute('aria-hidden') ?? null,
      })),
    )
    for (const o of lidos) {
      expect(o.tag, 'a opção tem de ser um botão').toBe('BUTTON')
      expect(o.label, 'nome acessível = palavra').toBe(o.palavra)
      expect(o.imagem, 'a imagem é decorativa (aria-hidden)').toBe('true')
      expect(o.palavra.startsWith(o.som), `${o.palavra} começa por ${o.som}`).toBe(true)
    }
    expect(new Set(lidos.map((o) => o.som)).size, 'só uma opção tem o som-alvo').toBe(3)

    // a palavra ainda não está à vista
    await expect(page.locator('#opcoes .somCarta .palavra').first()).toBeHidden()

    // pergunta na legenda, na região aria-live e na voz
    const pergunta = `Ouve bem: ${nomes.join(', ')}. Qual começa como ${modelo}?`
    await expect(page.locator('#legenda')).toHaveText(pergunta)
    await expect(page.locator('#vivo')).toHaveText(pergunta)
    expect((await falado(page)).join(' | ')).toContain(pergunta)

    // alvos ≥44 px (esperar que a animação de entrada das cartas assente)
    await page.waitForTimeout(900)
    for (const o of lidos) {
      const caixa = await page
        .locator(`#opcoes .somCarta[data-palavra="${o.palavra}"]`)
        .boundingBox()
      expect(caixa?.width ?? 0, `largura de ${o.palavra}`).toBeGreaterThanOrEqual(44)
      expect(caixa?.height ?? 0, `altura de ${o.palavra}`).toBeGreaterThanOrEqual(44)
    }
  })

  test('resposta errada desativa a opção e dá a dica', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'comeca')

    const { som, modelo } = await lerRonda(page)
    const errado = page.locator(`#opcoes .somCarta:not([data-som="${som}"])`).first()
    const palavraErrada = (await errado.getAttribute('data-palavra')) ?? ''
    const somErrado = (await errado.getAttribute('data-som')) ?? ''
    await errado.click()

    // a opção errada fica marcada (cruz), desativada, e a palavra dela aparece com a letra destacada
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#opcoes .somCarta.no')).toHaveCount(1)
    await expect(page.locator('#opcoes .somCarta.ok')).toHaveCount(0)
    const palavra = errado.locator('.palavra')
    await expect(palavra).toBeVisible()
    await expect(palavra.locator('b')).toHaveText(palavraErrada.slice(0, somErrado.length))
    await expect(palavra).toHaveText(palavraErrada)

    // dica na legenda, na região aria-live e na voz
    const dica = `Ouve outra vez: ${FALA_PT[som]}, como em ${modelo}.`
    await expect(page.locator('#legenda')).toHaveText(dica)
    await expect(page.locator('#vivo')).toHaveText(dica)
    expect((await falado(page)).join(' | ')).toContain(dica)

    // voltar a tocar na opção desativada não faz nada
    const antes = (await falado(page)).length
    await errado.click({ force: true })
    await page.waitForTimeout(300)
    expect((await falado(page)).length, 'a opção errada não volta a falar').toBe(antes)
    await expect(page.locator('#opcoes .somCarta.no')).toHaveCount(1)
    await expect(page.locator('#legenda')).toHaveText(dica)

    // o cartão certo continua disponível
    await expect(cartaCerta(page, som)).not.toHaveClass(/no/)
    await expect(cartaCerta(page, som)).toBeEnabled()
  })

  test('resposta certa fecha a ronda e mostra a palavra com a primeira letra destacada', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'comeca')

    const { som, nomes } = await lerRonda(page)
    const certo = cartaCerta(page, som)
    const palavraCerta = (await certo.getAttribute('data-palavra')) ?? ''
    expect(palavraCerta.startsWith(som)).toBe(true)
    await certo.click()

    // botão marcado como certo (visto) e a palavra à vista com a letra inicial em <b>
    await expect(certo).toHaveClass(/ok/)
    const palavra = certo.locator('.palavra')
    await expect(palavra).toBeVisible()
    await expect(palavra.locator('b')).toHaveText(palavraCerta.slice(0, som.length))
    await expect(palavra).toHaveText(palavraCerta)

    // voz e legenda confirmam
    const msg = `${cap(palavraCerta)} começa por ${som}.`
    await expect(page.locator('#legenda')).toHaveText(msg)
    await expect(page.locator('#vivo')).toHaveText(msg)
    expect((await falado(page)).join(' | ')).toContain(msg)

    // a ronda fecha sozinha e chega uma ronda nova, com a pergunta outra vez
    await expect(page.locator('#opcoes .somCarta.ok')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.locator('#opcoes .somCarta')).toHaveCount(3)
    const nova = await lerRonda(page)
    expect(nova.som, 'o som-alvo não repete o da ronda anterior').not.toBe(som)
    expect(nova.cartas).toBe(3)
    await expect(page.locator('#legenda')).toContainText(
      `Ouve bem: ${nova.nomes.join(', ')}. Qual começa como ${nova.modelo}?`,
    )
    // nenhuma palavra antiga ficou à vista
    await expect(page.locator('#opcoes .somCarta .palavra').first()).toBeHidden()
  })

  test('três níveis: nível 2 mostra a letra e nível 3 tem 4 opções com ch/j', async ({
    page,
  }) => {
    // gerador determinístico: os sorteios do jogo deixam de ser aleatórios entre execuções
    await page.addInitScript((seed) => {
      let a = seed >>> 0
      Math.random = () => {
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
    }, 8)
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'comeca')

    // nível 1: 3 opções, sem letra
    await expect(page.locator('#opcoes .somCarta')).toHaveCount(3)
    await expect(page.locator('#cena .lupa')).toHaveCount(0)

    // nível 2: a lupa mostra a letra/som-alvo e a pergunta fala no som da letra
    await abrirNivel(page, 2)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 2 de 3/)
    const l2 = await lerRonda(page)
    await expect(page.locator('#cena .lupa .letra')).toHaveText(l2.som)
    await expect(page.locator('#opcoes .somCarta')).toHaveCount(3)
    const pergunta2 = `Ouve bem: ${l2.nomes.join(', ')}. Qual começa pelo som desta letra? ${cap(
      FALA_PT[l2.som],
    )}, como em ${l2.modelo}.`
    await expect(page.locator('#legenda')).toHaveText(pergunta2)
    await expect(page.locator('#vivo')).toHaveText(pergunta2)
    expect((await falado(page)).join(' | ')).toContain(pergunta2)

    // nível 3: 4 opções por ronda e o banco inclui j e ch
    await abrirNivel(page, 3)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 3 de 3/)
    const vistos: string[] = []
    for (let r = 0; r < 6; r++) {
      const { som, cartas, nomes } = await lerRonda(page)
      expect(cartas, `ronda ${r + 1} do nível 3 tem 4 opções`).toBe(4)
      await expect(page.locator('#opcoes')).toHaveAttribute('data-n', '4')
      await expect(page.locator('#opcoes .somCarta')).toHaveCount(4)
      await expect(page.locator('#cena .lupa .letra')).toHaveText(som)
      expect(nomes.length).toBe(4)
      expect(new Set(nomes).size).toBe(4)
      vistos.push(som)
      if (r < 5) await acertarEProxima(page, som)
    }
    expect(vistos, 'o nível 3 inclui o som do j').toContain('j')
    expect(vistos, 'o nível 3 inclui o som do ch').toContain('ch')
  })

  test('o modelo de som nunca está entre as opções', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'comeca')

    for (let r = 0; r < 4; r++) {
      const { som, modelo, nomes, cartas } = await lerRonda(page)
      expect(nomes, 'o modelo auditivo não é uma das opções').not.toContain(modelo)
      expect(new Set(nomes).size, 'palavras diferentes entre si').toBe(cartas)
      // o modelo aparece na pergunta e a opção certa é outra palavra com o mesmo som
      const pergunta = (await page.locator('#legenda').textContent()) ?? ''
      expect(pergunta).toContain(`Ouve bem: ${nomes.join(', ')}.`)
      expect(pergunta).toContain('Qual começa')
      expect(pergunta, 'a pergunta nomeia o modelo').toContain(modelo)
      const certa = (await cartaCerta(page, som).getAttribute('data-palavra')) ?? ''
      expect(certa).not.toBe(modelo)
      expect(certa.startsWith(som)).toBe(true)
      if (r < 3) await acertarEProxima(page, som)
    }
  })

  test('demonstração: #ajuda abre #demo com conteúdo e fecha (níveis 1 e 3)', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'comeca')

    // nível 1: 3 imagens, sem letra; a demonstração canta a pergunta
    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    await expect(page.locator('#demoCena .somCarta')).toHaveCount(3)
    await expect(page.locator('#demoCena .lupa')).toHaveCount(0)
    await expect(page.locator('#demoLegenda')).toContainText('Ouve bem: ')
    await expect(page.locator('#demoLegenda')).toContainText('Qual começa como ')
    // a demonstração mostra primeiro a opção errada e depois a certa
    await expect(page.locator('#demoCena .somCarta.no')).toHaveCount(1, { timeout: 5000 })
    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#legenda')).toContainText('Ouve bem: ')
    await expect(page.locator('#opcoes')).not.toHaveAttribute('data-som', '')

    // nível 3: a demonstração tem a letra na lupa e 4 imagens
    await abrirNivel(page, 3)
    const { som } = await lerRonda(page)
    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    await expect(page.locator('#demoCena .somCarta')).toHaveCount(4)
    await expect(page.locator('#demoCena .lupa .letra')).toHaveCount(1)
    await expect(page.locator('#demoLegenda')).toContainText('Qual começa pelo som desta letra?')
    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#opcoes')).toHaveAttribute('data-som', som)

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
    await expect(page.locator('#entrada a[href="#comeca"]')).toContainText('Starts With…')

    await startGame(page, 'comeca')
    await expect(page.locator('#jogoTitulo')).toHaveText('Starts With…')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Level 1 of 3/)

    const { som, modelo, nomes, cartas } = await lerRonda(page)
    expect(cartas).toBe(3)
    const pergunta = `Listen: ${nomes.join(', ')}. Which one starts like ${modelo}?`
    await expect(page.locator('#legenda')).toHaveText(pergunta)
    await expect(page.locator('#vivo')).toHaveText(pergunta)
    expect((await falado(page)).join(' | ')).toContain(pergunta)

    const lidos = await page.locator('#opcoes .somCarta').evaluateAll((els) =>
      els.map((e) => ({
        label: e.getAttribute('aria-label') ?? '',
        palavra: e.getAttribute('data-palavra') ?? '',
      })),
    )
    for (const o of lidos) expect(o.label, 'nome acessível = palavra').toBe(o.palavra)

    // resposta errada em inglês
    const errado = page.locator(`#opcoes .somCarta:not([data-som="${som}"])`).first()
    await errado.click()
    await expect(errado).toBeDisabled()
    const dica = `Listen again: ${FALA_EN[som]}, as in ${modelo}.`
    await expect(page.locator('#legenda')).toHaveText(dica)
    await expect(page.locator('#vivo')).toHaveText(dica)
    expect((await falado(page)).join(' | ')).toContain(dica)

    // resposta certa em inglês
    await cartaCerta(page, som).click()
    const certa = (await cartaCerta(page, som).getAttribute('data-palavra')) ?? ''
    const ok = `${cap(certa)} starts with ${som}.`
    await expect(page.locator('#legenda')).toHaveText(ok)
    expect((await falado(page)).join(' | ')).toContain(ok)

    // instruções dos níveis em inglês no painel do nível
    await page.locator('#opcoes .somCarta.ok').waitFor({ state: 'detached', timeout: 15_000 })
    await longPress(page, page.locator('#nivel'))
    await expect(page.locator('#nivelPainel')).toBeVisible()
    await expect(page.locator('#nivelJogo')).toContainText('Starts With…')
    await expect(page.locator('#nivelLista button')).toHaveCount(3)
    await expect(page.locator('#nivelLista button').first()).toContainText(
      'Which one starts like…? 3 pictures, no letter',
    )
    await expect(page.locator('#nivelLista button').nth(2)).toContainText(
      '4 pictures, more sounds: j, ch, sh',
    )
    await page.keyboard.press('Escape')
    await expect(page.locator('#nivelPainel')).toBeHidden()
  })

  test('teclado: focar uma opção e responder com Enter e com Espaço', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'comeca')

    // Enter na opção certa
    const { som } = await lerRonda(page)
    const certo = cartaCerta(page, som)
    await certo.focus()
    await expect(certo).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(certo).toHaveClass(/ok/)
    await expect(page.locator('#legenda')).toHaveText(new RegExp(`começa por ${som}\\.$`))

    // nova ronda: Espaço numa opção errada
    await expect(page.locator('#opcoes .somCarta.ok')).toHaveCount(0, { timeout: 15_000 })
    const nova = await lerRonda(page)
    const errado = page.locator(`#opcoes .somCarta:not([data-som="${nova.som}"])`).first()
    await errado.focus()
    await expect(errado).toBeFocused()
    await page.keyboard.press(' ')
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#legenda')).toContainText('Ouve outra vez:')
  })
})

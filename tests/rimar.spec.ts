import { expect, test, type Page } from '@playwright/test'
import { falado, gotoHome, longPress, startGame, stubVoz } from './helpers'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Ronda de Rimar: palavra-alvo, final e opções pela ordem do ecrã (com o destaque de cada uma). */
type Rima = {
  alvo: string
  fim: string
  destaqueAlvo: string
  opcoes: { palavra: string; rima: boolean; destaque: string }[]
}

/** Lê a ronda atual direto do DOM (um só round-trip: alvo e opções são da mesma ronda). */
async function lerRonda(page: Page): Promise<Rima> {
  return page.evaluate(() => {
    const alvo = document.querySelector('#cena .rimasAlvo')
    const ops = [...document.querySelectorAll('#opcoes .rimaOpt')]
    return {
      alvo: alvo?.getAttribute('data-palavra') ?? '',
      fim: alvo?.getAttribute('data-final') ?? '',
      destaqueAlvo: alvo?.querySelector('.palavra-p b')?.textContent ?? '',
      opcoes: ops.map((e) => ({
        palavra: e.getAttribute('data-palavra') ?? '',
        rima: e.getAttribute('data-rima') === '1',
        destaque: e.querySelector('.palavra b')?.textContent ?? '',
      })),
    }
  })
}

const nomes = (r: Rima) => r.opcoes.map((o) => o.palavra)
const certa = (r: Rima) => r.opcoes.find((o) => o.rima)?.palavra ?? ''
const erradas = (r: Rima) => r.opcoes.filter((o) => !o.rima)

/** O final destacado numa palavra, tal como `rimaPalavra()` o corta. */
const finalDe = (palavra: string, fim: string) => palavra.slice(palavra.length - fim.length)

/** Pergunta da ronda (PT): a voz lê as opções pela ordem do ecrã. */
const perguntaPT = (r: Rima) =>
  `Qual rima com ${r.alvo}? ${cap(nomes(r)[0])}, ${nomes(r)[1]} ou ${nomes(r)[2]}.`
/** Dica depois de uma resposta errada (PT). */
const dicaPT = (r: Rima) =>
  `Ouve outra vez: ${cap(nomes(r)[0])}, ${nomes(r)[1]} ou ${nomes(r)[2]}. Qual rima com ${r.alvo}?`
/** Confirmação da resposta certa (PT). */
const okPT = (r: Rima) =>
  `${cap(r.alvo)} e ${certa(r)} rimam: os dois acabam em -${r.fim}.`

/** Acerta na ronda e espera que a ronda seguinte chegue (o alvo nunca repete o anterior). */
async function acertarEProxima(page: Page, alvo: string): Promise<void> {
  await page.locator('#opcoes .rimaOpt[data-rima="1"]').click()
  await expect(page.locator('#opcoes .rimaOpt.ok')).toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('#cena .rimasAlvo')).not.toHaveAttribute('data-palavra', alvo, {
    timeout: 15_000,
  })
}

/** Abre o painel rápido do nível (toque longo nas bolinhas) e escolhe um dos três níveis. */
async function abrirNivel(page: Page, nivel: 1 | 2 | 3): Promise<void> {
  await longPress(page, page.locator('#nivel'))
  await expect(page.locator('#nivelPainel')).toBeVisible()
  await expect(page.locator('#nivelLista button')).toHaveCount(3)
  await page.locator('#nivelLista button').nth(nivel - 1).click()
  await expect(page.locator('#nivelPainel')).toBeHidden()
}

/** Banco de rimas em uso (o próprio `PACKS.<lang>.RIM` da app). */
type EntradaBanco = { n: number; p: string; fim: string; ok: string }
async function lerBanco(page: Page, lang: 'pt' | 'en'): Promise<EntradaBanco[]> {
  return page.evaluate((l) => {
    type Banco = { n: number; p: string; fim: string; ok: [string, string] }
    const packs = (0, eval)('PACKS') as Record<string, { RIM: Banco[] }>
    return packs[l].RIM.map((r) => ({ n: r.n, p: r.p, fim: r.fim, ok: r.ok[0] }))
  }, lang)
}

/** Número de sílabas aproximado: grupos de vogais (com acentos) na palavra. */
const silabas = (w: string) => (w.toLowerCase().match(/[aeiouáéíóúâêôãõ]+/g) ?? []).length

test.describe('Rimar', () => {
  test('abre pelo menu em PT: pergunta, #vivo, 3 opções com imagem + palavra e alvos ≥44 px', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await expect(page.locator('#entrada a[href="#rimar"]')).toContainText('Rimar')
    await startGame(page, 'rimar')

    await expect(page.locator('#jogoTitulo')).toHaveText('Rimar')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 1 de 3/)

    await expect(page.locator('#opcoes .rimaOpt')).toHaveCount(3)
    await expect(page.locator('#opcoes')).toHaveAttribute('data-n', '3')
    const r = await lerRonda(page)
    expect(r.alvo.length).toBeGreaterThan(0)
    expect(r.fim.length).toBeGreaterThan(0)

    // palavra-alvo no palco: imagem decorativa, palavra visível e final destacado
    const alvoEl = page.locator('#cena .rimasAlvo')
    await expect(alvoEl).toBeVisible()
    await expect(alvoEl.locator('.emoji')).toHaveAttribute('aria-hidden', 'true')
    await expect(alvoEl.locator('.emoji')).toHaveText(/\S/)
    await expect(alvoEl.locator('.palavra-p')).toHaveText(r.alvo)
    expect(r.destaqueAlvo, 'final destacado na palavra-alvo').toBe(r.fim)

    // cada opção é um botão com imagem decorativa + palavra; nome acessível = palavra
    const lidos = await page.locator('#opcoes .rimaOpt').evaluateAll((els) =>
      els.map((e) => ({
        tag: e.tagName,
        palavra: e.getAttribute('data-palavra') ?? '',
        label: e.getAttribute('aria-label') ?? '',
        imagem: e.querySelector('.emoji')?.getAttribute('aria-hidden') ?? null,
        imagemTxt: (e.querySelector('.emoji')?.textContent ?? '').trim(),
        texto: (e.querySelector('.palavra')?.textContent ?? '').trim(),
        palavraVisivel: getComputedStyle(e.querySelector('.palavra') as Element).visibility,
      })),
    )
    for (const o of lidos) {
      expect(o.tag, 'a opção tem de ser um botão').toBe('BUTTON')
      expect(o.label, 'nome acessível = palavra').toBe(o.palavra)
      expect(o.imagem, 'a imagem é decorativa (aria-hidden)').toBe('true')
      expect(o.imagemTxt, `a imagem de ${o.palavra}`).not.toBe('')
      expect(o.texto, 'a palavra está à vista na carta').toBe(o.palavra)
      expect(o.palavraVisivel, 'a palavra está visível desde o início').toBe('visible')
    }
    expect(new Set(lidos.map((o) => o.palavra)).size, 'três palavras diferentes').toBe(3)
    expect(lidos.map((o) => o.palavra), 'o alvo não é uma das opções').not.toContain(r.alvo)

    // pergunta na legenda, na região aria-live e na voz (opções pela ordem do ecrã)
    const pergunta = perguntaPT(r)
    await expect(page.locator('#legenda')).toHaveText(pergunta)
    await expect(page.locator('#vivo')).toHaveText(pergunta)
    expect((await falado(page)).join(' | ')).toContain(pergunta)

    // alvos ≥44 px (esperar que a animação de entrada das cartas assente)
    await page.waitForTimeout(900)
    for (const o of lidos) {
      const caixa = await page
        .locator(`#opcoes .rimaOpt[data-palavra="${o.palavra}"]`)
        .boundingBox()
      expect(caixa?.width ?? 0, `largura de ${o.palavra}`).toBeGreaterThanOrEqual(44)
      expect(caixa?.height ?? 0, `altura de ${o.palavra}`).toBeGreaterThanOrEqual(44)
    }
  })

  test('resposta errada desativa a opção e dá a dica', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'rimar')

    const r = await lerRonda(page)
    const errada = erradas(r)[0]
    const errado = page.locator(`#opcoes .rimaOpt[data-palavra="${errada.palavra}"]`)
    await errado.click()

    // a opção errada fica marcada (cruz) e desativada; o cartão certo continua disponível
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#opcoes .rimaOpt.no')).toHaveCount(1)
    await expect(page.locator('#opcoes .rimaOpt.ok')).toHaveCount(0)
    await expect(page.locator('#opcoes .rimaOpt')).toHaveCount(3)

    // dica na legenda, na região aria-live e na voz
    const dica = dicaPT(r)
    await expect(page.locator('#legenda')).toHaveText(dica)
    await expect(page.locator('#vivo')).toHaveText(dica)
    expect((await falado(page)).join(' | ')).toContain(dica)

    // voltar a tocar na opção desativada não faz nada
    const antes = (await falado(page)).length
    await errado.click({ force: true })
    await page.waitForTimeout(300)
    expect((await falado(page)).length, 'a opção errada não volta a falar').toBe(antes)
    await expect(page.locator('#opcoes .rimaOpt.no')).toHaveCount(1)
    await expect(page.locator('#legenda')).toHaveText(dica)

    // o cartão certo continua disponível e as outras opções erradas também
    await expect(page.locator('#opcoes .rimaOpt[data-rima="1"]')).not.toHaveClass(/no/)
    await expect(page.locator('#opcoes .rimaOpt[data-rima="1"]')).toBeEnabled()
    await expect(page.locator('#opcoes .rimaOpt[data-rima="0"]:not(.no)')).toHaveCount(1)
  })

  test('resposta certa fecha a ronda, revela o par e diz o final comum', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'rimar')

    const r = await lerRonda(page)
    const certo = page.locator('#opcoes .rimaOpt[data-rima="1"]')
    await certo.click()

    // botão marcado como certo (visto)
    await expect(certo).toHaveClass(/ok/)

    // o par que rima aparece no palco com o final destacado nas duas palavras
    const par = page.locator('#cena .rimasPar')
    await expect(par).toHaveCount(1)
    await expect(par).toHaveAttribute('data-final', r.fim)
    await expect(par.locator('.palavra-p')).toHaveCount(2)
    await expect(par.locator('.palavra-p').nth(0)).toHaveText(r.alvo)
    await expect(par.locator('.palavra-p').nth(1)).toHaveText(certa(r))
    await expect(par.locator('.palavra-p b').nth(0)).toHaveText(r.fim)
    await expect(par.locator('.palavra-p b').nth(1)).toHaveText(r.fim)
    await expect(par.locator('.rimaFim')).toHaveText(`-${r.fim}`)

    // voz, legenda e região aria-live anunciam o final comum
    const msg = okPT(r)
    await expect(page.locator('#legenda')).toHaveText(msg)
    await expect(page.locator('#vivo')).toHaveText(msg)
    expect((await falado(page)).join(' | ')).toContain(msg)

    // a ronda fecha sozinha: o par sai e chega uma ronda nova com outra palavra-alvo
    await expect(page.locator('#opcoes .rimaOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.locator('#cena .rimasPar')).toHaveCount(0)
    await expect(page.locator('#opcoes .rimaOpt')).toHaveCount(3)
    const nova = await lerRonda(page)
    expect(nova.alvo, 'a palavra-alvo não repete a da ronda anterior').not.toBe(r.alvo)
    await expect(page.locator('#legenda')).toHaveText(perguntaPT(nova))
    await expect(page.locator('#cena .rimasAlvo')).toHaveCount(1)
  })

  test('cada ronda tem exatamente uma rima (4 rondas)', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'rimar')

    for (let r0 = 0; r0 < 4; r0++) {
      const r = await lerRonda(page)
      expect(r.opcoes, `ronda ${r0 + 1}: 3 opções`).toHaveLength(3)
      expect(new Set(nomes(r)).size, `ronda ${r0 + 1}: palavras distintas`).toBe(3)
      expect(nomes(r), 'o alvo não é uma das opções').not.toContain(r.alvo)
      expect(r.destaqueAlvo, 'final destacado na palavra-alvo').toBe(r.fim)

      // exatamente uma opção rima (a que acaba no final da palavra-alvo)
      const rimas = r.opcoes.filter((o) => o.rima)
      expect(rimas, `ronda ${r0 + 1} (${r.alvo}): uma única rima em -${r.fim}`).toHaveLength(1)
      expect(rimas[0].palavra.endsWith(r.fim), `${rimas[0].palavra} acaba em -${r.fim}`).toBe(true)
      for (const o of erradas(r)) {
        expect(o.palavra.endsWith(r.fim), `${o.palavra} não pode rimar em -${r.fim}`).toBe(false)
      }
      // o destaque de cada carta é o fim da própria palavra
      for (const o of r.opcoes) {
        expect(o.destaque, `destaque de ${o.palavra}`).toBe(finalDe(o.palavra, r.fim))
      }

      if (r0 < 3) await acertarEProxima(page, r.alvo)
    }
  })

  test('três níveis: nível 2 com distratores do mesmo som e nível 3 com rimas de duas sílabas', async ({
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
    await startGame(page, 'rimar')

    const banco = await lerBanco(page, 'pt')
    const doBanco = (p: string) => banco.find((b) => b.p === p)

    // nível 1: rimas claras (banco n:1), 3 opções
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 1 de 3/)
    const n1 = await lerRonda(page)
    await expect(page.locator('#opcoes .rimaOpt')).toHaveCount(3)
    expect(doBanco(n1.alvo), `alvo ${n1.alvo} do nível 1`).toBeTruthy()
    expect(doBanco(n1.alvo)?.n, `${n1.alvo} é do banco de rimas claras`).toBe(1)

    // nível 2: os distratores começam pelo mesmo som da palavra-alvo
    await acertarEProxima(page, n1.alvo)
    await abrirNivel(page, 2)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 2 de 3/)
    for (let i = 0; i < 3; i++) {
      const r = await lerRonda(page)
      expect(doBanco(r.alvo)?.n, `${r.alvo} nível 2 usa rimas claras`).toBe(1)
      await expect(page.locator('#opcoes .rimaOpt')).toHaveCount(3)
      const ops = erradas(r)
      expect(ops, 'duas opções erradas').toHaveLength(2)
      for (const o of ops) {
        expect(
          o.palavra[0],
          `nível 2: ${o.palavra} tem de começar pelo mesmo som que ${r.alvo}`,
        ).toBe(r.alvo[0])
      }
      await acertarEProxima(page, r.alvo)
    }

    // nível 3: rimas de duas sílabas (banco n:3), 3 opções
    await abrirNivel(page, 3)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 3 de 3/)
    for (let i = 0; i < 4; i++) {
      const r = await lerRonda(page)
      const entrada = doBanco(r.alvo)
      expect(entrada, `${r.alvo} existe no banco`).toBeTruthy()
      expect(entrada?.n, `${r.alvo} é do banco de rimas de duas sílabas`).toBe(3)
      expect(entrada?.fim, `final de ${r.alvo}`).toBe(r.fim)
      expect(certa(r), `rima de ${r.alvo}`).toBe(entrada?.ok)
      await expect(page.locator('#opcoes .rimaOpt')).toHaveCount(3)
      expect(r.fim.length, `final -${r.fim} tem duas sílabas`).toBeGreaterThanOrEqual(3)
      expect(silabas(r.fim), `final -${r.fim} tem duas sílabas`).toBeGreaterThanOrEqual(2)
      expect(silabas(r.alvo), `${r.alvo} tem pelo menos duas sílabas`).toBeGreaterThanOrEqual(2)
      expect(silabas(certa(r)), `${certa(r)} tem pelo menos duas sílabas`).toBeGreaterThanOrEqual(2)
      if (i < 3) await acertarEProxima(page, r.alvo)
    }

    // o banco de rimas de duas sílabas tem, de facto, finais de duas sílabas
    for (const b of banco.filter((x) => x.n === 3)) {
      expect(silabas(b.fim), `${b.p}: final -${b.fim} com duas sílabas`).toBeGreaterThanOrEqual(2)
    }
  })

  test('demonstração: #ajuda abre #demo com conteúdo, mostra o par e fecha', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'rimar')
    const r = await lerRonda(page)

    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    // a demonstração desenha a palavra-alvo e as três cartas do jogo
    await expect(page.locator('#demoCena .rimasAlvo')).toHaveCount(1)
    await expect(page.locator('#demoCena .rimaOpt')).toHaveCount(3)
    await expect(page.locator('#demoCena .rimaOpt[data-rima="1"]')).toHaveCount(1)
    await expect(page.locator('#demoLegenda')).toContainText('Qual rima com ')

    // primeiro uma opção errada (cruz), depois a certa e o par revelado
    await expect(page.locator('#demoCena .rimaOpt.no')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoLegenda')).toContainText('Ouve outra vez: ')
    await expect(page.locator('#demoCena .rimaOpt.ok')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoCena .rimasPar')).toHaveCount(1)
    const demo = await page.evaluate(() => ({
      alvo: document.querySelector('#demoCena .rimasAlvo')?.getAttribute('data-palavra') ?? '',
      fim: document.querySelector('#demoCena .rimasAlvo')?.getAttribute('data-final') ?? '',
      certa:
        document.querySelector('#demoCena .rimaOpt[data-rima="1"]')?.getAttribute('data-palavra') ??
        '',
      parFinal: document.querySelector('#demoCena .rimasPar')?.getAttribute('data-final') ?? '',
      parPalavras: [...document.querySelectorAll('#demoCena .rimasPar .palavra-p')].map(
        (e) => e.textContent ?? '',
      ),
    }))
    expect(demo.parFinal, 'o par revelado tem o final da ronda').toBe(demo.fim)
    expect(demo.parPalavras, 'o par mostra a palavra-alvo e a que rima').toEqual([
      demo.alvo,
      demo.certa,
    ])

    // a voz canta a pergunta, a dica e o final comum
    const dito = (await falado(page)).join(' | ')
    expect(dito).toContain(`Qual rima com ${demo.alvo}?`)
    expect(dito).toContain('Ouve outra vez: ')
    expect(dito).toContain(`${cap(demo.alvo)} e ${demo.certa} rimam: os dois acabam em -${demo.fim}.`)

    // fechar volta ao jogo com a ronda inteira
    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#cena .rimasAlvo')).toHaveAttribute('data-palavra', r.alvo)
    await expect(page.locator('#opcoes .rimaOpt')).toHaveCount(3)
    await expect(page.locator('#opcoes .rimaOpt')).not.toHaveCount(0)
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
    await expect(page.locator('#entrada a[href="#rimar"]')).toContainText('Rhyme Time')

    await startGame(page, 'rimar')
    await expect(page.locator('#jogoTitulo')).toHaveText('Rhyme Time')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Level 1 of 3/)

    const r = await lerRonda(page)
    expect(r.opcoes).toHaveLength(3)
    const ns = nomes(r)
    const pergunta = `Which one rhymes with ${r.alvo}? ${cap(ns[0])}, ${ns[1]} or ${ns[2]}.`
    await expect(page.locator('#legenda')).toHaveText(pergunta)
    await expect(page.locator('#vivo')).toHaveText(pergunta)
    expect((await falado(page)).join(' | ')).toContain(pergunta)

    for (const o of r.opcoes) {
      await expect(page.locator(`#opcoes .rimaOpt[data-palavra="${o.palavra}"]`)).toHaveAttribute(
        'aria-label',
        o.palavra,
      )
    }

    // resposta errada em inglês
    const errada = erradas(r)[0].palavra
    const errado = page.locator(`#opcoes .rimaOpt[data-palavra="${errada}"]`)
    await errado.click()
    await expect(errado).toBeDisabled()
    const dica = `Listen again: ${cap(ns[0])}, ${ns[1]} or ${ns[2]}. Which one rhymes with ${r.alvo}?`
    await expect(page.locator('#legenda')).toHaveText(dica)
    await expect(page.locator('#vivo')).toHaveText(dica)
    expect((await falado(page)).join(' | ')).toContain(dica)

    // resposta certa em inglês
    await page.locator('#opcoes .rimaOpt[data-rima="1"]').click()
    const ok = `${cap(r.alvo)} and ${certa(r)} rhyme: they both end in -${r.fim}.`
    await expect(page.locator('#legenda')).toHaveText(ok)
    await expect(page.locator('#vivo')).toHaveText(ok)
    expect((await falado(page)).join(' | ')).toContain(ok)

    // instruções dos níveis em inglês no painel do nível
    await expect(page.locator('#opcoes .rimaOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    await longPress(page, page.locator('#nivel'))
    await expect(page.locator('#nivelPainel')).toBeVisible()
    await expect(page.locator('#nivelJogo')).toContainText('Rhyme Time')
    await expect(page.locator('#nivelLista button')).toHaveCount(3)
    await expect(page.locator('#nivelLista button').first()).toContainText(
      'Clear rhymes and familiar words',
    )
    await expect(page.locator('#nivelLista button').nth(2)).toContainText('Two-syllable rhymes')
    await page.keyboard.press('Escape')
    await expect(page.locator('#nivelPainel')).toBeHidden()
  })

  test('teclado: focar uma opção e responder com Enter e com Espaço', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'rimar')

    // Enter na opção certa
    const r = await lerRonda(page)
    const certo = page.locator('#opcoes .rimaOpt[data-rima="1"]')
    await certo.focus()
    await expect(certo).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(certo).toHaveClass(/ok/)
    await expect(page.locator('#legenda')).toHaveText(okPT(r))
    await expect(page.locator('#cena .rimasPar')).toHaveCount(1)

    // nova ronda: Espaço numa opção errada
    await expect(page.locator('#opcoes .rimaOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    const nova = await lerRonda(page)
    const errada = erradas(nova)[0].palavra
    const errado = page.locator(`#opcoes .rimaOpt[data-palavra="${errada}"]`)
    await errado.focus()
    await expect(errado).toBeFocused()
    await page.keyboard.press(' ')
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#legenda')).toHaveText(dicaPT(nova))
  })
})

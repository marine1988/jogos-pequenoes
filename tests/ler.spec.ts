import { expect, test, type Page } from '@playwright/test'
import { falado, gotoHome, longPress, startGame, stubVoz } from './helpers'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Ronda de Lê e Escolhe: palavra-alvo (a da imagem) e opções pela ordem do ecrã. */
type Ronda = {
  alvo: string
  nivel: string
  ops: { palavra: string; certo: boolean }[]
}

/** Lê a ronda atual direto do DOM (um só round-trip: alvo e opções são da mesma ronda). */
async function lerRonda(page: Page): Promise<Ronda> {
  return page.evaluate(() => {
    const alvo = document.querySelector('#cena .lerAlvo')
    const ops = [...document.querySelectorAll('#opcoes .lerOpt')]
    return {
      alvo: alvo?.getAttribute('data-palavra') ?? '',
      nivel: alvo?.getAttribute('data-nivel') ?? '',
      ops: ops.map((e) => ({
        palavra: e.getAttribute('data-palavra') ?? '',
        certo: e.getAttribute('data-certo') === '1',
      })),
    }
  })
}

const nomes = (r: Ronda) => r.ops.map((o) => o.palavra)
const certa = (r: Ronda) => r.ops.find((o) => o.certo)?.palavra ?? ''
const erradas = (r: Ronda) => r.ops.filter((o) => !o.certo)

/** Pergunta do nível 1: a voz diz a palavra-alvo (a resposta). */
const pergunta1PT = (alvo: string) =>
  `Lê e escolhe a palavra que está na imagem. ${cap(alvo)}.`
/** Pergunta dos níveis 2–4: a voz não diz a palavra-alvo (senão dava a resposta). */
const PERGUNTA_PT = 'Lê e escolhe a palavra que está na imagem.'
/** Resposta certa (PT). */
const okPT = (alvo: string) => `Muito bem! ${cap(alvo)}.`
/** Dica depois de uma resposta errada: leitura devagar (sílabas com hífen). */
const dicaPT = (lento: string) => `Quase. Lê devagar: ${lento}.`

/** Banco do jogo em uso (o próprio `PACKS.<lang>.LER` da app). */
type EntradaBanco = { n: number; ok: string; s: string[]; ops: string[] }
async function lerBanco(page: Page, lang: 'pt' | 'en'): Promise<EntradaBanco[]> {
  return page.evaluate((l) => {
    type Banco = { n: number; ok: string; s?: string[]; ops: string[] }
    const packs = (0, eval)('PACKS') as Record<string, { LER: Banco[] }>
    return packs[l].LER.map((r) => ({ n: r.n, ok: r.ok, s: r.s ?? [r.ok], ops: r.ops }))
  }, lang)
}

/** Leitura devagar esperada para uma ronda (sílabas do banco unidas por hífen). */
function lentoDe(banco: EntradaBanco[], r: Ronda): string {
  const entrada = banco.find((b) => b.n === Number(r.nivel) && b.ok === r.alvo)
  if (!entrada) throw new Error(`sem entrada no banco para ${r.alvo} (nível ${r.nivel})`)
  return entrada.s.join('-')
}

/** Acerta na ronda e espera que a ronda seguinte chegue (a palavra-alvo não repete a anterior). */
async function acertarEProxima(page: Page, alvo: string): Promise<void> {
  await page.locator('#opcoes .lerOpt[data-certo="1"]').click()
  await expect(page.locator('#opcoes .lerOpt.ok')).toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('#cena .lerAlvo')).not.toHaveAttribute('data-palavra', alvo, {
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

test.describe('Lê e Escolhe', () => {
  test('abre pelo menu em PT: pergunta, #vivo, 2 opções em minúsculas e alvos ≥44 px', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await expect(page.locator('#entrada a[href="#ler"]')).toContainText('Lê e Escolhe')
    await startGame(page, 'ler')

    await expect(page.locator('#jogoTitulo')).toHaveText('Lê e Escolhe')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 1 de 4/)

    // nível 1: duas opções muito diferentes
    await expect(page.locator('#opcoes .lerOpt')).toHaveCount(2)
    await expect(page.locator('#opcoes')).toHaveAttribute('data-n', '2')
    const r = await lerRonda(page)
    expect(r.alvo.length).toBeGreaterThan(0)
    expect(r.nivel, 'data-nivel da ronda').toBe('1')

    // imagem grande no palco: decorativa, com nome acessível
    const alvoEl = page.locator('#cena .lerAlvo')
    await expect(alvoEl).toBeVisible()
    await expect(alvoEl).toHaveAttribute('role', 'img')
    await expect(alvoEl).toHaveAttribute('aria-label', 'Imagem para ler')
    await expect(alvoEl.locator('.emoji')).toHaveAttribute('aria-hidden', 'true')
    await expect(alvoEl.locator('.emoji')).toHaveText(/\S/)

    // cada opção é um botão com a palavra em minúsculas (sem text-transform: uppercase)
    const lidos = await page.locator('#opcoes .lerOpt').evaluateAll((els) =>
      els.map((e) => {
        const palavraEl = e.querySelector('.lerPalavra') as Element | null
        const letrasEls = [...e.querySelectorAll('.lerLetra')]
        const letras = letrasEls.map((l) => l.textContent ?? '')
        return {
          tag: e.tagName,
          palavra: e.getAttribute('data-palavra') ?? '',
          certo: e.getAttribute('data-certo') === '1',
          label: e.getAttribute('aria-label') ?? '',
          letras,
          texto: letras.join(''),
          delays: letrasEls.map((l) => parseFloat(getComputedStyle(l).transitionDelay) || 0),
          transform: palavraEl ? getComputedStyle(palavraEl).textTransform : '',
        }
      }),
    )
    for (const o of lidos) {
      expect(o.tag, 'a opção tem de ser um botão').toBe('BUTTON')
      expect(o.label, 'nome acessível = palavra').toBe(o.palavra)
      expect(o.palavra, 'a palavra está em minúsculas').toBe(o.palavra.toLowerCase())
      expect(o.texto, 'as letras visíveis formam a palavra').toBe(o.palavra)
      expect(o.letras, 'uma letra por <span> (para acenderem uma a uma)').toHaveLength(
        o.palavra.length,
      )
      expect(o.transform, 'sem text-transform: uppercase').toBe('none')
      // as letras acendem uma a uma: atraso crescente de 0,11 s por letra
      o.delays.forEach((d, i) => {
        expect(d, `atraso da letra ${i + 1} de ${o.palavra}`).toBeCloseTo(i * 0.11, 2)
      })
    }
    expect(new Set(nomes(r)).size, 'duas palavras diferentes').toBe(2)
    expect(certa(r), 'a palavra da imagem é uma das opções').toBe(r.alvo)
    expect(erradas(r), 'uma única opção errada').toHaveLength(1)
    expect(erradas(r)[0].palavra).not.toBe(r.alvo)

    // pergunta na legenda, na região aria-live e na voz (nível 1 diz a palavra)
    const pergunta = pergunta1PT(r.alvo)
    await expect(page.locator('#legenda')).toHaveText(pergunta)
    await expect(page.locator('#vivo')).toHaveText(pergunta)
    expect((await falado(page)).join(' | ')).toContain(pergunta)

    // alvos ≥44 px (esperar que a animação de entrada das cartas assente)
    await page.waitForTimeout(900)
    for (const o of lidos) {
      const caixa = await page
        .locator(`#opcoes .lerOpt[data-palavra="${o.palavra}"]`)
        .boundingBox()
      expect(caixa?.width ?? 0, `largura de ${o.palavra}`).toBeGreaterThanOrEqual(44)
      expect(caixa?.height ?? 0, `altura de ${o.palavra}`).toBeGreaterThanOrEqual(44)
    }
  })

  test('resposta errada desativa a opção, mostra a leitura devagar e dá a dica', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'ler')

    const banco = await lerBanco(page, 'pt')
    const r = await lerRonda(page)
    const lento = lentoDe(banco, r)
    const errada = erradas(r)[0].palavra
    const errado = page.locator(`#opcoes .lerOpt[data-palavra="${errada}"]`)
    await errado.click()

    // a opção errada fica marcada (cruz) e desativada; a certa continua disponível
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#opcoes .lerOpt.no')).toHaveCount(1)
    await expect(page.locator('#opcoes .lerOpt.ok')).toHaveCount(0)
    await expect(page.locator('#opcoes .lerOpt')).toHaveCount(2)

    // dica no palco: leitura devagar em sílabas com hífen e a 1.ª letra destacada
    const dica = page.locator('#cena .lerDica')
    await expect(dica).toHaveCount(1)
    await expect(dica).toHaveAttribute('data-palavra', r.alvo)
    await expect(dica).toHaveText(lento)
    await expect(dica.locator('b')).toHaveText(lento[0])
    await expect(dica.locator('b')).toHaveCount(1)

    // dica na legenda, na região aria-live e na voz
    const frase = dicaPT(lento)
    await expect(page.locator('#legenda')).toHaveText(frase)
    await expect(page.locator('#vivo')).toHaveText(frase)
    expect((await falado(page)).join(' | ')).toContain(frase)

    // voltar a tocar na opção desativada não faz nada
    const antes = (await falado(page)).length
    await errado.click({ force: true })
    await page.waitForTimeout(300)
    expect((await falado(page)).length, 'a opção errada não volta a falar').toBe(antes)
    await expect(page.locator('#opcoes .lerOpt.no')).toHaveCount(1)
    await expect(page.locator('#legenda')).toHaveText(frase)
    await expect(page.locator('#cena .lerDica')).toHaveCount(1)

    // a opção certa continua disponível
    const certo = page.locator('#opcoes .lerOpt[data-certo="1"]')
    await expect(certo).not.toHaveClass(/no/)
    await expect(certo).toBeEnabled()
  })

  test('resposta certa fecha a ronda, acende as letras e diz a palavra', async ({ page }) => {
    await stubVoz(page)
    // sem movimento: as letras acendem de imediato (a ronda fecha ~0,9 s depois do clique)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await gotoHome(page)
    await startGame(page, 'ler')

    const r = await lerRonda(page)
    // cor do destaque (var(--estrela)) e cor de repouso das letras
    const cores = await page.evaluate(() => {
      const sonda = document.createElement('span')
      sonda.style.color = 'var(--estrela)'
      document.body.append(sonda)
      const estrela = getComputedStyle(sonda).color
      sonda.remove()
      const letras = [...document.querySelectorAll('#opcoes .lerOpt[data-certo="1"] .lerLetra')]
      return {
        estrela,
        repouso: letras.map((l) => getComputedStyle(l).backgroundColor),
      }
    })
    expect(new Set(cores.repouso).size, 'letras apagadas antes de responder').toBe(1)
    expect(cores.repouso[0]).not.toBe(cores.estrela)

    const certo = page.locator('#opcoes .lerOpt[data-certo="1"]')
    await certo.click()

    // botão marcado como certo (visto) e todas as letras acesas com a cor da estrela
    await expect(certo).toHaveClass(/ok/)
    const letras = certo.locator('.lerLetra')
    await expect(letras).toHaveCount(r.alvo.length)
    const acesas = await letras.evaluateAll((els) =>
      els.map((e) => getComputedStyle(e).backgroundColor),
    )
    for (let i = 0; i < acesas.length; i++) {
      expect(acesas[i], `letra ${i + 1} de ${r.alvo} acesa`).toBe(cores.estrela)
    }

    // a dica (se estava visível) sai; legenda, #vivo e voz dizem a palavra
    await expect(page.locator('#cena .lerDica')).toHaveCount(0)
    const msg = okPT(r.alvo)
    await expect(page.locator('#legenda')).toHaveText(msg)
    await expect(page.locator('#vivo')).toHaveText(msg)
    expect((await falado(page)).join(' | ')).toContain(msg)

    // a ronda fecha sozinha: chega uma ronda nova com outra palavra-alvo
    await expect(page.locator('#opcoes .lerOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    await expect(page.locator('#opcoes .lerOpt')).toHaveCount(2)
    await expect(page.locator('#cena .lerAlvo')).toHaveCount(1)
    const nova = await lerRonda(page)
    expect(nova.alvo, 'a palavra-alvo não repete a da ronda anterior').not.toBe(r.alvo)
    await expect(page.locator('#legenda')).toHaveText(pergunta1PT(nova.alvo))
  })

  test('os 4 níveis: 2/3/3/4 opções, legenda sem a palavra nos níveis 2–4 e pares mínimos no 3', async ({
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
    await startGame(page, 'ler')

    const banco = await lerBanco(page, 'pt')
    const doBanco = (alvo: string, n: number) =>
      banco.find((b) => b.n === n && b.ok === alvo)

    // nível 1: 2 opções e a voz diz a palavra
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 1 de 4/)
    const n1 = await lerRonda(page)
    await expect(page.locator('#opcoes .lerOpt')).toHaveCount(2)
    expect(doBanco(n1.alvo, 1), `${n1.alvo} é do nível 1`).toBeTruthy()
    await expect(page.locator('#legenda')).toHaveText(pergunta1PT(n1.alvo))

    // nível 2: 3 opções, sem ouvir a palavra (legenda/#vivo/voz sem a palavra-alvo)
    await abrirNivel(page, 2)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 2 de 4/)
    for (let i = 0; i < 3; i++) {
      const r = await lerRonda(page)
      expect(r.nivel, 'data-nivel da ronda').toBe('2')
      expect(doBanco(r.alvo, 2), `${r.alvo} é do nível 2`).toBeTruthy()
      await expect(page.locator('#opcoes .lerOpt')).toHaveCount(3)
      expect(new Set(nomes(r)).size, `ronda ${i + 1}: palavras distintas`).toBe(3)
      expect(certa(r)).toBe(r.alvo)
      await expect(page.locator('#legenda')).toHaveText(PERGUNTA_PT)
      await expect(page.locator('#vivo')).toHaveText(PERGUNTA_PT)
      const dito = await falado(page)
      expect(dito[dito.length - 1], 'a voz só lê a pergunta').toBe(PERGUNTA_PT)
      expect(
        (await page.locator('#legenda').textContent())?.toLowerCase(),
        `a legenda não pode conter ${r.alvo}`,
      ).not.toContain(r.alvo)
      expect(dito[dito.length - 1].toLowerCase()).not.toContain(r.alvo)
      await acertarEProxima(page, r.alvo)
    }

    // nível 3: pares mínimos — palavras do mesmo tamanho da família (uma letra muda);
    // o cartão e o doc dão como exemplo gato/pato/rato e bola/bolo/bala
    const hamming = (a: string, b: string) => [...a].filter((c, j) => c !== b[j]).length
    await abrirNivel(page, 3)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 3 de 4/)
    for (let i = 0; i < 3; i++) {
      const r = await lerRonda(page)
      expect(r.nivel).toBe('3')
      expect(doBanco(r.alvo, 3), `${r.alvo} é do nível 3`).toBeTruthy()
      await expect(page.locator('#opcoes .lerOpt')).toHaveCount(3)
      expect(certa(r)).toBe(r.alvo)
      for (const o of erradas(r)) {
        expect(o.palavra.length, `${r.alvo}/${o.palavra}: mesmo tamanho`).toBe(r.alvo.length)
      }
      expect(
        erradas(r).some((o) => hamming(r.alvo, o.palavra) === 1),
        `${r.alvo}: pelo menos um distrator é par mínimo (uma letra muda)`,
      ).toBe(true)
      // todas as opções pertencem à mesma família de pares mínimos (nenhuma palavra solta)
      for (const o of r.ops) {
        expect(
          r.ops.some(
            (x) =>
              x.palavra !== o.palavra &&
              x.palavra.length === o.palavra.length &&
              hamming(o.palavra, x.palavra) === 1,
          ),
          `${o.palavra}: tem vizinho mínimo na ronda`,
        ).toBe(true)
      }
      await expect(page.locator('#legenda')).toHaveText(PERGUNTA_PT)
      await acertarEProxima(page, r.alvo)
    }

    // nível 4: 4 opções, palavras com dígrafos e 5–6 letras
    await abrirNivel(page, 4)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 4 de 4/)
    for (let i = 0; i < 2; i++) {
      const r = await lerRonda(page)
      expect(r.nivel).toBe('4')
      expect(doBanco(r.alvo, 4), `${r.alvo} é do nível 4`).toBeTruthy()
      await expect(page.locator('#opcoes .lerOpt')).toHaveCount(4)
      expect(new Set(nomes(r)).size, `ronda ${i + 1}: quatro palavras distintas`).toBe(4)
      expect(certa(r)).toBe(r.alvo)
      expect(r.alvo.length, `${r.alvo}: 5–6 letras`).toBeGreaterThanOrEqual(5)
      expect(r.alvo.length, `${r.alvo}: 5–6 letras`).toBeLessThanOrEqual(6)
      await expect(page.locator('#legenda')).toHaveText(PERGUNTA_PT)
      expect(PERGUNTA_PT.toLowerCase()).not.toContain(r.alvo)
      if (i === 0) await acertarEProxima(page, r.alvo)
    }

    // o banco cumpre o contrato dos quatro níveis
    for (const b of banco) {
      expect(b.ok, `palavra-alvo "${b.ok}" em minúsculas`).toBe(b.ok.toLowerCase())
      expect(b.ops, `${b.ok}: a opção certa está nas opções`).toContain(b.ok)
      expect(new Set(b.ops).size, `${b.ok}: opções distintas`).toBe(b.ops.length)
      expect(b.ops, `${b.ok}: só uma opção certa`).toHaveLength(b.n === 1 ? 2 : b.n === 4 ? 4 : 3)
    }
  })

  test('demonstração: #ajuda abre #demo, mostra o erro com a dica e fecha', async ({ page }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'ler')
    const r = await lerRonda(page)
    const banco = await lerBanco(page, 'pt')

    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    // a demonstração desenha a imagem grande e as duas palavras do nível 1
    await expect(page.locator('#demoCena .lerAlvo')).toHaveCount(1)
    await expect(page.locator('#demoCena .lerOpt')).toHaveCount(2)
    const demoAlvo = (await page
      .locator('#demoCena .lerAlvo')
      .getAttribute('data-palavra')) as string
    const demoLento = lentoDe(banco, { alvo: demoAlvo, nivel: '1', ops: [] })
    const demoCerta = page.locator(`#demoCena .lerOpt[data-palavra="${demoAlvo}"]`)
    const demoErrada = page.locator(`#demoCena .lerOpt:not([data-palavra="${demoAlvo}"])`)
    await expect(demoCerta).toHaveCount(1)
    await expect(demoErrada).toHaveCount(1)
    await expect(page.locator('#demoLegenda')).toContainText(
      'Lê e escolhe a palavra que está na imagem.',
    )

    // primeiro uma opção errada (cruz) com a leitura devagar, depois a certa
    await expect(demoErrada).toHaveClass(/no/, { timeout: 5000 })
    await expect(page.locator('#demoCena .lerDica')).toHaveCount(1)
    await expect(page.locator('#demoCena .lerDica')).toHaveText(demoLento)
    await expect(page.locator('#demoLegenda')).toContainText(dicaPT(demoLento))
    await expect(demoCerta).toHaveClass(/ok/, { timeout: 5000 })
    await expect(demoCerta.locator('.lerLetra')).toHaveCount(demoAlvo.length)

    // a voz canta a pergunta, a dica e a confirmação
    const dito = (await falado(page)).join(' | ')
    expect(dito).toContain(pergunta1PT(demoAlvo))
    expect(dito).toContain(dicaPT(demoLento))
    expect(dito).toContain(okPT(demoAlvo))

    // fechar volta ao jogo com a ronda inteira
    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#cena .lerAlvo')).toHaveAttribute('data-palavra', r.alvo)
    await expect(page.locator('#opcoes .lerOpt')).toHaveCount(2)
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
    await expect(page.locator('#entrada a[href="#ler"]')).toContainText('Read and Choose')

    await startGame(page, 'ler')
    await expect(page.locator('#jogoTitulo')).toHaveText('Read and Choose')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Level 1 of 4/)

    const r = await lerRonda(page)
    expect(r.ops).toHaveLength(2)
    const pergunta = `Read and choose the word in the picture. ${cap(r.alvo)}.`
    await expect(page.locator('#legenda')).toHaveText(pergunta)
    await expect(page.locator('#vivo')).toHaveText(pergunta)
    expect((await falado(page)).join(' | ')).toContain(pergunta)

    for (const o of r.ops) {
      await expect(page.locator(`#opcoes .lerOpt[data-palavra="${o.palavra}"]`)).toHaveAttribute(
        'aria-label',
        o.palavra,
      )
      expect(o.palavra).toBe(o.palavra.toLowerCase())
    }

    // resposta errada em inglês
    const banco = await lerBanco(page, 'en')
    const lento = lentoDe(banco, r)
    const errada = erradas(r)[0].palavra
    const errado = page.locator(`#opcoes .lerOpt[data-palavra="${errada}"]`)
    await errado.click()
    await expect(errado).toBeDisabled()
    const dica = `Nearly. Read it slowly: ${lento}.`
    await expect(page.locator('#legenda')).toHaveText(dica)
    await expect(page.locator('#vivo')).toHaveText(dica)
    expect((await falado(page)).join(' | ')).toContain(dica)

    // resposta certa em inglês
    await page.locator('#opcoes .lerOpt[data-certo="1"]').click()
    const ok = `Well done! ${cap(r.alvo)}.`
    await expect(page.locator('#legenda')).toHaveText(ok)
    await expect(page.locator('#vivo')).toHaveText(ok)
    expect((await falado(page)).join(' | ')).toContain(ok)

    // instruções dos níveis em inglês no painel do nível
    await expect(page.locator('#opcoes .lerOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    await longPress(page, page.locator('#nivel'))
    await expect(page.locator('#nivelPainel')).toBeVisible()
    await expect(page.locator('#nivelJogo')).toContainText('Read and Choose')
    await expect(page.locator('#nivelLista button')).toHaveCount(4)
    await expect(page.locator('#nivelLista button').first()).toContainText(
      '2 very different words, with the word spoken',
    )
    await expect(page.locator('#nivelLista button').nth(2)).toContainText(
      'Minimal pairs: cat, hat, bat',
    )
    await expect(page.locator('#nivelLista button').nth(3)).toContainText(
      'Words with digraphs and 5–6 letters',
    )
    await page.keyboard.press('Escape')
    await expect(page.locator('#nivelPainel')).toBeHidden()
  })

  test('teclado: focar uma opção e responder com Enter e com Espaço', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'ler')

    // Enter na opção certa
    const r = await lerRonda(page)
    const certo = page.locator('#opcoes .lerOpt[data-certo="1"]')
    await certo.focus()
    await expect(certo).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(certo).toHaveClass(/ok/)
    await expect(page.locator('#legenda')).toHaveText(okPT(r.alvo))

    // nova ronda: Espaço numa opção errada
    await expect(page.locator('#opcoes .lerOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    const banco = await lerBanco(page, 'pt')
    const nova = await lerRonda(page)
    const errada = erradas(nova)[0].palavra
    const errado = page.locator(`#opcoes .lerOpt[data-palavra="${errada}"]`)
    await errado.focus()
    await expect(errado).toBeFocused()
    await page.keyboard.press(' ')
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#cena .lerDica')).toHaveCount(1)
    await expect(page.locator('#legenda')).toHaveText(dicaPT(lentoDe(banco, nova)))
  })
})

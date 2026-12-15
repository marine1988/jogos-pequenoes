import { expect, test, type Page } from '@playwright/test'
import { falado, gotoHome, longPress, startGame, stubVoz } from './helpers'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Ronda de Qual Falta?: fila de números com um «?» e três opções de número. */
type Op = { n: number; certo: boolean; label: string; texto: string; tag: string }
type Ronda = {
  nivel: string
  miss: number
  resposta: number
  /** data-n de cada cartão da fila (null no cartão do «?»). */
  cartoes: (number | null)[]
  /** texto visível de cada cartão da fila. */
  texto: string[]
  /** índices dos cartões com classe faltaVazia (deve ser só o do «?»). */
  vazias: number[]
  label: string
  role: string | null
  ok: boolean
  ops: Op[]
}

type Sequencia = { nums: number[]; miss: number }

/** Lê a ronda atual direto do DOM (fila e opções são da mesma ronda). */
async function lerRonda(page: Page): Promise<Ronda> {
  return page.evaluate(() => {
    const fila = document.querySelector('#cena .faltaFila')
    const cartoes = [...(fila?.querySelectorAll('.faltaCard') ?? [])]
    const ops = [...document.querySelectorAll('#opcoes .faltaOpt')]
    return {
      nivel: fila?.getAttribute('data-nivel') ?? '',
      miss: Number(fila?.getAttribute('data-miss') ?? '-1'),
      resposta: Number(fila?.getAttribute('data-resposta') ?? '0'),
      cartoes: cartoes.map((c) => (c.getAttribute('data-n') === null ? null : Number(c.getAttribute('data-n')))),
      texto: cartoes.map((c) => (c.textContent ?? '').trim()),
      vazias: cartoes
        .map((c, i) => (c.classList.contains('faltaVazia') ? i : -1))
        .filter((i) => i >= 0),
      label: fila?.getAttribute('aria-label') ?? '',
      role: fila?.getAttribute('role') ?? null,
      ok: fila?.classList.contains('ok') ?? false,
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

/** Os cinco bancos de sequências do jogo (o próprio `FALTA_BANCO` da app). */
async function lerBanco(page: Page): Promise<Sequencia[][]> {
  return page.evaluate(() => (0, eval)('FALTA_BANCO') as Sequencia[][])
}

/**
 * Frase dita pela voz para a sequência, igual a `faltaFrase()` do app:
 * «Um, dois… quatro, cinco.» — com pausa no espaço e um espaço depois da pausa.
 */
function fraseDe(nums: number[], miss: number, NUM: string[]): string {
  let s = cap(NUM[nums[0]])
  for (let i = 1; i < nums.length; i++) {
    if (i === miss) s += '…'
    else s += (i === miss + 1 ? ' ' : ', ') + NUM[nums[i]]
  }
  return s + '.'
}

/** Números da fila com o espaço preenchido pela resposta (data-resposta). */
function numerosDe(r: Ronda): number[] {
  return r.cartoes.map((x, i) => (i === r.miss ? r.resposta : (x as number)))
}

/** Mensagens de erro (legenda/aria-live/voz) para uma ronda, em PT ou EN. */
function erroDe(r: Ronda, NUM: string[], en: boolean): { dica: string; fala: string } {
  const nums = numerosDe(r)
  const frase = fraseDe(nums, r.miss, NUM)
  const a = nums[r.miss - 1]
  const b = nums[r.miss + 1]
  return en
    ? {
        dica: `The missing number is between ${a} and ${b}.`,
        fala: `Listen again: ${frase} The missing number is between ${NUM[a]} and ${NUM[b]}.`,
      }
    : {
        dica: `O número que falta está entre ${a} e ${b}.`,
        fala: `Ouve outra vez: ${frase} O número que falta está entre o ${NUM[a]} e o ${NUM[b]}.`,
      }
}

/** Confirmação da resposta certa. */
const okDe = (r: Ronda, NUM: string[], en: boolean): string =>
  en ? `The missing number was ${NUM[r.resposta]}.` : `Faltava o ${NUM[r.resposta]}.`

const promptDe = (r: Ronda, NUM: string[], en: boolean): string =>
  fraseDe(numerosDe(r), r.miss, NUM) + (en ? " What's missing?" : ' Qual falta?')

/** Passo único (e não nulo) da progressão aritmética da fila. */
function passoDe(nums: number[]): number {
  const d = nums[1] - nums[0]
  for (let i = 2; i < nums.length; i++) {
    expect(nums[i] - nums[i - 1], `passo no cartão ${i} de [${nums.join(', ')}]`).toBe(d)
  }
  return d
}

/**
 * Verifica a estrutura de uma ronda: fila com um só «?» interior, progressão aritmética
 * coerente com o nível, três opções distintas com uma só certa (que é o número do espaço).
 * Devolve os números da fila já com o espaço preenchido.
 */
function verificarRonda(r: Ronda, NUM: string[], nivel: number): number[] {
  const nums = numerosDe(r)

  // a fila: 4 ou 5 cartões, um único «?» sempre interior
  expect(nums.length, 'a fila tem 4 ou 5 cartões').toBeGreaterThanOrEqual(4)
  expect(nums.length, 'a fila tem 4 ou 5 cartões').toBeLessThanOrEqual(5)
  expect(r.vazias, 'um único cartão «?» (faltaVazia)').toEqual([r.miss])
  expect(r.miss, 'o «?» nunca é o primeiro cartão').toBeGreaterThanOrEqual(1)
  expect(r.miss, 'o «?» nunca é o último cartão').toBeLessThanOrEqual(nums.length - 2)
  for (let i = 0; i < nums.length; i++) {
    if (i === r.miss) {
      expect(r.cartoes[i], 'o cartão do espaço não tem data-n').toBeNull()
      expect(r.texto[i], 'o cartão do espaço mostra «?»').toBe('?')
    } else {
      expect(r.cartoes[i], `data-n do cartão ${i}`).toBe(nums[i])
      expect(r.texto[i], `algarismo visível do cartão ${i}`).toBe(String(nums[i]))
      expect(r.texto[i], `o cartão ${i} não é um «?»`).not.toBe('?')
    }
  }

  // progressão aritmética sem repetições: a resposta é o termo que falta
  const d = passoDe(nums)
  expect(d, 'a sequência não pode ter passo zero').not.toBe(0)
  expect(nums[r.miss], 'a resposta é o termo que falta').toBe(r.resposta)

  // regras do nível
  const [lo, hi] = nivel === 1 ? [1, 5] : nivel === 2 ? [1, 10] : nivel === 3 ? [1, 20] : nivel === 4 ? [1, 10] : [2, 50]
  for (const n of nums) {
    expect(n, `número ${n} dentro do nível ${nivel}`).toBeGreaterThanOrEqual(lo)
    expect(n, `número ${n} dentro do nível ${nivel}`).toBeLessThanOrEqual(hi)
  }
  if (nivel <= 3) expect(d, `nível ${nivel}: contar para a frente de 1 em 1`).toBe(1)
  if (nivel === 4) expect(d, 'nível 4: contar para trás de 1 em 1').toBe(-1)
  if (nivel === 5) {
    expect([2, 5, 10], 'nível 5: saltos de 2, 5 ou 10').toContain(d)
    const max = d === 2 ? 20 : d === 5 ? 30 : 50
    const min = d === 10 ? 10 : d === 5 ? 5 : 2
    for (const n of nums) {
      expect(n, `salto de ${d}: múltiplo de ${d}`).toBe(n - (n % d))
      expect(n, `salto de ${d}: mínimo ${min}`).toBeGreaterThanOrEqual(min)
      expect(n, `salto de ${d}: máximo ${max}`).toBeLessThanOrEqual(max)
    }
  }

  // a fila é uma imagem para leitores de ecrã, com os números e o «?»
  expect(r.role, 'a fila tem role=img').toBe('img')
  expect(r.nivel, 'data-nivel da fila').toBe(String(nivel))
  expect(r.label, 'nome acessível da fila').toBe(
    r.cartoes.map((x, i) => (i === r.miss ? '?' : String(x))).join(', '),
  )
  expect(r.ok, 'a fila ainda não foi respondida').toBe(false)

  // três opções: botões com número distinto, um só certo, exatamente o número do «?»
  expect(r.ops, 'três opções').toHaveLength(3)
  expect(new Set(r.ops.map((o) => o.n)).size, 'os três números são distintos').toBe(3)
  const certas = r.ops.filter((o) => o.certo)
  expect(certas, 'uma única opção certa').toHaveLength(1)
  expect(certas[0].n, 'a opção certa é o número que falta').toBe(r.resposta)
  for (const o of r.ops) {
    expect(o.tag, `a opção ${o.n} é um botão`).toBe('BUTTON')
    expect(o.label, `nome acessível da opção ${o.n}`).toBe(`${o.n}, ${NUM[o.n]}`)
    expect(o.texto, `algarismo visível da opção ${o.n}`).toBe(String(o.n))
  }
  return nums
}

/** Abre o painel rápido do nível (toque longo nas bolinhas) e escolhe um dos cinco níveis. */
async function abrirNivel(page: Page, nivel: number): Promise<void> {
  await longPress(page, page.locator('#nivel'))
  await expect(page.locator('#nivelPainel')).toBeVisible()
  await expect(page.locator('#nivelLista button')).toHaveCount(5)
  await page.locator('#nivelLista button').nth(nivel - 1).click()
  await expect(page.locator('#nivelPainel')).toBeHidden()
}

/** Responde certo e espera que chegue a ronda seguinte (com fila diferente). */
async function acertarEProxima(page: Page): Promise<void> {
  const antes = await page.locator('#cena .faltaFila').getAttribute('aria-label')
  await page.locator('#opcoes .faltaOpt[data-certo="1"]').click()
  await expect(page.locator('#opcoes .faltaOpt.ok')).toHaveCount(0, { timeout: 15_000 })
  await expect(page.locator('#cena .faltaFila')).not.toHaveAttribute('aria-label', antes ?? '', {
    timeout: 15_000,
  })
}

test.describe('Qual Falta?', () => {
  test('abre pelo menu em PT: fila com números e «?», pergunta, #vivo e 3 opções ≥44 px', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await expect(page.locator('#entrada a[href="#falta"]')).toContainText('Qual Falta?')
    await startGame(page, 'falta')

    await expect(page.locator('#jogoTitulo')).toHaveText('Qual Falta?')
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 1 de 5/)
    await expect(page.locator('#opcoes')).toHaveClass(/faltaOps/)
    await expect(page.locator('#opcoes')).toHaveAttribute('data-n', '3')

    const NUM = await lerNum(page, 'pt')
    const r = await lerRonda(page)
    const nums = verificarRonda(r, NUM, 1)

    // a fila está no palco, com n algarismos e um «?» no meio
    const fila = page.locator('#cena .faltaFila')
    await expect(fila).toBeVisible()
    await expect(fila.locator('.faltaCard')).toHaveCount(nums.length)
    await expect(fila.locator('.faltaCard.faltaVazia')).toHaveCount(1)
    await expect(fila.locator('.faltaCard.faltaVazia')).toHaveText('?')
    await expect(fila).toHaveAttribute('aria-label', r.label)
    await expect(page.locator('#cena .faltaDica')).toHaveCount(0)

    // pergunta na legenda, na região aria-live e na voz
    const prompt = promptDe(r, NUM, false)
    expect(prompt).toMatch(/\. Qual falta\?$/)
    await expect(page.locator('#legenda')).toHaveText(prompt)
    await expect(page.locator('#vivo')).toHaveText(prompt)
    expect((await falado(page)).join(' | ')).toContain(prompt)

    // alvos ≥44 px (esperar que a animação de entrada das cartas assente)
    await page.waitForTimeout(900)
    for (const o of r.ops) {
      const caixa = await page.locator(`#opcoes .faltaOpt[data-n="${o.n}"]`).boundingBox()
      expect(caixa?.width ?? 0, `largura da opção ${o.n}`).toBeGreaterThanOrEqual(44)
      expect(caixa?.height ?? 0, `altura da opção ${o.n}`).toBeGreaterThanOrEqual(44)
    }
  })

  test('resposta errada desativa a opção e dá a dica entre os dois vizinhos', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'falta')

    const NUM = await lerNum(page, 'pt')
    const r = await lerRonda(page)
    const nums = verificarRonda(r, NUM, 1)
    const errada = r.ops.find((o) => !o.certo)!
    const errado = page.locator(`#opcoes .faltaOpt[data-n="${errada.n}"]`)
    await errado.click()

    // a opção errada ganha a cruz e fica desativada; a certa continua disponível
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#opcoes .faltaOpt.no')).toHaveCount(1)
    await expect(page.locator('#opcoes .faltaOpt.ok')).toHaveCount(0)
    await expect(page.locator('#opcoes .faltaOpt')).toHaveCount(3)
    await expect(page.locator('#opcoes .faltaOpt[data-certo="1"]')).toBeEnabled()
    await expect(page.locator('#opcoes .faltaOpt[data-certo="0"]:not(.no)')).toHaveCount(1)

    // a fila continua com o «?» (errar não preenche nada)
    await expect(page.locator('#cena .faltaFila .faltaVazia')).toHaveText('?')
    await expect(page.locator('#cena .faltaFila')).not.toHaveClass(/\bok\b/)

    // dica à vista no palco: entre os vizinhos do espaço
    const { dica, fala } = erroDe(r, NUM, false)
    const dicaEl = page.locator('#cena .faltaDica')
    await expect(dicaEl).toHaveCount(1)
    await expect(dicaEl).toHaveAttribute('data-antes', String(nums[r.miss - 1]))
    await expect(dicaEl).toHaveAttribute('data-depois', String(nums[r.miss + 1]))
    expect(dica).toMatch(/^O número que falta está entre \d+ e \d+\.$/)
    await expect(dicaEl).toHaveText(dica)

    // dica na legenda, na região aria-live e na voz (com a sequência repetida)
    await expect(page.locator('#legenda')).toHaveText(fala)
    await expect(page.locator('#vivo')).toHaveText(fala)
    expect((await falado(page)).join(' | ')).toContain(fala)

    // voltar a tocar na opção desativada não faz nada
    const antes = (await falado(page)).length
    await errado.click({ force: true })
    await page.waitForTimeout(300)
    expect((await falado(page)).length, 'a opção desativada não volta a falar').toBe(antes)
    await expect(page.locator('#opcoes .faltaOpt.no')).toHaveCount(1)
    await expect(page.locator('#cena .faltaDica')).toHaveCount(1)
    await expect(page.locator('#legenda')).toHaveText(fala)
  })

  test('resposta certa preenche o «?», fecha a ronda e a seguinte é outra sequência', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'falta')

    const NUM = await lerNum(page, 'pt')
    const r = await lerRonda(page)
    const nums = verificarRonda(r, NUM, 1)
    const labelAntigo = r.label

    // primeiro uma resposta errada: fica a dica à vista
    await page.locator('#opcoes .faltaOpt[data-certo="0"]').first().click()
    await expect(page.locator('#cena .faltaDica')).toHaveCount(1)

    // a certa: botão com visto, o «?» passa a mostrar o número e ganha o visto
    const certo = page.locator('#opcoes .faltaOpt[data-certo="1"]')
    await certo.click()
    await expect(certo).toHaveClass(/ok/)
    const fila = page.locator('#cena .faltaFila')
    await expect(fila).toHaveClass(/\bok\b/)
    const vazia = fila.locator('.faltaCard.faltaVazia')
    await expect(vazia).toHaveText(String(r.resposta))
    await expect(vazia).toHaveAttribute('data-n', String(r.resposta))
    await expect(vazia).toHaveClass(/ok/)
    await expect(fila.locator('.faltaCard.ok')).toHaveCount(1)
    await expect(fila).toHaveAttribute('aria-label', nums.join(', '))
    await expect(fila).not.toHaveAttribute('aria-label', labelAntigo)
    await expect(page.locator('#cena .faltaDica')).toHaveCount(0)

    // confirmação na legenda, aria-live e voz
    const ok = okDe(r, NUM, false)
    expect(ok).toBe(`Faltava o ${NUM[r.resposta]}.`)
    await expect(page.locator('#legenda')).toHaveText(ok)
    await expect(page.locator('#vivo')).toHaveText(ok)
    expect((await falado(page)).join(' | ')).toContain(ok)

    // a ronda fecha sozinha: chega outra sequência (nunca a mesma) por responder
    await expect(page.locator('#opcoes .faltaOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    await expect(fila).not.toHaveClass(/\bok\b/)
    await expect(page.locator('#cena .faltaDica')).toHaveCount(0)
    const nova = await lerRonda(page)
    verificarRonda(nova, NUM, 1)
    expect(nova.label, 'a sequência não repete a ronda anterior').not.toBe(labelAntigo)
    await expect(page.locator('#legenda')).toHaveText(promptDe(nova, NUM, false))
  })

  test('os 5 níveis: 1–5, 1–10, 1–20, para trás e saltos de 2, 5 e 10', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'falta')

    const NUM = await lerNum(page, 'pt')

    // o banco de cada nível: sequências de 4–5 termos, progressão aritmética, espaço interior,
    // e cada sequência aparece uma só vez (chave números@posição do «?»)
    const banco = await lerBanco(page)
    expect(banco, 'um banco por nível').toHaveLength(5)
    expect(
      banco.map((b) => b.length),
      'tamanho de cada banco',
    ).toEqual([7, 32, 82, 32, 51])
    banco.forEach((seqs, li) => {
      const nivel = li + 1
      const chaves = new Set<string>()
      for (const s of seqs) {
        expect(s.nums.length, `nível ${nivel}: 4 ou 5 termos`).toBeGreaterThanOrEqual(4)
        expect(s.nums.length, `nível ${nivel}: 4 ou 5 termos`).toBeLessThanOrEqual(5)
        expect(s.miss, `nível ${nivel}: «?» interior`).toBeGreaterThanOrEqual(1)
        expect(s.miss, `nível ${nivel}: «?» interior`).toBeLessThanOrEqual(s.nums.length - 2)
        const d = passoDe(s.nums)
        expect(d, `nível ${nivel}: passo não nulo`).not.toBe(0)
        if (nivel <= 3) expect(d).toBe(1)
        if (nivel === 4) expect(d).toBe(-1)
        if (nivel === 5) expect([2, 5, 10]).toContain(d)
        chaves.add(`${s.nums.join('-')}@${s.miss}`)
      }
      expect(chaves.size, `nível ${nivel}: sem sequências repetidas`).toBe(seqs.length)
      expect(new Set(seqs.map((s) => s.nums.length)), `nível ${nivel}: filas de 4 e de 5`).toEqual(
        new Set([4, 5]),
      )
    })

    // o nível 5 tem os três saltos: 2 (até 20), 5 (até 30) e 10 (até 50)
    const porPasso = new Map<number, Sequencia[]>()
    for (const s of banco[4]) {
      const d = s.nums[1] - s.nums[0]
      porPasso.set(d, [...(porPasso.get(d) ?? []), s])
    }
    expect([...porPasso.keys()].sort((a, b) => a - b), 'saltos do nível 5').toEqual([2, 5, 10])
    expect(porPasso.get(2)!, 'sequências de 2 em 2').toHaveLength(32)
    expect(porPasso.get(5)!, 'sequências de 5 em 5').toHaveLength(12)
    expect(porPasso.get(10)!, 'sequências de 10 em 10').toHaveLength(7)
    for (const [d, max] of [
      [2, 20],
      [5, 30],
      [10, 50],
    ] as const) {
      for (const s of porPasso.get(d)!) {
        expect(Math.min(...s.nums), `salto de ${d}: mínimo`).toBeGreaterThanOrEqual(d === 2 ? 2 : d)
        expect(Math.max(...s.nums), `salto de ${d}: máximo`).toBeLessThanOrEqual(max)
      }
    }

    // os cinco níveis no painel rápido, pela ordem e com o texto de cada um
    await longPress(page, page.locator('#nivel'))
    await expect(page.locator('#nivelPainel')).toBeVisible()
    await expect(page.locator('#nivelJogo')).toContainText('Qual Falta?')
    const botoes = page.locator('#nivelLista button')
    await expect(botoes).toHaveCount(5)
    await expect(botoes).toContainText([
      '1 a 5, a contar para a frente',
      '1 a 10, a contar para a frente',
      '1 a 20, a contar para a frente',
      'Contagem para trás, de 10 a 1',
      'Saltos de 2, 5 e 10, até 50',
    ])
    await page.keyboard.press('Escape')
    await expect(page.locator('#nivelPainel')).toBeHidden()

    // níveis 1 a 4: uma ronda de cada (abrir um nível já sorteia uma ronda nova)
    for (const nivel of [1, 2, 3, 4]) {
      await abrirNivel(page, nivel)
      await expect(page.locator('#nivel')).toHaveAttribute('aria-label', new RegExp(`^Nível ${nivel} de 5`))
      const r = await lerRonda(page)
      verificarRonda(r, NUM, nivel)
    }

    // nível 5: várias rondas, todas do banco dos saltos (o passo fica dentro de {2, 5, 10})
    await abrirNivel(page, 5)
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Nível 5 de 5/)
    const passos: number[] = []
    const chaves5 = new Set(banco[4].map((s) => `${s.nums.join('-')}@${s.miss}`))
    for (let i = 0; i < 5; i++) {
      const r = await lerRonda(page)
      const nums = verificarRonda(r, NUM, 5)
      const d = nums[1] - nums[0]
      expect([2, 5, 10], `salto da ronda ${i + 1}`).toContain(d)
      expect(chaves5.has(`${nums.join('-')}@${r.miss}`), 'a ronda sai do banco do nível 5').toBe(true)
      passos.push(d)
      if (i < 4) await acertarEProxima(page)
    }
    expect(passos, 'o nível 5 só usa saltos de 2, 5 ou 10').toHaveLength(5)
    for (const d of passos) expect([2, 5, 10], `salto ${d}`).toContain(d)
  })

  test('demonstração: #ajuda abre #demo, mostra erro com dica e acerto, e fecha', async ({
    page,
  }) => {
    const erros: string[] = []
    page.on('pageerror', (e) => erros.push(e.message))
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'falta')
    const r = await lerRonda(page)

    // nível 1: demonstra 1, 2, ?, 4, 5 (o espaço é o 3), com uma resposta errada e a certa
    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    const filaDemo = page.locator('#demoCena .faltaFila')
    await expect(filaDemo).toHaveCount(1)
    await expect(filaDemo).toHaveAttribute('data-nivel', '1')
    await expect(filaDemo).toHaveAttribute('aria-label', '1, 2, ?, 4, 5')
    await expect(filaDemo.locator('.faltaCard')).toHaveCount(5)
    await expect(filaDemo.locator('.faltaVazia')).toHaveText('?')
    const opsDemo = page.locator('#demoCena .faltaOpt')
    await expect(opsDemo).toHaveCount(3)
    await expect(page.locator('#demoCena .faltaOpt[data-certo="1"]')).toHaveAttribute('data-n', '3')
    await expect(page.locator('#demoLegenda')).toHaveText('Um, dois… quatro, cinco. Qual falta?')

    // erro: carta com cruz e dica entre os vizinhos (2 e 4)
    await expect(page.locator('#demoCena .faltaOpt.no')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoCena .faltaOpt.no')).toHaveAttribute('data-certo', '0')
    const dicaDemo = page.locator('#demoCena .faltaDica')
    await expect(dicaDemo).toHaveCount(1)
    await expect(dicaDemo).toHaveAttribute('data-antes', '2')
    await expect(dicaDemo).toHaveAttribute('data-depois', '4')
    await expect(dicaDemo).toHaveText('O número que falta está entre 2 e 4.')
    await expect(page.locator('#demoLegenda')).toHaveText(
      'Ouve outra vez: Um, dois… quatro, cinco. O número que falta está entre o dois e o quatro.',
    )

    // acerto: o «?» passa a 3 com visto, a dica sai e a voz confirma
    await expect(page.locator('#demoCena .faltaOpt.ok')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoCena .faltaOpt.ok')).toHaveAttribute('data-n', '3')
    await expect(page.locator('#demoCena .faltaDica')).toHaveCount(0)
    await expect(filaDemo).toHaveClass(/\bok\b/)
    await expect(filaDemo.locator('.faltaVazia')).toHaveText('3')
    await expect(filaDemo).toHaveAttribute('aria-label', '1, 2, 3, 4, 5')
    await expect(page.locator('#demoLegenda')).toHaveText('Faltava o três.')

    const dito = (await falado(page)).join(' | ')
    expect(dito).toContain('Um, dois… quatro, cinco. Qual falta?')
    expect(dito).toContain(
      'Ouve outra vez: Um, dois… quatro, cinco. O número que falta está entre o dois e o quatro.',
    )
    expect(dito).toContain('Faltava o três.')

    // fechar volta ao jogo com a ronda inteira por responder
    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#cena .faltaFila')).toHaveAttribute('aria-label', r.label)
    await expect(page.locator('#opcoes .faltaOpt')).toHaveCount(3)

    // nível 5: demonstra o salto de 2 (2, 4, ?, 8, 10)
    await abrirNivel(page, 5)
    await page.locator('#ajuda').click()
    await expect(page.locator('#demo')).toBeVisible()
    await expect(page.locator('#demoCena .faltaFila')).toHaveAttribute('data-nivel', '5')
    await expect(page.locator('#demoCena .faltaFila')).toHaveAttribute('aria-label', '2, 4, ?, 8, 10')
    await expect(page.locator('#demoCena .faltaOpt[data-certo="1"]')).toHaveAttribute('data-n', '6')
    await expect(page.locator('#demoLegenda')).toHaveText('Dois, quatro… oito, dez. Qual falta?')
    await expect(page.locator('#demoCena .faltaOpt.no')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoCena .faltaDica')).toHaveText('O número que falta está entre 4 e 8.')
    await expect(page.locator('#demoCena .faltaOpt.ok')).toHaveCount(1, { timeout: 5000 })
    await expect(page.locator('#demoLegenda')).toHaveText('Faltava o seis.')

    const dito5 = (await falado(page)).join(' | ')
    expect(dito5).toContain('Dois, quatro… oito, dez. Qual falta?')
    expect(dito5).toContain('Faltava o seis.')

    await page.locator('#demoFechar').click()
    await expect(page.locator('#demo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#cena .faltaFila')).toHaveAttribute('data-nivel', '5')
    await expect(page.locator('#opcoes .faltaOpt')).toHaveCount(3)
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
    await expect(page.locator('#entrada a[href="#falta"]')).toContainText("What's Missing?")

    await startGame(page, 'falta')
    await expect(page.locator('#jogoTitulo')).toHaveText("What's Missing?")
    await expect(page.locator('#nivel')).toHaveAttribute('aria-label', /^Level 1 of 5/)

    const NUM = await lerNum(page, 'en')
    const r = await lerRonda(page)
    verificarRonda(r, NUM, 1)

    const prompt = promptDe(r, NUM, true)
    expect(prompt).toMatch(/\. What's missing\?$/)
    await expect(page.locator('#legenda')).toHaveText(prompt)
    await expect(page.locator('#vivo')).toHaveText(prompt)
    expect((await falado(page)).join(' | ')).toContain(prompt)

    // resposta errada em inglês
    const errada = r.ops.find((o) => !o.certo)!
    const errado = page.locator(`#opcoes .faltaOpt[data-n="${errada.n}"]`)
    await errado.click()
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    const { dica, fala } = erroDe(r, NUM, true)
    await expect(page.locator('#cena .faltaDica')).toHaveText(dica)
    await expect(page.locator('#legenda')).toHaveText(fala)
    await expect(page.locator('#vivo')).toHaveText(fala)
    expect((await falado(page)).join(' | ')).toContain(fala)

    // resposta certa em inglês
    await page.locator('#opcoes .faltaOpt[data-certo="1"]').click()
    const ok = okDe(r, NUM, true)
    await expect(page.locator('#opcoes .faltaOpt.ok')).toHaveClass(/ok/)
    await expect(page.locator('#legenda')).toHaveText(ok)
    await expect(page.locator('#vivo')).toHaveText(ok)
    expect((await falado(page)).join(' | ')).toContain(ok)
    await expect(page.locator('#cena .faltaFila .faltaVazia')).toHaveText(String(r.resposta))
    await expect(page.locator('#opcoes .faltaOpt.ok')).toHaveCount(0, { timeout: 15_000 })

    // instruções dos níveis em inglês no painel do nível
    await longPress(page, page.locator('#nivel'))
    await expect(page.locator('#nivelPainel')).toBeVisible()
    await expect(page.locator('#nivelJogo')).toContainText("What's Missing?")
    const botoes = page.locator('#nivelLista button')
    await expect(botoes).toHaveCount(5)
    await expect(botoes).toContainText([
      '1 to 5, counting up',
      '1 to 10, counting up',
      '1 to 20, counting up',
      'Counting back, from 10 to 1',
      'Steps of 2, 5 and 10, up to 50',
    ])
    await page.keyboard.press('Escape')
    await expect(page.locator('#nivelPainel')).toBeHidden()
  })

  test('teclado: responder com Enter e com Espaço', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'falta')

    const NUM = await lerNum(page, 'pt')
    const r = await lerRonda(page)
    verificarRonda(r, NUM, 1)

    // Enter na opção certa
    const certo = page.locator('#opcoes .faltaOpt[data-certo="1"]')
    await certo.focus()
    await expect(certo).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(certo).toHaveClass(/ok/)
    await expect(page.locator('#legenda')).toHaveText(okDe(r, NUM, false))
    await expect(page.locator('#cena .faltaFila .faltaVazia')).toHaveText(String(r.resposta))

    // nova ronda: Espaço numa opção errada
    await expect(page.locator('#opcoes .faltaOpt.ok')).toHaveCount(0, { timeout: 15_000 })
    const nova = await lerRonda(page)
    verificarRonda(nova, NUM, 1)
    const errada = nova.ops.find((o) => !o.certo)!
    const errado = page.locator(`#opcoes .faltaOpt[data-n="${errada.n}"]`)
    await errado.focus()
    await expect(errado).toBeFocused()
    await page.keyboard.press(' ')
    await expect(errado).toHaveClass(/no/)
    await expect(errado).toBeDisabled()
    await expect(page.locator('#cena .faltaDica')).toHaveText(erroDe(nova, NUM, false).dica)
    await expect(page.locator('#legenda')).toHaveText(erroDe(nova, NUM, false).fala)
  })
})

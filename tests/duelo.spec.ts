import { expect, test } from '@playwright/test'
import {
  STATE_KEY,
  abrirDuelo,
  completarOnb,
  falado,
  gotoFirstRun,
  gotoHome,
  lerConta,
  openParents,
  responderDuelo,
  stubVoz,
} from './helpers'

// Um duelo inteiro são 10 perguntas com feedback: cada teste leva mais que os 30 s por omissão.
test.describe.configure({ timeout: 120_000 })

/** Joga um duelo inteiro; `acertos` diz, pergunta a pergunta, se acerta ou falha. */
async function jogarDuelo(page: import('@playwright/test').Page, acertos: boolean[]) {
  const contas: string[] = []
  for (const acertar of acertos) {
    const c = await responderDuelo(page, acertar)
    contas.push(c.texto)
  }
  await expect(page.locator('#dueloFim')).toBeVisible()
  return contas
}

test.describe('Duelo 1v1', () => {
  test('dois jogadores: 5+5 perguntas, turnos e vencedor anunciado por voz', async ({ page }) => {
    await stubVoz(page)
    await gotoFirstRun(page)
    await completarOnb(page, { nomes: ['Xavier', 'Maria'], sexos: ['m', 'f'], faixa: '7+' })
    await abrirDuelo(page)

    // turno do Xavier, com a pergunta e três opções
    await expect(page.locator('#dueloQuem')).toHaveText('Vez do Xavier')
    await expect(page.locator('#dueloPasso')).toHaveText('Pergunta 1 de 5')
    await expect(page.locator('#dueloOpcoes button')).toHaveCount(3)
    await expect(page.locator('#vivo')).toContainText('Vez do Xavier')

    // o placar mostra os dois jogadores
    await expect(page.locator('#dueloPlacar .placarItem')).toHaveCount(2)
    await expect(page.locator('#dueloPlacar')).toContainText('Xavier')
    await expect(page.locator('#dueloPlacar')).toContainText('Maria')

    // Xavier acerta as cinco
    for (let i = 1; i <= 5; i++) {
      await expect(page.locator('#dueloPasso')).toHaveText(`Pergunta ${i} de 5`)
      await responderDuelo(page, true)
    }

    // passa a vez, com o artigo certo para a Maria
    await expect(page.locator('#dueloQuem')).toHaveText('Vez da Maria')
    await expect(page.locator('#dueloPasso')).toHaveText('Pergunta 1 de 5')
    await expect(page.locator('#dueloPlacar .placarItem').first()).toContainText('5')

    // Maria acerta três e falha duas
    for (let i = 1; i <= 5; i++) await responderDuelo(page, i <= 3)

    // resultado
    await expect(page.locator('#dueloFim')).toBeVisible()
    await expect(page.locator('#dueloFimTitulo')).toHaveText('O Xavier ganhou!')
    await expect(page.locator('#dueloPlacarFim')).toContainText('5/5')
    await expect(page.locator('#dueloPlacarFim')).toContainText('3/5')
    await expect(page.locator('#dueloPlacarFim .placarLado.venceu')).toHaveCount(1)

    // a voz disse o nome do vencedor e deu feedback das respostas
    const dito = (await falado(page)).join(' | ')
    expect(dito, 'o vencedor tem de ser anunciado em voz alta').toContain('Xavier ganhou')
    expect(dito).toContain('Muito bem, Xavier!')
    expect(dito).toMatch(/A resposta certa era/)
    // e o mesmo texto fica na região aria-live
    await expect(page.locator('#vivo')).toHaveText('O Xavier ganhou!')

    // o resultado fica no progresso local, por jogador
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players[0].duelos).toHaveLength(1)
    expect(estado.players[0].duelos[0]).toMatchObject({ pontos: 5, rival: 'Maria', venceu: true })
    expect(estado.players[1].duelos[0]).toMatchObject({ pontos: 3, rival: 'Xavier', venceu: false })

    // o painel dos pais mostra o último duelo depois de voltar a abrir a app
    await page.goto('/', { waitUntil: 'load' })
    await openParents(page)
    await expect(page.locator('#dueloHist')).toHaveText('Último duelo: Xavier 5 – Maria 3.')
  })

  test('empate: anúncio "Empate!" e sem confetes com movimento reduzido', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await stubVoz(page)
    await gotoFirstRun(page)
    await completarOnb(page, { nomes: ['Xavier', 'Maria'], sexos: ['m', 'f'] })
    await abrirDuelo(page)

    // três certas para cada lado
    await jogarDuelo(page, [true, true, true, false, false, true, true, true, false, false])

    await expect(page.locator('#dueloFimTitulo')).toHaveText('Empate!')
    await expect(page.locator('#dueloPlacarFim')).toContainText('3/5')
    expect((await falado(page)).join(' | ')).toContain('Empate!')
    await expect(page.locator('#vivo')).toHaveText('Empate!')
    // não há vencedor marcado
    await expect(page.locator('#dueloPlacarFim .placarLado.venceu')).toHaveCount(0)

    // com prefers-reduced-motion não se desenha nada na tela dos confetes
    const pintado = await page.evaluate(() => {
      const c = document.getElementById('festa') as HTMLCanvasElement
      const ctx = c.getContext('2d')
      if (!ctx) return false
      const d = ctx.getImageData(0, 0, Math.min(64, c.width), Math.min(64, c.height)).data
      return Array.from(d).some((v) => v !== 0)
    })
    expect(pintado, 'com movimento reduzido o canvas dos confetes fica vazio').toBe(false)
  })

  test('a voz que não termina não bloqueia o jogo', async ({ page }) => {
    await stubVoz(page, { bloquear: true })
    await gotoFirstRun(page)
    await completarOnb(page, { nomes: ['Xavier', 'Maria'] })
    await abrirDuelo(page)

    // a falar (para sempre) e a criança a responder: o jogo segue
    const t0 = Date.now()
    await responderDuelo(page, true)
    await expect(page.locator('#dueloPasso')).toHaveText('Pergunta 2 de 5')
    expect(Date.now() - t0, 'respondeu-se sem esperar pelo fim da fala').toBeLessThan(15_000)
  })

  test('perguntas diferentes por criança e dentro da idade de cada uma', async ({ page }) => {
    await stubVoz(page)
    await gotoFirstRun(page)
    // Xavier tem 3-4 anos e a Maria 7+: o Duelo tem de respeitar cada faixa
    await completarOnb(page, { nomes: ['Xavier', 'Maria'], faixa: ['3-4', '7+'] })
    await abrirDuelo(page)

    const contas = await jogarDuelo(page, Array(10).fill(true))
    expect(contas, 'as dez perguntas têm de ser diferentes').toHaveLength(new Set(contas).size)
    expect(contas.filter((c) => c.includes('+')).length).toBeGreaterThan(0)
    expect(contas.filter((c) => c.includes('−')).length).toBeGreaterThan(0)

    const numeros = (texto: string) => {
      const m = texto.match(/(\d+)\s*([+\u2212-])\s*(\d+)/)
      expect(m, `conta ilegível: ${texto}`).toBeTruthy()
      if (!m) return null
      const [a, op, b] = [Number(m[1]), m[2], Number(m[3])]
      return { a, b, res: op === '+' ? a + b : a - b }
    }
    // as primeiras 5 são do Xavier (3-4 anos): tudo até 10
    for (const texto of contas.slice(0, 5)) {
      const n = numeros(texto)
      if (!n) continue
      expect(Math.max(n.a, n.b, n.res), `${texto} sai do limite dos 3-4 anos`).toBeLessThanOrEqual(10)
      expect(n.res, `${texto} não pode dar negativo`).toBeGreaterThanOrEqual(0)
    }
    // as últimas 5 são da Maria (7+): até 30
    for (const texto of contas.slice(5)) {
      const n = numeros(texto)
      if (!n) continue
      expect(Math.max(n.a, n.b, n.res), `${texto} sai do limite dos 7+`).toBeLessThanOrEqual(30)
      expect(n.res, `${texto} não pode dar negativo`).toBeGreaterThanOrEqual(0)
    }

    // agora as duas passam a 7+: a faixa alarga o intervalo
    await page.locator('#dueloFimCasa').click()
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)
    await page.locator('#faixa [data-jogador="0"][data-faixa="7+"]').click()
    await page.locator('#faixa [data-jogador="1"][data-faixa="7+"]').click()
    await page.locator('#fecharPais').click()
    await abrirDuelo(page)

    const contas7 = await jogarDuelo(page, Array(10).fill(true))
    expect(contas7).toHaveLength(new Set(contas7).size)
    const todos: number[] = []
    for (const texto of contas7) {
      const n = numeros(texto)
      if (!n) continue
      todos.push(n.a, n.b, n.res)
    }
    expect(Math.max(...todos), 'com 7+ as contas podem passar dos 10').toBeGreaterThan(10)
    expect(Math.max(...todos)).toBeLessThanOrEqual(30)
  })

  test('teclado: os cartões respondem ao Enter e o foco mantém-se', async ({ page }) => {
    await stubVoz(page)
    await gotoFirstRun(page)
    await completarOnb(page, { nomes: ['Xavier', 'Maria'] })
    await abrirDuelo(page)

    const conta = await lerConta(page)
    const certo = page.locator(`#dueloOpcoes button[data-v="${conta.res}"]`)
    await certo.focus()
    await expect(certo).toBeFocused()
    await page.keyboard.press('Enter')

    // a resposta é avaliada e a pergunta seguinte chega
    await expect(page.locator('#dueloOpcoes button.ok')).toHaveCount(1)
    await expect(page.locator('#dueloPasso')).toHaveText('Pergunta 2 de 5')
  })

  test('as Contas abrem pelo ecrã de modo do jogo e voltam ao início', async ({ page }) => {
    await stubVoz(page)
    await gotoHome(page)
    await page.locator('#entrada a[href="#letras"]').click()
    await expect(page.locator('#modo')).toBeVisible()
    await page.locator('#modoSozinho').click()
    await page.locator('#jogadores button.jogador').first().click()
    await expect(page.locator('#jogo')).toBeVisible()

    // o menu do jogador já não tem cartão de Duelo
    await page.locator('#casa').click()
    await expect(page.locator('#menu')).toBeVisible()
    await expect(page.locator('#jogos button[data-duelo]')).toHaveCount(0)
    await page.locator('#menuVoltar').click()
    await expect(page.locator('#inicio')).toBeVisible()

    // no ecrã de modo de qualquer jogo há a opção «Contas»
    await page.locator('#entrada a[href="#letras"]').click()
    await expect(page.locator('#modo')).toBeVisible()
    await expect(page.locator('#modoContas')).toContainText('Contas')
    await page.locator('#modoContas').click()

    await expect(page.locator('#duelo')).toBeVisible()
    await expect(page.locator('#dueloQuem')).toHaveText(/^Vez d/)

    await page.locator('#dueloCasa').click()
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#duelo')).toBeHidden()
  })

  test('em inglês o Duelo também fala inglês', async ({ page }) => {
    await stubVoz(page)
    await gotoFirstRun(page, '?lang=en')
    // questionário em inglês, com os dois jogadores
    await page.getByRole('radio', { name: 'Two children' }).check()
    await page.locator('#onbSeguir').click()
    await page.locator('#onbNome0').fill('Xavier')
    await page.locator('#onbNome1').fill('Maria')
    await page.locator('#onbSeguir').click()
    await page.locator('#onbSeguir').click()

    await expect(page.locator('#inicio')).toBeVisible()
    await abrirDuelo(page)
    await expect(page.locator('#dueloQuem')).toHaveText('Your turn, Xavier')
    await expect(page.locator('#dueloPasso')).toHaveText('Question 1 of 5')

    await jogarDuelo(page, [true, true, true, true, true, true, true, true, false, false])
    await expect(page.locator('#dueloFimTitulo')).toContainText('Xavier wins!')
    expect((await falado(page)).join(' | ')).toContain('Xavier wins!')
  })
})

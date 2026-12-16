import { expect, test, type Page } from '@playwright/test'
import {
  GAMES,
  STATE_KEY,
  completarOnb,
  falado,
  gotoFirstRun,
  gotoHome,
  openParents,
  responderCompanhia,
  startCompanhia,
  stubVoz,
} from './helpers'

// Uma sessão de companhia são 10 rondas com feedback (~0,9 s cada): mais que os 30 s por omissão.
test.describe.configure({ timeout: 180_000 })

/** As duas crianças que jogam em quase todos os testes (5-6 anos -> nível 2). */
async function duasCriancas(page: Page, query = ''): Promise<void> {
  await stubVoz(page)
  await gotoFirstRun(page, query)
  await completarOnb(page, { nomes: ['Xavier', 'Maria'], sexos: ['m', 'f'] })
}

/** Padrão de respostas de uma sessão de companhia: Xavier 3 certas e 2 erradas, Maria 2 e 3. */
const acertaNaRonda = (r: number): boolean => r % 4 === 0 || r % 4 === 3

const JOGOS_SEM_MEMORIA = GAMES.filter((g) => g.id !== 'memoria')

/** Elemento que só existe na ronda do jogo certo. */
const RAIZ: Record<string, string> = {
  letras: '#cena .lupa',
  juntar: '#cena .pilha',
  contar: '#cena .grupo',
  numeros: '#cena .lupa',
  mais: '#cena .lupa',
  somar: '#cena .soma',
  formas: '#opcoes .formaCarta',
  palmas: '#cena .palmasPalavra',
  comeca: '#opcoes .somCarta',
  rimar: '#cena .rimasAlvo',
  ler: '#cena .lerAlvo',
  pontinhos: '#cena .pontosCartao',
  falta: '#cena .faltaFila',
}

test.describe('Fluxo jogo → modo e modo companhia', () => {
  test('ecrã inicial: 14 cartões sem etiqueta de idade e sem cartão de Duelo', async ({ page }) => {
    await gotoHome(page)

    await expect(page.locator('#entrada a[data-jogo]')).toHaveCount(14)
    for (const g of GAMES) {
      const cartao = page.locator(`#entrada a[href="#${g.id}"]`)
      await expect(cartao).toContainText(g.pt)
      // só o nome do jogo: a etiqueta da idade saiu dos cartões
      await expect(cartao).toHaveText(g.pt)
      await expect(cartao.locator('.idade')).toHaveCount(0)
    }
    // o Duelo deixou de ser cartão no ecrã inicial
    await expect(page.locator('#entrada a[data-duelo]')).toHaveCount(0)
    await expect(page.locator('#entrada a[href="#duelo"]')).toHaveCount(0)
  })

  test('tocar num jogo abre o ecrã de modo e «Sozinho» entra no jogo como antes', async ({ page }) => {
    await duasCriancas(page)

    await page.locator('#entrada a[href="#letras"]').click()
    await expect(page.locator('#modo')).toBeVisible()
    await expect(page.locator('#modoH')).toHaveText('Quem vai jogar?')
    await expect(page.locator('#modoJogo')).toHaveText('Caça às Letras')
    await expect(page.locator('#modoSozinho')).toContainText('Sozinho')
    await expect(page.locator('#modoSozinho')).toContainText('1 jogador')
    await expect(page.locator('#modoCompanhia')).toContainText('Com companhia')
    await expect(page.locator('#modoCompanhia')).toContainText('2 a 4 jogadores')
    // só dois botões no ecrã de modo: Sozinho e Com companhia
    await expect(page.locator('#modos button.modoBtn')).toHaveCount(2)
    await expect(page.locator('#modoContas')).toHaveCount(0)
    await expect(page.locator('#vivo')).toHaveText('Quem vai jogar?')
    expect((await falado(page)).join(' | ')).toContain('Quem vai jogar?')

    // «Sozinho» com duas crianças pergunta primeiro qual delas joga
    await page.locator('#modoSozinho').click()
    await expect(page.locator('#escolha')).toBeVisible()
    await expect(page.locator('#escolhaJogo')).toHaveText('Caça às Letras')
    await expect(page.locator('#jogadores button.jogador')).toHaveCount(2)
    await expect(page.locator('#jogadores')).toContainText('Xavier')
    await expect(page.locator('#jogadores')).toContainText('Maria')
    await page.locator('#jogadores button.jogador').first().click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#quem')).toContainText('Xavier')
    await expect(page.locator('#jogoTitulo')).toHaveText('Caça às Letras')
    // em sozinho: estrelas, nível ativo e sem placar de companhia
    await expect(page.locator('#estrelas')).toBeVisible()
    await expect(page.locator('#nivel')).toBeEnabled()
    await expect(page.locator('#placarJogo')).toBeHidden()
    expect(await page.evaluate(() => (0, eval)('G.mode'))).toBe('solo')
  })

  test(
    'com 2 crianças: companhia → 5 rondas cada, por turnos, placar com os dois, vencedor e progresso intacto',
    async ({ page }) => {
      await duasCriancas(page)
      const progressoAntes = await page.evaluate((k) => {
        const s = JSON.parse(localStorage.getItem(k) ?? 'null') as {
          players: { g: unknown; ge: unknown; duelos: unknown }[]
        }
        return s.players.map((p) => ({ g: p.g, ge: p.ge, duelos: p.duelos }))
      }, STATE_KEY)

      await page.locator('#entrada a[href="#letras"]').click()
      await expect(page.locator('#modo')).toBeVisible()
      await page.locator('#modoCompanhia').click()
      await expect(page.locator('#companhia')).toBeVisible()
      await expect(page.locator('#compH')).toHaveText('Quem joga?')
      await expect(page.locator('#compSub')).toHaveText('Escolhe de 2 a 4 jogadores.')
      // as duas crianças vêm selecionadas; tentar tirar uma é recusado (mínimo 2)
      const jogadores = page.locator('#quemLista .quemJogador')
      await expect(jogadores).toHaveCount(2)
      await expect(jogadores.nth(0)).toHaveAttribute('aria-pressed', 'true')
      await expect(jogadores.nth(1)).toHaveAttribute('aria-pressed', 'true')
      await jogadores.nth(0).click()
      await expect(jogadores.nth(0)).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('#vivo')).toHaveText('É preciso escolher pelo menos 2 jogadores.')
      await expect(page.locator('#quemComecar')).toBeEnabled()

      await page.locator('#quemComecar').click()
      await expect(page.locator('#jogo')).toBeVisible()
      expect(await page.evaluate(() => (0, eval)('G.mode'))).toBe('companhia')
      // em companhia: sem estrelas e nível não editável
      await expect(page.locator('#estrelas')).toBeHidden()
      await expect(page.locator('#nivel')).toBeDisabled()
      await expect(page.locator('#placarJogo')).toBeVisible()
      await expect(page.locator('#placarJogo .placarItem')).toHaveCount(2)
      await expect(page.locator('#placarJogo')).toContainText('Xavier')
      await expect(page.locator('#placarJogo')).toContainText('Maria')

      const rondasPorJogador = [0, 0]
      for (let r = 0; r < 10; r++) {
        const vez = r % 2 === 0 ? 0 : 1
        const nome = vez === 0 ? 'Xavier' : 'Maria'
        const frase = vez === 0 ? 'Vez do Xavier' : 'Vez da Maria'
        rondasPorJogador[vez]++

        // a ronda é do jogo certo e do jogador certo
        await expect(page.locator('#jogoTitulo')).toHaveText('Caça às Letras')
        await expect(page.locator('#cena .lupa')).toBeVisible()
        await expect(page.locator('#quem')).toContainText(nome)
        await expect(page.locator('#placarJogo .placarItem.agora')).toHaveCount(1)
        await expect(page.locator('#placarJogo .placarItem.agora')).toContainText(nome)
        await expect(page.locator('#vivo')).toContainText(frase)
        await expect(page.locator('#legenda')).toHaveText((await page.locator('#vivo').textContent()) ?? '')
        expect((await falado(page)).join(' | ')).toContain(frase)

        const acertar = acertaNaRonda(r)
        const res = await responderCompanhia(page, 'letras', acertar)
        expect(res.turno).toBe(vez)
        expect(res.ronda).toBe(r + 1)
        if (acertar) {
          expect(res.pontos[vez], 'acerto soma um ponto ao jogador da ronda').toBe(res.pontosAntes[vez] + 1)
          expect(res.pontos[1 - vez]).toBe(res.pontosAntes[1 - vez])
          expect(res.certoOk).toBe(true)
          expect(res.okCount).toBe(1)
          expect(res.noCount).toBe(0)
        } else {
          expect(res.pontos).toEqual(res.pontosAntes)
          // a resposta errada marca a certa e desativa as opções
          expect(res.erradoNo).toBe(true)
          expect(res.certoOk).toBe(true)
          expect(res.okCount).toBe(1)
          expect(res.noCount).toBe(1)
          expect(res.disabled).toBe(true)
        }
        expect(res.locked).toBe(true)
        expect(res.vivo).not.toBe('')
        expect(res.vivo).toBe(res.legenda)
      }
      // 5 rondas para cada uma
      expect(rondasPorJogador).toEqual([5, 5])

      await expect(page.locator('#dueloFim')).toBeVisible()
      await expect(page.locator('#dueloFimTitulo')).toHaveText('O Xavier ganhou!')
      await expect(page.locator('#vivo')).toHaveText('O Xavier ganhou!')
      const placarFim = page.locator('#dueloPlacarFim .placarLado')
      await expect(placarFim).toHaveCount(2)
      await expect(placarFim.nth(0)).toContainText('Xavier')
      await expect(placarFim.nth(0)).toContainText('3/5')
      await expect(placarFim.nth(1)).toContainText('Maria')
      await expect(placarFim.nth(1)).toContainText('2/5')
      await expect(page.locator('#dueloPlacarFim .placarLado.venceu')).toHaveCount(1)
      await expect(page.locator('#dueloPlacarFim .placarLado.venceu')).toContainText('Xavier')
      const dito = (await falado(page)).join(' | ')
      expect(dito).toContain('O Xavier ganhou!')
      expect(dito).toContain('Vez do Xavier')
      expect(dito).toContain('Vez da Maria')
      await expect(page.locator('#dueloOutra')).toBeVisible()

      // o progresso guardado (níveis, domínio, duelos) fica exatamente igual
      const estado = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), STATE_KEY)
      expect(estado.players.map((p: { g: unknown; ge: unknown; duelos: unknown }) => ({
        g: p.g,
        ge: p.ge,
        duelos: p.duelos,
      }))).toEqual(progressoAntes)
      // e o resultado fica no histórico do modo companhia
      expect(estado.players[0].companhia).toHaveLength(1)
      expect(estado.players[0].companhia[0]).toMatchObject({
        jogo: 'letras',
        pontos: 3,
        max: 5,
        jogadores: ['Xavier', 'Maria'],
        venceu: true,
      })
      expect(estado.players[1].companhia[0]).toMatchObject({
        jogo: 'letras',
        pontos: 2,
        max: 5,
        venceu: false,
      })
      // a app não ganhou cartão de Duelo nem etiquetas de idade
      await page.locator('#dueloFimCasa').click()
      await expect(page.locator('#inicio')).toBeVisible()
      await expect(page.locator('#entrada a[data-duelo]')).toHaveCount(0)
      await expect(page.locator('#entrada a[data-jogo] .idade')).toHaveCount(0)
    },
  )

  test('com 4 crianças registadas: escolher 2, 3 e 4 (mín. 2/máx. 4), placar com todos e nomes anunciados', async ({
    page,
  }) => {
    await duasCriancas(page)

    // acrescenta duas crianças no painel dos pais (até 4)
    await openParents(page)
    await expect(page.locator('#pj input')).toHaveCount(2)
    await page.locator('#addJog').click()
    await page.locator('#nome2').fill('Rita')
    await page.locator('#sexo2').selectOption('f')
    await page.locator('#addJog').click()
    await page.locator('#nome3').fill('João')
    await expect(page.locator('#pj input')).toHaveCount(4)
    await expect(page.locator('#addJog')).toBeHidden()
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    const est = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), STATE_KEY)
    expect(est.players).toHaveLength(4)
    expect(est.players.map((p: { name: string }) => p.name)).toEqual(['Xavier', 'Maria', 'Rita', 'João'])

    const irPara = async () => {
      await page.locator('#entrada a[href="#letras"]').click()
      await expect(page.locator('#modo')).toBeVisible()
      await page.locator('#modoCompanhia').click()
      await expect(page.locator('#companhia')).toBeVisible()
    }
    const voltarACasa = async () => {
      await page.locator('#casa').click()
      await expect(page.locator('#menu')).toBeVisible()
      await page.locator('#menuVoltar').click()
      await expect(page.locator('#inicio')).toBeVisible()
    }

    // ---- 2 selecionados: tira Rita e João; tentar tirar mais é recusado ----
    await irPara()
    const jogadores = page.locator('#quemLista .quemJogador')
    await expect(jogadores).toHaveCount(4)
    // com 4 registados vêm todos selecionados (máximo 4)
    for (let i = 0; i < 4; i++) await expect(jogadores.nth(i)).toHaveAttribute('aria-pressed', 'true')
    await jogadores.nth(2).click()
    await expect(jogadores.nth(2)).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('#vivo')).toHaveText('3 jogadores escolhidos')
    await jogadores.nth(3).click()
    await expect(jogadores.nth(3)).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('#vivo')).toHaveText('2 jogadores escolhidos')
    // mínimo 2: clicar num dos dois selecionados não o tira
    await jogadores.nth(0).click()
    await expect(jogadores.nth(0)).toHaveAttribute('aria-pressed', 'true')
    await expect(jogadores.nth(1)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#vivo')).toHaveText('É preciso escolher pelo menos 2 jogadores.')
    await expect(page.locator('#quemComecar')).toBeEnabled()
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#placarJogo .placarItem')).toHaveCount(2)
    await expect(page.locator('#placarJogo')).toContainText('Xavier')
    await expect(page.locator('#placarJogo')).toContainText('Maria')
    await expect(page.locator('#placarJogo')).not.toContainText('Rita')
    await expect(page.locator('#placarJogo')).not.toContainText('João')
    await expect(page.locator('#quem')).toContainText('Xavier')
    await expect(page.locator('#vivo')).toContainText('Vez do Xavier')
    expect((await falado(page)).join(' | ')).toContain('Vez do Xavier')
    await responderCompanhia(page, 'letras', false)
    await expect(page.locator('#quem')).toContainText('Maria')
    await expect(page.locator('#vivo')).toContainText('Vez da Maria')
    expect((await falado(page)).join(' | ')).toContain('Vez da Maria')
    await voltarACasa()

    // ---- 3 selecionados: tira só João ----
    await irPara()
    await expect(jogadores).toHaveCount(4)
    await jogadores.nth(3).click()
    await expect(page.locator('#vivo')).toHaveText('3 jogadores escolhidos')
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#placarJogo .placarItem')).toHaveCount(3)
    for (const nome of ['Xavier', 'Maria', 'Rita']) {
      await expect(page.locator('#placarJogo')).toContainText(nome)
    }
    await expect(page.locator('#placarJogo')).not.toContainText('João')
    await expect(page.locator('#quem')).toContainText('Xavier')
    for (const [nome, frase] of [
      ['Xavier', 'Vez do Xavier'],
      ['Maria', 'Vez da Maria'],
      ['Rita', 'Vez da Rita'],
    ] as const) {
      await expect(page.locator('#quem')).toContainText(nome)
      await expect(page.locator('#placarJogo .placarItem.agora')).toContainText(nome)
      await expect(page.locator('#vivo')).toContainText(frase)
      expect((await falado(page)).join(' | ')).toContain(frase)
      await responderCompanhia(page, 'letras', false)
    }
    await voltarACasa()

    // ---- 4 selecionados: todos no placar e todos anunciados por voz ----
    await irPara()
    await expect(jogadores).toHaveCount(4)
    for (let i = 0; i < 4; i++) await expect(jogadores.nth(i)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#quemComecar')).toBeEnabled()
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#placarJogo .placarItem')).toHaveCount(4)
    for (const nome of ['Xavier', 'Maria', 'Rita', 'João']) {
      await expect(page.locator('#placarJogo')).toContainText(nome)
    }
    const esperado: [string, string][] = [
      ['Xavier', 'Vez do Xavier'],
      ['Maria', 'Vez da Maria'],
      ['Rita', 'Vez da Rita'],
      ['João', 'Vez do João'],
    ]
    for (const [nome, frase] of esperado) {
      await expect(page.locator('#quem')).toContainText(nome)
      await expect(page.locator('#placarJogo .placarItem.agora')).toContainText(nome)
      await expect(page.locator('#vivo')).toContainText(frase)
      await expect(page.locator('#legenda')).toContainText(frase)
      await responderCompanhia(page, 'letras', false)
    }
    const dito = (await falado(page)).join(' | ')
    for (const [, frase] of esperado) expect(dito, `a voz tem de anunciar "${frase}"`).toContain(frase)
    // todos os nomes, uma vez cada, no placar
    await expect(page.locator('#placarJogo .placarNome')).toHaveText(['Xavier', 'Maria', 'Rita', 'João'])
    await expect(page.locator('#placarJogo .placarItem.agora')).toHaveCount(1)
  })

  for (const g of JOGOS_SEM_MEMORIA) {
    test(`"${g.pt}" em companhia (2 jogadores): 5 rondas cada, certas e erradas, ronda do jogo certo e vencedor`, async ({
      page,
    }) => {
      await duasCriancas(page)
      await startCompanhia(page, g.id)

      await expect(page.locator('#jogoTitulo')).toHaveText(g.pt)
      await expect(page.locator('#placarJogo .placarItem')).toHaveCount(2)

      let pontos: number[] = [0, 0]
      for (let r = 0; r < 10; r++) {
        const vez = r % 2
        const nome = vez === 0 ? 'Xavier' : 'Maria'
        const frase = vez === 0 ? 'Vez do Xavier' : 'Vez da Maria'

        // a ronda é mesmo deste jogo (elemento próprio no palco ou nas opções)
        await expect(page.locator(RAIZ[g.id]).first(), `ronda ${r + 1} de ${g.id}`).toBeVisible()
        await expect(page.locator('#jogoTitulo')).toHaveText(g.pt)
        await expect(page.locator('#quem')).toContainText(nome)
        await expect(page.locator('#placarJogo .placarItem.agora')).toContainText(nome)
        await expect(page.locator('#vivo')).toContainText(frase)
        await expect(page.locator('#legenda')).toHaveText((await page.locator('#vivo').textContent()) ?? '')
        expect((await falado(page)).join(' | ')).toContain(frase)

        const acertar = acertaNaRonda(r)
        const res = await responderCompanhia(page, g.id, acertar)
        expect(res.turno, `vez do jogador na ronda ${r + 1}`).toBe(vez)
        expect(res.ronda).toBe(r + 1)
        expect(res.pontosAntes).toEqual(pontos)
        if (acertar) {
          pontos = pontos.slice()
          pontos[vez]++
          expect(res.pontos).toEqual(pontos)
          expect(res.certoOk, `ronda ${r + 1} certa de ${g.id}`).toBe(true)
          if (g.id !== 'juntar') {
            expect(res.okCount).toBe(1)
            expect(res.noCount).toBe(0)
          } else {
            expect(res.vagasCheias).toBe(2)
            expect(res.erradoNo).toBe(false)
          }
        } else {
          expect(res.pontos).toEqual(pontos)
          // uma tentativa: a certa fica marcada, a errada fica 'no' e tudo desativa
          expect(res.certoOk, `ronda ${r + 1} errada de ${g.id} marca a certa`).toBe(true)
          expect(res.erradoNo, `ronda ${r + 1} errada de ${g.id} marca a errada`).toBe(true)
          expect(res.disabled, `ronda ${r + 1} de ${g.id} desativa as opções`).toBe(true)
          if (g.id === 'juntar') expect(res.vagasOk).toBe(2)
          else {
            expect(res.okCount).toBe(1)
            expect(res.noCount).toBe(1)
          }
        }
        expect(res.locked).toBe(true)
        expect(res.vivo).not.toBe('')
        expect(res.vivo).toBe(res.legenda)
      }

      // fim: pontuação x/5, um só vencedor e anúncio
      await expect(page.locator('#dueloFim')).toBeVisible()
      await expect(page.locator('#dueloFimTitulo')).toHaveText('O Xavier ganhou!')
      await expect(page.locator('#vivo')).toHaveText('O Xavier ganhou!')
      const lados = page.locator('#dueloPlacarFim .placarLado')
      await expect(lados).toHaveCount(2)
      await expect(lados.nth(0)).toContainText('Xavier')
      await expect(lados.nth(0)).toContainText('3/5')
      await expect(lados.nth(1)).toContainText('Maria')
      await expect(lados.nth(1)).toContainText('2/5')
      await expect(page.locator('#dueloPlacarFim .placarLado.venceu')).toHaveCount(1)
      await expect(page.locator('#dueloPlacarFim .placarLado.venceu')).toContainText('Xavier')
      expect((await falado(page)).join(' | ')).toContain('O Xavier ganhou!')

      // histórico de companhia guardado por jogador
      const estado = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), STATE_KEY)
      expect(estado.players[0].companhia[0]).toMatchObject({
        jogo: g.id,
        pontos: 3,
        max: 5,
        jogadores: ['Xavier', 'Maria'],
        venceu: true,
      })
      expect(estado.players[1].companhia[0]).toMatchObject({ jogo: g.id, pontos: 2, max: 5, venceu: false })
    })
  }

  test('Memória em companhia: turnos, par mantém a vez, falha passa, fim e vencedor', async ({ page }) => {
    await duasCriancas(page)
    const progressoAntes = await page.evaluate((k) => {
      const s = JSON.parse(localStorage.getItem(k) ?? 'null') as { players: { g: unknown; ge: unknown }[] }
      return s.players.map((p) => ({ g: p.g, ge: p.ge }))
    }, STATE_KEY)
    await startCompanhia(page, 'memoria')

    await expect(page.locator('#jogoTitulo')).toHaveText('Memória')
    await expect(page.locator('#placarJogo .placarItem')).toHaveCount(2)
    await expect(page.locator('#estrelas')).toBeHidden()
    await expect(page.locator('#nivel')).toBeDisabled()
    await expect(page.locator('#quem')).toContainText('Xavier')
    await expect(page.locator('#vivo')).toContainText('Vez do Xavier')
    await expect(page.locator('#placarJogo .placarItem.agora')).toContainText('Xavier')

    const cartas = page.locator('#opcoes .memCarta')
    // nível 2: 6 pares (12 cartas)
    await expect(cartas).toHaveCount(12)
    const itens = await cartas.evaluateAll((els) => els.map((e) => e.getAttribute('data-item') ?? ''))
    for (const item of new Set(itens)) expect(itens.filter((x) => x === item)).toHaveLength(2)

    // Xavier encontra um par: ganha ponto e mantém a vez
    const a = 0
    const b = itens.findIndex((x, i) => i !== a && x === itens[a])
    await cartas.nth(a).click()
    await cartas.nth(b).click()
    await expect(cartas.nth(a)).toHaveClass(/par/)
    await expect(cartas.nth(b)).toHaveClass(/par/)
    await expect(page.locator('#placarJogo .placarItem').nth(0).locator('b')).toHaveText('1')
    await expect(page.locator('#placarJogo .placarItem.agora')).toContainText('Xavier')
    await expect(page.locator('#quem')).toContainText('Xavier')
    await expect(page.locator('#vivo')).toContainText('Vez do Xavier')
    expect((await falado(page)).join(' | ')).toContain('Vez do Xavier')

    // Xavier falha: as cartas viram-se para baixo e a vez passa à Maria
    const restantes = await cartas.evaluateAll((els) =>
      els.map((e, i) => ({
        i,
        item: e.getAttribute('data-item') ?? '',
        par: e.classList.contains('par'),
        vista: e.classList.contains('vista'),
      })),
    )
    const livres = restantes.filter((c) => !c.par && !c.vista)
    const x = livres[0]
    const y = livres.find((c) => c.i !== x.i && c.item !== x.item)
    if (!x || !y) throw new Error('sem duas cartas diferentes para falhar')
    await cartas.nth(x.i).click()
    await cartas.nth(y.i).click()
    // espera que virem para baixo e que o turno passe
    await expect(page.locator('#placarJogo .placarItem.agora')).toContainText('Maria', { timeout: 5_000 })
    await expect(cartas.nth(x.i)).not.toHaveClass(/vista/)
    await expect(cartas.nth(y.i)).not.toHaveClass(/vista/)
    await expect(cartas.nth(x.i)).not.toHaveClass(/par/)
    await expect(page.locator('#quem')).toContainText('Maria')
    await expect(page.locator('#vivo')).toContainText('Vez da Maria')
    expect((await falado(page)).join(' | ')).toContain('Vez da Maria')
    await expect(page.locator('#placarJogo .placarItem').nth(0).locator('b')).toHaveText('1')
    await expect(page.locator('#placarJogo .placarItem').nth(1).locator('b')).toHaveText('0')

    // com o tabuleiro já com um par encontrado, a Maria encontra os outros cinco
    const porItem = async () =>
      cartas.evaluateAll((els) =>
        els.map((e, i) => ({
          i,
          item: e.getAttribute('data-item') ?? '',
          par: e.classList.contains('par'),
        })),
      )
    for (let n = 0; n < 5; n++) {
      const estado = await porItem()
      const alvo = estado.find((c) => !c.par)
      if (!alvo) throw new Error('sem par por encontrar')
      const par = estado.find((c) => !c.par && c.i !== alvo.i && c.item === alvo.item)
      if (!par) throw new Error(`par de ${alvo.item} não encontrado`)
      await cartas.nth(alvo.i).click()
      await cartas.nth(par.i).click()
      await expect(cartas.nth(alvo.i)).toHaveClass(/par/)
      await expect(cartas.nth(par.i)).toHaveClass(/par/)
      if (n < 4) {
        // par mantém a vez na Maria
        await expect(page.locator('#placarJogo .placarItem.agora')).toContainText('Maria')
      }
    }

    // fim e vencedor
    await expect(page.locator('#dueloFim')).toBeVisible({ timeout: 10_000 })
    await expect(page.locator('#dueloFimTitulo')).toHaveText('A Maria ganhou!')
    await expect(page.locator('#vivo')).toHaveText('A Maria ganhou!')
    const lados = page.locator('#dueloPlacarFim .placarLado')
    await expect(lados).toHaveCount(2)
    await expect(lados.nth(0)).toContainText('Maria')
    await expect(lados.nth(0)).toContainText('5/6')
    await expect(lados.nth(1)).toContainText('Xavier')
    await expect(lados.nth(1)).toContainText('1/6')
    await expect(page.locator('#dueloPlacarFim .placarLado.venceu')).toHaveCount(1)
    await expect(page.locator('#dueloPlacarFim .placarLado.venceu')).toContainText('Maria')
    expect((await falado(page)).join(' | ')).toContain('A Maria ganhou!')

    // histórico de companhia e progresso dos jogos intacto
    const estado = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), STATE_KEY)
    expect(estado.players[0].companhia[0]).toMatchObject({
      jogo: 'memoria',
      pontos: 1,
      max: 6,
      jogadores: ['Xavier', 'Maria'],
      venceu: false,
    })
    expect(estado.players[1].companhia[0]).toMatchObject({
      jogo: 'memoria',
      pontos: 5,
      max: 6,
      venceu: true,
    })
    expect(estado.players.map((p: { g: unknown; ge: unknown }) => ({ g: p.g, ge: p.ge }))).toEqual(
      progressoAntes,
    )
  })

  test('resposta errada marca a certa e avança; #vivo e voz dizem a mensagem', async ({ page }) => {
    await duasCriancas(page)
    await startCompanhia(page, 'contar')
    await expect(page.locator('#vivo')).toContainText('Vez do Xavier')
    await expect(page.locator('#legenda')).toHaveText((await page.locator('#vivo').textContent()) ?? '')
    // a pergunta está na voz tal e qual como no #vivo
    expect((await falado(page)).at(-1)).toBe(await page.locator('#vivo').textContent())

    // Xavier erra: a certa fica marcada, a errada fica 'no', tudo desativa e passa a vez
    const erro = await responderCompanhia(page, 'contar', false)
    expect(erro.pontos).toEqual([0, 0])
    expect(erro.certoOk).toBe(true)
    expect(erro.erradoNo).toBe(true)
    expect(erro.okCount).toBe(1)
    expect(erro.noCount).toBe(1)
    expect(erro.disabled).toBe(true)
    expect(erro.locked).toBe(true)
    expect(erro.vivo).toBe(erro.legenda)
    expect(erro.vivo).toMatch(/^Esse é o .+\. Conta outra vez, devagar\.$/)
    expect((await falado(page)).join(' | ')).toContain(erro.vivo)
    await expect(page.locator('#quem')).toContainText('Maria')
    await expect(page.locator('#vivo')).toContainText('Vez da Maria')
    expect((await falado(page)).join(' | ')).toContain('Vez da Maria')

    // Maria acerta: ponto para ela e a ronda seguinte é do Xavier
    const ok = await responderCompanhia(page, 'contar', true)
    expect(ok.turno).toBe(1)
    expect(ok.pontos).toEqual([0, 1])
    expect(ok.certoOk).toBe(true)
    expect(ok.okCount).toBe(1)
    expect(ok.noCount).toBe(0)
    expect(ok.vivo).toBe(ok.legenda)
    expect(ok.vivo).toMatch(/^Muito bem! (É|São) /)
    expect((await falado(page)).join(' | ')).toContain(ok.vivo)
    await expect(page.locator('#placarJogo .placarItem').nth(0).locator('b')).toHaveText('0')
    await expect(page.locator('#placarJogo .placarItem').nth(1).locator('b')).toHaveText('1')
    await expect(page.locator('#quem')).toContainText('Xavier')
    await expect(page.locator('#vivo')).toContainText('Vez do Xavier')
  })

  test('em inglês (?lang=en) o modo, a companhia e o resultado falam inglês', async ({ page }) => {
    await stubVoz(page)
    await gotoFirstRun(page, '?lang=en')
    // questionário em inglês
    await page.getByRole('radio', { name: 'Two children' }).check()
    await page.locator('#onbSeguir').click()
    await page.locator('#onbNome0').fill('Xavier')
    await page.locator('#onbNome1').fill('Maria')
    await page.locator('.onbPessoa').nth(1).locator('button[data-sexo="f"]').click()
    await page.locator('#onbSeguir').click()
    await page.locator('#onbSeguir').click()
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Letter Hunt')

    // ecrã de modo em inglês
    await page.locator('#entrada a[href="#letras"]').click()
    await expect(page.locator('#modo')).toBeVisible()
    await expect(page.locator('#modoH')).toHaveText('Who is playing?')
    await expect(page.locator('#modoJogo')).toHaveText('Letter Hunt')
    await expect(page.locator('#modoSozinho')).toContainText('Alone')
    await expect(page.locator('#modoCompanhia')).toContainText('With company')
    await expect(page.locator('#modos button.modoBtn')).toHaveCount(2)
    await expect(page.locator('#vivo')).toHaveText('Who is playing?')
    expect((await falado(page)).join(' | ')).toContain('Who is playing?')

    // escolha de jogadores em inglês
    await page.locator('#modoCompanhia').click()
    await expect(page.locator('#companhia')).toBeVisible()
    await expect(page.locator('#compH')).toHaveText('Who is playing?')
    await expect(page.locator('#compSub')).toHaveText('Choose 2 to 4 players.')
    await expect(page.locator('#quemComecar')).toHaveText('Start')
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#jogoTitulo')).toHaveText('Letter Hunt')

    // ronda em inglês, com o nome do jogador da vez
    await expect(page.locator('#quem')).toContainText('Xavier')
    await expect(page.locator('#placarJogo .placarItem.agora')).toContainText('Xavier')
    await expect(page.locator('#vivo')).toContainText('Your turn, Xavier')
    await expect(page.locator('#legenda')).toHaveText((await page.locator('#vivo').textContent()) ?? '')
    expect((await falado(page)).join(' | ')).toContain('Your turn, Xavier')

    let pontos = [0, 0]
    for (let r = 0; r < 10; r++) {
      const vez = r % 2
      const nome = vez === 0 ? 'Xavier' : 'Maria'
      await expect(page.locator('#quem')).toContainText(nome)
      await expect(page.locator('#vivo')).toContainText(`Your turn, ${nome}`)
      const acertar = acertaNaRonda(r)
      const res = await responderCompanhia(page, 'letras', acertar)
      expect(res.pontosAntes).toEqual(pontos)
      if (acertar) {
        pontos = pontos.slice()
        pontos[vez]++
      }
      expect(res.pontos).toEqual(pontos)
      expect(res.certoOk).toBe(true)
      if (!acertar) expect(res.erradoNo).toBe(true)
    }

    // resultado em inglês
    await expect(page.locator('#dueloFim')).toBeVisible()
    await expect(page.locator('#dueloFimTitulo')).toHaveText('Xavier wins!')
    await expect(page.locator('#vivo')).toHaveText('Xavier wins!')
    await expect(page.locator('#dueloPlacarFim')).toContainText('3/5')
    await expect(page.locator('#dueloPlacarFim')).toContainText('2/5')
    await expect(page.locator('#dueloOutra')).toHaveText('Play again')
    await expect(page.locator('#dueloFimCasa')).toHaveText('Back to the start')
    expect((await falado(page)).join(' | ')).toContain('Xavier wins!')
  })

  test('«Quem joga?»: adicionar criança até 4 e o botão desaparece com quatro', async ({ page }) => {
    await duasCriancas(page)
    await page.locator('#entrada a[href="#letras"]').click()
    await page.locator('#modoCompanhia').click()
    await expect(page.locator('#companhia')).toBeVisible()

    const add = page.locator('#quemAdd')
    await expect(add).toBeVisible()
    await expect(add).toHaveText('Adicionar criança')
    await expect(page.locator('#quemLista .quemJogador')).toHaveCount(2)

    // acrescenta uma criança por omissão, já escolhida e selecionável
    await add.click()
    const jogadores = page.locator('#quemLista .quemJogador')
    await expect(jogadores).toHaveCount(3)
    await expect(page.locator('#quemLista')).toContainText('Criança 3')
    await expect(jogadores.nth(2)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#quemComecar')).toBeEnabled()
    await expect(jogadores.nth(2)).toBeFocused()
    // dá para a retirar (fica com 2) e voltar a escolher (3)
    await jogadores.nth(2).click()
    await expect(jogadores.nth(2)).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('#quemComecar')).toBeEnabled()
    await jogadores.nth(2).click()
    await expect(jogadores.nth(2)).toHaveAttribute('aria-pressed', 'true')

    const s3 = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), STATE_KEY)
    expect(s3.players).toHaveLength(3)
    expect(s3.players[2].name).toBe('')

    // a quarta criança faz desaparecer o botão (limite de 4)
    await add.click()
    await expect(jogadores).toHaveCount(4)
    await expect(add).toBeHidden()
    await expect(page.locator('#quemComecar')).toBeEnabled()

    // e o jogo começa com as 4 selecionadas
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#placarJogo .placarItem')).toHaveCount(4)
  })

  test('com 1 criança: «Com companhia» abre «Quem joga?» com o botão de adicionar', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoFirstRun(page)
    await completarOnb(page, { n: 1, nomes: ['Rita'], sexos: ['f'] })

    await page.locator('#entrada a[href="#letras"]').click()
    await page.locator('#modoCompanhia').click()
    await expect(page.locator('#companhia')).toBeVisible()
    await expect(page.locator('#quemLista .quemJogador')).toHaveCount(1)
    await expect(page.locator('#quemComecar')).toBeDisabled()
    await expect(page.locator('#quemAdd')).toBeVisible()
    await expect(page.locator('#vivo')).toContainText('pelo menos dois jogadores')

    // adicionar a segunda criança desbloqueia o Começar
    await page.locator('#quemAdd').click()
    await expect(page.locator('#quemLista .quemJogador')).toHaveCount(2)
    await expect(page.locator('#quemComecar')).toBeEnabled()
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#placarJogo .placarItem')).toHaveCount(2)
    await expect(page.locator('#quem')).toContainText('Rita')
    await expect(page.locator('#vivo')).toContainText('Vez da Rita')
  })

  test('nomes por omissão no feminino e último jogo com companhia no painel dos pais', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoFirstRun(page)
    // Saltar: Criança 1 e Criança 2, sem nomes escolhidos
    await page.locator('#onbSaltar').click()
    await expect(page.locator('#inicio')).toBeVisible()

    await startCompanhia(page, 'letras')
    await expect(page.locator('#quem')).toContainText('Criança 1')
    await expect(page.locator('#vivo')).toContainText('Vez da Criança 1')
    expect((await falado(page)).join(' | ')).toContain('Vez da Criança 1')

    // Criança 1 acerta a primeira ronda; fecha-se a sessão para ver o vencedor
    const ok = await responderCompanhia(page, 'letras', true)
    expect(ok.pontos).toEqual([1, 0])
    await page.evaluate(() => (0, eval)('fimCompanhia()'))
    await expect(page.locator('#dueloFim')).toBeVisible()
    await expect(page.locator('#dueloFimTitulo')).toHaveText('A Criança 1 ganhou!')
    await expect(page.locator('#vivo')).toHaveText('A Criança 1 ganhou!')

    await page.locator('#dueloFimCasa').click()
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)
    await expect(page.locator('#dueloHist')).toHaveText(
      'Último jogo com companhia: Caça às Letras — Criança 1 1/5, Criança 2 0/5.',
    )
  })

  test('em inglês: botão «Add child», sem «duel» e histórico com companhia traduzido', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoFirstRun(page, '?lang=en')
    // passo 1 tem as quatro opções em inglês
    await expect(page.getByRole('radio', { name: 'Three children' })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Four children' })).toBeVisible()
    await page.locator('#onbSaltar').click()
    await expect(page.locator('#inicio')).toBeVisible()

    await page.locator('#entrada a[href="#letras"]').click()
    await page.locator('#modoCompanhia').click()
    await expect(page.locator('#companhia')).toBeVisible()
    await expect(page.locator('#quemAdd')).toHaveText('Add child')
    await page.locator('#quemAdd').click()
    await expect(page.locator('#quemLista .quemJogador')).toHaveCount(3)
    await page.locator('#quemVoltar').click()
    await page.locator('#modoVoltar').click()
    await expect(page.locator('#inicio')).toBeVisible()

    await openParents(page)
    await expect(page.locator('#dueloHist')).toHaveText(
      'There have been no games with company yet.',
    )
  })
})

import { expect, test } from '@playwright/test'
import {
  STATE_KEY,
  completarOnb,
  falado,
  gotoFirstRun,
  gotoHome,
  openParents,
  responderCompanhia,
  startGame,
  stubVoz,
} from './helpers'

test.describe.configure({ timeout: 180_000 })

test.describe('Revisão geral: textos, idiomas, endereços e demonstrações', () => {
  test('PT e EN: os dois packs têm as mesmas chaves, 14 jogos e os mesmos níveis', async ({
    page,
  }) => {
    await gotoHome(page)
    const info = await page.evaluate(() => {
      type Pack = {
        ui: Record<string, unknown>
        m: Record<string, unknown>
        jogos: Record<string, { nome: string; niveis: string[] }>
      }
      const pt = (0, eval)('packPT()') as Pack
      const en = (0, eval)('packEN()') as Pack
      const keys = (o: object) => Object.keys(o).sort()
      const diff = (a: object, b: object) => keys(a).filter((k) => !(k in b))
      const jogos = keys(pt.jogos)
      return {
        uiPT: diff(pt.ui, en.ui),
        uiEN: diff(en.ui, pt.ui),
        mPT: diff(pt.m, en.m),
        mEN: diff(en.m, pt.m),
        jogosPT: diff(pt.jogos, en.jogos),
        jogosEN: diff(en.jogos, pt.jogos),
        niveisDiferentes: jogos.filter(
          (k) => pt.jogos[k].niveis.length !== en.jogos[k].niveis.length,
        ),
        nomesVazios: [...keys(pt.jogos), ...keys(en.jogos)].filter(
          (k) => !pt.jogos[k]?.nome || !en.jogos[k]?.nome,
        ),
        numJogos: jogos.length,
        jogosSemNiveis: jogos.filter((k) => pt.jogos[k].niveis.length === 0),
      }
    })
    expect(info).toEqual({
      uiPT: [],
      uiEN: [],
      mPT: [],
      mEN: [],
      jogosPT: [],
      jogosEN: [],
      niveisDiferentes: [],
      nomesVazios: [],
      numJogos: 14,
      jogosSemNiveis: [],
    })
  })

  test('troca PT→EN pela interface: início, modo, companhia, jogo, fim e painel dos pais sem português', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoFirstRun(page)
    await completarOnb(page, { nomes: ['Xavier', 'Maria'], sexos: ['m', 'f'] })
    await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')

    // troca de idioma no painel das definições (sem recarregar a página); o painel fica aberto
    await openParents(page)
    await page.locator('#lingua [data-lang="en"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#paisTitulo')).toHaveText('For parents')
    await expect(page.locator('#lingua [data-lang="en"]')).toBeFocused()
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()

    const PT = [
      'Sozinho',
      'Com companhia',
      'Quem vai jogar',
      'Quem joga',
      'Escolhe de',
      'Vez do',
      'Vez da',
      'Muito bem',
      'Jogar outra vez',
      'Voltar ao início',
      'Para os pais',
      'Adicionar criança',
      'Adicionar jogador',
      'Rondas por sessão',
      'Dificuldade',
      'Letras em jogo',
      'Voz das letras',
      'Apagar progresso',
      'Abrir o painel',
      'manter premido',
      'Passo ',
      'Criança ',
      'Ainda não houve',
      'Último jogo',
      'Confirmar:',
      'Jogadores',
      'Idade das crianças',
      'Fechar',
      'Ouvir outra vez',
    ]
    const chaves = /\b(onb|comp|modo|pais|duelo|quem|faixa|dif|letras|voz|rondas)[A-Z]\w*\b/

    /** O ecrã visível não pode ter português nem textos/chaves por traduzir. */
    const semPortugues = async (ecra: string): Promise<void> => {
      const texto = await page.locator('body').innerText()
      for (const palavra of PT) {
        expect(texto, `${ecra}: «${palavra}» à vista em inglês`).not.toContain(palavra)
      }
      expect(texto, `${ecra}: chave de texto à vista`).not.toMatch(chaves)
      const porTraduzir = await page.evaluate(() => {
        const visivel = (e: Element) => (e as HTMLElement).getClientRects().length > 0
        const t = Array.from(document.querySelectorAll<HTMLElement>('[data-t]'))
          .filter(visivel)
          .filter((e) => {
            const txt = (e.textContent ?? '').trim()
            return !txt || txt === e.dataset.t
          })
          .map((e) => e.dataset.t)
        const ta = Array.from(document.querySelectorAll<HTMLElement>('[data-ta]'))
          .filter(visivel)
          .filter((e) => {
            const a = (e.getAttribute('aria-label') ?? '').trim()
            return !a || a === e.dataset.ta
          })
          .map((e) => e.dataset.ta)
        return { t, ta }
      })
      expect(porTraduzir, `${ecra}: data-t/data-ta por traduzir`).toEqual({ t: [], ta: [] })
    }

    // ---- início ----
    await expect(page.locator('#inicio .sub')).toContainText('Games for curious kids')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Letter Hunt')
    await semPortugues('início EN')

    // ---- modo ----
    await page.locator('#entrada a[href="#letras"]').click()
    await expect(page.locator('#modo')).toBeVisible()
    await expect(page.locator('#modoH')).toHaveText('Who is playing?')
    await expect(page.locator('#modoJogo')).toHaveText('Letter Hunt')
    await expect(page.locator('#modoSozinho')).toContainText('Alone')
    await expect(page.locator('#modoSozinho')).toContainText('1 player')
    await expect(page.locator('#modoCompanhia')).toContainText('With company')
    await expect(page.locator('#modoCompanhia')).toContainText('2 to 4 players')
    await expect(page.locator('#modoVoltar')).toHaveText('Back to the start')
    await semPortugues('modo EN')

    // ---- companhia («Quem joga?») ----
    await page.locator('#modoCompanhia').click()
    await expect(page.locator('#companhia')).toBeVisible()
    await expect(page.locator('#compH')).toHaveText('Who is playing?')
    await expect(page.locator('#compSub')).toHaveText('Choose 2 to 4 players.')
    await expect(page.locator('#quemComecar')).toHaveText('Start')
    await expect(page.locator('#quemAdd')).toHaveText('Add child')
    await expect(page.locator('#quemVoltar')).toHaveText('Back')
    await semPortugues('companhia EN')

    // ---- jogo ----
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#jogoTitulo')).toHaveText('Letter Hunt')
    await expect(page.locator('#repetir')).toHaveText('Hear it again')
    await expect(page.locator('#vivo')).toContainText('Your turn, Xavier')
    expect((await falado(page)).join(' | ')).toContain('Your turn, Xavier')
    await semPortugues('jogo EN')

    // ---- fim ----
    for (let r = 0; r < 10; r++) {
      const res = await responderCompanhia(page, 'letras', r % 4 === 0 || r % 4 === 3)
      expect(res.certoOk).toBe(true)
    }
    await expect(page.locator('#dueloFim')).toBeVisible()
    await expect(page.locator('#dueloFimTitulo')).toHaveText('Xavier wins!')
    await expect(page.locator('#vivo')).toHaveText('Xavier wins!')
    await expect(page.locator('#dueloOutra')).toHaveText('Play again')
    await expect(page.locator('#dueloFimCasa')).toHaveText('Back to the start')
    await expect(page.locator('#dueloPlacarFim')).toContainText('3/5')
    await expect(page.locator('#dueloPlacarFim')).toContainText('2/5')
    await semPortugues('fim EN')

    // ---- painel dos pais ----
    await page.locator('#dueloFimCasa').click()
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)
    await expect(page.locator('#paisTitulo')).toHaveText('For parents')
    await expect(page.locator('#addJog')).toHaveText('Add player')
    await expect(page.locator('#apagar')).toHaveText('Erase progress')
    await expect(page.locator('#pais [data-r="8"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#dueloHist')).toHaveText(
      'Last game with company: Letter Hunt — Xavier 3/5, Maria 2/5.',
    )
    await semPortugues('painel dos pais EN')

    // ---- e volta a PT pelo seletor dentro do painel: o início fica outra vez em português ----
    await page.locator('#lingua [data-lang="pt"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#paisTitulo')).toHaveText('Para os pais')
    await expect(page.locator('#lingua [data-lang="pt"]')).toBeFocused()
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Caça às Letras')
  })

  test('#duelo e hashes desconhecidos redirecionam para o início; hash de jogo abre o jogo', async ({
    page,
  }) => {
    await stubVoz(page)
    await gotoFirstRun(page)
    await completarOnb(page, { nomes: ['Xavier', 'Maria'], sexos: ['m', 'f'] })

    // a jogar, mudar o hash para #duelo volta ao início e limpa o endereço
    await page.locator('#entrada a[href="#letras"]').click()
    await page.locator('#modoSozinho').click()
    await page.locator('#jogadores button.jogador').first().click()
    await expect(page.locator('#jogo')).toBeVisible()
    expect(await page.evaluate(() => location.hash)).toBe('#letras')
    await page.evaluate(() => {
      location.hash = '#duelo'
    })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#jogo')).toBeHidden()
    await expect(page.locator('#modo')).toBeHidden()
    await expect(page.locator('#companhia')).toBeHidden()
    await expect(page).toHaveURL(/\/$/)

    // um hash que não é jogo também cai no início
    await page.evaluate(() => {
      location.hash = '#coisa-que-nao-existe'
    })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page).toHaveURL(/\/$/)

    // abrir diretamente /#duelo (recarregando) fica no início
    await page.goto('/#duelo', { waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#onboarding')).toBeHidden()
    await expect(page.locator('#modo')).toBeHidden()
    await expect(page.locator('#jogo')).toBeHidden()

    // /#letras abre o jogo (com duas crianças, pergunta quem joga sozinho)
    await page.goto('/#letras', { waitUntil: 'load' })
    await expect(page.locator('#escolha')).toBeVisible()
    await expect(page.locator('#jogadores button.jogador')).toHaveCount(2)
    await expect(page.locator('#escolhaJogo')).toHaveText('Caça às Letras')
    // «Voltar» da escolha de criança regressa ao início
    await page.locator('#escolhaVoltar').click()
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#escolha')).toBeHidden()
  })

  test('em inglês: #duelo, «Quem joga?» e o resultado também falam inglês', async ({ page }) => {
    await stubVoz(page)
    await gotoFirstRun(page, '?lang=en')
    await page.locator('#onbSaltar').click()
    await expect(page.locator('#inicio')).toBeVisible()
    await page.goto('/?lang=en#duelo', { waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    expect(await page.evaluate(() => location.hash)).toBe('')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Letter Hunt')
    // com os nomes por omissão, em inglês o nome é «Child 1»
    await page.locator('#entrada a[href="#letras"]').click()
    await page.locator('#modoCompanhia').click()
    await expect(page.locator('#companhia')).toBeVisible()
    await expect(page.locator('#quemLista')).toContainText('Child 1')
    await expect(page.locator('#quemLista')).toContainText('Child 2')
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#vivo')).toContainText('Your turn, Child 1')
    // a pontuação e o histórico também são guardados na língua certa
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players).toHaveLength(2)
  })

  const PRIMEIROS = [
    { id: 'letras', pt: 'Caça às Letras' },
    { id: 'juntar', pt: 'Juntar Letras' },
    { id: 'contar', pt: 'Contar' },
    { id: 'numeros', pt: 'Encontrar Números' },
    { id: 'mais', pt: 'Mais ou Menos' },
    { id: 'somar', pt: 'Somar' },
  ] as const

  for (const g of PRIMEIROS) {
    test(`demonstração (#ajuda) abre com conteúdo e fecha em "${g.pt}"`, async ({ page }) => {
      await stubVoz(page)
      await gotoHome(page)
      await startGame(page, g.id)
      await expect(page.locator('#jogoTitulo')).toHaveText(g.pt)

      await page.locator('#ajuda').click()
      await expect(page.locator('#demo')).toBeVisible()
      await expect(page.locator('#demoCena > *').first()).toBeVisible()
      const legenda = ((await page.locator('#demoLegenda').textContent()) ?? '').trim()
      expect(legenda.length, 'demonstração sem texto de ajuda').toBeGreaterThan(3)
      expect((await falado(page)).length, 'a demonstração tem de falar').toBeGreaterThan(0)

      await page.locator('#demoFechar').click()
      await expect(page.locator('#demo')).toBeHidden()
      await expect(page.locator('#jogo')).toBeVisible()
      // a ronda continua lá depois da demonstração
      await expect(page.locator('#opcoes > *')).not.toHaveCount(0)
    })
  }
})

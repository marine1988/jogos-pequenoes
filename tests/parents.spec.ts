import { expect, test, type Page } from '@playwright/test'
import {
  STATE_KEY,
  abrirConfig,
  falado,
  gotoHome,
  lerConta,
  openParents,
  responderConta,
  stubVoz,
} from './helpers'

/** Conta os `new Audio()` da biblioteca e termina logo a reprodução (sem som real). */
async function stubAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __audios: { src: string; paused: boolean }[] }
    w.__audios = []
    Object.defineProperty(window, 'Audio', {
      value: function (
        this: {
          src: string
          paused: boolean
          pause: () => void
          play: () => Promise<void>
          onended?: () => void
          onerror?: () => void
          onloadedmetadata?: () => void
        },
        src?: string,
      ) {
        this.src = src ?? ''
        this.paused = false
        w.__audios.push(this)
        this.pause = () => {
          this.paused = true
        }
        this.play = () => {
          setTimeout(() => this.onended?.(), 0)
          return Promise.resolve()
        }
      },
      configurable: true,
      writable: true,
    })
  })
}

const audios = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    ((window as unknown as { __audios: { src: string }[] }).__audios ?? []).map((a) => a.src),
  )

async function waitManifest(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      try {
        return Object.keys((0, eval)('AUDIO') as object).length > 0
      } catch {
        return false
      }
    },
    undefined,
    { timeout: 20_000 },
  )
}

async function dizer(page: Page, frase: string): Promise<void> {
  await page.evaluate((t) => {
    const say = (0, eval)('say') as (s: string) => Promise<void>
    void say(t)
  }, frase)
}

test.describe('Painel dos pais', () => {
  test('roda dentada no topo e conta de adulto: errada não abre, certa abre e o foco volta', async ({
    page,
  }) => {
    const erros: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error') erros.push(m.text())
    })
    page.on('pageerror', (e) => erros.push(e.message))

    await gotoHome(page)

    // o botão antigo do fundo desapareceu; o texto informativo ficou
    await expect(page.locator('#abrirPais')).toHaveCount(0)
    await expect(page.locator('.paisinfo .pais')).toHaveCount(0)
    await expect(page.locator('.paisinfo')).toBeVisible()

    // a roda dentada vive no topo do ecrã inicial, acima do herói, no canto direito, com ≥44 px
    const roda = page.locator('#inicio #config')
    await expect(roda).toBeVisible()
    await expect(roda).toHaveAccessibleName('Definições (para adultos)')
    const caixa = await roda.boundingBox()
    const heroi = await page.locator('#inicio .heroi').boundingBox()
    const vp = page.viewportSize()!
    expect(caixa!.width, 'alvo ≥44 px de largura').toBeGreaterThanOrEqual(44)
    expect(caixa!.height, 'alvo ≥44 px de altura').toBeGreaterThanOrEqual(44)
    expect(caixa!.y, 'roda acima do herói').toBeLessThan(heroi!.y)
    expect(caixa!.x + caixa!.width, 'roda no canto direito').toBeGreaterThan(vp.width * 0.8)

    // clicar abre a conta de adulto, não o painel
    await roda.click()
    await expect(page.locator('#conta')).toBeVisible()
    await expect(page.locator('#conta')).toHaveAttribute('role', 'dialog')
    await expect(page.locator('#conta')).toHaveAttribute('aria-modal', 'true')
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#contaTitulo')).toHaveText('Só para adultos')
    await expect(page.locator('#contaResp')).toBeFocused()
    await expect(page.locator('#contaResp')).toHaveAttribute('inputmode', 'numeric')
    await expect(page.locator('#contaResp')).toHaveAccessibleName('Resposta')
    await expect(page.locator('#contaEntrar')).toHaveText('Entrar')
    await expect(page.locator('#contaCancelar')).toHaveText('Cancelar')

    // a conta é uma multiplicação de fatores 3–9
    const c1 = await lerConta(page)
    expect(c1.a, 'fator a entre 3 e 9').toBeGreaterThanOrEqual(3)
    expect(c1.a).toBeLessThanOrEqual(9)
    expect(c1.b, 'fator b entre 3 e 9').toBeGreaterThanOrEqual(3)
    expect(c1.b).toBeLessThanOrEqual(9)

    // resposta errada: mensagem, input limpo, foco no input, painel continua fechado
    await page.locator('#contaResp').fill(String(c1.a * c1.b + 1))
    await page.locator('#contaEntrar').click()
    await expect(page.locator('#contaErro')).toHaveText('Tenta outra vez.')
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#conta')).toBeVisible()
    await expect(page.locator('#contaResp')).toHaveValue('')
    await expect(page.locator('#contaResp')).toBeFocused()

    // cada erro sorteia uma conta nova (1/49 de calhar igual: até 5 tentativas)
    let contaNova = false
    for (let i = 0; i < 5 && !contaNova; i++) {
      const antes = (await page.locator('#contaPergunta').innerText()).trim()
      const c = await lerConta(page)
      await page.locator('#contaResp').fill(String(c.a * c.b + 1))
      await page.locator('#contaEntrar').click()
      await expect(page.locator('#contaErro')).toHaveText('Tenta outra vez.')
      contaNova = (await page.locator('#contaPergunta').innerText()).trim() !== antes
    }
    expect(contaNova, 'errar tem de sortear uma conta nova').toBe(true)

    // resposta certa (Enter dentro do input): abre o painel e esconde a conta
    const c2 = await lerConta(page)
    await page.locator('#contaResp').fill(String(c2.a * c2.b))
    await page.locator('#contaResp').press('Enter')
    await expect(page.locator('#pais')).toBeVisible()
    await expect(page.locator('#conta')).toBeHidden()
    await expect(page.locator('#paisTitulo')).toHaveText('Para os pais')

    // fechar o painel devolve o foco à roda dentada
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#config')).toBeFocused()

    expect(erros, 'sem erros de consola').toEqual([])
  })

  test('opção de áudio: biblioteca por omissão, TTS salta a biblioteca e persiste após recarregar', async ({
    page,
  }) => {
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    await waitManifest(page)

    await openParents(page)
    const lib = page.locator('#audioSeg [data-audio="lib"]')
    const tts = page.locator('#audioSeg [data-audio="tts"]')
    await expect(lib).toHaveText('Áudio da biblioteca')
    await expect(tts).toHaveText('Voz do aparelho (TTS)')
    await expect(page.locator('#audioSeg')).toHaveAccessibleName('Áudio')
    await expect(lib, 'biblioteca é o modo por omissão').toHaveAttribute('aria-pressed', 'true')
    await expect(tts).toHaveAttribute('aria-pressed', 'false')
    expect(await page.evaluate(() => (0, eval)('S.audio'))).toBe('lib')
    // o valor por omissão não precisa de estar gravado; o que se escolher fica no aparelho
    const gravado = await page.evaluate(
      () => JSON.parse(localStorage.getItem('caca-letras-v1') ?? 'null')?.audio ?? 'lib',
    )
    expect(gravado).toBe('lib')

    // biblioteca: say usa o MP3 gravado e não chama o TTS
    await page.locator('#fecharPais').click()
    await dizer(page, 'Muito bem!')
    await expect.poll(async () => (await audios(page)).length, { timeout: 5_000 }).toBe(1)
    expect((await audios(page))[0]).toMatch(/assets\/audio\/pt\/[0-9a-f]{40}\.mp3$/)
    expect(await falado(page), 'TTS do aparelho não pode ser chamado').toEqual([])

    // mudar para TTS: efeito imediato na fala seguinte
    await openParents(page)
    await tts.click()
    await expect(tts).toHaveAttribute('aria-pressed', 'true')
    await expect(lib).toHaveAttribute('aria-pressed', 'false')
    expect(await page.evaluate(() => (0, eval)('S.audio'))).toBe('tts')
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('caca-letras-v1') ?? 'null')?.audio),
    ).toBe('tts')
    await page.locator('#fecharPais').click()
    await dizer(page, 'Muito bem!')
    await expect.poll(async () => (await falado(page)).length, { timeout: 5_000 }).toBe(1)
    expect(await falado(page)).toContain('Muito bem!')
    expect((await audios(page)).length, 'modo TTS não toca a biblioteca').toBe(1)

    // persiste após recarregar
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await waitManifest(page)
    expect(await page.evaluate(() => (0, eval)('S.audio'))).toBe('tts')
    await openParents(page)
    await expect(page.locator('#audioSeg [data-audio="tts"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#audioSeg [data-audio="lib"]')).toHaveAttribute('aria-pressed', 'false')

    // voltar à biblioteca: say volta a usar o áudio gravado
    await page.locator('#audioSeg [data-audio="lib"]').click()
    expect(await page.evaluate(() => (0, eval)('S.audio'))).toBe('lib')
    await page.locator('#fecharPais').click()
    await dizer(page, 'Muito bem!')
    // (o reload recomeça a contagem de `new Audio()`: esta é a 1.ª depois de recarregar)
    await expect.poll(async () => (await audios(page)).length, { timeout: 5_000 }).toBe(1)
    expect(await falado(page), 'não deve chamar o TTS no modo biblioteca').toHaveLength(0)
  })

  test('textos PT/EN da roda dentada, conta de adulto e opção de áudio; Cancelar e Escape fecham', async ({
    page,
  }) => {
    await gotoHome(page)
    await expect(page.locator('#config')).toHaveAccessibleName('Definições (para adultos)')

    // EN: arranca em inglês pelo ?lang no endereço (sem escolha guardada)
    await page.goto('/?lang=en', { waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#config')).toHaveAccessibleName('Settings (for grown-ups)')
    await abrirConfig(page)
    await expect(page.locator('#contaTitulo')).toHaveText('Grown-ups only')
    await expect(page.locator('#contaPergunta')).toHaveText(/^To go in, solve: [3-9] × [3-9]$/)
    await expect(page.locator('#contaResp')).toHaveAccessibleName('Answer')
    await expect(page.locator('#contaEntrar')).toHaveText('Enter')
    await expect(page.locator('#contaCancelar')).toHaveText('Cancel')
    await responderConta(page, false)
    await expect(page.locator('#contaErro')).toHaveText('Try again.')
    await responderConta(page, true)
    await expect(page.locator('#pais')).toBeVisible()
    await expect(page.locator('#paisTitulo')).toHaveText('For parents')
    await expect(page.locator('#lingua')).toHaveAccessibleName('Language')
    await expect(page.locator('#lingua [data-lang="en"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#lingua [data-lang="pt"]')).toContainText('Português')
    await expect(page.locator('#audioSeg')).toHaveAccessibleName('Audio')
    await expect(page.locator('#audioSeg [data-audio="lib"]')).toHaveText('Library audio')
    await expect(page.locator('#audioSeg [data-audio="tts"]')).toHaveText('Device voice (TTS)')
    const painel = await page.locator('#pais').innerText()
    for (const pt of ['Idioma', 'Áudio da biblioteca', 'Voz do aparelho', 'Rondas', 'Fechar']) {
      expect(painel, `«${pt}» à vista em inglês`).not.toContain(pt)
    }

    // PT: o seletor de idioma dentro do painel muda tudo na hora, com o painel aberto
    await page.locator('#lingua [data-lang="pt"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#pais')).toBeVisible()
    await expect(page.locator('#paisTitulo')).toHaveText('Para os pais')
    await expect(page.locator('#lingua')).toHaveAccessibleName('Idioma')
    await expect(page.locator('#lingua [data-lang="pt"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#lingua [data-lang="en"]')).toContainText('English')
    await expect(page.locator('#audioSeg')).toHaveAccessibleName('Áudio')
    await expect(page.locator('#lingua [data-lang="pt"]')).toBeFocused()
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#config')).toHaveAccessibleName('Definições (para adultos)')
    await abrirConfig(page)
    await expect(page.locator('#contaTitulo')).toHaveText('Só para adultos')
    await expect(page.locator('#contaPergunta')).toHaveText(/^Para entrar, resolve: [3-9] × [3-9]$/)
    await expect(page.locator('#contaResp')).toHaveAccessibleName('Resposta')

    // Cancelar fecha a conta e devolve o foco à roda
    await page.locator('#contaCancelar').click()
    await expect(page.locator('#conta')).toBeHidden()
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#config')).toBeFocused()

    // Escape também fecha
    await abrirConfig(page)
    await page.keyboard.press('Escape')
    await expect(page.locator('#conta')).toBeHidden()
    await expect(page.locator('#config')).toBeFocused()

    await openParents(page)
    await expect(page.locator('#audioSeg')).toHaveAccessibleName('Áudio')
    await expect(page.locator('#audioSeg [data-audio="lib"]')).toHaveText('Áudio da biblioteca')
    await expect(page.locator('#audioSeg [data-audio="tts"]')).toHaveText('Voz do aparelho (TTS)')
  })

  test('adicionar jogador e fixar um nível persistem após recarregar', async ({ page }) => {
    await gotoHome(page)
    await openParents(page)

    // estado inicial: 2 jogadores, nível automático
    await expect(page.locator('#pj input')).toHaveCount(2)
    await expect(page.locator('#dif-letras-0')).toHaveValue('0')

    // adicionar jogador
    await page.locator('#addJog').click()
    await expect(page.locator('#pj input')).toHaveCount(3)

    // fixar o nível 2 da Caça às Letras para o jogador 1
    await page.locator('#dif-letras-0').selectOption('2')
    await expect(page.locator('#dif-letras-0')).toHaveValue('2')

    // fechar
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#inicio')).toBeVisible()

    // recarregar: o que ficou guardado no aparelho tem de voltar
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)

    await expect(page.locator('#pj input')).toHaveCount(3)
    await expect(page.locator('#dif-letras-0')).toHaveValue('2')

    const guardado = await page.evaluate(() => {
      const raw = localStorage.getItem('caca-letras-v1')
      return raw ? JSON.parse(raw) : null
    })
    expect(guardado?.players?.length).toBe(3)
    expect(guardado?.players?.[0]?.g?.letras?.fixed).toBe(2)
  })

  /**
   * REGRESSÃO (defeito real da app, JGP-3 BLOCK):
   * editar o nome de um jogador dispara `change` -> renderPais('#nomeN') -> focaEm('#nomeN').
   * Esse re-render + focus() (1) rouba o Tab de quem está a sair do campo e (2) faz scroll do
   * painel de volta ao topo a meio do toque, por isso o 1.º toque em "Fechar" cai no overlay e
   * é engolido (o 2.º toque já fecha). Correção sugerida em assets/app.js: não re-renderizar /
   * não refocar no `change` do input de nome (ou usar focus({preventScroll:true}) e preservar
   * o scrollTop do painel).
   */
  test('REGRESSÃO: depois de escrever um nome, o Tab sai do campo e o 1.º toque em Fechar fecha', async ({
    page,
  }) => {
    await gotoHome(page)
    await openParents(page)

    // 1) escrever um nome e sair com Tab: o foco tem de ir para o controlo seguinte
    await page.locator('#nome0').click()
    await page.locator('#nome0').fill('Joana')
    await page.keyboard.press('Tab')
    await expect(page.locator('#nome0')).not.toBeFocused()

    // 2) com um nome acabado de editar, o primeiro toque em "Fechar" tem de fechar o painel
    await page.locator('#nome0').click()
    await page.locator('#nome0').fill('Joana2')
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#inicio')).toBeVisible()
  })

  test('jogadores: 1 a 4, remover com confirmação e voltar a adicionar', async ({ page }) => {
    await gotoHome(page)
    await openParents(page)
    await expect(page.locator('#pj input')).toHaveCount(2)

    // adiciona até 4: o botão de adicionar desaparece no limite
    await page.locator('#addJog').click()
    await page.locator('#nome2').fill('Rita')
    await page.locator('#addJog').click()
    await page.locator('#nome3').fill('João')
    await expect(page.locator('#pj input')).toHaveCount(4)
    await expect(page.locator('#addJog')).toBeHidden()
    await expect(page.locator('#nome2')).toHaveValue('Rita')
    await expect(page.locator('#nome3')).toHaveValue('João')
    await expect(page.locator('#faixa')).toContainText('Rita')
    await expect(page.locator('#faixa .faixaJ')).toHaveCount(4)

    // remover a Rita: o 1.º toque pede confirmação, o 2.º remove
    const removerRita = page.locator('#pj .linha').nth(2).locator('button.acao.perigo')
    await expect(removerRita).toHaveText('Remover')
    await removerRita.click()
    await expect(removerRita).toHaveText('Confirmar: remover?')
    await expect(page.locator('#pj input')).toHaveCount(4)
    await removerRita.click()
    await expect(page.locator('#pj input')).toHaveCount(3)
    await expect(page.locator('#nome2')).toHaveValue('João')
    await expect(page.locator('#faixa')).toContainText('João')
    await expect(page.locator('#addJog')).toBeVisible()
    await expect(page.locator('#faixa .faixaJ')).toHaveCount(3)
    await expect(page.locator('#dif-letras-2')).toHaveCount(1)
    await expect(page.locator('#dif-letras-3')).toHaveCount(0)

    // remover até ficar 1 jogador: com um só já não há botão de remover
    while ((await page.locator('#pj .linha').count()) > 1) {
      const b = page.locator('#pj .linha').last().locator('button.acao.perigo')
      await b.click()
      await b.click()
    }
    await expect(page.locator('#pj input')).toHaveCount(1)
    await expect(page.locator('#pj button.acao.perigo')).toHaveCount(0)
    await expect(page.locator('#faixa .faixaJ')).toHaveCount(1)
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players).toHaveLength(1)

    // recarregar mantém o jogador que ficou
    await page.locator('#fecharPais').click()
    await page.reload({ waitUntil: 'load' })
    await openParents(page)
    await expect(page.locator('#pj input')).toHaveCount(1)
    await expect(page.locator('#addJog')).toBeVisible()
  })

  test('dificuldade por criança/jogo, letras em jogo, voz das letras e rondas persistem', async ({
    page,
  }) => {
    await gotoHome(page)
    await openParents(page)

    // ---- dificuldade: um nível fixo diferente por criança e por jogo ----
    await expect(page.locator('#dif .bloco')).toHaveCount(14)
    await expect(page.locator('#dif-letras-0')).toHaveValue('0')
    await expect(page.locator('#dif-letras-0 option')).toHaveCount(5) // automático + 4 níveis
    await page.locator('#dif-letras-0').selectOption('2')
    await page.locator('#dif-letras-1').selectOption('4')
    await page.locator('#dif-somar-1').selectOption('3')
    await expect(page.locator('#dif-letras-0')).toHaveValue('2')
    await expect(page.locator('#dif-letras-1')).toHaveValue('4')
    await expect(page.locator('#dif-somar-1')).toHaveValue('3')

    // ---- letras em jogo: ligar uma nova, descer até 3 e recusar a 4.ª saída ----
    const totalLetras = await page.evaluate(() => (0, eval)('P.BANK.length') as number)
    await expect(page.locator('#gl button.tecla')).toHaveCount(totalLetras)
    const ativas = async (): Promise<string[]> =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLButtonElement>('#gl button.tecla'))
          .filter((b) => b.getAttribute('aria-pressed') === 'true')
          .map((b) => (b.dataset.foco ?? '').slice(3))
          .sort(),
      )
    expect(await ativas()).toEqual(['A', 'B', 'E', 'I', 'M', 'O', 'P', 'U'])
    await page.locator('#gl button.tecla[aria-label="Letra C"]').click()
    expect(await ativas()).toEqual(['A', 'B', 'C', 'E', 'I', 'M', 'O', 'P', 'U'])
    for (const L of ['A', 'B', 'C', 'E', 'I', 'M']) {
      await page.locator(`#gl button.tecla[aria-label="Letra ${L}"]`).click()
    }
    expect(await ativas()).toEqual(['O', 'P', 'U'])
    await expect(page.locator('#aviso')).toHaveText('')
    // com 3 letras, tentar apagar outra é recusado e o aviso aparece
    await page.locator('#gl button.tecla[aria-label="Letra O"]').click()
    await expect(page.locator('#aviso')).toHaveText('Mantém pelo menos 3 letras em jogo.')
    expect(await ativas()).toEqual(['O', 'P', 'U'])

    // ---- voz das letras: escolher outra forma e escrever uma forma à medida ----
    const totalNomes = await page.evaluate(() => Object.keys((0, eval)('P.NAMES')).length)
    await expect(page.locator('#vl button.tecla')).toHaveCount(totalNomes)
    await expect(page.locator('#vozDica')).toBeVisible()
    await page.locator('#vl button[data-foco="vz-A"]').click()
    await expect(page.locator('#vozDica')).toBeHidden()
    await expect(page.locator('#vozOps button.acao')).toHaveCount(3)
    await page.locator('#vozOps button.acao', { hasText: 'ah' }).click()
    await expect(page.locator('#vozOps button.acao[aria-pressed="true"]')).toHaveText('ah')
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sabichao-voz-v1') ?? 'null')?.A)).toBe(
      'ah',
    )
    await page.locator('#vozOutra').fill('aah')
    await page.locator('#vozOutra').press('Tab')
    await expect(page.locator('#vozOps button.acao[aria-pressed="true"]')).toHaveText('aah')
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sabichao-voz-v1') ?? 'null')?.A)).toBe(
      'aah',
    )

    // ---- rondas por sessão: 6 ----
    await page.locator('#pais [data-r="6"]').click()
    await expect(page.locator('#pais [data-r="6"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#pais [data-r="8"]')).toHaveAttribute('aria-pressed', 'false')

    // ---- fechar e guardar tudo no aparelho ----
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.rounds).toBe(6)
    expect(estado.letters.slice().sort()).toEqual(['O', 'P', 'U'])
    expect(estado.players[0].g.letras.fixed).toBe(2)
    expect(estado.players[1].g.letras.fixed).toBe(4)
    expect(estado.players[1].g.somar.fixed).toBe(3)
    expect(estado.players[0].g.somar.fixed).toBe(0)

    // a sessão seguinte tem 6 estrelas e o Xavier joga no nível fixo 2
    await page.locator('#entrada a[href="#letras"]').click()
    await page.locator('#modoSozinho').click()
    if (await page.locator('#escolha').isVisible()) {
      await page.locator('#jogadores button.jogador').first().click()
    }
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#estrelas span')).toHaveCount(6)
    await expect(page.locator('#nivel i.on')).toHaveCount(2)
    expect(await page.evaluate(() => (0, eval)('G.lv'))).toBe(2)
  })

  test('apagar progresso: confirma, limpa níveis e domínio mas mantém os níveis fixos', async ({
    page,
  }) => {
    await gotoHome(page)
    // progresso semeado (+ um nível fixo que tem de sobreviver)
    await page.evaluate(() => {
      const S = (0, eval)('S') as {
        players: {
          g: Record<string, { level: number; up: number; down: number; fixed: number; m: Record<string, number> }>
          ge: Record<string, { level: number; fixed: number; m: Record<string, number> }>
        }[]
      }
      S.players[0].g.letras.level = 3
      S.players[0].g.letras.up = 2
      S.players[0].g.letras.m = { A: 4, E: 2 }
      S.players[0].g.letras.fixed = 2
      S.players[0].g.contar.level = 3
      S.players[0].g.contar.m = { 5: 3 }
      S.players[0].ge.letras.level = 4
      S.players[0].ge.letras.m = { A: 1 }
      S.players[1].g.letras.level = 3
      S.players[1].g.letras.m = { A: 5 }
      ;(0, eval)('save()')
    })

    await openParents(page)
    await expect(page.locator('#dif-letras-0')).toHaveValue('2')
    await expect(page.locator('#dif-letras-1')).toHaveValue('0')
    await expect(page.locator('#dif-contar-0 option:checked')).toHaveText(/nível 3/)
    await expect(page.locator('#apagar')).toHaveText('Apagar progresso')

    // 1.º toque pede confirmação; o progresso fica como está
    await page.locator('#apagar').click()
    await expect(page.locator('#apagar')).toHaveText('Confirmar: apagar tudo?')
    let estado = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), STATE_KEY)
    expect(estado.players[0].g.letras.level).toBe(3)

    // 2.º toque apaga: níveis e domínio a zero, níveis fixos mantêm-se
    await page.locator('#apagar').click()
    await expect(page.locator('#apagar')).toHaveText('Apagar progresso')
    estado = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), STATE_KEY)
    const p0 = estado.players[0]
    const p1 = estado.players[1]
    expect(p0.g.letras.level).toBe(1)
    expect(p0.g.letras.up).toBe(0)
    expect(p0.g.letras.down).toBe(0)
    expect(p0.g.letras.m).toEqual({})
    expect(p0.g.letras.fixed).toBe(2)
    expect(p0.g.contar.level).toBe(1)
    expect(p0.g.contar.m).toEqual({})
    expect(p0.ge.letras.level).toBe(1)
    expect(p0.ge.letras.m).toEqual({})
    expect(p1.g.letras.level).toBe(1)
    expect(p1.g.letras.m).toEqual({})
    expect(p1.g.letras.fixed).toBe(0)
    // as letras em jogo não são apagadas pelo botão do progresso
    expect(estado.letters).toEqual(['A', 'E', 'I', 'O', 'U', 'M', 'P', 'B'])

    // o painel reflete o estado limpo
    await expect(page.locator('#dif-letras-0')).toHaveValue('2')
    await expect(page.locator('#dif-contar-0 option:checked')).toHaveText(/nível 1/)
  })
})

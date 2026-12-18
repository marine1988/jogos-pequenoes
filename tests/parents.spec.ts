import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  GAMES,
  STATE_KEY,
  abrirConfig,
  falado,
  gotoHome,
  lerConta,
  mockApi,
  openParents,
  responderConta,
  startGame,
  stubVoz,
} from './helpers'

/** Conta os `new Audio()` da biblioteca e termina logo a reprodução (sem som real). */
async function stubAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as {
      __audios: { src: string; paused: boolean; playbackRate: number }[]
    }
    w.__audios = []
    Object.defineProperty(window, 'Audio', {
      value: function (
        this: {
          src: string
          paused: boolean
          playbackRate: number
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
        this.playbackRate = 1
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

  test('velocidade da fala e silenciar: UI, aria-pressed, teclado, persistência e efeito real', async ({
    page,
  }) => {
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    await waitManifest(page)
    await openParents(page)

    const normal = page.locator('#velSeg [data-vel="normal"]')
    const devagar = page.locator('#velSeg [data-vel="devagar"]')
    const mudo = page.locator('#pais [data-mudo]')
    await expect(page.locator('#velSeg')).toHaveAccessibleName('Velocidade da fala')
    await expect(normal).toHaveText('Normal')
    await expect(devagar).toHaveText('Devagar')
    await expect(normal, 'normal é o valor por omissão').toHaveAttribute('aria-pressed', 'true')
    await expect(devagar).toHaveAttribute('aria-pressed', 'false')
    await expect(mudo).toHaveText('Silenciar')
    await expect(mudo).toHaveAccessibleName('Silenciar o som e a voz')
    await expect(mudo).toHaveAttribute('aria-pressed', 'false')
    expect(await page.evaluate(() => (0, eval)('S.velocidade'))).toBe('normal')
    expect(await page.evaluate(() => (0, eval)('S.mudo'))).toBe(false)

    // «devagar»: aria-pressed, estado e localStorage
    await devagar.click()
    await expect(devagar).toHaveAttribute('aria-pressed', 'true')
    await expect(normal).toHaveAttribute('aria-pressed', 'false')
    expect(await page.evaluate(() => (0, eval)('S.velocidade'))).toBe('devagar')
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem('caca-letras-v1') ?? 'null')?.velocidade),
    ).toBe('devagar')

    // teclado: Enter em «Normal» volta a normal; Espaço em «Devagar» volta a devagar
    await normal.focus()
    await page.keyboard.press('Enter')
    await expect(normal).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => (0, eval)('S.velocidade'))).toBe('normal')
    await devagar.focus()
    await page.keyboard.press('Space')
    await expect(devagar).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => (0, eval)('S.velocidade'))).toBe('devagar')

    // mudo pelo teclado: fica premido, grava em S e no localStorage
    await mudo.focus()
    await page.keyboard.press('Enter')
    await expect(mudo).toHaveAttribute('aria-pressed', 'true')
    await expect(mudo).toBeFocused()
    expect(await page.evaluate(() => (0, eval)('S.mudo'))).toBe(true)
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('caca-letras-v1') ?? 'null')?.mudo)).toBe(true)

    // com mudo, say mantém legenda e aria-live mas não toca MP3 nem TTS
    await page.locator('#fecharPais').click()
    await dizer(page, 'Muito bem!')
    await expect(page.locator('#legenda')).toHaveText('Muito bem!')
    await expect(page.locator('#vivo')).toHaveText('Muito bem!')
    await page.waitForTimeout(1100)
    expect(await audios(page), 'mudo não cria Audio').toEqual([])
    expect(await falado(page), 'mudo não chama TTS').toEqual([])

    // persiste após recarregar (estado e botões)
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    expect(await page.evaluate(() => (0, eval)('S.velocidade'))).toBe('devagar')
    expect(await page.evaluate(() => (0, eval)('S.mudo'))).toBe(true)
    await openParents(page)
    await expect(page.locator('#velSeg [data-vel="devagar"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#velSeg [data-vel="normal"]')).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('#pais [data-mudo]')).toHaveAttribute('aria-pressed', 'true')

    // textos em inglês
    await page.locator('#lingua [data-lang="en"]').click()
    await expect(page.locator('#velSeg')).toHaveAccessibleName('Speech speed')
    await expect(normal).toHaveText('Normal')
    await expect(devagar).toHaveText('Slow')
    await expect(mudo).toHaveText('Mute')
    await expect(mudo).toHaveAccessibleName('Mute sound and voice')

    // voltar a PT, tirar o mudo e confirmar que a biblioteca volta a tocar
    await page.locator('#lingua [data-lang="pt"]').click()
    await page.locator('#pais [data-mudo]').click()
    await expect(mudo).toHaveAttribute('aria-pressed', 'false')
    await page.locator('#fecharPais').click()
    await dizer(page, 'Muito bem!')
    await expect.poll(async () => (await audios(page)).length, { timeout: 5_000 }).toBe(1)
  })

  test('botão de silenciar no ecrã do jogo: ≥44 px, aria-pressed e sincronizado com o painel', async ({
    page,
  }) => {
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    await waitManifest(page)
    await startGame(page, 'letras')

    const b = page.locator('#mudoJogo')
    await expect(b).toBeVisible()
    await expect(b).toHaveAccessibleName('Silenciar o som e a voz')
    await expect(b).toHaveAttribute('aria-pressed', 'false')
    const caixa = await b.boundingBox()
    expect(caixa!.width, 'alvo ≥44 px de largura').toBeGreaterThanOrEqual(44)
    expect(caixa!.height, 'alvo ≥44 px de altura').toBeGreaterThanOrEqual(44)

    await b.click()
    await expect(b).toHaveAttribute('aria-pressed', 'true')
    expect(await page.evaluate(() => (0, eval)('S.mudo'))).toBe(true)

    // o painel dos pais mostra o mesmo estado e destrava-o
    await page.locator('#casa').click()
    await expect(page.locator('#menu')).toBeVisible()
    await page.locator('#menuVoltar').click()
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)
    await expect(page.locator('#pais [data-mudo]')).toHaveAttribute('aria-pressed', 'true')
    await page.locator('#pais [data-mudo]').click()
    await expect(page.locator('#pais [data-mudo]')).toHaveAttribute('aria-pressed', 'false')
    await page.locator('#fecharPais').click()

    // ao entrar outra vez no jogo o botão reflete o estado (sem mudo)
    await startGame(page, 'letras')
    await expect(page.locator('#mudoJogo')).toHaveAttribute('aria-pressed', 'false')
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

/* ---------------------------------------------------------------------------------------------
 * Conta online (JGP-39): secção «Conta online» no painel, diálogos criar/entrar, sessão e
 * envio de pontuações — sempre contra a API falsa (`mockApi`), sem rede.
 * ------------------------------------------------------------------------------------------- */

/**
 * Erros de consola/exceções da app. Ignora a linha genérica do browser
 * («Failed to load resource: … status of 4xx/5xx») para respostas HTTP de erro simuladas.
 */
function errosDe(page: Page): string[] {
  const erros: string[] = []
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    if (/^Failed to load resource: the server responded with a status of \d+/.test(m.text())) return
    erros.push(m.text())
  })
  page.on('pageerror', (e) => erros.push(e.message))
  return erros
}

const lerEstado = (page: Page) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), STATE_KEY)

/** Cria conta numa linha da secção «Conta online» do painel dos pais. */
async function criarContaNaLinha(
  page: Page,
  linha: Locator,
  nome: string,
  pin: string,
): Promise<void> {
  await linha.locator('button[data-conta="criar"]').click()
  await expect(page.locator('#dlgCriar')).toBeVisible()
  await page.locator('#criarNome').fill(nome)
  await page.locator('#criarPin').fill(pin)
  await page.locator('#criarPin2').fill(pin)
  await page.locator('#criarOk').click()
  await expect(page.locator('#dlgCriar')).toBeHidden()
  await expect(linha.locator('.contaEstado')).toHaveText(`conta: ${nome}`)
}

test.describe('Conta online (JGP-39)', () => {
  test('criar conta (201) liga à criança, envia o progresso e persiste após reload', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const api = await mockApi(page)
    await gotoHome(page)
    await openParents(page)

    const sec = page.locator('#contaOnline')
    await expect(sec).toBeVisible()
    await expect(sec.locator('h3')).toHaveText('Conta online')
    await expect(sec).toContainText('nada de emails')
    const linha0 = sec.locator('.contaRow').first()
    await expect(sec.locator('.contaRow')).toHaveCount(2)
    await expect(linha0.locator('.contaEstado')).toHaveText('sem conta')
    await expect(linha0.locator('button[data-conta="criar"]')).toHaveText('Criar conta')
    await expect(linha0.locator('button[data-conta="entrar"]')).toHaveText('Entrar')

    // diálogo «Criar conta»: nome pré-preenchido, PIN e repetir PIN
    await linha0.locator('button[data-conta="criar"]').click()
    const dlg = page.locator('#dlgCriar')
    await expect(dlg).toBeVisible()
    await expect(dlg).toHaveAttribute('role', 'dialog')
    await expect(dlg).toHaveAttribute('aria-modal', 'true')
    await expect(page.locator('#criarTitulo')).toHaveText('Criar conta de jogador')
    await expect(page.locator('#criarNome')).toHaveValue('Criança 1')
    await expect(page.locator('#criarNome')).toBeFocused()
    await page.locator('#criarNome').fill('Lia')
    await page.locator('#criarPin').fill('4821')
    await page.locator('#criarPin2').fill('4821')
    await page.locator('#criarOk').click()

    await expect(dlg).toBeHidden()
    await expect(linha0.locator('.contaEstado')).toHaveText('conta: Lia')
    await expect(linha0.locator('button[data-conta="sair"]')).toHaveText('Sair')
    await expect(linha0.locator('button[data-conta="apagar"]')).toHaveText('Apagar conta')

    // pedidos: POST /api/conta (nome, PIN, avatar) -> POST /api/pontuacao -> GET /api/conta
    const criar = api.chamadas.find((c) => c.rota === 'conta' && c.metodo === 'POST')
    expect(criar?.corpo).toMatchObject({ nome: 'Lia', pin: '4821' })
    expect(typeof criar?.corpo.avatar, 'avatar enviado com a conta').toBe('string')
    const envio = api.chamadas.find((c) => c.rota === 'pontuacao' && c.metodo === 'POST')
    expect(envio, 'progresso local enviado ao criar a conta').toBeTruthy()
    expect(Object.keys(envio!.corpo.pontuacoes).sort()).toEqual(
      GAMES.map((g) => g.id).sort(),
    )
    expect(envio!.token).toBe(criar && api.contas.get('lia')!.token)
    expect(api.chamadas.some((c) => c.rota === 'conta' && c.metodo === 'GET')).toBe(true)

    // guardado na criança (token, nome, avatar); a outra criança fica sem conta
    const est = await lerEstado(page)
    expect(est.players[0].online).toMatchObject({ nome: 'Lia' })
    expect(typeof est.players[0].online.token).toBe('string')
    expect(est.players[0].online.token.length).toBeGreaterThan(0)
    expect(est.players[1].online).toBeNull()

    // recarregar: a conta persiste e o arranque volta a ler GET /api/conta
    const getsAntes = api.chamadas.filter((c) => c.rota === 'conta' && c.metodo === 'GET').length
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect
      .poll(() => api.chamadas.filter((c) => c.rota === 'conta' && c.metodo === 'GET').length)
      .toBeGreaterThan(getsAntes)
    await openParents(page)
    await expect(
      page.locator('#contaOnline .contaRow').first().locator('.contaEstado'),
    ).toHaveText('conta: Lia')
    expect(erros).toEqual([])
  })

  test('criar conta: validações locais, nome já existe (409), Cancelar e Escape', async ({
    page,
  }) => {
    const erros = errosDe(page)
    await mockApi(page, { contas: [{ nome: 'Lia', pin: '4821' }] })
    await gotoHome(page)
    await openParents(page)

    const linha0 = page.locator('#contaOnline .contaRow').first()
    await linha0.locator('button[data-conta="criar"]').click()
    await expect(page.locator('#dlgCriar')).toBeVisible()

    // nome curto
    await page.locator('#criarNome').fill('Li')
    await page.locator('#criarPin').fill('1234')
    await page.locator('#criarPin2').fill('1234')
    await page.locator('#criarOk').click()
    await expect(page.locator('#criarErro')).toHaveText('O nome tem de ter 3 a 12 caracteres.')

    // PIN só aceita dígitos e tem de ter 4
    await page.locator('#criarNome').fill('Nova')
    await page.locator('#criarPin').fill('12ab')
    await expect(page.locator('#criarPin')).toHaveValue('12')
    await page.locator('#criarPin2').fill('1234')
    await page.locator('#criarOk').click()
    await expect(page.locator('#criarErro')).toHaveText('O PIN tem de ter 4 números.')

    // PINs diferentes
    await page.locator('#criarPin').fill('1234')
    await page.locator('#criarPin2').fill('4321')
    await page.locator('#criarOk').click()
    await expect(page.locator('#criarErro')).toHaveText('Os PIN não são iguais.')

    // 409 nome_existe (sem distinguir maiúsculas)
    await page.locator('#criarNome').fill('lia')
    await page.locator('#criarPin').fill('1234')
    await page.locator('#criarPin2').fill('1234')
    await page.locator('#criarOk').click()
    await expect(page.locator('#criarErro')).toHaveText('Esse nome já existe. Escolhe outro.')
    await expect(page.locator('#dlgCriar')).toBeVisible()
    const online0 = await page.evaluate(() => {
      const S = (0, eval)('S') as { players: { online?: unknown }[] }
      return S.players[0].online ?? null
    })
    expect(online0).toBeNull()

    // Cancelar fecha e devolve o foco ao botão que abriu o diálogo
    await page.locator('#criarCancelar').click()
    await expect(page.locator('#dlgCriar')).toBeHidden()
    await expect(linha0.locator('button[data-conta="criar"]')).toBeFocused()

    // Escape também fecha
    await linha0.locator('button[data-conta="criar"]').click()
    await expect(page.locator('#dlgCriar')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('#dlgCriar')).toBeHidden()
    await expect(linha0.locator('button[data-conta="criar"]')).toBeFocused()
    expect(erros).toEqual([])
  })

  test('entrar: PIN errado (401), bloqueio (429), PIN certo funde os níveis do servidor (g e ge)', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const api = await mockApi(page, {
      contas: [{ nome: 'Lia', pin: '4821', avatar: '🦉', pontuacoes: { letras: 4, contar: 2 } }],
    })
    await gotoHome(page)
    await openParents(page)

    const linha0 = page.locator('#contaOnline .contaRow').first()
    await linha0.locator('button[data-conta="entrar"]').click()
    await expect(page.locator('#dlgEntrar')).toBeVisible()
    await expect(page.locator('#dlgEntrar')).toHaveAttribute('role', 'dialog')
    await expect(page.locator('#entrarTitulo')).toHaveText('Entrar numa conta')
    await expect(page.locator('#entrarNome')).toHaveValue('')

    // PIN errado -> 401 {erro:'pin'}
    await page.locator('#entrarNome').fill('Lia')
    await page.locator('#entrarPin').fill('0000')
    await page.locator('#entrarOk').click()
    await expect(page.locator('#entrarErro')).toHaveText('PIN errado.')
    await expect(page.locator('#dlgEntrar')).toBeVisible()

    // demasiadas tentativas -> 429 {erro:'bloqueado', segundos}
    api.estado.bloqueado = 120
    await page.locator('#entrarOk').click()
    await expect(page.locator('#entrarErro')).toHaveText('Demasiadas tentativas. Espera 120 s.')
    api.estado.bloqueado = null

    // PIN certo: liga a conta, envia o progresso local e funde o do servidor (máximo)
    await page.locator('#entrarPin').fill('4821')
    await page.locator('#entrarOk').click()
    await expect(page.locator('#dlgEntrar')).toBeHidden()
    await expect(linha0.locator('.contaEstado')).toHaveText('conta: Lia')
    await expect(page.locator('#contaAviso')).toHaveText('')

    const niveis = await page.evaluate(() => {
      const S = (0, eval)('S') as {
        players: { g: Record<string, { level: number }>; ge: Record<string, { level: number }> }[]
      }
      return {
        gLetras: S.players[0].g.letras.level,
        geLetras: S.players[0].ge.letras.level,
        gContar: S.players[0].g.contar.level,
        geContar: S.players[0].ge.contar.level,
      }
    })
    expect(niveis).toEqual({ gLetras: 4, geLetras: 4, gContar: 2, geContar: 2 })
    // o painel reflete o nível fundido
    await expect(page.locator('#dif-letras-0 option:checked')).toHaveText(/nível 4/)

    // o primeiro POST /api/pontuacao levou o progresso local (antes de fundir)
    const envio = api.chamadas.find((c) => c.rota === 'pontuacao' && c.metodo === 'POST')
    expect(envio, 'POST /api/pontuacao ao entrar').toBeTruthy()
    expect(envio!.corpo.pontuacoes.letras).toBe(1)
    expect(envio!.token).toBe(api.contas.get('lia')!.token)

    // estado gravado com a conta nos dois idiomas fundidos
    const est = await lerEstado(page)
    expect(est.players[0].online.nome).toBe('Lia')
    expect(est.players[0].g.letras.level).toBe(4)
    expect(est.players[0].ge.letras.level).toBe(4)

    // sem rede (status 0) -> mensagem de «sem ligação»
    const msg = await page.evaluate(() => {
      const erroApi = (0, eval)('erroApi') as (r: { status: number }) => string
      return erroApi({ status: 0 })
    })
    expect(msg).toBe('Sem ligação à internet. Tenta outra vez.')
    expect(erros).toEqual([])
  })

  test('sair: POST /api/sair, apaga p.online e o progresso local mantém-se', async ({ page }) => {
    const erros = errosDe(page)
    const api = await mockApi(page)
    await gotoHome(page)
    await openParents(page)
    const linha0 = page.locator('#contaOnline .contaRow').first()
    await criarContaNaLinha(page, linha0, 'Lia', '4821')
    const token = (await lerEstado(page)).players[0].online.token as string

    await linha0.locator('button[data-conta="sair"]').click()
    await expect(linha0.locator('.contaEstado')).toHaveText('sem conta')
    await expect(linha0.locator('button[data-conta="criar"]')).toBeVisible()
    await expect(linha0.locator('button[data-conta="entrar"]')).toBeVisible()
    await expect
      .poll(() => api.chamadas.some((c) => c.rota === 'sair' && c.metodo === 'POST' && c.token === token))
      .toBe(true)
    const est = await lerEstado(page)
    expect(est.players[0].online).toBeNull()
    expect(est.players[0].g.letras.level, 'o progresso fica no aparelho').toBeGreaterThanOrEqual(1)
    expect(erros).toEqual([])
  })

  test('apagar conta: pede confirmação, DELETE /api/conta e limpa p.online', async ({ page }) => {
    const erros = errosDe(page)
    const api = await mockApi(page)
    await gotoHome(page)
    await openParents(page)
    const linha0 = page.locator('#contaOnline .contaRow').first()
    await criarContaNaLinha(page, linha0, 'Lia', '4821')
    const token = (await lerEstado(page)).players[0].online.token as string

    const apagar = linha0.locator('button[data-conta="apagar"]')
    await apagar.click()
    await expect(apagar).toHaveText('Confirmar: apagar conta?')
    expect(
      api.chamadas.some((c) => c.rota === 'conta' && c.metodo === 'DELETE'),
      'o 1.º toque só pede confirmação',
    ).toBe(false)

    await apagar.click()
    await expect(linha0.locator('.contaEstado')).toHaveText('sem conta')
    await expect(linha0.locator('button[data-conta="criar"]')).toBeVisible()
    await expect
      .poll(() =>
        api.chamadas.some(
          (c) => c.rota === 'conta' && c.metodo === 'DELETE' && c.token === token,
        ),
      )
      .toBe(true)
    const est = await lerEstado(page)
    expect(est.players[0].online).toBeNull()
    expect(est.players[0].g.letras.level, 'o progresso local mantém-se').toBe(1)
    expect(erros).toEqual([])
  })

  test('sessão expirada no arranque: 401 limpa p.online e o painel diz «A sessão terminou»', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const api = await mockApi(page)
    await gotoHome(page)
    await openParents(page)
    const linha0 = page.locator('#contaOnline .contaRow').first()
    await criarContaNaLinha(page, linha0, 'Lia', '4821')
    const token = (await lerEstado(page)).players[0].online.token as string

    // o token deixa de valer: no arranque a app limpa a conta e avisa no painel
    api.estado.tokensInvalidos.add(token)
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect
      .poll(() => api.chamadas.some((c) => c.rota === 'conta' && c.metodo === 'GET' && c.token === token))
      .toBe(true)
    await openParents(page)
    await expect(page.locator('#contaAviso')).toHaveText('A sessão terminou. Entra outra vez.')
    await expect(
      page.locator('#contaOnline .contaRow').first().locator('.contaEstado'),
    ).toHaveText('sem conta')
    const est = await lerEstado(page)
    expect(est.players[0].online).toBeNull()
    expect(erros).toEqual([])
  })

  test('mudar de nível dispara POST /api/pontuacao depois do debounce, com o payload certo e sem repetir', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const api = await mockApi(page)
    await gotoHome(page)
    await openParents(page)
    const linha0 = page.locator('#contaOnline .contaRow').first()
    await criarContaNaLinha(page, linha0, 'Lia', '4821')
    const token = (await lerEstado(page)).players[0].online.token as string
    // espera pelo envio inicial da criação da conta
    await expect.poll(() => api.chamadas.filter((c) => c.rota === 'pontuacao').length).toBeGreaterThan(0)
    const depoisCriar = api.chamadas.length

    // progresso local: máximo dos dois idiomas e dos níveis fixados
    await page.evaluate(() => {
      const S = (0, eval)('S') as {
        players: { g: Record<string, { level: number; fixed: number }>; ge: Record<string, { level: number; fixed: number }> }[]
      }
      const p = S.players[0]
      p.g.letras.level = 2
      p.ge.letras.level = 4
      p.g.somar.fixed = 3
      p.ge.somar.level = 1
      ;(0, eval)('save()')
    })

    // debounce ~1,2 s: ainda não saiu nenhum pedido
    await page.waitForTimeout(350)
    expect(
      api.chamadas.slice(depoisCriar).filter((c) => c.rota === 'pontuacao'),
      'o envio é adiado (debounce)',
    ).toHaveLength(0)

    await expect
      .poll(() => api.chamadas.slice(depoisCriar).filter((c) => c.rota === 'pontuacao').length, {
        timeout: 5_000,
      })
      .toBe(1)
    const envio = api.chamadas.slice(depoisCriar).filter((c) => c.rota === 'pontuacao')[0]
    expect(envio.metodo).toBe('POST')
    expect(envio.token).toBe(token)
    expect(Object.keys(envio.corpo.pontuacoes).sort()).toEqual(GAMES.map((g) => g.id).sort())
    expect(envio.corpo.pontuacoes.letras, 'máximo de g e ge').toBe(4)
    expect(envio.corpo.pontuacoes.somar, 'nível fixado conta').toBe(3)
    expect(envio.corpo.pontuacoes.contar, 'sem progresso fica no 1').toBe(1)

    // guardar outra vez sem alterações não repete o mesmo pedido
    await page.evaluate(() => {
      ;(0, eval)('save()')
    })
    await page.waitForTimeout(1_600)
    expect(
      api.chamadas.slice(depoisCriar).filter((c) => c.rota === 'pontuacao'),
      'pedidos iguais não se repetem',
    ).toHaveLength(1)
    expect(erros).toEqual([])
  })

  test('textos PT/EN da conta online e dos diálogos; Escape fecha o diálogo', async ({ page }) => {
    const erros = errosDe(page)
    await mockApi(page)
    await gotoHome(page)
    await page.goto('/?lang=en', { waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)

    const sec = page.locator('#contaOnline')
    await expect(sec.locator('h3')).toHaveText('Online account')
    await expect(sec).toContainText('no emails')
    const linha0 = sec.locator('.contaRow').first()
    await expect(linha0.locator('.contaEstado')).toHaveText('no account')
    await expect(linha0.locator('button[data-conta="criar"]')).toHaveText('Create account')
    await expect(linha0.locator('button[data-conta="entrar"]')).toHaveText('Sign in')
    // nada em português na secção nova
    const texto = await sec.innerText()
    for (const pt of ['Conta online', 'sem conta', 'Criar conta', 'Apagar conta', 'Sair']) {
      expect(texto, `«${pt}» à vista em inglês`).not.toContain(pt)
    }

    // diálogo «Sign in»
    await linha0.locator('button[data-conta="entrar"]').click()
    await expect(page.locator('#entrarTitulo')).toHaveText('Sign in to an account')
    await expect(page.locator('label[for="entrarNome"]')).toHaveText('Player name')
    await expect(page.locator('label[for="entrarPin"]')).toHaveText('PIN (4 numbers)')
    await expect(page.locator('#entrarOk')).toHaveText('Sign in')
    await expect(page.locator('#entrarCancelar')).toHaveText('Cancel')
    await page.keyboard.press('Escape')
    await expect(page.locator('#dlgEntrar')).toBeHidden()
    await expect(linha0.locator('button[data-conta="entrar"]')).toBeFocused()

    // diálogo «Create account»
    await linha0.locator('button[data-conta="criar"]').click()
    await expect(page.locator('#criarTitulo')).toHaveText('Create player account')
    await expect(page.locator('label[for="criarNome"]')).toHaveText('Player name')
    await expect(page.locator('label[for="criarPin"]')).toHaveText('PIN (4 numbers)')
    await expect(page.locator('label[for="criarPin2"]')).toHaveText('Repeat the PIN')
    await expect(page.locator('#criarOk')).toHaveText('Create')
    await expect(page.locator('#criarCancelar')).toHaveText('Cancel')
    await page.locator('#criarCancelar').click()
    await expect(page.locator('#dlgCriar')).toBeHidden()
    expect(erros).toEqual([])
  })

  test('estado antigo sem p.online ou com p.online inválido não rebenta e fica «sem conta»', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const api = await mockApi(page)
    await gotoHome(page)
    await page.evaluate((k) => {
      const S = JSON.parse(JSON.stringify((0, eval)('S'))) as {
        players: { online?: unknown }[]
      }
      S.players[0].online = { token: 123, nome: 'Lia' }
      S.players[1].online = { token: 'abc', nome: 42 }
      localStorage.setItem(k, JSON.stringify(S))
    }, STATE_KEY)

    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)
    let linhas = page.locator('#contaOnline .contaRow')
    await expect(linhas.nth(0).locator('.contaEstado')).toHaveText('sem conta')
    await expect(linhas.nth(1).locator('.contaEstado')).toHaveText('sem conta')
    let online = await page.evaluate(() => {
      const S = (0, eval)('S') as { players: { online?: unknown }[] }
      return S.players.map((p) => p.online ?? null)
    })
    expect(online).toEqual([null, null])

    // estado antigo de todo: sem a chave «online» (e sem os campos que vieram depois)
    await page.evaluate((k) => {
      const S = JSON.parse(JSON.stringify((0, eval)('S'))) as {
        players: Record<string, unknown>[]
      }
      for (const p of S.players) {
        delete p.online
        delete p.ge
        delete p.companhia
        delete p.duelos
        delete p.faixa
      }
      localStorage.setItem(k, JSON.stringify(S))
    }, STATE_KEY)
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)
    linhas = page.locator('#contaOnline .contaRow')
    await expect(linhas).toHaveCount(2)
    await expect(linhas.nth(0).locator('.contaEstado')).toHaveText('sem conta')
    await expect(linhas.nth(1).locator('.contaEstado')).toHaveText('sem conta')
    online = await page.evaluate(() => {
      const S = (0, eval)('S') as { players: { online?: unknown }[] }
      return S.players.map((p) => p.online ?? null)
    })
    expect(online).toEqual([null, null])
    // sem sessão válida não sai nenhum pedido à API
    expect(api.chamadas.filter((c) => c.rota !== 'ranking'), 'pedidos à API sem sessão').toEqual([])
    expect(erros).toEqual([])
  })

  test('nome: o campo limita a 12 caracteres e o erro local aparece se o limite for contornado', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const api = await mockApi(page)
    await gotoHome(page)
    await openParents(page)
    const linha0 = page.locator('#contaOnline .contaRow').first()
    await linha0.locator('button[data-conta="criar"]').click()
    await expect(page.locator('#dlgCriar')).toBeVisible()

    const nome = page.locator('#criarNome')
    await expect(nome).toHaveAttribute('maxlength', '12')
    // a escrever além do limite o campo corta nos 12 caracteres
    await nome.fill('NomeDemasiadoLongo')
    expect((await nome.inputValue()).length, 'o campo corta a 12 caracteres').toBe(12)
    // se o limite for contornado (p.ex. autofill), a validação local trava
    await nome.evaluate((el) => el.removeAttribute('maxlength'))
    await nome.fill('NomeDemasiadoLongo')
    await page.locator('#criarPin').fill('1234')
    await page.locator('#criarPin2').fill('1234')
    await page.locator('#criarOk').click()
    await expect(page.locator('#criarErro')).toHaveText('O nome tem de ter 3 a 12 caracteres.')
    await expect(page.locator('#dlgCriar')).toBeVisible()
    expect(
      api.chamadas.filter((c) => c.rota === 'conta' && c.metodo === 'POST'),
      'nome demasiado longo não chega à API',
    ).toHaveLength(0)

    // o mesmo no diálogo «Entrar»
    await page.locator('#criarCancelar').click()
    await linha0.locator('button[data-conta="entrar"]').click()
    await expect(page.locator('#dlgEntrar')).toBeVisible()
    await expect(page.locator('#entrarNome')).toHaveAttribute('maxlength', '12')
    await page.locator('#entrarNome').evaluate((el) => el.removeAttribute('maxlength'))
    await page.locator('#entrarNome').fill('NomeDemasiadoLongo')
    await page.locator('#entrarPin').fill('4821')
    await page.locator('#entrarOk').click()
    await expect(page.locator('#entrarErro')).toHaveText('O nome tem de ter 3 a 12 caracteres.')
    expect(api.chamadas.filter((c) => c.rota === 'entrar'), 'não chega à API').toHaveLength(0)
    expect(erros).toEqual([])
  })

  test('bloqueio ao 5.º PIN errado seguido (429): nem o PIN certo entra durante o bloqueio', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const api = await mockApi(page, { contas: [{ nome: 'Lia', pin: '4821' }] })
    await gotoHome(page)
    await openParents(page)
    const linha0 = page.locator('#contaOnline .contaRow').first()
    await linha0.locator('button[data-conta="entrar"]').click()
    await expect(page.locator('#dlgEntrar')).toBeVisible()
    await page.locator('#entrarNome').fill('Lia')

    // 4 PIN errados seguidos: 401 «PIN errado.»
    for (let i = 1; i <= 4; i++) {
      await page.locator('#entrarPin').fill(String(1000 + i))
      await page.locator('#entrarOk').click()
      await expect(page.locator('#entrarErro'), `erro ${i}`).toHaveText('PIN errado.')
      await expect(page.locator('#dlgEntrar')).toBeVisible()
    }
    // 5.º erro: a API bloqueia 5 min (429 {erro:'bloqueado', segundos}) e o diálogo explica
    await page.locator('#entrarPin').fill('1005')
    await page.locator('#entrarOk').click()
    await expect(page.locator('#entrarErro')).toHaveText('Demasiadas tentativas. Espera 300 s.')
    expect(
      api.chamadas.filter((c) => c.rota === 'entrar').map((c) => c.corpo.pin),
      'tentativas enviadas',
    ).toEqual(['1001', '1002', '1003', '1004', '1005'])

    // durante o bloqueio, mesmo o PIN certo dá 429 e nada é ligado
    await page.locator('#entrarPin').fill('4821')
    await page.locator('#entrarOk').click()
    await expect(page.locator('#entrarErro')).toHaveText('Demasiadas tentativas. Espera 300 s.')
    await expect(linha0.locator('.contaEstado')).toHaveText('sem conta')
    await expect(linha0.locator('button[data-conta="criar"]')).toBeVisible()
    let online0 = await page.evaluate(() => {
      const S = (0, eval)('S') as { players: { online?: unknown }[] }
      return S.players[0].online ?? null
    })
    expect(online0).toBeNull()

    // passado o bloqueio, o PIN certo entra e volta a ligar a conta
    api.estado.bloqueado = null
    await page.locator('#entrarOk').click()
    await expect(page.locator('#dlgEntrar')).toBeHidden()
    await expect(linha0.locator('.contaEstado')).toHaveText('conta: Lia')
    online0 = await page.evaluate(() => {
      const S = (0, eval)('S') as { players: { online?: { nome?: string } }[] }
      return S.players[0].online ?? null
    })
    expect(online0).toMatchObject({ nome: 'Lia' })
    expect(erros).toEqual([])
  })

  test('conta ligada à criança certa: criar na 2.ª criança não toca na 1.ª', async ({ page }) => {
    const erros = errosDe(page)
    const api = await mockApi(page)
    await gotoHome(page)
    await openParents(page)

    const linhas = page.locator('#contaOnline .contaRow')
    await expect(linhas).toHaveCount(2)
    await criarContaNaLinha(page, linhas.nth(1), 'Rui', '1357')

    await expect(linhas.nth(0).locator('.contaEstado'), 'a 1.ª criança fica sem conta').toHaveText(
      'sem conta',
    )
    await expect(linhas.nth(1).locator('.contaEstado')).toHaveText('conta: Rui')

    const est = await lerEstado(page)
    expect(est.players[0].online, 'a 1.ª criança não recebe a sessão').toBeNull()
    expect(est.players[1].online.nome).toBe('Rui')
    const token = est.players[1].online.token as string
    const criar = api.chamadas.find((c) => c.rota === 'conta' && c.metodo === 'POST')
    expect(criar?.corpo.nome).toBe('Rui')
    expect(token).toBe(api.contas.get('rui')!.token)
    // o progresso enviado é o do jogador daquela linha (token da 2.ª criança)
    expect(
      api.chamadas.some((c) => c.rota === 'pontuacao' && c.metodo === 'POST' && c.token === token),
      'POST /api/pontuacao com o token da conta criada',
    ).toBe(true)

    // recarregar: a conta continua na 2.ª criança e a 1.ª fica sem conta
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)
    await expect(page.locator('#contaOnline .contaRow').nth(0).locator('.contaEstado')).toHaveText(
      'sem conta',
    )
    await expect(page.locator('#contaOnline .contaRow').nth(1).locator('.contaEstado')).toHaveText(
      'conta: Rui',
    )
    // e é a conta da 2.ª criança que é lida no arranque (GET /api/conta com o token dela)
    await expect
      .poll(() =>
        api.chamadas.some((c) => c.rota === 'conta' && c.metodo === 'GET' && c.token === token),
      )
      .toBe(true)
    expect(erros).toEqual([])
  })
})

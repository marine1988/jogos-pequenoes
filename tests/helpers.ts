import { expect, type Locator, type Page } from '@playwright/test'

/** Os catorze jogos, pela ordem em que aparecem na página inicial. */
export const GAMES = [
  { id: 'letras', pt: 'Caça às Letras', en: 'Letter Hunt' },
  { id: 'juntar', pt: 'Juntar Letras', en: 'Build Words' },
  { id: 'contar', pt: 'Contar', en: 'Counting' },
  { id: 'numeros', pt: 'Encontrar Números', en: 'Find the Number' },
  { id: 'mais', pt: 'Mais ou Menos', en: 'More or Less' },
  { id: 'somar', pt: 'Somar', en: 'Adding' },
  { id: 'memoria', pt: 'Memória', en: 'Memory' },
  { id: 'formas', pt: 'Formas', en: 'Shapes' },
  { id: 'palmas', pt: 'Bater Palmas', en: 'Clap the Syllables' },
  { id: 'comeca', pt: 'Começa Por…', en: 'Starts With…' },
  { id: 'rimar', pt: 'Rimar', en: 'Rhyme Time' },
  { id: 'ler', pt: 'Lê e Escolhe', en: 'Read and Choose' },
  { id: 'pontinhos', pt: 'Pontinhos', en: 'Dots' },
  { id: 'falta', pt: 'Qual Falta?', en: "What's Missing?" },
] as const

export type GameId = (typeof GAMES)[number]['id']

/** Chaves do localStorage: progresso dos jogos e marca do questionário já feito. */
export const STATE_KEY = 'caca-letras-v1'
export const ONB_KEY = 'sabichao-onb-v1'

export type Faixa = '3-4' | '5-6' | '7+'

/** Nome da faixa tal como aparece no ecrã (PT). */
export const FAIXA_PT: Record<Faixa, string> = {
  '3-4': '3 a 4 anos',
  '5-6': '5 a 6 anos',
  '7+': '7 anos ou mais',
}

/**
 * Abre a página inicial com o questionário já marcado como feito (os testes que não são
 * do onboarding não devem parar no ecrã "Vamos começar?").
 */
export async function gotoHome(page: Page): Promise<void> {
  await page.addInitScript((chave) => {
    try {
      localStorage.setItem(chave, '1')
    } catch {
      /* sem localStorage: a app volta a mostrar o questionário, o teste falha à vista */
    }
  }, ONB_KEY)
  await page.goto('/', { waitUntil: 'load' })
  await expect(page.locator('#inicio')).toBeVisible()
}

/** Primeira utilização: o questionário aparece antes da página inicial. */
export async function gotoFirstRun(page: Page, query = ''): Promise<void> {
  await page.goto('/' + query, { waitUntil: 'load' })
  await expect(page.locator('#onboarding')).toBeVisible()
}

/**
 * Mantém premido 1,5 s (o handler exige 1,2 s de pointerdown).
 * Usa o rato real para disparar pointerdown/pointerup como um dedo.
 */
export async function longPress(page: Page, locator: Locator, ms = 1500): Promise<void> {
  await locator.scrollIntoViewIfNeeded()
  const box = await locator.boundingBox()
  if (!box) throw new Error(`elemento sem caixa visível: ${String(locator)}`)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
}

/** Abre o painel dos pais com o toque longo que a app exige. */
export async function openParents(page: Page): Promise<void> {
  await longPress(page, page.locator('#abrirPais'))
  await expect(page.locator('#pais')).toBeVisible()
}

/** Entra num jogo a partir do cartão da página inicial: modo «Sozinho» e 1.º jogador. */
export async function startGame(page: Page, id: GameId): Promise<void> {
  await page.locator(`#entrada a[href="#${id}"]`).click()
  await expect(page.locator('#modo')).toBeVisible()
  await page.locator('#modoSozinho').click()
  // Com mais de um jogador a app pergunta primeiro qual deles joga sozinho.
  if (await page.locator('#escolha').isVisible()) {
    await page.locator('#jogadores button.jogador').first().click()
  }
  await expect(page.locator('#jogo')).toBeVisible()
}

/** Responde ao questionário de primeira utilização (3 passos). */
export async function completarOnb(
  page: Page,
  o: { n?: 1 | 2; nomes?: string[]; sexos?: ('m' | 'f')[]; faixa?: Faixa | Faixa[] } = {},
): Promise<void> {
  const n = o.n ?? 2
  await page.getByRole('radio', { name: n === 1 ? 'Uma criança' : 'Duas crianças' }).check()
  await page.locator('#onbSeguir').click()

  for (let i = 0; i < n; i++) {
    if (o.nomes?.[i]) await page.locator(`#onbNome${i}`).fill(o.nomes[i])
    if (o.sexos?.[i]) {
      await page.locator('.onbPessoa').nth(i).locator(`button[data-sexo="${o.sexos[i]}"]`).click()
    }
  }
  await page.locator('#onbSeguir').click()

  if (o.faixa) {
    /* uma faixa por criança; um valor único aplica-se a todas */
    const faixas = Array.isArray(o.faixa) ? o.faixa : [o.faixa]
    for (let i = 0; i < n; i++) {
      const f = faixas[i] ?? faixas[0]
      await page
        .locator('.onbIdade')
        .nth(i)
        .getByRole('radio', { name: FAIXA_PT[f] })
        .check()
    }
  }
  await page.locator('#onbSeguir').click()
  await expect(page.locator('#inicio')).toBeVisible()
}

/**
 * Substitui a voz do aparelho por um espião: guarda o texto de cada frase em
 * `window.__falado` e, por omissão, termina logo a fala (não bloqueia nada).
 * `bloquear: true` simula uma voz que nunca termina — a interação tem de continuar viva.
 */
export async function stubVoz(page: Page, o: { bloquear?: boolean } = {}): Promise<void> {
  await page.addInitScript(({ bloquear }) => {
    const w = window as unknown as { __falado: string[] }
    w.__falado = []
    const stub = {
      speak(u: { text: string; onend?: () => void }) {
        w.__falado.push(u.text)
        if (!bloquear) setTimeout(() => u.onend?.(), 0)
      },
      cancel() {},
      getVoices: () => [],
      addEventListener() {},
      removeEventListener() {},
    }
    Object.defineProperty(window, 'speechSynthesis', { value: stub, configurable: true })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: function (this: { text: string; lang: string; rate: number }, t: string) {
        this.text = t
        this.lang = ''
        this.rate = 1
      },
      configurable: true,
      writable: true,
    })
  }, { bloquear: !!o.bloquear })
}

/** Tudo o que a voz "disse" desde o início da página. */
export async function falado(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __falado: string[] }).__falado ?? [])
}

/** Abre as Contas pelo ecrã de modo de um jogo (antigo Duelo). */
export async function abrirDuelo(page: Page): Promise<void> {
  await page.locator('#entrada a[href="#letras"]').click()
  await expect(page.locator('#modo')).toBeVisible()
  await page.locator('#modoContas').click()
  if (await page.locator('#companhia').isVisible()) {
    await page.locator('#quemComecar').click()
  }
  await expect(page.locator('#duelo')).toBeVisible()
  await expect(page.locator('#dueloConta')).toBeVisible()
}

export type Conta = { texto: string; a: number; op: string; b: number; res: number }

/** Lê a conta que está no ecrã do Duelo ("7 + 3 = ?"). */
export async function lerConta(page: Page): Promise<Conta> {
  const texto = (await page.locator('#dueloConta').textContent())?.trim() ?? ''
  const m = texto.match(/(\d+)\s*([+\u2212-])\s*(\d+)/)
  if (!m) throw new Error(`conta ilegível no Duelo: "${texto}"`)
  const a = Number(m[1])
  const b = Number(m[3])
  return { texto, a, op: m[2], b, res: m[2] === '+' ? a + b : a - b }
}

/**
 * Responde à pergunta do Duelo e espera pela pergunta seguinte (ou pelo ecrã final).
 * `acertar: false` escolhe de propósito um cartão errado.
 */
export async function responderDuelo(page: Page, acertar = true): Promise<Conta> {
  const conta = await lerConta(page)
  const cartoes = page.locator('#dueloOpcoes button')
  const total = await cartoes.count()
  let alvo: Locator | null = null
  for (let i = 0; i < total; i++) {
    const v = Number(await cartoes.nth(i).getAttribute('data-v'))
    if (acertar ? v === conta.res : v !== conta.res) {
      alvo = cartoes.nth(i)
      break
    }
  }
  if (!alvo) throw new Error(`sem cartão para responder (acertar=${acertar}) em ${conta.texto}`)
  await alvo.click()

  await page.waitForFunction(
    () => {
      const fim = document.getElementById('dueloFim')
      if (fim && !fim.hidden) return true
      const ops = document.getElementById('dueloOpcoes')
      return !!ops && ops.children.length > 0 && !ops.querySelector('.ok, .no')
    },
    undefined,
    { timeout: 20_000 },
  )
  return conta
}

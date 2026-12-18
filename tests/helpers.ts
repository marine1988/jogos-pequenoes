import { expect, type Locator, type Page, type Route } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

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
 * Se a página se mexer debaixo do dedo (p.ex. o aviso «Sem som?» aparece 2,5 s
 * depois do arranque e empurra a página ~50 px), o browser dispara pointerleave
 * e cancela o toque: larga e repete com o layout já quieto.
 */
export async function longPress(page: Page, locator: Locator, ms = 1500): Promise<void> {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    await locator.scrollIntoViewIfNeeded()
    const box = await locator.boundingBox()
    if (!box) throw new Error(`elemento sem caixa visível: ${String(locator)}`)
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    const inicio = Date.now()
    let mudou = false
    while (Date.now() - inicio < ms) {
      await page.waitForTimeout(100)
      const r = await locator.evaluate((el) => {
        const b = el.getBoundingClientRect()
        return { x: b.x, y: b.y }
      })
      if (Math.abs(r.x - box.x) > 2 || Math.abs(r.y - box.y) > 2) {
        mudou = true
        break
      }
    }
    await page.mouse.up()
    if (!mudou) return
    await page.waitForTimeout(150)
  }
  throw new Error(`longPress: o elemento não parou de se mexer: ${String(locator)}`)
}

/**
 * Lê a conta de adulto à vista («Para entrar, resolve: 6 × 7») e devolve os fatores.
 * A conta é sorteada a cada abertura (fatores 3–9), por isso é o teste que a resolve.
 */
export async function lerConta(page: Page): Promise<{ a: number; b: number }> {
  const txt = (await page.locator('#contaPergunta').innerText()).trim()
  const m = /(\d+)\s*[×x*]\s*(\d+)/.exec(txt)
  if (!m) throw new Error(`conta de adulto sem fatores à vista: ${txt}`)
  return { a: Number(m[1]), b: Number(m[2]) }
}

/** Abre a roda dentada do topo do ecrã inicial: aparece a conta de adulto, não o painel. */
export async function abrirConfig(page: Page): Promise<void> {
  await page.locator('#config').click()
  await expect(page.locator('#conta')).toBeVisible()
}

/** Responde à conta de adulto: certa abre o painel; errada mostra «Tenta outra vez». */
export async function responderConta(page: Page, certa = true): Promise<void> {
  const { a, b } = await lerConta(page)
  await page.locator('#contaResp').fill(String(certa ? a * b : a * b + 1))
  await page.locator('#contaEntrar').click()
}

/** Abre o painel dos pais: roda dentada no topo -> conta de adulto certa -> painel. */
export async function openParents(page: Page): Promise<void> {
  await abrirConfig(page)
  await responderConta(page, true)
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

const ONB_QTD: Record<1 | 2 | 3 | 4, string> = {
  1: 'Uma criança',
  2: 'Duas crianças',
  3: 'Três crianças',
  4: 'Quatro crianças',
}

/** Responde ao questionário de primeira utilização (3 passos). */
export async function completarOnb(
  page: Page,
  o: { n?: 1 | 2 | 3 | 4; nomes?: string[]; sexos?: ('m' | 'f')[]; faixa?: Faixa | Faixa[] } = {},
): Promise<void> {
  const n = o.n ?? 2
  await page.getByRole('radio', { name: ONB_QTD[n] }).check()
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
 *
 * Também faz `window.Audio` falhar (play() rejeitado): com a biblioteca de áudio PT-PT
 * (JGP-32) o `say` toca `assets/audio/pt/…` em vez do TTS; estes testes verificam o
 * caminho TTS/legenda, por isso o áudio gravado tem de cair em `synth.speak`.
 * Os testes da biblioteca registam o seu próprio stub de `Audio` depois deste (ganha o último).
 */
export async function stubVoz(page: Page, o: { bloquear?: boolean } = {}): Promise<void> {
  await page.addInitScript(({ bloquear }) => {
    const w = window as unknown as { __falado: string[]; __rates: number[] }
    w.__falado = []
    w.__rates = []
    Object.defineProperty(window, 'Audio', {
      value: function (this: { src: string; pause: () => void; play: () => Promise<void> }, src?: string) {
        this.src = src ?? ''
        this.pause = () => {}
        this.play = () => Promise.reject(new Error('sem áudio gravado nos testes de TTS'))
      },
      configurable: true,
      writable: true,
    })
    const stub = {
      speak(u: { text: string; rate?: number; onend?: () => void }) {
        w.__falado.push(u.text)
        w.__rates.push(typeof u.rate === 'number' ? u.rate : 1)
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

/** Taxas (u.rate) de cada fala TTS, pela mesma ordem de `falado()`. */
export async function taxas(page: Page): Promise<number[]> {
  return page.evaluate(() => (window as unknown as { __rates: number[] }).__rates ?? [])
}

/** Entra num jogo pelo ecrã de modo, escolhe «Com companhia» e começa com os jogadores selecionados. */
export async function startCompanhia(page: Page, id: GameId): Promise<void> {
  await page.locator(`#entrada a[href="#${id}"]`).click()
  await expect(page.locator('#modo')).toBeVisible()
  await page.locator('#modoCompanhia').click()
  await expect(page.locator('#companhia')).toBeVisible()
  await page.locator('#quemComecar').click()
  await expect(page.locator('#jogo')).toBeVisible()
}

export type RespostaCompanhia = {
  jogo: GameId
  acertou: boolean
  ronda: number
  turno: number
  pontosAntes: number[]
  pontos: number[]
  chave: string
  certoOk: boolean
  erradoNo: boolean
  okCount: number
  noCount: number
  vagasCheias: number
  vagasOk: number
  disabled: boolean
  locked: boolean
  vivo: string
  legenda: string
}

/**
 * Responde a uma ronda do modo companhia (uma tentativa) e espera pela ronda seguinte
 * ou pelo ecrã final. Usa a chave `G.key` do app para encontrar a opção certa e, quando
 * `acertar` é falso, escolhe outra opção para provocar o erro.
 */
export async function responderCompanhia(
  page: Page,
  id: GameId,
  acertar = true,
): Promise<RespostaCompanhia> {
  const antes = await page.evaluate(() => {
    const G = (0, eval)('G') as { round: number; turn: number; pts: number[]; key: string | number }
    return { round: G.round, turn: G.turn, pts: G.pts.slice(), key: String(G.key) }
  })

  let idx = -1
  let outro = -1
  if (id === 'juntar') {
    // A chave é a palavra inteira (sem o '=' do nível 5); as peças são letras (níveis 1–2 e 5)
    // ou sílabas (níveis 3–4). A ordem certa é a sequência de peças cujos rótulos formam a palavra.
    const plano = await page.evaluate(() => {
      const G = (0, eval)('G') as { key: string }
      // a chave é a palavra em minúsculas ('pato', '=sol'); os rótulos das peças são maiúsculas
      const key = String(G.key).replace(/^=/, '').toUpperCase()
      const ps = Array.from(document.querySelectorAll<HTMLButtonElement>('#opcoes .peca'))
      const labels = ps.map((p) => (p.getAttribute('aria-label') ?? '').toUpperCase())
      const ordem: number[] = []
      const usados = new Set<number>()
      let resto = key
      while (resto.length) {
        const i = labels.findIndex(
          (l, idx) => !usados.has(idx) && l.length > 0 && resto.startsWith(l),
        )
        if (i < 0) break
        ordem.push(i)
        usados.add(i)
        resto = resto.slice(labels[i].length)
      }
      return { key, labels, ordem }
    })
    if (acertar) {
      if (!plano.ordem.length) {
        throw new Error(
          `juntar: não encontrei as peças de "${plano.key}" em ${JSON.stringify(plano.labels)}`,
        )
      }
      for (const i of plano.ordem) {
        await page.locator('#opcoes .peca').nth(i).click()
      }
    } else {
      // qualquer peça cujo rótulo não seja o da próxima peça certa provoca um erro
      const primeira = plano.labels[plano.ordem[0] ?? 0]
      let mau = plano.labels.findIndex((l) => l !== primeira)
      if (mau < 0) mau = plano.labels.findIndex((_, i) => i !== (plano.ordem[0] ?? 0))
      if (mau < 0) throw new Error(`juntar: sem peça errada nesta ronda (${plano.key})`)
      await page.locator('#opcoes .peca').nth(mau).click()
    }
  } else {
    const info = await page.evaluate((g) => {
      const G = (0, eval)('G') as { key: string | number }
      const ops = Array.from(document.querySelectorAll<HTMLButtonElement>('#opcoes button'))
      const key = String(G.key)
      let i = -1
      switch (g) {
        case 'letras': {
          // palavras acentuadas (árvore, óculos) começam pela mesma letra sem acento
          const semAcento = (s: string) =>
            s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
          i = ops.findIndex(
            (b) => semAcento(b.querySelector('.palavra b')?.textContent ?? '') === semAcento(key),
          )
          break
        }
        case 'contar':
        case 'somar':
          i = ops.findIndex((b) => (b.querySelector('.letra')?.textContent ?? '') === key)
          break
        case 'numeros':
          // níveis 1, 2 e 4: cartão com .letra; nível 3: cartão com miniaturas (.mini > span)
          i = ops.findIndex((b) => {
            const letra = b.querySelector('.letra')?.textContent ?? ''
            if (letra) return letra === key
            return b.querySelectorAll('.mini > span').length === Number(key)
          })
          break
        case 'mais':
          // níveis 1 e 2: miniaturas (.mini > span); níveis 3 e 4: cartão com .letra
          i = ops.findIndex((b) => {
            const mini = b.querySelectorAll('.mini > span').length
            if (mini > 0) return mini === Number(key)
            return (b.querySelector('.letra')?.textContent ?? '') === key
          })
          break
        case 'formas':
          i = ops.findIndex((b) => b.dataset.forma === key)
          break
        case 'palmas': {
          const s = document.querySelector('#cena .palmasPalavra')?.getAttribute('data-silabas') ?? ''
          i = ops.findIndex((b) => b.dataset.palmas === s)
          break
        }
        case 'comeca':
          i = ops.findIndex((b) => b.dataset.som === key)
          break
        case 'rimar':
          i = ops.findIndex((b) => b.dataset.rima === '1')
          break
        case 'ler':
        case 'pontinhos':
        case 'falta':
          i = ops.findIndex((b) => b.dataset.certo === '1')
          break
      }
      return { idx: i, n: ops.length, key }
    }, id)
    idx = info.idx
    if (idx < 0) throw new Error(`${id}: não encontrei a opção certa (chave ${info.key})`)
    if (info.n < 2) throw new Error(`${id}: sem segunda opção para errar`)
    outro = idx === 0 ? 1 : 0
    await page.locator('#opcoes button').nth(acertar ? idx : outro).click()
  }

  const depois = await page.evaluate(
    ({ g, acertar, idx, outro }) => {
      const G = (0, eval)('G') as { pts: number[]; locked: boolean }
      const ops = Array.from(document.querySelectorAll<HTMLButtonElement>('#opcoes button'))
      const conta = (c: string) => ops.filter((b) => b.classList.contains(c)).length
      const certo = idx < 0 ? null : ops[idx]
      const errado = acertar || outro < 0 ? null : ops[outro]
      const vagas = Array.from(document.querySelectorAll<HTMLElement>('#cena .vaga'))
      return {
        pts: G.pts.slice(),
        locked: !!G.locked,
        certoOk:
          g === 'juntar'
            ? vagas.length > 0 && vagas.every((v) => v.classList.contains('cheia'))
            : !!certo && certo.classList.contains('ok') && certo.classList.contains('vista'),
        erradoNo:
          g === 'juntar'
            ? document.querySelectorAll('#opcoes .peca.err').length === 1
            : !!errado && errado.classList.contains('no') && errado.classList.contains('vista'),
        okCount: conta('ok'),
        noCount: conta('no'),
        vagasCheias: vagas.filter((v) => v.classList.contains('cheia')).length,
        vagasOk: vagas.filter((v) => v.classList.contains('ok')).length,
        disabled:
          ops.length > 0 && ops.every((b) => b.disabled && b.getAttribute('aria-disabled') === 'true'),
        vivo: document.getElementById('vivo')?.textContent ?? '',
        legenda: document.getElementById('legenda')?.textContent ?? '',
      }
    },
    { g: id, acertar, idx, outro },
  )

  // A ronda fecha ~0,9 s depois da resposta: espera pela ronda seguinte ou pelo ecrã final.
  await page.waitForFunction(
    (r0) => {
      const fim = document.getElementById('dueloFim')
      if (fim && !fim.hidden) return true
      const G = (0, eval)('G') as { round: number; locked: boolean } | null
      return !!G && G.round > r0 && !G.locked
    },
    antes.round,
    { timeout: 20_000 },
  )

  return {
    jogo: id,
    acertou: acertar,
    ronda: antes.round,
    turno: antes.turn,
    pontosAntes: antes.pts,
    pontos: depois.pts,
    chave: antes.key,
    certoOk: depois.certoOk,
    erradoNo: depois.erradoNo,
    okCount: depois.okCount,
    noCount: depois.noCount,
    vagasCheias: depois.vagasCheias,
    vagasOk: depois.vagasOk,
    disabled: depois.disabled,
    locked: depois.locked,
    vivo: depois.vivo,
    legenda: depois.legenda,
  }
}


/* ---------------------------------------------------------------------------------------------
 * API falsa para os testes de contas e ranking (JGP-39): `page.route('**\/api/**')` sem rede.
 * Reproduz os endpoints de docs/ranking.md (status, erros e regras essenciais).
 * ------------------------------------------------------------------------------------------- */

export type MockConta = {
  nome: string
  pin: string
  avatar?: string
  pontuacoes?: Record<string, number>
  token?: string
}

export type MockTop = {
  posicao: number
  nome: string
  avatar?: string
  nivel?: number
  total?: number
}

export type ChamadaApi = { metodo: string; rota: string; token: string; corpo: any }

export type MockApi = {
  chamadas: ChamadaApi[]
  contas: Map<string, { nome: string; pin: string; avatar: string; pontuacoes: Record<string, number>; token: string }>
  estado: {
    rankingErro: boolean
    atrasoRanking: number
    tokensInvalidos: Set<string>
    bloqueado: number | null
  }
}

/**
 * Simula a API do ranking no browser (sem rede). Devolve as chamadas recebidas e um estado
 * mutável (erro de ranking, atraso, tokens inválidos, bloqueio de PIN) para os testes.
 */
export async function mockApi(
  page: Page,
  o: {
    contas?: MockConta[]
    ranking?: Record<string, MockTop[]>
    rankingErro?: boolean
    atrasoRanking?: number
  } = {},
): Promise<MockApi> {
  const contas: MockApi['contas'] = new Map()
  let seq = 0
  for (const c of o.contas ?? []) {
    const token = c.token ?? `tok-${++seq}-${c.nome.toLowerCase().replace(/\s+/g, '')}`
    contas.set(c.nome.trim().toLowerCase(), {
      nome: c.nome,
      pin: c.pin,
      avatar: c.avatar ?? '🦉',
      pontuacoes: { ...(c.pontuacoes ?? {}) },
      token,
    })
  }
  const estado: MockApi['estado'] = {
    rankingErro: !!o.rankingErro,
    atrasoRanking: o.atrasoRanking ?? 0,
    tokensInvalidos: new Set<string>(),
    bloqueado: null,
  }
  const chamadas: ChamadaApi[] = []
  /* PIN errados seguidos por conta (como no backend: ao 5.º erro bloqueia 5 min) */
  const tentativas = new Map<string, number>()
  const porToken = (tok: string) => {
    for (const c of contas.values()) if (c.token === tok) return c
    return null
  }
  /* Como a API verdadeira (lib/ranking.js): CORS `*` e `no-store` nas respostas,
     para o mockApi servir também os pedidos cross-origin do APK (o shim de API
     reescreve `/api/…` para https://sabichao-jogos.vercel.app). */
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Cache-Control': 'no-store',
  }
  const json = (route: Route, status: number, body?: unknown) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: cors,
      body: body === undefined ? '' : JSON.stringify(body),
    })
  const vazio = (route: Route, status: number) => route.fulfill({ status, headers: cors })

  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const metodo = req.method()
    /* pré-verificação CORS (pedidos com Authorization/Content-Type JSON) */
    if (metodo === 'OPTIONS') return vazio(route, 204)
    const rota = url.pathname.replace(/^\/api\//, '')
    const auth = req.headers()['authorization'] ?? ''
    const token = auth.replace(/^Bearer\s+/i, '')
    let corpo: any = null
    try {
      corpo = req.postDataJSON()
    } catch {
      corpo = null
    }
    chamadas.push({ metodo, rota, token, corpo })

    const contaDoToken = token ? porToken(token) : null
    const authValida = !!contaDoToken && !estado.tokensInvalidos.has(token)

    if (rota === 'ranking' && metodo === 'GET') {
      if (estado.atrasoRanking) await new Promise((r) => setTimeout(r, estado.atrasoRanking))
      if (estado.rankingErro) return json(route, 503, { erro: 'servidor' })
      const jogo = url.searchParams.get('jogo') ?? 'geral'
      return json(route, 200, { jogo, top: (o.ranking ?? {})[jogo] ?? [] })
    }
    if (rota === 'conta' && metodo === 'POST') {
      const nome = String(corpo?.nome ?? '').trim()
      const pin = String(corpo?.pin ?? '')
      if (nome.length < 3 || nome.length > 12) return json(route, 400, { erro: 'nome' })
      if (!/^\d{4}$/.test(pin)) return json(route, 400, { erro: 'pin_formato' })
      if (contas.has(nome.toLowerCase())) return json(route, 409, { erro: 'nome_existe' })
      const tok = `tok-${++seq}-${nome.toLowerCase().replace(/\s+/g, '')}`
      const nova = {
        nome,
        pin,
        avatar: typeof corpo?.avatar === 'string' && corpo.avatar ? corpo.avatar : '🦉',
        pontuacoes: {} as Record<string, number>,
        token: tok,
      }
      contas.set(nome.toLowerCase(), nova)
      return json(route, 201, { token: tok, conta: { id: `id-${seq}`, nome, avatar: nova.avatar } })
    }
    if (rota === 'entrar' && metodo === 'POST') {
      if (estado.bloqueado != null) return json(route, 429, { erro: 'bloqueado', segundos: estado.bloqueado })
      const nome = String(corpo?.nome ?? '').trim().toLowerCase()
      const pin = String(corpo?.pin ?? '')
      const c = contas.get(nome)
      if (!c || c.pin !== pin) {
        const n = (tentativas.get(nome) ?? 0) + 1
        tentativas.set(nome, n)
        if (n >= 5) {
          /* 5.º erro seguido: bloqueio de 5 min, mesmo com o PIN certo */
          estado.bloqueado = 300
          tentativas.set(nome, 0)
          return json(route, 429, { erro: 'bloqueado', segundos: estado.bloqueado })
        }
        return json(route, 401, { erro: 'pin' })
      }
      tentativas.delete(nome)
      return json(route, 200, { token: c.token, conta: { id: `id-${c.nome}`, nome: c.nome, avatar: c.avatar } })
    }
    if (rota === 'conta' && metodo === 'GET') {
      if (!authValida) return json(route, 401, { erro: 'sessao' })
      return json(route, 200, {
        conta: { id: `id-${contaDoToken!.nome}`, nome: contaDoToken!.nome, avatar: contaDoToken!.avatar },
        pontuacoes: { ...contaDoToken!.pontuacoes },
      })
    }
    if (rota === 'conta' && metodo === 'DELETE') {
      if (!authValida) return json(route, 401, { erro: 'sessao' })
      for (const [k, c] of contas) if (c.token === token) contas.delete(k)
      return vazio(route, 204)
    }
    if (rota === 'sair' && metodo === 'POST') {
      if (!authValida) return json(route, 401, { erro: 'sessao' })
      estado.tokensInvalidos.add(token)
      return vazio(route, 204)
    }
    if (rota === 'pontuacao' && metodo === 'POST') {
      if (!authValida) return json(route, 401, { erro: 'sessao' })
      const p = corpo?.pontuacoes
      if (!p || typeof p !== 'object') return json(route, 400, { erro: 'pontuacoes' })
      for (const [k, v] of Object.entries(p)) {
        if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return json(route, 400, { erro: 'nivel' })
        contaDoToken!.pontuacoes[k] = Math.max(contaDoToken!.pontuacoes[k] ?? 0, v)
      }
      return json(route, 200, { pontuacoes: { ...contaDoToken!.pontuacoes } })
    }
    return json(route, 404, { erro: 'metodo' })
  })
  return { chamadas, contas, estado }
}

/** Versão do CACHE em sw.js — os testes acompanham-na em vez de fixar a string. */
export function swCacheVersion(): string {
  const sw = readFileSync(join(process.cwd(), 'sw.js'), 'utf8')
  const v = /const CACHE = '([^']+)'/.exec(sw)?.[1]
  if (!v) throw new Error('const CACHE não encontrado em sw.js')
  return v
}

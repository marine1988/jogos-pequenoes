import { expect, test, type Page } from '@playwright/test'
import { GAMES, gotoHome, mockApi, openParents, startGame, stubVoz, swCacheVersion } from './helpers'

/**
 * Erros de consola/exceções da página. Ignora a linha genérica do browser
 * («Failed to load resource: … status of 4xx/5xx»), que é o browser a registar uma
 * resposta HTTP de erro simulada pela API falsa — não é um erro da app.
 */
const SW_CACHE = swCacheVersion()

function errosDe(page: Page): string[] {
  const erros: string[] = []
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    /* o browser registra as respostas HTTP de erro e os pedidos abortados da rede
       (a API falsa/offline): não são erros da app */
    if (
      /^Failed to load resource: (the server responded with a status of \d+|net::ERR_FAILED)/.test(
        m.text(),
      )
    )
      return
    erros.push(m.text())
  })
  page.on('pageerror', (e) => erros.push(e.message))
  return erros
}

const RANKING = {
  geral: [
    { posicao: 1, nome: 'Lia', avatar: '🦉', total: 7 },
    { posicao: 2, nome: 'Rui', avatar: '🦊', total: 4 },
  ],
  letras: [
    { posicao: 1, nome: 'Lia', avatar: '🦉', nivel: 4 },
    { posicao: 2, nome: 'Rui', nivel: 2 },
  ],
}

test.describe('Ranking público', () => {
  test('botão do topo abre e fecha; #ranking direto pelo hash; 0 erros de consola', async ({
    page,
  }) => {
    const erros = errosDe(page)
    await mockApi(page, { ranking: RANKING })
    await gotoHome(page)

    // troféu no topo, à esquerda da roda dentada, alvo ≥44×44 px
    const btn = page.locator('#inicio #rankBtn')
    await expect(btn).toBeVisible()
    await expect(btn).toHaveAccessibleName('Ver o ranking')
    const caixa = await btn.boundingBox()
    const config = await page.locator('#inicio #config').boundingBox()
    const heroi = await page.locator('#inicio .heroi').boundingBox()
    expect(caixa!.width, 'alvo ≥44 px de largura').toBeGreaterThanOrEqual(44)
    expect(caixa!.height, 'alvo ≥44 px de altura').toBeGreaterThanOrEqual(44)
    expect(caixa!.x + caixa!.width, 'troféu à esquerda da roda dentada').toBeLessThanOrEqual(
      config!.x,
    )
    expect(caixa!.y, 'no topo, acima do herói').toBeLessThan(heroi!.y)

    await btn.click()
    await expect(page.locator('#ranking')).toBeVisible()
    await expect(page.locator('#inicio')).toBeHidden()
    expect(await page.evaluate(() => location.hash)).toBe('#ranking')
    await expect(page.locator('#rankH')).toHaveText('Ranking')
    const opcoes = page.locator('#rankJogo option')
    await expect(opcoes).toHaveCount(15)
    await expect(opcoes.first()).toHaveText('Geral')
    for (const g of GAMES) {
      await expect(page.locator(`#rankJogo option[value="${g.id}"]`)).toHaveText(g.pt)
    }
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(2)

    // Voltar limpa o hash e regressa ao início
    await page.locator('#rankVoltar').click()
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#ranking')).toBeHidden()
    expect(await page.evaluate(() => location.hash)).toBe('')

    // #ranking direto no arranque (recarregando a página)
    await page.goto('/#ranking', { waitUntil: 'load' })
    await expect(page.locator('#ranking')).toBeVisible()
    await expect(page.locator('#rankLista .rankItem').first()).toContainText('Lia')
    expect(erros).toEqual([])
  })

  test('lista: posição, avatar, nome e valor legível; top 20; mudar o jogo recarrega', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const muitos = Array.from({ length: 25 }, (_, i) => ({
      posicao: i + 1,
      nome: `Jogador ${i + 1}`,
      ...(i === 0 ? { avatar: '🐼' } : {}),
      total: 100 - i,
    }))
    const api = await mockApi(page, { ranking: { ...RANKING, geral: muitos } })
    await gotoHome(page)
    await page.locator('#rankBtn').click()
    await expect(page.locator('#ranking')).toBeVisible()

    // top 20 (a API devolveu 25): primeira linha com avatar, posição e «X pontos»
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(20)
    const primeiro = page.locator('#rankLista .rankItem').first()
    await expect(primeiro.locator('.rankPos')).toHaveText('1')
    await expect(primeiro.locator('.rankAv')).toHaveText('🐼')
    await expect(primeiro.locator('.rankNome')).toHaveText('Jogador 1')
    await expect(primeiro.locator('.rankVal')).toHaveText('100 pontos')
    // nome sem avatar: a coluna fica reservada, mas vazia (nenhum emoji inventado)
    await expect(page.locator('#rankLista .rankItem').nth(1).locator('.rankAv')).toHaveText('')
    await expect(page.locator('#rankEstado')).toHaveText('')

    // mudar o select recarrega o ranking desse jogo
    await page.locator('#rankJogo').selectOption('letras')
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(2)
    const top = page.locator('#rankLista .rankItem').first()
    await expect(top.locator('.rankNome')).toHaveText('Lia')
    await expect(top.locator('.rankVal')).toHaveText('Nível 4 de 4')
    expect(
      api.chamadas.filter((c) => c.rota === 'ranking').map((c) => c.corpo),
      'pedidos ao ranking',
    ).toHaveLength(2)
    expect(erros).toEqual([])
  })

  test('a carregar (role=status) e estado vazio', async ({ page }) => {
    const erros = errosDe(page)
    await mockApi(page, { ranking: { geral: [] }, atrasoRanking: 400 })
    await gotoHome(page)
    await page.locator('#rankBtn').click()
    const estado = page.locator('#rankEstado')
    await expect(estado).toHaveAttribute('role', 'status')
    await expect(estado).toHaveText('A carregar…')
    await expect(estado).toHaveText('Ainda não há pontuações.')
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(0)
    await expect(page.locator('#rankRetry')).toBeHidden()
    expect(erros).toEqual([])
  })

  test('estado de erro e «Tentar outra vez»', async ({ page }) => {
    const erros = errosDe(page)
    const api = await mockApi(page, { ranking: RANKING, rankingErro: true })
    await gotoHome(page)
    await page.locator('#rankBtn').click()
    await expect(page.locator('#rankEstado')).toHaveText('Sem ligação. Tenta outra vez.')
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(0)
    await expect(page.locator('#rankRetry')).toBeVisible()
    await expect(page.locator('#rankRetry')).toHaveText('Tentar outra vez')

    // a rede volta e o botão recarrega
    api.estado.rankingErro = false
    await page.locator('#rankRetry').click()
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(2)
    await expect(page.locator('#rankEstado')).toHaveText('')
    await expect(page.locator('#rankRetry')).toBeHidden()
    expect(erros).toEqual([])
  })

  test('em inglês: nomes dos jogos, «Overall» e valores', async ({ page }) => {
    const erros = errosDe(page)
    await mockApi(page, { ranking: RANKING })
    await gotoHome(page)
    await page.goto('/?lang=en', { waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#rankBtn')).toHaveAccessibleName('See the leaderboard')
    await page.locator('#rankBtn').click()
    await expect(page.locator('#ranking')).toBeVisible()
    await expect(page.locator('#rankH')).toHaveText('Leaderboard')
    await expect(page.locator('#rankJogo option').first()).toHaveText('Overall')
    await expect(page.locator('#rankJogo option[value="contar"]')).toHaveText('Counting')
    await expect(page.locator('#rankLista .rankItem').first().locator('.rankVal')).toHaveText(
      '7 points',
    )
    await page.locator('#rankJogo').selectOption('letras')
    await expect(page.locator('#rankLista .rankItem').first().locator('.rankVal')).toHaveText(
      'Level 4 of 4',
    )
    // volta ao português pelo seletor das definições: o ranking segue o idioma
    await page.goto('/?lang=en', { waitUntil: 'load' })
    await openParents(page)
    await page.locator('#lingua [data-lang="pt"]').click()
    await page.locator('#fecharPais').click()
    await page.locator('#rankBtn').click()
    await expect(page.locator('#rankH')).toHaveText('Ranking')
    await expect(page.locator('#rankJogo option').first()).toHaveText('Geral')
    await expect(page.locator('#rankJogo option[value="contar"]')).toHaveText('Contar')
    expect(erros).toEqual([])
  })

  test('mudar de idioma nas definições reflete os nomes dos jogos no ranking', async ({
    page,
  }) => {
    const erros = errosDe(page)
    await mockApi(page, { ranking: RANKING })
    await gotoHome(page)
    await openParents(page)
    await page.locator('#lingua [data-lang="en"]').click()
    await page.locator('#fecharPais').click()
    await page.locator('#rankBtn').click()
    await expect(page.locator('#rankJogo option[value="contar"]')).toHaveText('Counting')
    await expect(page.locator('#rankJogo option[value="falta"]')).toHaveText("What's Missing?")
    await expect(page.locator('#rankH')).toHaveText('Leaderboard')
    expect(erros).toEqual([])
  })
})

/* ---------------------------------------------------------------------------------------------
 * Ranking — teclado, service worker (API nunca em cache) e offline sem API.
 * ------------------------------------------------------------------------------------------- */

/** Responde a uma ronda do Caça às Letras (modo sozinho) e espera pela ronda seguinte. */
async function responderRondaLetras(page: Page): Promise<void> {
  const antes = await page.evaluate(() => {
    const G = (0, eval)('G') as { round: number }
    return G.round
  })
  const idx = await page.evaluate(() => {
    const G = (0, eval)('G') as { key: string }
    const semAcento = (s: string) =>
      s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    const ops = Array.from(document.querySelectorAll<HTMLButtonElement>('#opcoes button'))
    const key = semAcento(String(G.key))
    return ops.findIndex(
      (b) => semAcento(b.querySelector('.palavra b')?.textContent ?? '') === key,
    )
  })
  const ops = page.locator('#opcoes button')
  if (idx < 0 || (await ops.count()) < 2) throw new Error('ronda sem opções do Caça às Letras')
  await ops.nth(idx).click()
  await page.waitForFunction(
    (r0) => {
      const fim = document.getElementById('fim')
      const G = (0, eval)('G') as { round: number } | null
      return !!(fim && !fim.hidden) || (!!G && G.round > r0)
    },
    antes,
    { timeout: 20_000 },
  )
}

test.describe('Ranking — teclado, service worker e offline', () => {
  test('teclado: Tab chega ao troféu, Enter abre o ranking, setas mudam o jogo e Enter em Voltar fecha', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const api = await mockApi(page, { ranking: RANKING })
    await gotoHome(page)

    // o troféu é o primeiro controlo do ecrã inicial
    await page.keyboard.press('Tab')
    await expect(page.locator('#rankBtn')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('#ranking')).toBeVisible()
    await expect(page.locator('#inicio')).toBeHidden()
    // o foco entra no seletor do jogo e a lista já carregou
    await expect(page.locator('#rankJogo')).toBeFocused()
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(2)
    await expect(page.locator('#rankLista .rankItem').first().locator('.rankVal')).toHaveText(
      '7 pontos',
    )

    // seta para baixo escolhe o jogo seguinte (letras) e recarrega o ranking desse jogo
    await page.keyboard.press('ArrowDown')
    await expect(page.locator('#rankJogo')).toHaveValue('letras')
    await expect
      .poll(() => api.chamadas.filter((c) => c.rota === 'ranking').length, {
        message: 'seta para baixo dispara um pedido novo ao ranking',
      })
      .toBe(2)
    await expect(page.locator('#rankLista .rankItem').first().locator('.rankVal')).toHaveText(
      'Nível 4 de 4',
    )

    // Tab até «Voltar» e Enter fecha, limpa o hash e volta ao início
    await page.keyboard.press('Tab')
    await expect(page.locator('#rankVoltar')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#ranking')).toBeHidden()
    expect(await page.evaluate(() => location.hash)).toBe('')
    expect(erros).toEqual([])
  })

  test(`service worker: CACHE é ${SW_CACHE} e /api/ranking nunca entra na cache`, async ({
    page,
  }) => {
    const erros = errosDe(page)
    await mockApi(page, { ranking: RANKING })
    await gotoHome(page)

    // espera pelo service worker ativo e recarrega para a página ficar por ele controlada
    await page.waitForFunction(
      async () => {
        const regs = await navigator.serviceWorker.getRegistrations()
        return regs.some((r) => r.active !== null)
      },
      undefined,
      { timeout: 20_000 },
    )
    await page.reload({ waitUntil: 'load' })
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, {
      timeout: 10_000,
    })
    await expect(page.locator('#inicio')).toBeVisible()

    // pedido real ao ranking com o service worker a controlar a página
    await page.locator('#rankBtn').click()
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(2)
    expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

    const sw = await (await page.request.get('/sw.js')).text()
    expect(/const CACHE = '([^']+)'/.exec(sw)?.[1], 'CACHE do sw.js').toBe(SW_CACHE)

    const cache = await page.evaluate(async () => {
      const keys = await caches.keys()
      const entradas: Record<string, string[]> = {}
      for (const k of keys) {
        const c = await caches.open(k)
        entradas[k] = (await c.keys()).map(
          (r) => new URL(r.url).pathname + new URL(r.url).search,
        )
      }
      return { keys, entradas }
    })
    expect(cache.keys, 'só a cache da versão atual').toEqual([SW_CACHE])
    const todas = Object.values(cache.entradas).flat()
    expect(
      todas.filter((u) => u.includes('/api/')),
      `nenhum pedido à API em cache: ${JSON.stringify(todas)}`,
    ).toEqual([])
    expect(todas, 'a cache do precache tem a página').toContain('/index.html')
    expect(erros).toEqual([])
  })

  test('offline sem API: a app continua jogável, sem erros de consola, e o ranking e as contas mostram o erro', async ({
    page,
  }) => {
    const erros = errosDe(page)
    // sem API nenhuma: todos os pedidos a /api/ falham na rede
    await page.route('**/api/**', (route) => route.abort())
    await stubVoz(page)
    await gotoHome(page)

    // a app continua jogável: uma ronda do Caça às Letras responde e avança
    await startGame(page, 'letras')
    await responderRondaLetras(page)
    await page.locator('#casa').click()
    await expect(page.locator('#menu')).toBeVisible()
    await page.locator('#menuVoltar').click()
    await expect(page.locator('#inicio')).toBeVisible()

    // ranking: estado de erro + «Tentar outra vez» (que também falha, sem rede)
    await page.locator('#rankBtn').click()
    await expect(page.locator('#ranking')).toBeVisible()
    await expect(page.locator('#rankEstado')).toHaveText('Sem ligação. Tenta outra vez.')
    await expect(page.locator('#rankRetry')).toBeVisible()
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(0)
    await page.locator('#rankRetry').click()
    await expect(page.locator('#rankEstado')).toHaveText('Sem ligação. Tenta outra vez.')
    await page.locator('#rankVoltar').click()
    await expect(page.locator('#inicio')).toBeVisible()

    // contas: criar e entrar mostram a mensagem de «sem ligação» e nada fica ligado
    await openParents(page)
    const linha0 = page.locator('#contaOnline .contaRow').first()
    await linha0.locator('button[data-conta="criar"]').click()
    await expect(page.locator('#dlgCriar')).toBeVisible()
    await page.locator('#criarNome').fill('Lia')
    await page.locator('#criarPin').fill('4821')
    await page.locator('#criarPin2').fill('4821')
    await page.locator('#criarOk').click()
    await expect(page.locator('#criarErro')).toHaveText('Sem ligação à internet. Tenta outra vez.')
    await expect(page.locator('#dlgCriar')).toBeVisible()
    await page.locator('#criarCancelar').click()

    await linha0.locator('button[data-conta="entrar"]').click()
    await expect(page.locator('#dlgEntrar')).toBeVisible()
    await page.locator('#entrarNome').fill('Lia')
    await page.locator('#entrarPin').fill('4821')
    await page.locator('#entrarOk').click()
    await expect(page.locator('#entrarErro')).toHaveText('Sem ligação à internet. Tenta outra vez.')
    await page.locator('#entrarCancelar').click()
    await expect(linha0.locator('.contaEstado')).toHaveText('sem conta')
    const online = await page.evaluate(() => {
      const S = (0, eval)('S') as { players: { online?: unknown }[] }
      return S.players.map((p) => p.online ?? null)
    })
    expect(online).toEqual([null, null])
    expect(erros).toEqual([])
  })
})

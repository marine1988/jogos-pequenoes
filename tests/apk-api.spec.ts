import { expect, test, type Page } from '@playwright/test'
import { gotoHome, mockApi, openParents, startGame, stubVoz } from './helpers'

/**
 * Emulação do APK Android (Flutter WebView): a app é servida por um HttpServer
 * local em http://127.0.0.1:<porta>/ e o shim `android-app/assets/api_shim.js`
 * é injetado em AT_DOCUMENT_START (ver android-app/lib/main.dart). O shim
 * reescreve `fetch('/api/…')` para a API de produção
 * (https://sabichao-jogos.vercel.app/api/…), onde vivem contas e ranking.
 *
 * O site (fora do APK) não leva o shim: continua a usar `/api/…` relativo.
 */
const API_PROD = 'https://sabichao-jogos.vercel.app'
const SHIM_PATH = 'android-app/assets/api_shim.js'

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

/** URLs de todos os pedidos à API que saíram do browser (qualquer origem). */
function pedidosApi(page: Page): string[] {
  const urls: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/')) urls.push(r.url())
  })
  return urls
}

/** Erros de consola/exceções da página (ignora as linhas de rede do browser). */
function errosDe(page: Page): string[] {
  const erros: string[] = []
  page.on('console', (m) => {
    if (m.type() !== 'error') return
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

/** Responde a uma ronda do Caça às Letras (modo sozinho) e espera pela ronda seguinte. */
async function responderRondaLetras(page: Page): Promise<void> {
  const antes = await page.evaluate(() => {
    const G = (0, eval)('G') as { round: number }
    return G.round
  })
  const idx = await page.evaluate(() => {
    const G = (0, eval)('G') as { key: string }
    const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    const ops = Array.from(document.querySelectorAll<HTMLButtonElement>('#opcoes button'))
    const key = semAcento(String(G.key))
    return ops.findIndex((b) => semAcento(b.querySelector('.palavra b')?.textContent ?? '') === key)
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

test.describe('APK Android — API de produção via shim de fetch', () => {
  test('com rede: /api/ é reescrito para produção e ranking, contas e pontuação funcionam', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const pedidos = pedidosApi(page)
    // se algum pedido à API fugir do mockApi, aborta e o teste falha (nunca toca a API real)
    const fugas: string[] = []
    await page.route(`${API_PROD}/api/**`, (route) => {
      fugas.push(route.request().url())
      return route.abort()
    })
    await page.addInitScript({ path: SHIM_PATH })
    const api = await mockApi(page, { ranking: RANKING })
    await stubVoz(page)
    await gotoHome(page)

    // o shim foi injetado antes do app.js
    expect(await page.evaluate(() => (window as any).__SABICHAO_API_SHIM__)).toBe(true)

    // ranking: a lista chega da API de produção
    await page.locator('#rankBtn').click()
    await expect(page.locator('#ranking')).toBeVisible()
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(2)
    await expect(page.locator('#rankLista .rankItem').first().locator('.rankVal')).toHaveText(
      '7 pontos',
    )
    await page.locator('#rankJogo').selectOption('letras')
    await expect(page.locator('#rankLista .rankItem').first().locator('.rankVal')).toHaveText(
      'Nível 4 de 4',
    )
    await page.locator('#rankVoltar').click()
    await expect(page.locator('#inicio')).toBeVisible()

    // conta online: criar (POST /api/conta) e envio das pontuações (POST /api/pontuacao)
    await openParents(page)
    const linha0 = page.locator('#contaOnline .contaRow').first()
    await linha0.locator('button[data-conta="criar"]').click()
    await expect(page.locator('#dlgCriar')).toBeVisible()
    await page.locator('#criarNome').fill('Rui')
    await page.locator('#criarPin').fill('4821')
    await page.locator('#criarPin2').fill('4821')
    await page.locator('#criarOk').click()
    await expect(page.locator('#dlgCriar')).toBeHidden()
    await expect(linha0.locator('.contaEstado')).toHaveText('conta: Rui')
    await expect
      .poll(() => api.chamadas.filter((c) => c.rota === 'conta' && c.metodo === 'POST').length)
      .toBe(1)

    // todos os pedidos à API foram para produção (nenhum ficou same-origin em 127.0.0.1/localhost)
    expect(pedidos.length, 'houve pedidos à API').toBeGreaterThan(0)
    expect(pedidos.filter((u) => !u.startsWith(`${API_PROD}/api/`)), 'só a API de produção').toEqual(
      [],
    )
    expect(fugas, 'nenhum pedido fugiu ao mock').toEqual([])
    // o ranking é público (sem preflight); a conta com Authorization disparou OPTIONS
    expect(api.chamadas.some((c) => c.rota === 'ranking')).toBe(true)
    expect(pedidos.some((u) => u.endsWith('/api/conta'))).toBe(true)
    expect(erros).toEqual([])
  })

  test('sem rede: ranking e contas mostram o erro e o jogo continua a funcionar', async ({
    page,
  }) => {
    const erros = errosDe(page)
    const pedidos = pedidosApi(page)
    await page.route(`${API_PROD}/api/**`, (route) => route.abort())
    await page.addInitScript({ path: SHIM_PATH })
    await stubVoz(page)
    await gotoHome(page)

    // o jogo continua jogável: ronda do Caça às Letras responde, sai para o menu e para o início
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

    // contas: criar e entrar mostram «sem ligação» e nada fica ligado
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

    // os pedidos falhados foram todos para a API de produção (nunca para o servidor local)
    expect(pedidos.length).toBeGreaterThan(0)
    expect(pedidos.filter((u) => !u.startsWith(`${API_PROD}/api/`))).toEqual([])
    expect(erros).toEqual([])
  })
})

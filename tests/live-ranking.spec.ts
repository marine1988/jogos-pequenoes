import { expect, test, type Page } from '@playwright/test'
import { STATE_KEY, gotoHome, openParents, startGame, stubVoz } from './helpers'

/**
 * E2E ao vivo contra um deployment de PREVIEW da Vercel (API real, Neon real).
 * Só corre com PREVIEW_URL definido e com `playwright.live.config.ts`; o `npm test`
 * local ignora este ficheiro (testIgnore em playwright.config.ts).
 *
 *   PREVIEW_URL=https://<deployment>.vercel.app \
 *     env -u PYTHONPATH npx playwright test --config playwright.live.config.ts --reporter=list
 *
 * Cria contas `qa-e2e-<4>` (≤ 12 caracteres, nome válido na API) e apaga tudo pelo
 * caminho normal (DELETE /api/conta). No fim, correr
 *   delete from sabichao_contas where nome like 'qa_%'
 * para garantir que não fica lixo.
 */

const PREVIEW_URL = process.env.PREVIEW_URL ?? ''
const PIN = '4821'

/** Erros de consola/exceções da app (sem filtros: ao vivo não deve haver nenhum). */
function errosDe(page: Page): string[] {
  const erros: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') erros.push(m.text())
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

/** Linha do ranking cujo nome é exatamente `nome`. */
function linhaRank(page: Page, nome: string) {
  return page
    .locator('#rankLista .rankItem')
    .filter({ has: page.locator('.rankNome', { hasText: new RegExp(`^${nome}$`) }) })
}

test.describe('Preview real — contas, pontuações e ranking (JGP-40)', () => {
  test.skip(!PREVIEW_URL, 'só corre com PREVIEW_URL definido')

  test('criar conta, subir de nível (máximo guardado), ranking por jogo e geral, empate por chegada, entrar noutro contexto, sair e apagar', async ({
    browser,
    baseURL,
    request,
  }) => {
    const suf = (Math.random().toString(36) + '00000').slice(2, 6).toUpperCase()
    const nome = `qa-e2e-${suf}` // 11 caracteres
    const nomeB = `qa-e2e-${suf}b` // 12 caracteres (empatado no mesmo nível, chega depois)
    const authA = (token: string) => ({ Authorization: `Bearer ${token}` })
    const pontuacoesDe = async (token: string) => {
      const r = await request.get('/api/conta', { headers: authA(token) })
      expect(r.status(), 'GET /api/conta').toBe(200)
      return (await r.json()).pontuacoes as Record<string, number>
    }
    const nomesNoRanking = async (jogo: string) => {
      const r = await request.get(`/api/ranking?jogo=${jogo}`)
      expect(r.status(), `GET /api/ranking?jogo=${jogo}`).toBe(200)
      const j = await r.json()
      return (j.top as { posicao: number; nome: string; nivel?: number; total?: number }[]).map(
        (x) => ({ posicao: x.posicao, nome: x.nome, nivel: x.nivel, total: x.total }),
      )
    }

    // ---------------------------------------------------------------- contexto A
    const ctxA = await browser.newContext({
      baseURL: baseURL!,
      locale: 'pt-PT',
      viewport: { width: 390, height: 844 },
    })
    const pageA = await ctxA.newPage()
    const errosA = errosDe(pageA)
    await stubVoz(pageA)
    await gotoHome(pageA)
    await openParents(pageA)

    // 1. criar conta pela UI (nome + PIN + repetir)
    const linhaA = pageA.locator('#contaOnline .contaRow').first()
    await linhaA.locator('button[data-conta="criar"]').click()
    await expect(pageA.locator('#dlgCriar')).toBeVisible()
    await pageA.locator('#criarNome').fill(nome)
    await pageA.locator('#criarPin').fill(PIN)
    await pageA.locator('#criarPin2').fill(PIN)
    const respCriar = pageA.waitForResponse(
      (r) => r.url().endsWith('/api/conta') && r.request().method() === 'POST',
    )
    await pageA.locator('#criarOk').click()
    expect((await respCriar).status(), 'POST /api/conta').toBe(201)
    await expect(pageA.locator('#dlgCriar')).toBeHidden()
    await expect(linhaA.locator('.contaEstado')).toHaveText(`conta: ${nome}`)

    const tokenA = await pageA.evaluate((k) => {
      const S = JSON.parse(localStorage.getItem(k) ?? 'null') as {
        players: { online: { token: string } | null }[]
      }
      return S.players[0].online!.token
    }, STATE_KEY)
    expect(typeof tokenA, 'p.online.token guardado').toBe('string')

    // o progresso inicial (tudo no nível 1) chega à API
    await expect
      .poll(async () => (await pontuacoesDe(tokenA)).letras, { timeout: 15_000 })
      .toBe(1)

    // 2. subir um nível a jogar: 3 acertos à primeira no Caça às Letras -> nível 2
    await pageA.locator('#fecharPais').click()
    await expect(pageA.locator('#pais')).toBeHidden()
    await startGame(pageA, 'letras')
    for (let i = 0; i < 3; i++) await responderRondaLetras(pageA)
    const nivelLocal = await pageA.evaluate(() => {
      const S = (0, eval)('S') as { players: { g: { letras: { level: number } } }[] }
      return S.players[0].g.letras.level
    })
    expect(nivelLocal, 'três acertos à primeira sobem o nível').toBe(2)

    // o POST /api/pontuacao (debounce de 1,2 s) chega com letras: 2
    await expect
      .poll(async () => (await pontuacoesDe(tokenA)).letras, {
        timeout: 15_000,
        message: 'POST /api/pontuacao guardou o nível 2',
      })
      .toBe(2)

    // 3. o máximo guarda-se: enviar um nível mais baixo não o baixa
    const baixo = await request.post('/api/pontuacao', {
      headers: authA(tokenA),
      data: { pontuacoes: { letras: 1 } },
    })
    expect(baixo.status()).toBe(200)
    expect(
      (await baixo.json()).pontuacoes.letras,
      'POST /api/pontuacao guarda o máximo (2) e ignora o 1',
    ).toBe(2)

    // 4. empate resolvido pela ordem de chegada: B chega ao nível 2 depois de A
    const rB = await request.post('/api/conta', {
      data: { nome: nomeB, pin: PIN, avatar: '🦊' },
    })
    expect(rB.status(), 'POST /api/conta (B)').toBe(201)
    const tokenB = (await rB.json()).token as string
    const pB = await request.post('/api/pontuacao', {
      headers: authA(tokenB),
      data: { pontuacoes: { letras: 2 } },
    })
    expect(pB.status(), 'POST /api/pontuacao (B)').toBe(200)

    const letras = await nomesNoRanking('letras')
    const posA = letras.findIndex((x) => x.nome === nome)
    const posB = letras.findIndex((x) => x.nome === nomeB)
    expect(posA, `${nome} no ranking de letras`).toBeGreaterThanOrEqual(0)
    expect(posB, `${nomeB} no ranking de letras`).toBeGreaterThanOrEqual(0)
    expect(letras[posA].nivel, 'A no nível 2').toBe(2)
    expect(letras[posB].nivel, 'B no nível 2').toBe(2)
    expect(posA, 'no empate, quem chegou primeiro fica à frente').toBeLessThan(posB)
    expect(letras[posA].posicao).toBe(posA + 1)
    expect(letras[posB].posicao).toBe(posB + 1)

    // 5. ranking na UI: geral (soma dos 14 jogos) e por jogo, com o nome e os valores certos
    await pageA.locator('#casa').click()
    await expect(pageA.locator('#menu')).toBeVisible()
    await pageA.locator('#menuVoltar').click()
    await expect(pageA.locator('#inicio')).toBeVisible()
    await pageA.locator('#rankBtn').click()
    await expect(pageA.locator('#ranking')).toBeVisible()
    await expect(linhaRank(pageA, nome), 'A no ranking geral').toHaveCount(1)
    await expect(linhaRank(pageA, nome).locator('.rankVal')).toHaveText('15 pontos')
    await expect(linhaRank(pageA, nomeB).locator('.rankVal')).toHaveText('2 pontos')
    await expect
      .poll(async () => {
        const a = await linhaRank(pageA, nome).locator('.rankPos').textContent()
        const b = await linhaRank(pageA, nomeB).locator('.rankPos').textContent()
        return Number(a) - Number(b)
      })
      .toBeLessThan(0)

    await pageA.locator('#rankJogo').selectOption('letras')
    await expect(linhaRank(pageA, nome).locator('.rankVal')).toHaveText('Nível 2 de 4')
    await expect(linhaRank(pageA, nomeB).locator('.rankVal')).toHaveText('Nível 2 de 4')
    const ordemUi = await pageA.evaluate(([a, b]) => {
      const nomes = [...document.querySelectorAll('#rankLista .rankNome')].map((e) => e.textContent)
      return [nomes.indexOf(a), nomes.indexOf(b)]
    }, [nome, nomeB])
    expect(ordemUi[0], 'A à frente de B na UI').toBeGreaterThanOrEqual(0)
    expect(ordemUi[0]).toBeLessThan(ordemUi[1])
    await pageA.locator('#rankVoltar').click()
    await expect(pageA.locator('#inicio')).toBeVisible()

    // ---------------------------------------------------------------- contexto B (sem sessão)
    const ctxB = await browser.newContext({
      baseURL: baseURL!,
      locale: 'pt-PT',
      viewport: { width: 390, height: 844 },
    })
    const pageB = await ctxB.newPage()
    const errosB = errosDe(pageB)
    await stubVoz(pageB)
    await gotoHome(pageB)

    // 6. o ranking público mostra as contas sem sessão
    await pageB.locator('#rankBtn').click()
    await expect(pageB.locator('#ranking')).toBeVisible()
    await pageB.locator('#rankJogo').selectOption('letras')
    await expect(linhaRank(pageB, nome)).toHaveCount(1)
    await expect(linhaRank(pageB, nome).locator('.rankVal')).toHaveText('Nível 2 de 4')
    await pageB.locator('#rankVoltar').click()
    await expect(pageB.locator('#inicio')).toBeVisible()

    // 7. entrar com a conta A noutro contexto: funde o nível 2 do servidor no progresso local
    await openParents(pageB)
    const linhaB = pageB.locator('#contaOnline .contaRow').first()
    await linhaB.locator('button[data-conta="entrar"]').click()
    await expect(pageB.locator('#dlgEntrar')).toBeVisible()
    await pageB.locator('#entrarNome').fill(nome)
    await pageB.locator('#entrarPin').fill(PIN)
    const respEntrar = pageB.waitForResponse(
      (r) => r.url().endsWith('/api/entrar') && r.request().method() === 'POST',
    )
    await pageB.locator('#entrarOk').click()
    expect((await respEntrar).status(), 'POST /api/entrar').toBe(200)
    await expect(pageB.locator('#dlgEntrar')).toBeHidden()
    await expect(linhaB.locator('.contaEstado')).toHaveText(`conta: ${nome}`)
    const tokenB2 = await pageB.evaluate((k) => {
      const S = JSON.parse(localStorage.getItem(k) ?? 'null') as {
        players: { online: { token: string } | null }[]
      }
      return S.players[0].online!.token
    }, STATE_KEY)
    await expect
      .poll(
        async () =>
          pageB.evaluate(() => {
            const S = (0, eval)('S') as { players: { g: { letras: { level: number } } }[] }
            return S.players[0].g.letras.level
          }),
        { timeout: 15_000, message: 'o nível 2 do servidor foi fundido no progresso local' },
      )
      .toBe(2)

    // 8. sair: POST /api/sair apaga a sessão e o token deixa de valer
    await linhaB.locator('button[data-conta="sair"]').click()
    await expect(linhaB.locator('.contaEstado')).toHaveText('sem conta')
    await expect
      .poll(
        async () => (await request.get('/api/conta', { headers: authA(tokenB2) })).status(),
        { timeout: 10_000, message: 'o token deixa de valer depois de sair' },
      )
      .toBe(401)

    // 9. entrar outra vez e apagar a conta (2.º toque confirma -> DELETE /api/conta)
    await linhaB.locator('button[data-conta="entrar"]').click()
    await pageB.locator('#entrarNome').fill(nome)
    await pageB.locator('#entrarPin').fill(PIN)
    await pageB.locator('#entrarOk').click()
    await expect(linhaB.locator('.contaEstado')).toHaveText(`conta: ${nome}`)
    const tokenB3 = await pageB.evaluate((k) => {
      const S = JSON.parse(localStorage.getItem(k) ?? 'null') as {
        players: { online: { token: string } | null }[]
      }
      return S.players[0].online!.token
    }, STATE_KEY)
    const apagar = linhaB.locator('button[data-conta="apagar"]')
    await apagar.click()
    await expect(apagar).toHaveText('Confirmar: apagar conta?')
    const respDel = pageB.waitForResponse(
      (r) => r.url().endsWith('/api/conta') && r.request().method() === 'DELETE',
    )
    await apagar.click()
    expect((await respDel).status(), 'DELETE /api/conta').toBe(204)
    await expect(linhaB.locator('.contaEstado')).toHaveText('sem conta')
    expect(
      (await request.get('/api/conta', { headers: authA(tokenB3) })).status(),
      'token inválido depois de apagar a conta',
    ).toBe(401)

    // 10. a conta A desapareceu do ranking (por jogo e geral), sem tocar em mais nada
    await expect
      .poll(async () => (await nomesNoRanking('letras')).some((x) => x.nome === nome))
      .toBe(false)
    await expect
      .poll(async () => (await nomesNoRanking('geral')).some((x) => x.nome === nome))
      .toBe(false)

    // 11. na UI, o ranking já não mostra nenhuma das duas contas de teste
    await pageB.locator('#fecharPais').click()
    await expect(pageB.locator('#pais')).toBeHidden()
    await pageB.locator('#rankBtn').click()
    await expect(pageB.locator('#ranking')).toBeVisible()
    await pageB.locator('#rankJogo').selectOption('letras')
    await expect(linhaRank(pageB, nome)).toHaveCount(0)
    await expect(linhaRank(pageB, nomeB)).toHaveCount(0)
    await pageB.locator('#rankVoltar').click()

    // 12. limpeza da conta B (empatada) pela API: sai do ranking e não fica lixo
    const delB = await request.delete('/api/conta', { headers: authA(tokenB) })
    expect(delB.status(), 'DELETE /api/conta (B)').toBe(204)
    await expect
      .poll(async () => (await nomesNoRanking('letras')).some((x) => x.nome === nomeB))
      .toBe(false)
    await expect
      .poll(async () => (await nomesNoRanking('geral')).some((x) => x.nome === nomeB))
      .toBe(false)

    expect(errosA, 'erros de consola no contexto A').toEqual([])
    expect(errosB, 'erros de consola no contexto B').toEqual([])
    await ctxA.close()
    await ctxB.close()
  })
})

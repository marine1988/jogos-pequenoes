import { expect, test, type Page } from '@playwright/test'
import { GAMES, gotoHome, mockApi, openParents } from './helpers'

/**
 * Erros de consola/exceções da página. Ignora a linha genérica do browser
 * («Failed to load resource: … status of 4xx/5xx»), que é o browser a registar uma
 * resposta HTTP de erro simulada pela API falsa — não é um erro da app.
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

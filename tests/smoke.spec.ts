import { expect, test } from '@playwright/test'
import { GAMES, gotoHome } from './helpers'

test.describe('Fumo: página inicial', () => {
  test('carrega com o título do jogo', async ({ page }) => {
    await gotoHome(page)
    await expect(page).toHaveTitle('Jogos Pequenões')
    await expect(page.locator('#inicio h1')).toContainText('Jogos Pequenões')
  })

  test('mostra os 6 cartões de jogo', async ({ page }) => {
    await gotoHome(page)
    await expect(page.locator('#entrada a.jogador')).toHaveCount(6)
    for (const g of GAMES) {
      await expect(page.locator(`#entrada a[href="#${g.id}"]`)).toContainText(g.pt)
    }
  })

  test('sem erros de consola nem pedidos falhados', async ({ page }) => {
    const problemas: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error') problemas.push(`console.error: ${m.text()}`)
    })
    page.on('pageerror', (e) => problemas.push(`pageerror: ${e.message}`))
    page.on('requestfailed', (r) =>
      problemas.push(`requestfailed: ${r.url()} — ${r.failure()?.errorText ?? 'sem motivo'}`),
    )

    await gotoHome(page)
    await page.waitForLoadState('load')
    // dá tempo ao service worker para instalar e buscar os ficheiros
    await page.waitForTimeout(1500)

    expect(problemas, `consola/rede sujos:\n${problemas.join('\n')}`).toEqual([])
  })
})

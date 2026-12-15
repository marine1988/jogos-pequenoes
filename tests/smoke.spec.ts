import { expect, test } from '@playwright/test'
import { GAMES, gotoHome, startGame } from './helpers'

/** Nome e lema da app: têm de bater com APP_NAME/APP_TAGLINE no assets/app.js. */
const APP_NAME = 'Sabichão'
const APP_TAGLINE = 'Jogos para miúdos curiosos'

test.describe('Fumo: página inicial', () => {
  test('carrega com o nome da app no título e no cabeçalho', async ({ page }) => {
    await gotoHome(page)
    await expect(page).toHaveTitle(APP_NAME)
    await expect(page.locator('#inicio h1')).toHaveText(APP_NAME)
    await expect(page.locator('#inicio .sub')).toContainText(APP_TAGLINE)
  })

  test('mostra os 14 cartões de jogo, sem etiqueta de idade e sem cartão de Duelo', async ({ page }) => {
    await gotoHome(page)
    await expect(page.locator('#entrada a[data-jogo]')).toHaveCount(14)
    for (const g of GAMES) {
      const cartao = page.locator(`#entrada a[href="#${g.id}"]`)
      await expect(cartao).toContainText(g.pt)
      // só ícone e nome: a etiqueta das idades saiu dos cartões
      await expect(cartao).toHaveText(g.pt)
      await expect(cartao.locator('.idade')).toHaveCount(0)
    }
    // o Duelo deixou de ser cartão no ecrã inicial (vive no ecrã de modo de cada jogo)
    await expect(page.locator('#entrada a[data-duelo]')).toHaveCount(0)
  })

  test('identidade visual nova: noite índigo, mocho e tipos de letra locais', async ({ page }) => {
    await gotoHome(page)
    await page.evaluate(() => document.fonts.ready)
    const visual = await page.evaluate(() => {
      const cs = getComputedStyle(document.documentElement)
      return {
        noite: cs.getPropertyValue('--noite').trim().toUpperCase(),
        fundoAntigo: cs.getPropertyValue('--fundo').trim(),
        display: cs.getPropertyValue('--display'),
        mascotes: document.querySelectorAll('.mascote svg use[href="#mocho"]').length,
        baloo: document.fonts.check('800 40px "Baloo 2"'),
        nunito: document.fonts.check('600 16px "Nunito"'),
      }
    })
    expect(visual.noite).toBe('#1B2A4A')
    expect(visual.fundoAntigo, 'a variável --fundo do tema antigo não devia existir').toBe('')
    expect(visual.display).toContain('Baloo 2')
    expect(visual.mascotes).toBeGreaterThan(0)
    expect(visual.baloo && visual.nunito, 'tipos de letra locais não carregaram').toBe(true)
  })

  test('sem vestígios do nome antigo na interface', async ({ page }) => {
    await gotoHome(page)
    const procura = async (ambito: string) => {
      const texto = await page.evaluate((sel) => document.querySelector(sel)?.textContent ?? '', ambito)
      expect(texto.toLowerCase(), `nome antigo visível em ${ambito}`).not.toContain('pequen')
    }
    await procura('body')
    // também nas telas de jogo e no painel dos pais (texto montado por JavaScript)
    await startGame(page, 'letras')
    await procura('body')
    await page.locator('#casa').click()
    await procura('#menu')
    const manifest = await page.evaluate(async () => {
      const r = await fetch('manifest.webmanifest')
      return JSON.stringify(await r.json())
    })
    expect(manifest.toLowerCase()).not.toContain('pequen')
    // o manifest é lido antes do JavaScript correr: se ficar com a contagem antiga
    // de jogos, quem instalar a app vê uma descrição errada na loja/browser
    const num = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze'][
      GAMES.length
    ]
    expect(manifest, 'manifest tem de anunciar os jogos que existem').toContain(`${num} minijogos`)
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

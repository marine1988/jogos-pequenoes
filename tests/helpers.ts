import { expect, type Locator, type Page } from '@playwright/test'

/** Os seis jogos, pela ordem em que aparecem na página inicial. */
export const GAMES = [
  { id: 'letras', pt: 'Caça às Letras', en: 'Letter Hunt' },
  { id: 'juntar', pt: 'Juntar Letras', en: 'Build Words' },
  { id: 'contar', pt: 'Contar', en: 'Counting' },
  { id: 'numeros', pt: 'Encontrar Números', en: 'Find the Number' },
  { id: 'mais', pt: 'Mais ou Menos', en: 'More or Less' },
  { id: 'somar', pt: 'Somar', en: 'Adding' },
] as const

export type GameId = (typeof GAMES)[number]['id']

/** Abre a página inicial e espera que esteja mesmo visível. */
export async function gotoHome(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'load' })
  await expect(page.locator('#inicio')).toBeVisible()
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

/** Entra num jogo a partir do cartão da página inicial e escolhe o 1.º jogador. */
export async function startGame(page: Page, id: GameId): Promise<void> {
  await page.locator(`#entrada a[href="#${id}"]`).click()
  // Com mais de um jogador a app pergunta primeiro "Quem vai jogar?".
  if (await page.locator('#escolha').isVisible()) {
    await page.locator('#jogadores button.jogador').first().click()
  }
  await expect(page.locator('#jogo')).toBeVisible()
}

import { expect, test } from '@playwright/test'
import { gotoHome } from './helpers'

test.describe('Idiomas PT/EN', () => {
  test('alterna PT -> EN -> PT na página inicial', async ({ page }) => {
    await gotoHome(page)

    // PT (por omissão)
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Caça às Letras')
    await expect(page.locator('#lingua')).toContainText('English')

    // PT -> EN
    await page.locator('#lingua').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#inicio .sub')).toContainText('Games for curious kids')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Letter Hunt')
    await expect(page.locator('#lingua')).toContainText('Português')
    // os 6 cartões continuam lá, na outra língua
    await expect(page.locator('#entrada a[data-jogo]')).toHaveCount(6)

    // EN -> PT
    await page.locator('#lingua').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Caça às Letras')
    await expect(page.locator('#lingua')).toContainText('English')
  })
})

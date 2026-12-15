import { expect, test } from '@playwright/test'
import { gotoHome } from './helpers'

test.describe('Idiomas PT/EN', () => {
  test('alterna PT -> EN -> PT na página inicial', async ({ page }) => {
    await gotoHome(page)

    // PT (por omissão): os dois idiomas à vista, o ativo marcado
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Caça às Letras')
    await expect(page.locator('#lingua [data-lang="pt"]')).toHaveText(/Português/)
    await expect(page.locator('#lingua [data-lang="en"]')).toHaveText(/English/)
    await expect(page.locator('#lingua [data-lang="pt"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#lingua [data-lang="en"]')).toHaveAttribute('aria-pressed', 'false')

    // PT -> EN
    await page.locator('#lingua [data-lang="en"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#inicio .sub')).toContainText('Games for curious kids')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Letter Hunt')
    await expect(page.locator('#lingua [data-lang="en"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#lingua [data-lang="pt"]')).toHaveAttribute('aria-pressed', 'false')
    // os 11 cartões continuam lá, na outra língua
    await expect(page.locator('#entrada a[data-jogo]')).toHaveCount(11)

    // EN -> PT
    await page.locator('#lingua [data-lang="pt"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Caça às Letras')
    await expect(page.locator('#lingua [data-lang="pt"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#lingua [data-lang="en"]')).toHaveAttribute('aria-pressed', 'false')
  })
})

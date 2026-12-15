import { expect, test } from '@playwright/test'
import { GAMES, gotoHome, startGame } from './helpers'

test.describe('Os 14 jogos abrem e voltam ao início', () => {
  for (const g of GAMES) {
    test(`jogo "${g.pt}" mostra a instrução e "Voltar ao início" regressa a casa`, async ({ page }) => {
      await gotoHome(page)
      await startGame(page, g.id)

      // título acessível do jogo em curso
      await expect(page.locator('#jogoTitulo')).toHaveText(g.pt)

      // a pergunta/instrução é escrita na legenda e anunciada na região aria-live
      const legenda = page.locator('#legenda')
      await expect(legenda).not.toBeEmpty()
      const texto = (await legenda.textContent())?.trim() ?? ''
      expect(texto.length, 'legenda vazia: sem pergunta/instrução').toBeGreaterThan(3)
      await expect(page.locator('#vivo')).not.toBeEmpty()

      // há opções para responder (cartas ou peças)
      await expect(page.locator('#opcoes > *')).not.toHaveCount(0)

      // jogo -> menu do jogador -> início
      await page.locator('#casa').click()
      await expect(page.locator('#menu')).toBeVisible()
      await page.locator('#menuVoltar').click()
      await expect(page.locator('#inicio')).toBeVisible()
      await expect(page.locator('#jogo')).toBeHidden()
      await expect(page.locator('#entrada a[data-jogo]')).toHaveCount(14)
    })
  }
})

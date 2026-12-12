import { expect, test } from '@playwright/test'
import { gotoHome, openParents, longPress } from './helpers'

test.describe('Painel dos pais', () => {
  test('só abre com toque longo', async ({ page }) => {
    await gotoHome(page)
    // o botão diz como se abre (o texto visível é o nome acessível)
    await expect(page.locator('#abrirPais')).toHaveText(/manter premido/i)

    // um toque curto não pode abrir o painel (proteção contra crianças)
    await page.locator('#abrirPais').click()
    await expect(page.locator('#pais')).toBeHidden()

    // 1,5 s premido abre
    await longPress(page, page.locator('#abrirPais'))
    await expect(page.locator('#pais')).toBeVisible()
    await expect(page.locator('#paisTitulo')).toHaveText('Para os pais')
  })

  test('adicionar jogador e fixar um nível persistem após recarregar', async ({ page }) => {
    await gotoHome(page)
    await openParents(page)

    // estado inicial: 2 jogadores, nível automático
    await expect(page.locator('#pj input')).toHaveCount(2)
    await expect(page.locator('#dif-letras-0')).toHaveValue('0')

    // adicionar jogador
    await page.locator('#addJog').click()
    await expect(page.locator('#pj input')).toHaveCount(3)

    // fixar o nível 2 da Caça às Letras para o jogador 1
    await page.locator('#dif-letras-0').selectOption('2')
    await expect(page.locator('#dif-letras-0')).toHaveValue('2')

    // fechar
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#inicio')).toBeVisible()

    // recarregar: o que ficou guardado no aparelho tem de voltar
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await openParents(page)

    await expect(page.locator('#pj input')).toHaveCount(3)
    await expect(page.locator('#dif-letras-0')).toHaveValue('2')

    const guardado = await page.evaluate(() => {
      const raw = localStorage.getItem('caca-letras-v1')
      return raw ? JSON.parse(raw) : null
    })
    expect(guardado?.players?.length).toBe(3)
    expect(guardado?.players?.[0]?.g?.letras?.fixed).toBe(2)
  })

  /**
   * REGRESSÃO (defeito real da app, JGP-3 BLOCK):
   * editar o nome de um jogador dispara `change` -> renderPais('#nomeN') -> focaEm('#nomeN').
   * Esse re-render + focus() (1) rouba o Tab de quem está a sair do campo e (2) faz scroll do
   * painel de volta ao topo a meio do toque, por isso o 1.º toque em "Fechar" cai no overlay e
   * é engolido (o 2.º toque já fecha). Correção sugerida em assets/app.js: não re-renderizar /
   * não refocar no `change` do input de nome (ou usar focus({preventScroll:true}) e preservar
   * o scrollTop do painel).
   */
  test('REGRESSÃO: depois de escrever um nome, o Tab sai do campo e o 1.º toque em Fechar fecha', async ({
    page,
  }) => {
    await gotoHome(page)
    await openParents(page)

    // 1) escrever um nome e sair com Tab: o foco tem de ir para o controlo seguinte
    await page.locator('#nome0').click()
    await page.locator('#nome0').fill('Joana')
    await page.keyboard.press('Tab')
    await expect(page.locator('#nome0')).not.toBeFocused()

    // 2) com um nome acabado de editar, o primeiro toque em "Fechar" tem de fechar o painel
    await page.locator('#nome0').click()
    await page.locator('#nome0').fill('Joana2')
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    await expect(page.locator('#inicio')).toBeVisible()
  })
})

import { expect, test, type Page } from '@playwright/test'
import { ONB_KEY, gotoHome, openParents } from './helpers'

/** Recolhe erros de consola e exceções da página (têm de ficar a zero). */
function errosDe(page: Page): string[] {
  const erros: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') erros.push(m.text())
  })
  page.on('pageerror', (e) => erros.push(e.message))
  return erros
}

test.describe('Idiomas PT/EN', () => {
  test('bandeiras nas definições; topo do início sem bandeiras e com a roda à direita', async ({
    page,
  }) => {
    const erros = errosDe(page)
    await gotoHome(page)

    // nenhuma bandeira nem seletor de idioma no topo do ecrã inicial
    await expect(page.locator('#inicio #lingua')).toHaveCount(0)
    await expect(page.locator('#inicio [data-lang]')).toHaveCount(0)
    await expect(page.locator('#inicio .bandeira')).toHaveCount(0)
    await expect(page.locator('#inicio .lingua')).toHaveCount(0)

    // a roda dentada fica no topo, encostada à direita, com ≥44 px
    const vp = page.viewportSize()!
    const roda = page.locator('#inicio #config')
    await expect(roda).toBeVisible()
    const caixa = await roda.boundingBox()
    const heroi = await page.locator('#inicio .heroi').boundingBox()
    expect(caixa!.width, 'alvo ≥44 px de largura').toBeGreaterThanOrEqual(44)
    expect(caixa!.height, 'alvo ≥44 px de altura').toBeGreaterThanOrEqual(44)
    expect(caixa!.x + caixa!.width, 'roda no canto direito').toBeGreaterThan(vp.width * 0.8)
    expect(caixa!.y, 'roda acima do herói').toBeLessThan(heroi!.y)

    // a secção «Idioma» vive dentro do painel dos pais
    await expect(page.locator('#pais #lingua')).toHaveCount(1)
    await openParents(page)
    const grupo = page.locator('#pais #lingua')
    await expect(grupo).toBeVisible()
    await expect(grupo).toHaveAttribute('role', 'group')
    await expect(grupo).toHaveAccessibleName('Idioma')
    await expect(page.locator('#pais h3').first()).toHaveText('Idioma')
    await expect(page.locator('#pais p').first()).toContainText('Fica guardado neste aparelho')

    // PT (por omissão) ativo; os dois botões mantêm os nomes nas próprias línguas
    const pt = page.locator('#lingua [data-lang="pt"]')
    const en = page.locator('#lingua [data-lang="en"]')
    await expect(pt).toBeVisible()
    await expect(pt).toContainText('Português')
    await expect(pt).toHaveAttribute('aria-pressed', 'true')
    await expect(en).toBeVisible()
    await expect(en).toContainText('English')
    await expect(en).toHaveAttribute('aria-pressed', 'false')
    await expect(pt.locator('svg.bandeira')).toHaveCount(1)
    await expect(en.locator('svg.bandeira')).toHaveCount(1)
    for (const b of [pt, en]) {
      const r = await b.boundingBox()
      expect(r!.width, 'bandeira ≥44 px de largura').toBeGreaterThanOrEqual(44)
      expect(r!.height, 'bandeira ≥44 px de altura').toBeGreaterThanOrEqual(44)
    }

    expect(erros).toEqual([])
  })

  test('trocar no painel atualiza tudo na hora (painel incluído), mantém foco e scroll e persiste', async ({
    page,
  }) => {
    const erros = errosDe(page)
    await gotoHome(page)
    await openParents(page)

    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Caça às Letras')
    await expect(page.locator('#paisTitulo')).toHaveText('Para os pais')
    await expect(page.locator('#lingua')).toHaveAccessibleName('Idioma')
    await expect(page.locator('#audioSeg [data-audio="lib"]')).toHaveText('Áudio da biblioteca')

    // rola o painel até à secção do idioma (junto ao topo) e guarda a posição
    const stAntes = await page.evaluate(() => {
      const p = document.getElementById('pais')!
      const b = p.querySelector<HTMLElement>('#lingua [data-lang="en"]')!
      const pr = p.getBoundingClientRect()
      const br = b.getBoundingClientRect()
      p.scrollTop = Math.max(0, p.scrollTop + (br.top - pr.top) - 12)
      return p.scrollTop
    })
    expect(stAntes, 'o painel tem de estar rolado (>0) para o teste do scroll').toBeGreaterThan(0)

    // PT -> EN
    await page.locator('#lingua [data-lang="en"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    // o painel fica aberto e todo em inglês, incluindo a secção nova
    await expect(page.locator('#pais')).toBeVisible()
    await expect(page.locator('#paisTitulo')).toHaveText('For parents')
    await expect(page.locator('#pais h3').first()).toHaveText('Language')
    await expect(page.locator('#pais p').first()).toContainText('saved on this device')
    await expect(page.locator('#lingua')).toHaveAccessibleName('Language')
    await expect(page.locator('#lingua [data-lang="en"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#lingua [data-lang="pt"]')).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('#audioSeg [data-audio="lib"]')).toHaveText('Library audio')
    await expect(page.locator('#addJog')).toHaveText('Add player')
    await expect(page.locator('#dif')).toContainText('Memory')
    // o jogo (ecrã inicial) muda na hora
    await expect(page.locator('#inicio .sub')).toContainText('Games for curious kids')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Letter Hunt')
    await expect(page.locator('#entrada a[data-jogo]')).toHaveCount(14)
    // guardado neste aparelho
    expect(await page.evaluate(() => localStorage.getItem('sabichao-lingua'))).toBe('en')
    // o foco volta ao botão escolhido e o scroll do painel não salta para o topo
    await expect(page.locator('#lingua [data-lang="en"]')).toBeFocused()
    const stDepois = await page.evaluate(() => document.getElementById('pais')!.scrollTop)
    expect(Math.abs(stDepois - stAntes), 'o scroll do painel não salta').toBeLessThanOrEqual(2)

    // fechar e recarregar: continua em inglês
    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#inicio .sub')).toContainText('Games for curious kids')
    await expect(page.locator('#config')).toHaveAccessibleName('Settings (for grown-ups)')

    // e volta a PT dentro do painel
    await openParents(page)
    await expect(page.locator('#paisTitulo')).toHaveText('For parents')
    await expect(page.locator('#lingua [data-lang="en"]')).toHaveAttribute('aria-pressed', 'true')
    await page.locator('#lingua [data-lang="pt"]').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#pais')).toBeVisible()
    await expect(page.locator('#paisTitulo')).toHaveText('Para os pais')
    await expect(page.locator('#lingua [data-lang="pt"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#lingua')).toHaveAccessibleName('Idioma')
    await expect(page.locator('#lingua [data-lang="pt"]')).toBeFocused()
    expect(await page.evaluate(() => localStorage.getItem('sabichao-lingua'))).toBe('pt')
    await page.locator('#fecharPais').click()
    await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Caça às Letras')

    expect(erros).toEqual([])
  })

  test('teclado: Tab chega às bandeiras, Enter/Espaço trocam e o foco fica no botão', async ({
    page,
  }) => {
    const erros = errosDe(page)
    await gotoHome(page)
    await openParents(page)

    // o foco entra no painel pelo primeiro controlo: a bandeira PT
    const pt = page.locator('#lingua [data-lang="pt"]')
    const en = page.locator('#lingua [data-lang="en"]')
    await expect(pt).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(en).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#pais')).toBeVisible()
    await expect(en).toBeFocused()

    await page.keyboard.press('Shift+Tab')
    await expect(pt).toBeFocused()
    await page.keyboard.press('Space')
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#pais')).toBeVisible()
    await expect(pt).toBeFocused()

    expect(erros).toEqual([])
  })
})

test.describe('Idioma inicial pelo browser', () => {
  test.describe('browser em inglês (en-US) sem escolha guardada', () => {
    test.use({ locale: 'en-US' })

    test('arranca em inglês; escolher PT nas definições persiste após recarregar', async ({
      page,
    }) => {
      const erros = errosDe(page)
      await gotoHome(page)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
      await expect(page.locator('#inicio .sub')).toContainText('Games for curious kids')
      await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Letter Hunt')
      await expect(page.locator('#config')).toHaveAccessibleName('Settings (for grown-ups)')
      // o idioma do browser não fica gravado como escolha
      expect(await page.evaluate(() => localStorage.getItem('sabichao-lingua'))).toBeNull()

      await openParents(page)
      await expect(page.locator('#paisTitulo')).toHaveText('For parents')
      await expect(page.locator('#lingua')).toHaveAccessibleName('Language')
      await expect(page.locator('#lingua [data-lang="pt"]')).toContainText('Português')
      await expect(page.locator('#lingua [data-lang="en"]')).toContainText('English')
      await expect(page.locator('#lingua [data-lang="en"]')).toHaveAttribute('aria-pressed', 'true')

      // EN -> PT dentro do painel
      await page.locator('#lingua [data-lang="pt"]').click()
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
      await expect(page.locator('#pais')).toBeVisible()
      await expect(page.locator('#paisTitulo')).toHaveText('Para os pais')
      await expect(page.locator('#lingua')).toHaveAccessibleName('Idioma')
      await expect(page.locator('#lingua [data-lang="pt"]')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('#lingua [data-lang="pt"]')).toBeFocused()
      expect(await page.evaluate(() => localStorage.getItem('sabichao-lingua'))).toBe('pt')

      // a escolha ganha ao browser nos arranques seguintes
      await page.locator('#fecharPais').click()
      await page.reload({ waitUntil: 'load' })
      await expect(page.locator('#inicio')).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
      await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')

      expect(erros).toEqual([])
    })
  })

  test('browser pt-PT, fr-FR e es-ES: arranca em português', async ({ browser, baseURL }) => {
    for (const locale of ['pt-PT', 'fr-FR', 'es-ES']) {
      const ctx = await browser.newContext({ locale, baseURL: baseURL! })
      const page = await ctx.newPage()
      const erros = errosDe(page)
      await gotoHome(page)
      await expect(page.locator('html'), `${locale}: lang`).toHaveAttribute('lang', 'pt-PT')
      await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')
      await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Caça às Letras')
      expect(await page.evaluate(() => localStorage.getItem('sabichao-lingua'))).toBeNull()
      expect(erros, `${locale}: sem erros de consola`).toEqual([])
      await ctx.close()
    }
  })

  test('?lang no endereço ganha ao browser e à escolha guardada', async ({
    browser,
    baseURL,
  }) => {
    // browser em inglês + escolha guardada EN + ?lang=pt -> português
    let ctx = await browser.newContext({ locale: 'en-US', baseURL: baseURL! })
    let page = await ctx.newPage()
    await page.addInitScript((k) => {
      try {
        localStorage.setItem(k, '1')
        localStorage.setItem('sabichao-lingua', 'en')
      } catch {
        /* sem localStorage: o teste falha à vista */
      }
    }, ONB_KEY)
    await page.goto('/?lang=pt', { waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-PT')
    await expect(page.locator('#inicio .sub')).toContainText('Jogos para miúdos curiosos')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Caça às Letras')
    // ?lang não apaga a escolha guardada
    expect(await page.evaluate(() => localStorage.getItem('sabichao-lingua'))).toBe('en')
    await ctx.close()

    // browser em português, sem escolha guardada, ?lang=en -> inglês
    ctx = await browser.newContext({ locale: 'pt-PT', baseURL: baseURL! })
    page = await ctx.newPage()
    await page.addInitScript((k) => {
      try {
        localStorage.setItem(k, '1')
      } catch {
        /* sem localStorage: o teste falha à vista */
      }
    }, ONB_KEY)
    await page.goto('/?lang=en', { waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('#inicio .sub')).toContainText('Games for curious kids')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Letter Hunt')
    expect(await page.evaluate(() => localStorage.getItem('sabichao-lingua'))).toBeNull()
    await ctx.close()
  })
})

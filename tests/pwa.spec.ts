import { expect, test } from '@playwright/test'
import { gotoHome } from './helpers'

test.describe('PWA', () => {
  test('manifest.webmanifest responde 200 e é JSON válido', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest')
    expect(res.status()).toBe(200)

    const manifest = await res.json()
    expect(manifest.name).toBe('Sabichão')
    expect(manifest.short_name).toBe('Sabichão')
    expect(manifest.theme_color).toBe('#1B2A4A')
    expect(manifest.background_color).toBe('#1B2A4A')
    expect(manifest.start_url).toBeTruthy()
    expect(manifest.display).toBe('standalone')
    expect(Array.isArray(manifest.icons)).toBe(true)
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2)

    for (const icon of manifest.icons) {
      expect(icon.src, 'ícone sem src').toBeTruthy()
      const icone = await request.get('/' + icon.src.replace(/^\.?\//, ''))
      expect(icone.status(), `ícone em falta: ${icon.src}`).toBe(200)
    }
  })

  test('service worker regista e guarda a cache', async ({ page }) => {
    await gotoHome(page)

    await page.waitForFunction(
      async () => {
        const regs = await navigator.serviceWorker.getRegistrations()
        return regs.some((r) => r.active !== null)
      },
      undefined,
      { timeout: 20_000 },
    )

    const info = await page.evaluate(async () => {
      const regs = await navigator.serviceWorker.getRegistrations()
      return {
        scopes: regs.map((r) => r.scope),
        caches: await caches.keys(),
      }
    })

    expect(info.scopes.length).toBeGreaterThan(0)
    expect(info.scopes[0]).toContain('/')
    expect(
      info.caches.some((c) => c.startsWith('sabichao')),
      `caches encontradas: ${info.caches.join(', ') || '(nenhuma)'}`,
    ).toBe(true)
  })
})

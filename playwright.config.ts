import { defineConfig } from '@playwright/test'

const PORT = Number(process.env.PORT || 4173)
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`

/**
 * QA gate do Sabichão.
 * Corre contra a pasta estática servida por `python3 -m http.server`.
 * Serial (workers: 1) porque o estado da app vive no localStorage e partilhamos
 * o mesmo servidor; nunca vale a pena correr E2E em paralelo contra o mesmo alvo.
 */
export default defineConfig({
  testDir: './tests',
  /* o E2E ao vivo (PREVIEW_URL) tem config próprio: playwright.live.config.ts */
  testIgnore: ['**/live-*.spec.ts'],
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    locale: 'pt-PT',
    actionTimeout: 10_000,
  },
  webServer: {
    command: `python3 -m http.server ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 20_000,
  },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
    { name: 'tablet', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
})

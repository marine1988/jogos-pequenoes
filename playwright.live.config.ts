import { defineConfig } from '@playwright/test'

/**
 * Config do E2E ao vivo contra um deployment de PREVIEW (API real + Neon real).
 * Sem webServer: o alvo é o URL remoto em PREVIEW_URL.
 *
 *   PREVIEW_URL=https://<deployment>.vercel.app \
 *     env -u PYTHONPATH npx playwright test --config playwright.live.config.ts --reporter=list
 *
 * O playwright.config.ts (suite local) ignora `tests/live-*.spec.ts`.
 */
const PREVIEW_URL = process.env.PREVIEW_URL
if (!PREVIEW_URL) {
  throw new Error(
    'PREVIEW_URL em falta: define PREVIEW_URL=https://<deployment>.vercel.app antes de correr a suite ao vivo.',
  )
}

export default defineConfig({
  testDir: './tests',
  testMatch: /live-.*\.spec\.ts$/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: PREVIEW_URL,
    locale: 'pt-PT',
    viewport: { width: 390, height: 844 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 20_000,
  },
  projects: [{ name: 'live-chromium', use: { browserName: 'chromium' } }],
})

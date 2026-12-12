import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gotoHome, openParents } from './helpers'

const GRAVES = new Set(['critical', 'serious'])
const OUT = join(process.cwd(), 'docs', 'audit')

async function auditar(page: Page, nome: string, projecto: string) {
  const resultados = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()

  mkdirSync(OUT, { recursive: true })
  writeFileSync(
    join(OUT, `axe-playwright-${nome}-${projecto}.json`),
    JSON.stringify(resultados, null, 2) + '\n',
  )

  const graves = resultados.violations.filter((v) => GRAVES.has(v.impact ?? ''))
  const detalhe = graves
    .map(
      (v) =>
        `[${v.impact}] ${v.id}: ${v.help}\n` +
        v.nodes.map((n) => `  ${n.target.join(' ')} — ${n.failureSummary}`).join('\n'),
    )
    .join('\n\n')

  expect(graves, `${nome}: violações critical/serious\n${detalhe}`).toEqual([])
}

test.describe('Acessibilidade (axe)', () => {
  test('página inicial sem violações critical/serious', async ({ page }, testInfo) => {
    await gotoHome(page)
    await auditar(page, 'home', testInfo.project.name)
  })

  test('painel dos pais sem violações critical/serious', async ({ page }, testInfo) => {
    await gotoHome(page)
    await openParents(page)
    await auditar(page, 'pais', testInfo.project.name)
  })
})

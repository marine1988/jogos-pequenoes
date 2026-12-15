// Verificação do site em produção: sabichão no ar, catorze jogos, onboarding e duelo.
// Uso: node scripts/live-check.mjs [URL] [pasta-de-saída]
// Falha (exit 1) se houver erros de consola, pedidos falhados ou contagens erradas.
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.argv[2] || 'https://sabichao-jogos.vercel.app'
const OUT = process.argv[3] || 'docs/audit'
const SIZES = [
  [390, 844],
  [1440, 900],
]
const JOGOS = 14
/** Os seis jogos novos da Fase 1, cada um aberto em produção à procura de uma ronda. */
const NOVOS = ['palmas', 'comeca', 'rimar', 'ler', 'pontinhos', 'falta']
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
const problemas = []

for (const [w, h] of SIZES) {
  const tag = `${w}x${h}`
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'pt-PT' })
  const page = await ctx.newPage()
  page.on('console', (m) => {
    if (m.type() === 'error') problemas.push(`${tag} console.error: ${m.text()}`)
  })
  page.on('pageerror', (e) => problemas.push(`${tag} pageerror: ${e.message}`))
  page.on('requestfailed', (r) =>
    problemas.push(`${tag} requestfailed: ${r.url()} — ${r.failure()?.errorText ?? '?'}`),
  )

  // 1. primeira utilização: o questionário aparece antes da página inicial
  await page.goto(BASE + '/', { waitUntil: 'load' })
  await page.locator('#onboarding').waitFor({ state: 'visible', timeout: 15_000 })
  await page.screenshot({ path: `${OUT}/live-sabichao-onboarding-${tag}.png` })
  // Saltar usa os valores por omissão: duas crianças, 5–6 anos (já podem jogar com companhia)
  await page.locator('#onbSaltar').click()

  // 2. página inicial com os catorze jogos
  await page.locator('#inicio').waitFor({ state: 'visible' })
  const cartoes = await page.locator('#entrada a[data-jogo]').count()
  if (cartoes !== JOGOS) problemas.push(`${tag} esperava ${JOGOS} jogos, encontrei ${cartoes}`)
  const titulo = (await page.locator('#inicio h1').textContent())?.trim()
  if (titulo !== 'Sabichão') problemas.push(`${tag} título inesperado: ${titulo}`)
  await page.screenshot({ path: `${OUT}/live-sabichao-menu-${tag}.png`, fullPage: true })

  // 3. um jogo novo (Memória) abre com tabuleiro
  await page.locator('#entrada a[href="#memoria"]').click()
  await page.locator('#modo').waitFor({ state: 'visible' })
  await page.locator('#modoSozinho').click()
  if (await page.locator('#escolha').isVisible()) {
    await page.locator('#jogadores button.jogador').first().click()
  }
  await page.locator('#jogo').waitFor({ state: 'visible' })
  const cartas = await page.locator('#opcoes .carta').count()
  if (cartas < 8) problemas.push(`${tag} memória com ${cartas} cartas (esperava ≥8)`)
  await page.screenshot({ path: `${OUT}/live-sabichao-memoria-${tag}.png` })
  await page.locator('#casa').click()
  await page.locator('#menu').waitFor({ state: 'visible' })
  await page.locator('#menuVoltar').click()
  await page.locator('#inicio').waitFor({ state: 'visible' })

  // 3b. os seis jogos novos da Fase 1 abrem com uma ronda (pelo menos 1 opção)
  for (const id of NOVOS) {
    await page.locator(`#entrada a[href="#${id}"]`).click()
    await page.locator('#modo').waitFor({ state: 'visible' })
    await page.locator('#modoSozinho').click()
    if (await page.locator('#escolha').isVisible()) {
      await page.locator('#jogadores button.jogador').first().click()
    }
    await page.locator('#jogo').waitFor({ state: 'visible' })
    await page.locator('#opcoes > *').first().waitFor({ state: 'visible', timeout: 10_000 })
    const opcoesJogo = await page.locator('#opcoes > *').count()
    if (opcoesJogo < 1) problemas.push(`${tag} ${id} abriu sem opções (${opcoesJogo})`)
    await page.screenshot({ path: `${OUT}/live-sabichao-${id}-${tag}.png` })
    await page.locator('#casa').click()
    await page.locator('#menu').waitFor({ state: 'visible' })
    await page.locator('#menuVoltar').click()
    await page.locator('#inicio').waitFor({ state: 'visible' })
  }

  // 4. Contas (antigo Duelo): pergunta com três opções
  await page.locator('#entrada a[href="#letras"]').click()
  await page.locator('#modo').waitFor({ state: 'visible' })
  await page.locator('#modoContas').click()
  await page.locator('#dueloConta').waitFor({ state: 'visible', timeout: 15_000 })
  const opcoes = await page.locator('#dueloOpcoes button').count()
  if (opcoes !== 3) problemas.push(`${tag} duelo com ${opcoes} opções (esperava 3)`)
  await page.screenshot({ path: `${OUT}/live-sabichao-duelo-${tag}.png` })

  await ctx.close()
}

await browser.close()
if (problemas.length) {
  console.error(problemas.join('\n'))
  process.exit(1)
}
console.log(
  `OK ${BASE} — ${SIZES.length} viewports, catorze jogos (${JOGOS}), memória, 6 jogos novos e duelo, 0 erros de consola`,
)

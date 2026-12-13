// Capturas do novo visual (docs/audit) + relatório de erros de consola.
// Uso: node scripts/shots.mjs [pasta-de-saída]
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE || 'http://localhost:4173'
const OUT = process.argv[2] || 'docs/audit'
const SIZES = [
  [390, 844],
  [768, 1024],
  [1440, 900],
]
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch()
const problemas = []

for (const [w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'pt-PT' })
  const page = await ctx.newPage()
  page.on('console', (m) => {
    if (m.type() === 'error') problemas.push(`${w}x${h} console.error: ${m.text()}`)
  })
  page.on('pageerror', (e) => problemas.push(`${w}x${h} pageerror: ${e.message}`))
  page.on('requestfailed', (r) =>
    problemas.push(`${w}x${h} requestfailed: ${r.url()} — ${r.failure()?.errorText ?? '?'}`),
  )

  const tag = `${w}x${h}`
  const ver = (sel) => page.locator(sel).first().isVisible()

  // 1. página inicial
  await page.goto(BASE + '/', { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/sabichao-home-${tag}.png` })

  // 2. ecrã de jogo
  await page.locator('#entrada a[href="#letras"]').click()
  if (await ver('#jogadores button.jogador')) await page.locator('#jogadores button.jogador').first().click()
  await page.waitForTimeout(900)
  await page.screenshot({ path: `${OUT}/sabichao-jogo-${tag}.png` })

  // 3. menu do jogador
  await page.locator('#casa').click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}/sabichao-menu-${tag}.png` })

  // 4. painel dos pais (toque longo)
  await page.locator('#menuVoltar').click()
  await page.waitForTimeout(600)
  const btn = page.locator('#abrirPais')
  await btn.scrollIntoViewIfNeeded()
  await page.waitForTimeout(250)
  const box = await btn.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(1500)
  await page.mouse.up()
  const abriu = await page
    .locator('#pais')
    .waitFor({ state: 'visible', timeout: 3000 })
    .then(() => true)
    .catch(() => false)
  if (!abriu) {
    // mesmo gesto, por teclado (o botão também abre com Enter)
    await btn.focus()
    await page.keyboard.press('Enter')
    problemas.push(`${tag} aviso: toque longo não abriu o painel; abriu por teclado`)
  }
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${OUT}/sabichao-pais-${tag}.png` })
  // 6 rondas por sessão: o ecrã final chega depressa (e o estado fica guardado)
  await page.locator('[data-r="6"]').click()
  await page.waitForTimeout(200)
  await page.locator('#fecharPais').click()
  await page.waitForTimeout(300)

  // 5. ecrã final: acerta nas 6 rondas de "Contar" (toca nos cartões até um ficar "ok")
  await page.locator('#entrada a[href="#contar"]').click()
  if (await ver('#jogadores button.jogador')) await page.locator('#jogadores button.jogador').first().click()
  await page.locator('#jogo').waitFor()
  for (let ronda = 0; ronda < 8; ronda++) {
    if (await ver('#fim')) break
    // uma ronda nova: nenhum cartão marcado
    await page
      .waitForFunction(
        () => {
          const c = [...document.querySelectorAll('#opcoes .carta')]
          return c.length > 0 && !c.some((e) => e.classList.contains('ok') || e.classList.contains('no'))
        },
        undefined,
        { timeout: 15_000 },
      )
      .catch(() => {})
    const cartas = page.locator('#opcoes .carta')
    const n = await cartas.count()
    let ganhou = false
    for (let i = 0; i < n && !ganhou; i++) {
      const alvo = cartas.nth(i)
      if (!(await alvo.isVisible())) continue
      await alvo.click().catch(() => {})
      await page.waitForTimeout(220)
      ganhou = await alvo.evaluate((e) => e.classList.contains('ok')).catch(() => false)
    }
    if (!ganhou) {
      problemas.push(`${tag} aviso: ronda ${ronda + 1} sem resposta certa encontrada`)
      break
    }
    await page.waitForTimeout(700)
  }
  if (await ver('#fim')) {
    await page.screenshot({ path: `${OUT}/sabichao-fim-${tag}.png` })
  } else {
    problemas.push(`${tag} aviso: não chegou ao ecrã final`)
  }

  await ctx.close()
}

await browser.close()
console.log(problemas.length ? problemas.join('\n') : 'sem erros de consola nem pedidos falhados')

// Verificação live do Sabichão (JGP-36): roda dentada, conta de adulto, painel com «Áudio»
// e biblioteca de áudio PT-PT servida same-origin. Sem stubs de voz/áudio (áudio real do site).
// Uso: env -u PYTHONPATH node docs/audit/live-audio-check.mjs [URL] [pasta-de-saída]
import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const BASE = process.argv[2] || 'https://sabichao-jogos.vercel.app'
const OUT = process.argv[3] || 'docs/audit'
const SIZES = [
  [390, 844],
  [1440, 900],
]
mkdirSync(OUT, { recursive: true })

const ORIGEM = new URL(BASE).origin
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
const relatorio = { base: BASE, viewports: {}, problemas: [] }
const problemas = relatorio.problemas

for (const [w, h] of SIZES) {
  const tag = `${w}x${h}`
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'pt-PT' })
  const page = await ctx.newPage()
  const pedidos = []
  const erros = []
  page.on('console', (m) => {
    if (m.type() === 'error') erros.push(`console.error: ${m.text()}`)
  })
  page.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`))
  page.on('requestfailed', (r) =>
    erros.push(`requestfailed: ${r.url()} — ${r.failure()?.errorText ?? '?'}`),
  )
  page.on('request', (r) => pedidos.push({ url: r.url(), tipo: r.resourceType() }))

  // 1. arranque: onboarding -> início
  await page.goto(BASE + '/', { waitUntil: 'load' })
  await page.locator('#onboarding').waitFor({ state: 'visible', timeout: 20_000 })
  await page.locator('#onbSaltar').click()
  await page.locator('#inicio').waitFor({ state: 'visible' })

  // 2. roda dentada visível no topo
  const config = page.locator('#config')
  if (!(await config.isVisible())) problemas.push(`${tag} #config não está visível`)
  const caixa = await config.boundingBox()
  if (!caixa) problemas.push(`${tag} #config sem caixa`)
  else {
    if (caixa.y > 150) problemas.push(`${tag} #config fora do topo (y=${caixa.y})`)
    if (caixa.width < 44 || caixa.height < 44)
      problemas.push(`${tag} #config pequeno (${caixa.width}x${caixa.height})`)
  }
  await page.screenshot({ path: `${OUT}/live-audio-home-${tag}.png` })

  // 3. clique abre a conta de adulto
  await config.click()
  await page.locator('#conta').waitFor({ state: 'visible', timeout: 10_000 })
  const pergunta = (await page.locator('#contaPergunta').innerText()).trim()
  const m = /(\d+)\s*[×x*]\s*(\d+)/.exec(pergunta)
  if (!m) problemas.push(`${tag} conta de adulto sem fatores: ${pergunta}`)
  await page.screenshot({ path: `${OUT}/live-audio-conta-${tag}.png` })

  // 4. resposta certa abre #pais com a secção «Áudio»
  await page.locator('#contaResp').fill(String(Number(m[1]) * Number(m[2])))
  await page.locator('#contaEntrar').click()
  await page.locator('#pais').waitFor({ state: 'visible', timeout: 10_000 })
  const audioSeg = page.locator('#pais #audioSeg')
  if (!(await audioSeg.isVisible())) problemas.push(`${tag} #audioSeg não está visível`)
  const botoes = await audioSeg.locator('button[data-audio]').count()
  if (botoes !== 2) problemas.push(`${tag} #audioSeg com ${botoes} botões (esperava 2)`)
  const tituloAudio = (await page.locator('#pais h3', { hasText: /Áudio/ }).count()) > 0
  if (!tituloAudio) problemas.push(`${tag} secção «Áudio» sem título`)
  const libPressed = await audioSeg
    .locator('button[data-audio="lib"]')
    .getAttribute('aria-pressed')
  if (libPressed !== 'true') problemas.push(`${tag} áudio da biblioteca não é o predefinido`)
  await page.locator('#audioSeg').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${OUT}/live-audio-pais-${tag}.png` })

  // 5. fechar painel e entrar num jogo para tocar áudio da biblioteca
  await page.locator('#fecharPais').click()
  await page.locator('#pais').waitFor({ state: 'hidden' })
  await page.locator('#inicio').waitFor({ state: 'visible' })
  await page.locator('#entrada a[href="#letras"]').click()
  await page.locator('#modo').waitFor({ state: 'visible' })
  await page.locator('#modoSozinho').click()
  if (await page.locator('#escolha').isVisible()) {
    await page.locator('#jogadores button.jogador').first().click()
  }
  await page.locator('#jogo').waitFor({ state: 'visible' })

  const mp3 = () =>
    pedidos.filter((p) => /\/assets\/audio\/pt\/[0-9a-f]{40}\.mp3(\?|$)/.test(p.url)).map((p) => p.url)
  for (let i = 0; i < 60 && mp3().length === 0; i++) await page.waitForTimeout(250)
  await page.waitForTimeout(1000)
  const mp3s = mp3()
  if (mp3s.length === 0) problemas.push(`${tag} nenhum MP3 da biblioteca foi pedido no jogo`)
  await page.screenshot({ path: `${OUT}/live-audio-jogo-${tag}.png` })

  const fora = pedidos.filter((p) => {
    if (p.url.startsWith('data:') || p.url.startsWith('blob:')) return false
    return new URL(p.url).origin !== ORIGEM
  })
  if (fora.length) problemas.push(`${tag} pedidos fora do site: ${fora.map((p) => p.url).join(', ')}`)
  const locais = pedidos.filter((p) => /192\.168\.|:8082|:8188|\/v1\/audio/i.test(p.url))
  if (locais.length) problemas.push(`${tag} pedidos locais: ${locais.map((p) => p.url).join(', ')}`)
  for (const e of erros) problemas.push(`${tag} ${e}`)

  relatorio.viewports[tag] = {
    config: caixa,
    conta: pergunta,
    audio_botoes: botoes,
    mp3_pedidos: [...new Set(mp3s)],
    pedidos_total: pedidos.length,
    pedidos_externos: fora.length,
    erros,
  }
  await ctx.close()
}

await browser.close()
writeFileSync(`${OUT}/live-audio-check-2026-12-17.json`, JSON.stringify(relatorio, null, 2))
if (problemas.length) {
  console.error(problemas.join('\n'))
  process.exit(1)
}
console.log(
  `OK ${BASE} — ${SIZES.length} viewports, roda dentada no topo, conta de adulto, #pais/#audioSeg, MP3 same-origin, 0 erros de consola`,
)
for (const [tag, v] of Object.entries(relatorio.viewports)) {
  console.log(`  ${tag}: mp3=${v.mp3_pedidos.length} externos=${v.pedidos_externos} pedidos=${v.pedidos_total}`)
  for (const u of v.mp3_pedidos) console.log(`    ${u}`)
}

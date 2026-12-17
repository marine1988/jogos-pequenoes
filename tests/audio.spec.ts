import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { falado, gotoHome, startGame, stubVoz } from './helpers'

/**
 * Biblioteca de áudio PT-PT gravada (JGP-32).
 * O jogo usa `assets/audio/pt/<sha1(frase)>.mp3` + `manifest.json`; o TTS do aparelho
 * (speechSynthesis) fica como fallback quando a frase não existe ou o áudio falha.
 */
const OUT = join(process.cwd(), 'docs', 'audit')
const INVENTARIO = JSON.parse(
  readFileSync(join(process.cwd(), 'tools', 'audio', 'phrases_pt.json'), 'utf8'),
) as Record<string, string[]>
const FRASES = [...new Set(Object.values(INVENTARIO).flat())]
const MANIFEST = JSON.parse(
  readFileSync(join(process.cwd(), 'assets', 'audio', 'pt', 'manifest.json'), 'utf8'),
) as Record<string, string>

const sha1 = (t: string) => createHash('sha1').update(t, 'utf8').digest('hex')
const EMPTY = 6797 // frases únicas PT-PT do inventário

const KEY_MUITO_BEM = sha1('Muito bem!')

/** Espera pelo manifest carregado async pela app (AUDIO é binding lexical do script clássico). */
async function waitManifest(page: Page): Promise<void> {
  await page.waitForFunction(
    (chave) => {
      try {
        return typeof (0, eval)(`AUDIO[${JSON.stringify(chave)}]`) === 'string'
      } catch {
        return false
      }
    },
    KEY_MUITO_BEM,
    { timeout: 20_000 },
  )
}

/** Substitui window.Audio por um espião: guarda cada elemento criado, controla play/fim/erro. */
async function stubAudio(
  page: Page,
  o: { play?: 'ok' | 'reject'; autoEnd?: boolean } = {},
): Promise<void> {
  await page.addInitScript((opts) => {
    const w = window as unknown as { __audios: FakeAudio[]; __audioPlays: number }
    w.__audios = []
    w.__audioPlays = 0
    type FakeAudio = {
      src: string
      duration: number
      paused: boolean
      onended: (() => void) | null
      onerror: (() => void) | null
      onloadedmetadata: (() => void) | null
      play: () => Promise<void>
      pause: () => void
    }
    function FakeAudio(this: FakeAudio, src?: string) {
      this.src = src ?? ''
      this.duration = 1.5
      this.paused = true
      this.onended = null
      this.onerror = null
      this.onloadedmetadata = null
      w.__audios.push(this)
    }
    FakeAudio.prototype.play = function (this: FakeAudio) {
      if (opts.play === 'reject') return Promise.reject(new Error('play bloqueado'))
      this.paused = false
      w.__audioPlays++
      if (opts.autoEnd) {
        setTimeout(() => this.onloadedmetadata?.(), 0)
        setTimeout(() => {
          this.paused = true
          this.onended?.()
        }, 15)
      }
      return Promise.resolve()
    }
    FakeAudio.prototype.pause = function (this: FakeAudio) {
      this.paused = true
    }
    Object.defineProperty(window, 'Audio', { value: FakeAudio, configurable: true, writable: true })
  }, { play: o.play ?? 'ok', autoEnd: o.autoEnd ?? true })
}

type AudioSpy = {
  src: string
  paused: boolean
  duration: number
}
async function audios(page: Page): Promise<AudioSpy[]> {
  return page.evaluate(
    () => (window as unknown as { __audios: AudioSpy[] }).__audios ?? [],
  )
}

async function dizer(page: Page, msg: string, min?: number): Promise<void> {
  await page.evaluate(
    async ({ m, n }) => {
      const say = (0, eval)('say') as (texto: string, minimo?: number) => Promise<void>
      await say(m, n)
    },
    { m: msg, n: min },
  )
}

async function auditar(page: Page, nome: string, projecto: string): Promise<void> {
  const resultados = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()

  mkdirSync(OUT, { recursive: true })
  writeFileSync(
    join(OUT, `axe-playwright-${nome}-${projecto}.json`),
    JSON.stringify(resultados, null, 2) + '\n',
  )

  const todas = resultados.violations
    .map(
      (v) =>
        `[${v.impact}] ${v.id}: ${v.help}\n` +
        v.nodes.map((n) => `  ${n.target.join(' ')} — ${n.failureSummary}`).join('\n'),
    )
    .join('\n\n')
  expect(resultados.violations, `${nome}: violações axe\n${todas}`).toEqual([])
}

test.describe('Biblioteca de áudio PT-PT', () => {
  test('manifest cobre exatamente as frases do inventário (chaves sha1)', () => {
    expect(FRASES.length, 'frases únicas PT-PT').toBe(EMPTY)
    const esperadas = FRASES.map(sha1).sort()
    const chaves = Object.keys(MANIFEST).sort()
    expect(new Set(esperadas).size, 'sha1 sem colisões').toBe(EMPTY)
    expect(chaves, 'chaves do manifest = sha1 de cada frase').toEqual(esperadas)

    let bytes = 0
    for (const [h, rel] of Object.entries(MANIFEST)) {
      expect(rel, `caminho de ${h}`).toBe(`assets/audio/pt/${h}.mp3`)
      const f = join(process.cwd(), rel)
      expect(existsSync(f), `ficheiro em falta: ${rel}`).toBe(true)
      const size = statSync(f).size
      expect(size, `ficheiro vazio: ${rel}`).toBeGreaterThan(500)
      bytes += size
    }
    console.log(
      `áudio: ${chaves.length} frases no manifest, ${chaves.length} MP3, ${bytes} bytes (${(bytes / 1e6).toFixed(1)} MB)`,
    )
  })

  test('amostra de 24 ficheiros existe e toca (duration > 0)', async ({ page }) => {
    await gotoHome(page)
    const passo = Math.floor(FRASES.length / 24)
    const urls = Array.from({ length: 24 }, (_, i) => {
      const rel = MANIFEST[sha1(FRASES[i * passo])]
      expect(rel, `frase da amostra em falta no manifest: ${FRASES[i * passo]}`).toBeTruthy()
      return rel
    })

    const duracoes = await page.evaluate(async (lista) => {
      const out: { url: string; duration: number; erro: string }[] = []
      for (const url of lista) {
        out.push(
          await new Promise((res) => {
            const a = new Audio(url)
            const fim = (erro = '') => res({ url, duration: a.duration, erro })
            a.onerror = () => fim('erro de carregamento')
            a.onloadedmetadata = () => fim()
            a.load?.()
            setTimeout(() => fim('timeout'), 8000)
          }),
        )
      }
      return out
    }, urls)

    for (const d of duracoes) {
      expect(d.erro, `não tocou: ${d.url}`).toBe('')
      expect(d.duration, `duração nula: ${d.url}`).toBeGreaterThan(0.1)
    }
  })

  test('com áudio disponível, say usa Audio e não chama speechSynthesis', async ({ page }) => {
    await stubVoz(page)
    await stubAudio(page, { autoEnd: true })
    await gotoHome(page)
    await waitManifest(page)

    await dizer(page, 'Muito bem!')

    const a = await audios(page)
    expect(a.length, 'new Audio() chamado').toBe(1)
    expect(a[0].src).toBe(`assets/audio/pt/${sha1('Muito bem!')}.mp3`)
    expect(await falado(page), 'TTS do aparelho não deve ser chamado').toEqual([])
  })

  test('frase fora do manifest (nome de jogador) cai em speechSynthesis', async ({ page }) => {
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    await waitManifest(page)

    const frase = 'Olá, Xavier! Vamos jogar.'
    expect(MANIFEST[sha1(frase)], 'frase de teste tem de estar fora do inventário').toBeUndefined()
    await dizer(page, frase)

    expect((await audios(page)).length, 'não deve criar Audio').toBe(0)
    expect(await falado(page)).toContain(frase)
  })

  test('sem manifest cai em speechSynthesis (fallback silencioso)', async ({ page }) => {
    await page.route('**/assets/audio/pt/manifest.json', (route) => route.abort())
    await stubVoz(page)
    await gotoHome(page)

    await dizer(page, 'Muito bem!')
    expect(await falado(page)).toContain('Muito bem!')
  })

  test('play() rejeitado cai em speechSynthesis', async ({ page }) => {
    await stubVoz(page)
    await stubAudio(page, { play: 'reject' })
    await gotoHome(page)
    await waitManifest(page)

    await dizer(page, 'Muito bem!')
    const a = await audios(page)
    expect(a.length, 'tentou tocar o ficheiro da biblioteca').toBe(1)
    expect(await falado(page), 'fallback TTS depois de play() recusado').toContain('Muito bem!')
  })

  test('S.audio === "tts" salta a biblioteca e usa speechSynthesis', async ({ page }) => {
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    await waitManifest(page)
    await page.evaluate(() => {
      ;((0, eval)('S') as { audio?: string }).audio = 'tts'
    })

    await dizer(page, 'Muito bem!')
    expect((await audios(page)).length, 'modo TTS não deve tocar a biblioteca').toBe(0)
    expect(await falado(page)).toContain('Muito bem!')
  })

  test('quiet() para o áudio em curso e não sobrepõe falas', async ({ page }) => {
    await stubVoz(page)
    await stubAudio(page, { autoEnd: false })
    await gotoHome(page)
    await waitManifest(page)

    await page.evaluate(() => {
      const say = (0, eval)('say') as (texto: string) => Promise<void>
      void say('Muito bem!')
      void say('Agora és tu!')
    })
    await expect
      .poll(async () => (await audios(page)).length, { timeout: 5_000 })
      .toBe(2)
    const antes = await audios(page)
    expect(antes[0].paused, 'a 1.ª fala tem de parar quando começa a 2.ª').toBe(true)
    expect(antes[1].paused).toBe(false)

    await page.evaluate(() => (0, eval)('quiet')())
    const depois = await audios(page)
    expect(depois[1].paused, 'quiet() tem de parar o áudio em curso').toBe(true)
    expect(await falado(page), 'não deve haver TTS sobreposto').toEqual([])
  })

  test('service worker guarda o MP3 em cache on-demand (offline depois)', async ({ page }) => {
    await gotoHome(page)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, {
      timeout: 20_000,
    })
    const rel = MANIFEST[Object.keys(MANIFEST)[0]]

    const r = await page.evaluate(async (url) => {
      const res = await fetch(url)
      for (let i = 0; i < 40; i++) {
        if (await caches.match(url, { ignoreSearch: true })) return { status: res.status, cache: true }
        await new Promise((ok) => setTimeout(ok, 100))
      }
      return { status: res.status, cache: false }
    }, rel)

    expect(r.status, 'MP3 responde 200').toBe(200)
    expect(r.cache, 'MP3 guardado no Cache Storage pelo service worker').toBe(true)
  })

  test('axe 0 violações e 0 erros de consola (início e jogo)', async ({ page }, testInfo) => {
    const erros: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error') erros.push(m.text())
    })
    page.on('pageerror', (e) => erros.push(e.message))

    const manifest = page.waitForResponse((r) => r.url().includes('/assets/audio/pt/manifest.json'))
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    const res = await manifest
    expect(res.status(), 'manifest.json deve responder 200').toBe(200)
    await waitManifest(page)
    await auditar(page, 'audio-home', testInfo.project.name)

    await startGame(page, 'letras')
    expect((await audios(page)).length, 'o jogo deve usar a biblioteca').toBeGreaterThan(0)
    await auditar(page, 'audio-jogo', testInfo.project.name)

    expect(erros, 'erros de consola').toEqual([])
  })
})

import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { falado, GAMES, gotoHome, openParents, startGame, stubVoz, swCacheVersion, taxas } from './helpers'

/**
 * Biblioteca de áudio PT-PT gravada (JGP-32) e manifests por jogo (JGP-44).
 * O jogo usa `assets/audio/pt/<sha1(frase)>.mp3` + `manifest.comum.json` (no arranque) e
 * `manifest.<jogo>.json` (ao abrir o jogo); o TTS do aparelho (speechSynthesis) fica como
 * fallback quando a frase não existe, o manifest falha/expira (800 ms) ou o áudio falha.
 */
const OUT = join(process.cwd(), 'docs', 'audit')
const SW_CACHE = swCacheVersion()
const AUDIO_DIR = join(process.cwd(), 'assets', 'audio', 'pt')
const INVENTARIO = JSON.parse(
  readFileSync(join(process.cwd(), 'tools', 'audio', 'phrases_pt.json'), 'utf8'),
) as Record<string, string[]>
const FRASES = [...new Set(Object.values(INVENTARIO).flat())]
const MANIFEST = JSON.parse(
  readFileSync(join(AUDIO_DIR, 'manifest.json'), 'utf8'),
) as Record<string, string>

/** Mesma partição de tools/audio/split_manifest.py (categorias do inventário → jogo). */
const GAME_CATS: Record<string, string[]> = {
  letras: ['B_letras'],
  juntar: ['C_juntar'],
  contar: ['D_contar'],
  numeros: ['E_numeros', 'Z_numeros'],
  mais: ['G_mais'],
  somar: ['F_somar'],
  memoria: ['H_memoria'],
  formas: ['I_formas'],
  palmas: ['J_palmas'],
  comeca: ['K_comeca'],
  rimar: ['L_rimar'],
  ler: ['M_ler'],
  pontinhos: ['N_pontinhos'],
  falta: ['O_falta'],
}
const PARCIAIS: Record<string, Record<string, string>> = {}
for (const f of readdirSync(AUDIO_DIR).filter((x: string) => /^manifest\.[a-z]+\.json$/.test(x))) {
  PARCIAIS[f.slice('manifest.'.length, -'.json'.length)] = JSON.parse(
    readFileSync(join(AUDIO_DIR, f), 'utf8'),
  ) as Record<string, string>
}
/** Frases comuns esperadas: A_fixas + A_voz_pais + as que aparecem em mais de uma categoria. */
const FRASES_COMUM = (() => {
  const contagem = new Map<string, number>()
  for (const lista of Object.values(INVENTARIO)) {
    for (const f of new Set(lista)) contagem.set(f, (contagem.get(f) ?? 0) + 1)
  }
  const partilhadas = [...contagem].filter(([, n]) => n > 1).map(([f]) => f)
  return new Set([...INVENTARIO.A_fixas, ...INVENTARIO.A_voz_pais, ...partilhadas])
})()
const urlsDoParcial = (nome: string) =>
  new Set(Object.keys(PARCIAIS[nome]).map((h) => `assets/audio/pt/${h}.mp3`))

const sha1 = (t: string) => createHash('sha1').update(t, 'utf8').digest('hex')
const EMPTY = 6841 // frases únicas PT-PT do inventário

const KEY_MUITO_BEM = sha1('Muito bem!')

/** Espera pelo manifest comum carregado async pela app (AUDIO é binding lexical do script clássico). */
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
  o: { play?: 'ok' | 'reject'; autoEnd?: boolean; event?: 'ended' | 'error' } = {},
): Promise<void> {
  await page.addInitScript((opts) => {
    const w = window as unknown as { __audios: FakeAudio[]; __audioPlays: number }
    w.__audios = []
    w.__audioPlays = 0
    type FakeAudio = {
      src: string
      duration: number
      paused: boolean
      playbackRate: number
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
      this.playbackRate = 1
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
          if (opts.event === 'error') this.onerror?.()
          else this.onended?.()
        }, 15)
      }
      return Promise.resolve()
    }
    FakeAudio.prototype.pause = function (this: FakeAudio) {
      this.paused = true
    }
    Object.defineProperty(window, 'Audio', { value: FakeAudio, configurable: true, writable: true })
  }, { play: o.play ?? 'ok', autoEnd: o.autoEnd ?? true, event: o.event ?? 'ended' })
}

type AudioSpy = {
  src: string
  paused: boolean
  duration: number
  playbackRate: number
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

  test.describe('manifests por jogo (JGP-44)', () => {
    /* os testes abaixo intercetam/atrasam os manifests: sem service worker a meio (o SW
       responde cache-first e o page.route não vê os pedidos que ele faz) */
    test.use({ serviceWorkers: 'block' })

  test('manifests por jogo (JGP-44): partição do inventário, união == manifest completo, sem repetidos', () => {
    // um parcial por jogo + comum; o manifest.json completo fica só para QA/compatibilidade
    const nomes = Object.keys(PARCIAIS).sort()
    expect(nomes).toEqual([...GAMES.map((g) => g.id), 'comum'].sort())

    const visto = new Map<string, string>()
    for (const [nome, entradas] of Object.entries(PARCIAIS)) {
      for (const [h, rel] of Object.entries(entradas)) {
        expect(rel, `caminho de ${nome}/${h}`).toBe(`assets/audio/pt/${h}.mp3`)
        expect(existsSync(join(process.cwd(), rel)), `MP3 em falta: ${rel}`).toBe(true)
        expect(visto.has(h), `chave ${h} repetida em ${visto.get(h)} e ${nome}`).toBe(false)
        visto.set(h, nome)
      }
    }
    expect(
      new Set(visto.keys()),
      'união dos parciais == manifest completo (nenhuma frase perdida)',
    ).toEqual(new Set(Object.keys(MANIFEST)))

    // cada parcial = exatamente as frases das suas categorias (menos as comuns)
    expect(new Set(Object.keys(PARCIAIS.comum))).toEqual(new Set([...FRASES_COMUM].map(sha1)))
    for (const [jogo, cats] of Object.entries(GAME_CATS)) {
      const esperadas = new Set(
        cats.flatMap((c) => INVENTARIO[c]).filter((f) => !FRASES_COMUM.has(f)).map(sha1),
      )
      expect(new Set(Object.keys(PARCIAIS[jogo])), `manifest.${jogo}.json`).toEqual(esperadas)
    }

    // o script é idempotente e os ficheiros em disco estão atualizados
    const saida = execFileSync('python3', ['tools/audio/split_manifest.py', '--check'], {
      cwd: process.cwd(),
      encoding: 'utf8',
    })
    expect(saida).toContain('OK: 15 manifest parciais')
  })

  test('arranque só descarrega o manifest comum (não o manifest.json completo nem jogos)', async ({
    page,
  }) => {
    const manifestResps: { caminho: string; bytes: number; status: number }[] = []
    page.on('response', async (r) => {
      const u = new URL(r.url())
      if (!/\/assets\/audio\/pt\/manifest/.test(u.pathname)) return
      let bytes = 0
      try {
        bytes = (await r.body()).length
      } catch {
        /* corpo indisponível */
      }
      manifestResps.push({ caminho: u.pathname, bytes, status: r.status() })
    })
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    await waitManifest(page)
    await page.waitForTimeout(300)

    expect(
      manifestResps.map((r) => r.caminho),
      'no arranque só o manifest comum',
    ).toEqual(['/assets/audio/pt/manifest.comum.json'])
    expect(manifestResps[0].status).toBe(200)
    expect(manifestResps[0].bytes, 'manifest comum pequeno').toBeLessThan(10_000)
    expect(manifestResps[0].bytes).toBe(statSync(join(AUDIO_DIR, 'manifest.comum.json')).size)
    console.log(`arranque: manifests ${JSON.stringify(manifestResps)}`)

    const estado = await page.evaluate(() => {
      const A = (0, eval)('AUDIO') as Record<string, string>
      return { total: Object.keys(A).length }
    })
    expect(estado.total, 'AUDIO no arranque = entradas do manifest comum').toBe(
      Object.keys(PARCIAIS.comum).length,
    )
  })

  test('manifestReady(jogo) carrega só o manifest desse jogo', async ({ page }) => {
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    await waitManifest(page)

    const pronto = await page.evaluate(async () => {
      const mr = (0, eval)('manifestReady') as (j: string) => Promise<boolean>
      return mr('letras')
    })
    expect(pronto, 'manifestReady("letras") resolve true').toBe(true)

    const chaves = await page.evaluate(() => Object.keys((0, eval)('AUDIO') as object))
    const letras = Object.keys(PARCIAIS.letras)
    const somar = Object.keys(PARCIAIS.somar)
    expect(chaves.length, 'comum + letras').toBe(
      Object.keys(PARCIAIS.comum).length + letras.length,
    )
    for (const h of letras) expect(chaves, `letras no AUDIO: ${h}`).toContain(h)
    expect(chaves.some((h) => somar.includes(h)), 'somar ainda não foi carregado').toBe(false)
  })

  test('abrir letras espera pelo manifest (atraso 300 ms) e a 1.ª frase toca MP3, não TTS', async ({
    page,
  }) => {
    await page.route('**/assets/audio/pt/manifest.letras.json', async (route) => {
      await new Promise((r) => setTimeout(r, 300))
      await route.continue()
    })
    await stubVoz(page)
    await stubAudio(page, { autoEnd: true })
    await gotoHome(page)
    await waitManifest(page)

    await startGame(page, 'letras')
    const letrasUrls = urlsDoParcial('letras')
    await expect
      .poll(async () => (await audios(page)).some((a) => letrasUrls.has(a.src)), {
        timeout: 5_000,
      })
      .toBe(true)
    expect(await falado(page), 'a 1.ª frase do jogo não pode cair em TTS').toEqual([])
  })

  test('manifest do jogo acima de 800 ms: 1.ª frase cai em TTS sem falhar e o jogo continua', async ({
    page,
  }) => {
    await page.route('**/assets/audio/pt/manifest.letras.json', async (route) => {
      await new Promise((r) => setTimeout(r, 1_600))
      await route.continue()
    })
    await stubVoz(page)
    await stubAudio(page, { autoEnd: true })
    await gotoHome(page)
    await waitManifest(page)

    const inicio = Date.now()
    await startGame(page, 'letras')
    await expect.poll(async () => (await falado(page)).length, { timeout: 3_000 }).toBeGreaterThan(0)
    expect(Date.now() - inicio, 'timeout curto (~800 ms) + min da fala').toBeLessThan(1_600)

    const letrasUrls = urlsDoParcial('letras')
    expect(
      (await audios(page)).some((a) => letrasUrls.has(a.src)),
      'sem manifest a tempo, a 1.ª frase não usa o MP3 do jogo',
    ).toBe(false)
    expect((await falado(page)).some((t) => t.startsWith('Letra ')), 'TTS disse a pergunta').toBe(true)
    // o jogo não morreu: a ronda está à vista
    await expect(page.locator('#opcoes .carta').first()).toBeVisible()
    // e o manifest que chega tarde fica carregado para as falas seguintes
    await expect
      .poll(
        async () =>
          page.evaluate(() => Object.keys((0, eval)('AUDIO') as object).length),
        { timeout: 5_000 },
      )
      .toBeGreaterThan(Object.keys(PARCIAIS.comum).length)
  })

  test('frase de um jogo não carregado cai em TTS (só o comum está em memória)', async ({ page }) => {
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    await waitManifest(page)

    const frase = INVENTARIO.F_somar.find((f) => !FRASES_COMUM.has(f))!
    expect(frase, 'frase exclusiva do somar').toBeTruthy()
    const h = sha1(frase)
    expect(PARCIAIS.somar[h], `${frase} está no manifest.somar.json`).toBeTruthy()
    expect(Object.keys(PARCIAIS.comum), 'não está no comum').not.toContain(h)

    await dizer(page, frase)
    expect((await audios(page)).length, 'sem manifest do somar não cria Audio').toBe(0)
    expect(await falado(page), 'fallback para TTS').toContain(frase)
  })

  test('sem manifest comum cai em speechSynthesis (fallback silencioso)', async ({ page }) => {
    await page.route('**/assets/audio/pt/manifest.comum.json', (route) => route.abort())
    await stubVoz(page)
    await gotoHome(page)

    await dizer(page, 'Muito bem!')
    expect(await falado(page)).toContain('Muito bem!')
  })
  })

  test('voz dos pais: as 44 frases letraFrase (NAMES ∪ ALT) estão no manifest e em disco', () => {
    const app = readFileSync(join(process.cwd(), 'assets', 'app.js'), 'utf8')
    const bloco = (nome: string): string => {
      const m = new RegExp(`const ${nome}=\{([\\s\\S]*?)\};`).exec(app)
      expect(m, `const ${nome} em assets/app.js`).not.toBeNull()
      return m![1]
    }
    const formas = [
      ...new Set(
        ['NAMES', 'ALT'].flatMap((n) =>
          Array.from(bloco(n).matchAll(/'([^']*)'/g), (x) => x[1]),
        ),
      ),
    ]
    expect(formas.length, 'formas faladas em NAMES ∪ ALT').toBe(44)
    for (const f of formas) {
      const frase = `${f}. Letra ${f}.`
      const rel = MANIFEST[sha1(frase)]
      expect(rel, `letraFrase em falta no manifest: «${frase}»`).toBeTruthy()
      expect(existsSync(join(process.cwd(), rel)), `MP3 em falta: ${rel}`).toBe(true)
    }
    expect(MANIFEST[sha1('á. Letra á.')], 'NAMES.A → á. Letra á.').toBeTruthy()
    expect(MANIFEST[sha1('ah. Letra ah.')], 'ALT.A → ah. Letra ah.').toBeTruthy()
  })

  test('«ouvir letra» no painel dos pais toca o MP3 da biblioteca, não o TTS', async ({
    page,
  }) => {
    await stubVoz(page)
    await stubAudio(page, { autoEnd: true })
    await gotoHome(page)
    await waitManifest(page)
    await openParents(page)

    await page.locator('#vl button[data-foco="vz-A"]').click()
    const a = await audios(page)
    expect(a.length, 'new Audio() chamado pelo botão da letra').toBe(1)
    expect(a[0].src).toBe(`assets/audio/pt/${sha1('á. Letra á.')}.mp3`)

    await page.locator('#vozOps button.acao', { hasText: 'ah' }).click()
    const b = await audios(page)
    expect(b.length, 'new Audio() chamado pela forma ALT').toBe(2)
    expect(b[1].src).toBe(`assets/audio/pt/${sha1('ah. Letra ah.')}.mp3`)
    expect(await falado(page), 'TTS do aparelho não deve ser chamado').toEqual([])
  })

  test('em disco: 6 841 MP3 sem órfãos, amostra ≥20 mono 32 kbps, docs/audio.md com contagens', () => {
    const dir = join(process.cwd(), 'assets', 'audio', 'pt')
    const emDisco = readdirSync(dir)
    const mp3 = emDisco.filter((f) => f.endsWith('.mp3'))
    expect(mp3.length, 'MP3 em disco = entradas do manifest').toBe(EMPTY)
    expect(
      mp3.slice().sort(),
      'nenhum órfão nem ficheiro do manifest em falta',
    ).toEqual(
      Object.keys(MANIFEST)
        .map((h) => `${h}.mp3`)
        .sort(),
    )
    expect(
      emDisco.filter((f: string) => !f.endsWith('.mp3') && !/^manifest(\.[a-z]+)?\.json$/.test(f)),
      'ficheiros inesperados em assets/audio/pt',
    ).toEqual([])

    // amostra ≥20 clips: mais curto, mais longo, mediano e 21 espalhados pelo tamanho da frase
    const porTamanho = [...FRASES].sort((a, b) => a.length - b.length || a.localeCompare(b))
    const idx = new Set<number>([0, porTamanho.length - 1, Math.floor(porTamanho.length / 2)])
    for (let i = 1; i < 22; i++) idx.add(Math.floor((i * porTamanho.length) / 22))
    expect(idx.size, 'amostra ≥20 clips').toBeGreaterThanOrEqual(20)

    const duracoes: number[] = []
    let bytes = 0
    for (const i of [...idx].sort((a, b) => a - b)) {
      const rel = MANIFEST[sha1(porTamanho[i])]
      expect(rel, `frase da amostra em falta: ${porTamanho[i]}`).toBeTruthy()
      const f = join(process.cwd(), rel)
      const tam = statSync(f).size
      expect(tam, `ficheiro vazio: ${rel}`).toBeGreaterThan(500)
      bytes += tam
      const probe = JSON.parse(
        execFileSync(
          'ffprobe',
          [
            '-v',
            'error',
            '-show_entries',
            'stream=codec_name,channels,bit_rate:format=duration',
            '-of',
            'json',
            f,
          ],
          { encoding: 'utf8' },
        ),
      ) as {
        streams: { codec_name: string; channels: number; bit_rate: string }[]
        format: { duration: string }
      }
      const [s] = probe.streams
      expect(probe.streams.length, `uma faixa de áudio: ${rel}`).toBe(1)
      expect(s.codec_name, `codec de ${rel}`).toBe('mp3')
      expect(s.channels, `mono: ${rel}`).toBe(1)
      expect(s.bit_rate, `32 kbps: ${rel}`).toBe('32000')
      const dur = Number(probe.format.duration)
      expect(dur, `duração > 0: ${rel}`).toBeGreaterThan(0.1)
      duracoes.push(dur)
    }
    expect(Math.max(...duracoes), 'amostra inclui clips longos (>5 s)').toBeGreaterThan(5)
    console.log(
      `amostra: ${duracoes.length} clips, ${bytes} bytes, duração ${Math.min(...duracoes).toFixed(2)}–${Math.max(...duracoes).toFixed(2)} s`,
    )

    const doc = readFileSync(join(process.cwd(), 'docs', 'audio.md'), 'utf8')
    for (const marca of ['6 841', '76 502 880', '32 kbps', 'manifest.json']) {
      expect(doc, `docs/audio.md contém «${marca}»`).toContain(marca)
    }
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

  test('erro do ficheiro (onerror) cai em speechSynthesis', async ({ page }) => {
    await stubVoz(page)
    await stubAudio(page, { autoEnd: true, event: 'error' })
    await gotoHome(page)
    await waitManifest(page)

    await dizer(page, 'Muito bem!')
    const a = await audios(page)
    expect(a.length, 'tentou tocar o ficheiro da biblioteca').toBe(1)
    expect(await falado(page), 'fallback TTS depois de onerror').toContain('Muito bem!')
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

  test(`ronda com áudio só faz pedidos same-origin; SW ${SW_CACHE} guarda o MP3 on-demand`, async ({
    page,
  }) => {
    const erros: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error') erros.push(m.text())
    })
    page.on('pageerror', (e) => erros.push(e.message))

    const sw = readFileSync(join(process.cwd(), 'sw.js'), 'utf8')
    const versao = /const CACHE = '([^']+)'/.exec(sw)?.[1]
    expect(versao, 'CACHE do sw.js').toBe(SW_CACHE)

    await gotoHome(page)
    const base = new URL(page.url()).origin
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, {
      timeout: 20_000,
    })
    const chavesCache = await page.evaluate(() => caches.keys())
    expect(chavesCache, 'o SW instalou a cache da versão atual').toContain(versao)

    // todos os pedidos de rede durante a ronda (e do áudio) são registados
    const pedidos: { url: string; origem: string }[] = []
    page.on('request', (r) => {
      const u = new URL(r.url())
      pedidos.push({ url: r.url(), origem: u.origin })
    })

    await startGame(page, 'letras')
    const mp3 = () =>
      pedidos.filter((p) => /\/assets\/audio\/pt\/[0-9a-f]{40}\.mp3$/.test(p.url)).map((p) => p.url)
    await expect.poll(() => mp3().length, { timeout: 10_000 }).toBeGreaterThan(0)

    // a ronda está viva (opções à vista) e os pedidos são todos do próprio site
    await expect(page.locator('#opcoes .carta').first()).toBeVisible()
    expect(
      pedidos.filter((p) => p.origem !== base),
      `pedidos fora do próprio site:\n${pedidos.filter((p) => p.origem !== base).map((p) => p.url).join('\n')}`,
    ).toEqual([])
    expect(pedidos.filter((p) => /192\.168\.|:8082|:8188/i.test(p.url)), 'sem servidores locais/externos').toEqual([])

    // o MP3 pedido pelo <audio> fica no Cache Storage do SW (on-demand, para offline)
    const urlMp3 = mp3()[0]
    const guardado = await page.evaluate(async (url) => {
      for (let i = 0; i < 40; i++) {
        if (await caches.match(url, { ignoreSearch: true })) return true
        await new Promise((ok) => setTimeout(ok, 100))
      }
      return false
    }, urlMp3)
    expect(guardado, `MP3 em cache do SW: ${urlMp3}`).toBe(true)

    expect(erros, 'erros de consola').toEqual([])
  })

  test('prefetch (JGP-45): entrar num jogo pede em fundo as frases do seu manifest, só same-origin', async ({
    page,
  }) => {
    await stubVoz(page)
    await stubAudio(page, { autoEnd: true })
    const pedidos: { url: string; origem: string; range: boolean }[] = []
    page.on('request', (r) => {
      const u = new URL(r.url())
      pedidos.push({ url: u.href, origem: u.origin, range: r.headers()['range'] !== undefined })
    })
    await gotoHome(page)
    await waitManifest(page)
    const base = new URL(page.url()).origin

    await startGame(page, 'formas')
    const formas = urlsDoParcial('formas')
    expect(formas.size, 'formas tem frases no manifest').toBe(35)

    // com o Audio em stub, os únicos pedidos de MP3 são os do prefetch (fetch sem Range)
    const mp3 = () =>
      pedidos
        .filter((p) => /\/assets\/audio\/pt\/[0-9a-f]{40}\.mp3$/.test(new URL(p.url).pathname))
        .map((p) => new URL(p.url).pathname.slice(1))
    await expect
      .poll(() => formas.size > 0 && [...formas].every((rel) => mp3().includes(rel)), {
        timeout: 20_000,
      })
      .toBe(true)

    const vistos = new Set(mp3())
    for (const rel of formas) expect(vistos.has(rel), `prefetch em falta: ${rel}`).toBe(true)
    for (const rel of vistos) expect(formas.has(rel), `prefetch fora do manifest: ${rel}`).toBe(true)
    expect(
      pedidos.filter((p) => p.origem === base && mp3().length > 0).length,
      'há pedidos do próprio site',
    ).toBeGreaterThan(0)
    expect(
      pedidos.filter((p) => p.origem !== base),
      `pedidos fora do próprio site:\n${pedidos.filter((p) => p.origem !== base).map((p) => p.url).join('\n')}`,
    ).toEqual([])
    expect(
      pedidos.filter((p) => /\/assets\/audio\/pt\/[0-9a-f]{40}\.mp3$/.test(p.url) && p.range),
      'o prefetch não usa Range',
    ).toEqual([])
    // o jogo não é bloqueado: a ronda está à vista
    await expect(page.locator('#opcoes .carta').first()).toBeVisible()
  })

  test('prefetch (JGP-45): sai do jogo → para de pedir', async ({ page }) => {
    await stubVoz(page)
    await stubAudio(page, { autoEnd: true })
    const pedidos: string[] = []
    page.on('request', (r) => {
      if (/\/assets\/audio\/pt\/[0-9a-f]{40}\.mp3$/.test(new URL(r.url()).pathname)) pedidos.push(r.url())
    })
    await gotoHome(page)
    await waitManifest(page)

    await startGame(page, 'somar') // 600 frases: o prefetch fica claramente em curso
    await expect.poll(() => pedidos.length, { timeout: 5_000 }).toBeGreaterThan(5)

    await page.evaluate(() => (0, eval)('goHome')())
    await expect(page.locator('#inicio')).toBeVisible()
    await page.waitForTimeout(150)
    const n = pedidos.length
    await page.waitForTimeout(800)
    expect(pedidos.length, 'pararPrefetch ao fechar o jogo').toBe(n)
  })

  test('prefetch (JGP-45): não prefetcha com saveData ou effectiveType 2g', async ({ page }) => {
    await page.addInitScript(() => {
      const conn = { saveData: true, effectiveType: '4g' }
      Object.defineProperty(navigator, 'connection', { value: conn, configurable: true, writable: true })
      ;(window as unknown as { __conn: typeof conn }).__conn = conn
    })
    await stubVoz(page)
    await stubAudio(page, { autoEnd: true })
    const pedidos: string[] = []
    page.on('request', (r) => {
      if (/\/assets\/audio\/pt\/[0-9a-f]{40}\.mp3$/.test(new URL(r.url()).pathname)) pedidos.push(r.url())
    })
    await gotoHome(page)
    await waitManifest(page)

    await startGame(page, 'formas')
    await page.waitForTimeout(700)
    expect(pedidos, 'saveData → sem prefetch').toEqual([])

    await page.evaluate(() => {
      ;(0, eval)('goHome')()
      const c = (window as unknown as { __conn: { saveData: boolean; effectiveType: string } }).__conn
      c.saveData = false
      c.effectiveType = '2g'
    })
    await expect(page.locator('#inicio')).toBeVisible()
    await startGame(page, 'formas')
    await page.waitForTimeout(700)
    expect(pedidos, '2g → sem prefetch').toEqual([])

    await page.evaluate(() => {
      ;(0, eval)('goHome')()
      const c = (window as unknown as { __conn: { saveData: boolean; effectiveType: string } }).__conn
      c.effectiveType = '4g'
    })
    await expect(page.locator('#inicio')).toBeVisible()
    await startGame(page, 'formas')
    await expect.poll(() => pedidos.length, { timeout: 8_000 }).toBeGreaterThan(0)
  })

  test('prefetch (JGP-45): offline depois do prefetch, uma frase do jogo toca da cache do SW', async ({
    page,
    context,
  }) => {
    await stubVoz(page)
    await gotoHome(page)
    await waitManifest(page)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, {
      timeout: 20_000,
    })

    await startGame(page, 'formas')
    const rels = [...urlsDoParcial('formas')]
    const naCache = () =>
      page.evaluate(async (urls) => {
        const c = await caches.open('sabichao-audio')
        let n = 0
        for (const u of urls) if (await c.match(new URL(u, location.href).href, { ignoreSearch: true })) n++
        return n
      }, rels)
    await expect.poll(naCache, { timeout: 20_000 }).toBe(rels.length)

    await context.setOffline(true)
    const frase = FRASES.find((f) => PARCIAIS.formas[sha1(f)])!
    expect(frase, 'frase do jogo formas').toBeTruthy()
    const rel = PARCIAIS.formas[sha1(frase)]
    expect(rels, 'URL do prefetch').toContain(rel)

    const toca = await page.evaluate(async (r) => {
      return await new Promise<{ duration: number; erro: string }>((res) => {
        // elemento real (o stubVoz troca window.Audio por um espião de TTS)
        const a = document.createElement('audio')
        a.preload = 'auto'
        const fim = (erro = '') => res({ duration: a.duration, erro })
        a.onerror = () => fim('erro de carregamento')
        a.onloadedmetadata = () => fim()
        a.src = new URL(r, location.href).href
        a.load()
        setTimeout(() => fim('timeout'), 8000)
      })
    }, rel)

    expect(toca.erro, `offline: ${rel} tem de tocar da cache`).toBe('')
    expect(toca.duration, 'duração do MP3 em cache').toBeGreaterThan(0.1)
  })

  test.describe('velocidade da fala e mudo (JGP-46)', () => {
    test('devagar aplica playbackRate 0.8 no MP3 e rate 0.68 no TTS; normal repõe 1 e 0.85', async ({
      page,
    }) => {
      await stubVoz(page)
      await stubAudio(page, { autoEnd: true })
      await gotoHome(page)
      await waitManifest(page)

      // normal (por omissão): MP3 a 1× e TTS a 0.85
      await dizer(page, 'Muito bem!', 80)
      await expect.poll(async () => (await audios(page)).length, { timeout: 5_000 }).toBe(1)
      expect((await audios(page))[0].playbackRate, 'normal: 1×').toBe(1)

      await page.evaluate(() => {
        const s = (0, eval)('S') as { velocidade?: string }
        s.velocidade = 'devagar'
      })
      await dizer(page, 'Muito bem!', 80)
      await expect.poll(async () => (await audios(page)).length, { timeout: 5_000 }).toBe(2)
      expect((await audios(page))[1].playbackRate, 'devagar: 0.8×').toBeCloseTo(0.8, 5)

      // TTS: 0.85 × 0.8 = 0.68 com «devagar»
      await page.evaluate(() => {
        const s = (0, eval)('S') as { audio?: string }
        s.audio = 'tts'
      })
      await dizer(page, 'Muito bem!', 80)
      await expect.poll(async () => (await falado(page)).length, { timeout: 5_000 }).toBe(1)
      expect((await taxas(page)).at(-1), 'devagar: rate 0.68').toBeCloseTo(0.68, 5)

      // e volta a 0.85 com «normal»
      await page.evaluate(() => {
        const s = (0, eval)('S') as { velocidade?: string }
        s.velocidade = 'normal'
      })
      await dizer(page, 'Muito bem!', 80)
      await expect.poll(async () => (await falado(page)).length, { timeout: 5_000 }).toBe(2)
      expect((await taxas(page)).at(-1), 'normal: rate 0.85').toBeCloseTo(0.85, 5)
    })

    test('velocidade devagar aplica-se também a falar() (MP3 e TTS)', async ({ page }) => {
      await stubVoz(page)
      await stubAudio(page, { autoEnd: true })
      await gotoHome(page)
      await waitManifest(page)

      await page.evaluate(() => {
        const s = (0, eval)('S') as { velocidade?: string }
        s.velocidade = 'devagar'
        const falar = (0, eval)('falar') as (t: string) => void
        falar('Muito bem!')
      })
      await expect.poll(async () => (await audios(page)).length, { timeout: 5_000 }).toBe(1)
      expect((await audios(page))[0].playbackRate, 'falar(): 0.8×').toBeCloseTo(0.8, 5)

      await page.evaluate(() => {
        const s = (0, eval)('S') as { audio?: string }
        s.audio = 'tts'
        const falar = (0, eval)('falar') as (t: string) => void
        falar('Muito bem!')
      })
      await expect.poll(async () => (await falado(page)).length, { timeout: 5_000 }).toBe(1)
      expect((await taxas(page)).at(-1), 'falar() TTS: 0.68').toBeCloseTo(0.68, 5)
    })

    test('mudo: say não cria Audio nem chama speechSynthesis, mantém legenda e aria-live e resolve no min', async ({
      page,
    }) => {
      await stubVoz(page)
      await stubAudio(page, { autoEnd: true })
      await gotoHome(page)
      await waitManifest(page)

      const r = await page.evaluate(async () => {
        const s = (0, eval)('S') as { mudo?: boolean }
        s.mudo = true
        const say = (0, eval)('say') as (t: string, min?: number) => Promise<void>
        const t0 = performance.now()
        await say('Muito bem!', 350)
        return {
          ms: performance.now() - t0,
          legenda: document.getElementById('legenda')?.textContent,
          vivo: document.getElementById('vivo')?.textContent,
        }
      })
      expect(r.legenda, 'legenda mantida com mudo').toBe('Muito bem!')
      expect(r.vivo, 'aria-live mantido com mudo').toBe('Muito bem!')
      expect(r.ms, 'say resolve no mínimo').toBeGreaterThanOrEqual(300)
      expect(r.ms, 'say não espera pelo timeout longo').toBeLessThan(1_500)

      await page.waitForTimeout(150)
      expect((await audios(page)).length, 'mudo não cria Audio').toBe(0)
      expect(await falado(page), 'mudo não chama speechSynthesis').toEqual([])
    })

    test('mudo: falar não toca MP3 nem TTS', async ({ page }) => {
      await stubVoz(page)
      await stubAudio(page, { autoEnd: true })
      await gotoHome(page)
      await waitManifest(page)

      await page.evaluate(() => {
        const s = (0, eval)('S') as { mudo?: boolean; audio?: string }
        s.mudo = true
        const falar = (0, eval)('falar') as (t: string) => void
        falar('Muito bem!')
        s.audio = 'tts'
        falar('Muito bem!')
      })
      await page.waitForTimeout(250)
      expect((await audios(page)).length, 'falar com mudo não cria Audio').toBe(0)
      expect(await falado(page), 'falar com mudo não chama TTS').toEqual([])
    })
  })

  test('axe 0 violações e 0 erros de consola (início e jogo)', async ({ page }, testInfo) => {
    const erros: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error') erros.push(m.text())
    })
    page.on('pageerror', (e) => erros.push(e.message))
    const manifestsPedidos: string[] = []
    page.on('request', (r) => {
      const u = new URL(r.url())
      if (/\/assets\/audio\/pt\/manifest/.test(u.pathname)) manifestsPedidos.push(u.pathname)
    })

    const manifest = page.waitForResponse((r) =>
      r.url().includes('/assets/audio/pt/manifest.comum.json'),
    )
    await stubVoz(page)
    await stubAudio(page)
    await gotoHome(page)
    const res = await manifest
    expect(res.status(), 'manifest.comum.json deve responder 200').toBe(200)
    await waitManifest(page)
    expect(manifestsPedidos, 'o manifest.json completo nunca é pedido').not.toContain(
      '/assets/audio/pt/manifest.json',
    )
    await auditar(page, 'audio-home', testInfo.project.name)

    await startGame(page, 'letras')
    expect((await audios(page)).length, 'o jogo deve usar a biblioteca').toBeGreaterThan(0)
    expect(manifestsPedidos).toContain('/assets/audio/pt/manifest.letras.json')
    await auditar(page, 'audio-jogo', testInfo.project.name)

    expect(erros, 'erros de consola').toEqual([])
  })
})

/* ---------------------------------------------------------------------------------------
 * Biblioteca de áudio EN (JGP-47): inventário `tools/audio/phrases_en.json` (gerado por
 * `tools/audio/build_inventory.mjs` a partir do pack `id:'en'`), voz Edge TTS
 * en-GB-SoniaNeural, MP3 em `assets/audio/en` + manifests por jogo (mesma partição do PT).
 * A app usa a pasta do idioma ativo (LANG/P.id); mudar de idioma em setLang troca AUDIO e
 * pede os manifests do novo idioma. Fallback TTS igual em ambos os idiomas.
 * ------------------------------------------------------------------------------------- */
const EN_DIR = join(process.cwd(), 'assets', 'audio', 'en')
const INVENTARIO_EN = JSON.parse(
  readFileSync(join(process.cwd(), 'tools', 'audio', 'phrases_en.json'), 'utf8'),
) as Record<string, string[]>
const FRASES_EN = [...new Set(Object.values(INVENTARIO_EN).flat())]
const MANIFEST_EN = JSON.parse(readFileSync(join(EN_DIR, 'manifest.json'), 'utf8')) as Record<
  string,
  string
>
const PARCIAIS_EN: Record<string, Record<string, string>> = {}
for (const f of readdirSync(EN_DIR).filter((x: string) => /^manifest\.[a-z]+\.json$/.test(x))) {
  PARCIAIS_EN[f.slice('manifest.'.length, -'.json'.length)] = JSON.parse(
    readFileSync(join(EN_DIR, f), 'utf8'),
  ) as Record<string, string>
}
const EMPTY_EN = 7432 // frases únicas EN do inventário
const KEY_WELL_DONE = sha1('Well done!')
const urlsDoParcialEN = (nome: string) =>
  new Set(Object.keys(PARCIAIS_EN[nome]).map((h) => `assets/audio/en/${h}.mp3`))

/** Abre a página inicial em inglês (?lang=en), com o onboarding já marcado. */
async function gotoHomeEN(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('sabichao-onb-v1', '1')
    } catch {
      /* sem localStorage */
    }
  })
  await page.goto('/?lang=en', { waitUntil: 'load' })
  await expect(page.locator('#inicio')).toBeVisible()
}

/** Espera pelo manifest comum EN carregado async pela app (AUDIO é binding lexical). */
async function waitManifestEN(page: Page): Promise<void> {
  await page.waitForFunction(
    (chave) => {
      try {
        return typeof (0, eval)(`AUDIO[${JSON.stringify(chave)}]`) === 'string'
      } catch {
        return false
      }
    },
    KEY_WELL_DONE,
    { timeout: 20_000 },
  )
}

test.describe('Biblioteca de áudio EN (JGP-47)', () => {
  test('inventário EN: 7 432 frases únicas, manifest com sha1, 15 parciais que particionam o manifest', () => {
    expect(Object.keys(INVENTARIO_EN).length, '17 categorias').toBe(17)
    expect(
      Object.values(INVENTARIO_EN).reduce((a, l) => a + l.length, 0),
      'entradas com repetições entre categorias',
    ).toBe(7479)
    expect(FRASES_EN.length, 'frases únicas EN').toBe(EMPTY_EN)
    // a BD tem de ter todas as letras/words: não pode perder jogos (14 categorias + fixas/voz)
    for (const cat of [
      'A_fixas',
      'A_voz_pais',
      'B_letras',
      'C_juntar',
      'D_contar',
      'E_numeros',
      'F_somar',
      'G_mais',
      'H_memoria',
      'I_formas',
      'J_palmas',
      'K_comeca',
      'L_rimar',
      'M_ler',
      'N_pontinhos',
      'O_falta',
      'Z_numeros',
    ]) {
      expect(INVENTARIO_EN[cat]?.length ?? 0, `categoria EN ${cat}`).toBeGreaterThan(0)
    }

    const esperadas = FRASES_EN.map(sha1).sort()
    const chaves = Object.keys(MANIFEST_EN).sort()
    expect(new Set(esperadas).size, 'sha1 sem colisões').toBe(EMPTY_EN)
    expect(chaves, 'chaves do manifest EN = sha1 de cada frase EN').toEqual(esperadas)

    let bytes = 0
    for (const [h, rel] of Object.entries(MANIFEST_EN)) {
      expect(rel, `caminho de ${h}`).toBe(`assets/audio/en/${h}.mp3`)
      const f = join(process.cwd(), rel)
      expect(existsSync(f), `ficheiro em falta: ${rel}`).toBe(true)
      const size = statSync(f).size
      expect(size, `ficheiro vazio: ${rel}`).toBeGreaterThan(500)
      bytes += size
    }
    console.log(
      `áudio EN: ${chaves.length} frases no manifest, ${chaves.length} MP3, ${bytes} bytes (${(bytes / 1e6).toFixed(1)} MB)`,
    )

    // partição por jogo (mesma GAME_CATS do PT)
    const nomes = Object.keys(PARCIAIS_EN).sort()
    expect(nomes).toEqual([...GAMES.map((g) => g.id), 'comum'].sort())
    const visto = new Map<string, string>()
    for (const [nome, entradas] of Object.entries(PARCIAIS_EN)) {
      for (const [h, rel] of Object.entries(entradas)) {
        expect(rel, `caminho de ${nome}/${h}`).toBe(`assets/audio/en/${h}.mp3`)
        expect(existsSync(join(process.cwd(), rel)), `MP3 EN em falta: ${rel}`).toBe(true)
        expect(visto.has(h), `chave ${h} repetida em ${visto.get(h)} e ${nome}`).toBe(false)
        visto.set(h, nome)
      }
    }
    expect(
      new Set(visto.keys()),
      'união dos parciais EN == manifest EN completo',
    ).toEqual(new Set(Object.keys(MANIFEST_EN)))

    const contagem = new Map<string, number>()
    for (const lista of Object.values(INVENTARIO_EN)) {
      for (const f of new Set(lista)) contagem.set(f, (contagem.get(f) ?? 0) + 1)
    }
    const partilhadas = [...contagem].filter(([, n]) => n > 1).map(([f]) => f)
    const comum = new Set([...INVENTARIO_EN.A_fixas, ...INVENTARIO_EN.A_voz_pais, ...partilhadas])
    expect(new Set(Object.keys(PARCIAIS_EN.comum))).toEqual(new Set([...comum].map(sha1)))
    for (const [jogo, cats] of Object.entries(GAME_CATS)) {
      const esperadas2 = new Set(
        cats.flatMap((c) => INVENTARIO_EN[c]).filter((f) => !comum.has(f)).map(sha1),
      )
      expect(new Set(Object.keys(PARCIAIS_EN[jogo])), `manifest EN ${jogo}`).toEqual(esperadas2)
    }

    // split_manifest.py é idempotente e os parciais EN estão atualizados
    const saida = execFileSync(
      'python3',
      [
        'tools/audio/split_manifest.py',
        '--inventory',
        'tools/audio/phrases_en.json',
        '--manifest',
        'assets/audio/en/manifest.json',
        '--out',
        'assets/audio/en',
        '--check',
      ],
      { cwd: process.cwd(), encoding: 'utf8' },
    )
    expect(saida).toContain('OK: 15 manifest parciais')

    // letraFrase EN: letras (NAMES) e formas (ALT) presentes no inventário e no manifest
    for (const frase of ['A. Letter A.', 'Z. Letter Z.', 'ay. Letter ay.', 'zed. Letter zed.']) {
      expect(FRASES_EN, `A_voz_pais EN contém «${frase}»`).toContain(frase)
      expect(MANIFEST_EN[sha1(frase)], `manifest EN tem «${frase}»`).toBeTruthy()
    }
  })

  test('em disco EN: 7 432 MP3 sem órfãos, amostra ≥20 mono 32 kbps 48 kHz, sem ficheiros inesperados', () => {
    const emDisco = readdirSync(EN_DIR)
    const mp3 = emDisco.filter((f) => f.endsWith('.mp3'))
    expect(mp3.length, 'MP3 EN em disco = entradas do manifest').toBe(EMPTY_EN)
    expect(
      mp3.slice().sort(),
      'nenhum órfão nem ficheiro do manifest em falta',
    ).toEqual(
      Object.keys(MANIFEST_EN)
        .map((h) => `${h}.mp3`)
        .sort(),
    )
    expect(
      emDisco.filter(
        (f: string) => !f.endsWith('.mp3') && !/^manifest(\.[a-z]+)?\.json$/.test(f),
      ),
      'ficheiros inesperados em assets/audio/en',
    ).toEqual([])

    const porTamanho = [...FRASES_EN].sort((a, b) => a.length - b.length || a.localeCompare(b))
    const idx = new Set<number>([0, porTamanho.length - 1, Math.floor(porTamanho.length / 2)])
    for (let i = 1; i < 22; i++) idx.add(Math.floor((i * porTamanho.length) / 22))
    expect(idx.size, 'amostra ≥20 clips EN').toBeGreaterThanOrEqual(20)

    const duracoes: number[] = []
    let bytes = 0
    for (const i of [...idx].sort((a, b) => a - b)) {
      const rel = MANIFEST_EN[sha1(porTamanho[i])]
      expect(rel, `frase EN da amostra em falta: ${porTamanho[i]}`).toBeTruthy()
      const f = join(process.cwd(), rel)
      const tam = statSync(f).size
      expect(tam, `ficheiro vazio: ${rel}`).toBeGreaterThan(500)
      bytes += tam
      const probe = JSON.parse(
        execFileSync(
          'ffprobe',
          [
            '-v',
            'error',
            '-show_entries',
            'stream=codec_name,channels,sample_rate,bit_rate:format=duration',
            '-of',
            'json',
            f,
          ],
          { encoding: 'utf8' },
        ),
      ) as {
        streams: { codec_name: string; channels: number; sample_rate: string; bit_rate: string }[]
        format: { duration: string }
      }
      const [s] = probe.streams
      expect(probe.streams.length, `uma faixa de áudio: ${rel}`).toBe(1)
      expect(s.codec_name, `codec de ${rel}`).toBe('mp3')
      expect(s.channels, `mono: ${rel}`).toBe(1)
      expect(s.sample_rate, `48 kHz: ${rel}`).toBe('48000')
      expect(s.bit_rate, `32 kbps: ${rel}`).toBe('32000')
      const dur = Number(probe.format.duration)
      expect(dur, `duração > 0: ${rel}`).toBeGreaterThan(0.1)
      duracoes.push(dur)
    }
    expect(Math.max(...duracoes), 'amostra inclui clips longos (>5 s)').toBeGreaterThan(5)
    console.log(
      `amostra EN: ${duracoes.length} clips, ${bytes} bytes, duração ${Math.min(...duracoes).toFixed(2)}–${Math.max(...duracoes).toFixed(2)} s`,
    )
  })

  test.describe('app em inglês (JGP-47)', () => {
    test.use({ serviceWorkers: 'block' })

    test('?lang=en: arranque só pede o manifest comum EN e say("Well done!") toca MP3 EN', async ({
      page,
    }) => {
      const manifestResps: { caminho: string; status: number; bytes: number }[] = []
      page.on('response', async (r) => {
        const u = new URL(r.url())
        if (!/\/assets\/audio\/(pt|en)\/manifest/.test(u.pathname)) return
        let bytes = 0
        try {
          bytes = (await r.body()).length
        } catch {
          /* corpo indisponível */
        }
        manifestResps.push({ caminho: u.pathname, status: r.status(), bytes })
      })
      await stubVoz(page)
      await stubAudio(page, { autoEnd: true })
      await gotoHomeEN(page)
      await waitManifestEN(page)
      await page.waitForTimeout(300)

      expect(
        manifestResps.map((r) => r.caminho),
        'em EN só o manifest comum EN no arranque',
      ).toEqual(['/assets/audio/en/manifest.comum.json'])
      expect(manifestResps[0].status).toBe(200)
      expect(manifestResps[0].bytes).toBe(statSync(join(EN_DIR, 'manifest.comum.json')).size)

      const estado = await page.evaluate(() => {
        const A = (0, eval)('AUDIO') as Record<string, string>
        return { total: Object.keys(A).length, lang: (0, eval)('LANG') as string }
      })
      expect(estado.lang, 'idioma ativo').toBe('en')
      expect(estado.total, 'AUDIO EN = entradas do manifest comum EN').toBe(
        Object.keys(PARCIAIS_EN.comum).length,
      )

      await dizer(page, 'Well done!')
      const a = await audios(page)
      expect(a.length, 'new Audio() chamado').toBe(1)
      expect(a[0].src).toBe(`assets/audio/en/${KEY_WELL_DONE}.mp3`)
      expect(await falado(page), 'TTS do aparelho não deve ser chamado em EN').toEqual([])
    })

    test('abrir letras em EN espera pelo manifest EN e a 1.ª frase toca MP3 EN (não PT nem TTS)', async ({
      page,
    }) => {
      const pedidos: string[] = []
      page.on('request', (r) => {
        const p = new URL(r.url()).pathname
        if (/\/assets\/audio\/(pt|en)\//.test(p)) pedidos.push(p)
      })
      await page.route('**/assets/audio/en/manifest.letras.json', async (route) => {
        await new Promise((r) => setTimeout(r, 300))
        await route.continue()
      })
      await stubVoz(page)
      await stubAudio(page, { autoEnd: true })
      await gotoHomeEN(page)
      await waitManifestEN(page)

      await startGame(page, 'letras')
      const letrasUrls = urlsDoParcialEN('letras')
      await expect
        .poll(async () => (await audios(page)).some((a) => letrasUrls.has(a.src)), {
          timeout: 5_000,
        })
        .toBe(true)
      expect(await falado(page), 'a 1.ª frase EN não pode cair em TTS').toEqual([])
      expect(pedidos, 'manifest do jogo EN').toContain('/assets/audio/en/manifest.letras.json')
      expect(
        pedidos.filter((p) => p.startsWith('/assets/audio/pt/')),
        'em EN não se pede áudio PT',
      ).toEqual([])
    })

    test('mudar de idioma nas definições troca AUDIO e a biblioteca (PT ↔ EN) sem recarregar', async ({
      page,
    }) => {
      await stubVoz(page)
      await stubAudio(page, { autoEnd: true })
      await gotoHome(page)
      await waitManifest(page)
      await openParents(page)

      // PT → EN
      await page.locator('#lingua button[data-lang="en"]').click()
      await waitManifestEN(page)
      const estadoEN = await page.evaluate((hMuitoBem) => {
        const A = (0, eval)('AUDIO') as Record<string, string>
        return { lang: (0, eval)('LANG') as string, temMuitoBem: hMuitoBem in A, total: Object.keys(A).length }
      }, sha1('Muito bem!'))
      expect(estadoEN.lang).toBe('en')
      expect(estadoEN.temMuitoBem, 'AUDIO PT foi limpo ao mudar para EN').toBe(false)
      expect(estadoEN.total).toBe(Object.keys(PARCIAIS_EN.comum).length)

      await dizer(page, 'Well done!')
      const a = await audios(page)
      expect(a.length, 'new Audio() em EN').toBe(1)
      expect(a[0].src).toBe(`assets/audio/en/${KEY_WELL_DONE}.mp3`)
      expect(await falado(page), 'sem TTS em EN').toEqual([])

      // EN → PT
      await page.locator('#lingua button[data-lang="pt"]').click()
      await page.waitForFunction(
        (chave) => {
          try {
            return typeof (0, eval)(`AUDIO[${JSON.stringify(chave)}]`) === 'string'
          } catch {
            return false
          }
        },
        sha1('Muito bem!'),
        { timeout: 10_000 },
      )
      const estadoPT = await page.evaluate((hWell) => {
        const A = (0, eval)('AUDIO') as Record<string, string>
        return { lang: (0, eval)('LANG') as string, temWell: hWell in A, total: Object.keys(A).length }
      }, KEY_WELL_DONE)
      expect(estadoPT.lang, 'idioma ativo PT').toBe('pt')
      expect(estadoPT.temWell, 'AUDIO EN foi limpo ao voltar a PT').toBe(false)
      expect(estadoPT.total).toBe(Object.keys(PARCIAIS.comum).length)

      await dizer(page, 'Muito bem!')
      const b = await audios(page)
      expect(b.length, 'new Audio() de volta em PT').toBe(2)
      expect(b[1].src).toBe(`assets/audio/pt/${sha1('Muito bem!')}.mp3`)
      expect(await falado(page), 'sem TTS em PT').toEqual([])
    })

    test('frase EN fora do manifest cai em speechSynthesis (mesmo fallback do PT)', async ({
      page,
    }) => {
      await stubVoz(page)
      await stubAudio(page)
      await gotoHomeEN(page)
      await waitManifestEN(page)

      const frase = "Hello, Xavier! Let's play."
      expect(MANIFEST_EN[sha1(frase)], 'frase de teste fora do inventário EN').toBeUndefined()
      await dizer(page, frase)
      expect((await audios(page)).length, 'não deve criar Audio').toBe(0)
      expect(await falado(page)).toContain(frase)
    })

    test('prefetch em EN: entrar em formas pede em fundo os MP3 EN do manifest EN, só same-origin', async ({
      page,
    }) => {
      await stubVoz(page)
      await stubAudio(page, { autoEnd: true })
      const pedidos: { url: string; origem: string; range: boolean }[] = []
      page.on('request', (r) => {
        const u = new URL(r.url())
        pedidos.push({ url: u.href, origem: u.origin, range: r.headers()['range'] !== undefined })
      })
      await gotoHomeEN(page)
      await waitManifestEN(page)
      const base = new URL(page.url()).origin

      await startGame(page, 'formas')
      const formas = urlsDoParcialEN('formas')
      expect(formas.size, 'formas tem frases EN no manifest').toBeGreaterThan(0)
      const mp3 = () =>
        pedidos
          .filter((p) => /\/assets\/audio\/en\/[0-9a-f]{40}\.mp3$/.test(new URL(p.url).pathname))
          .map((p) => new URL(p.url).pathname.slice(1))
      await expect
        .poll(() => formas.size > 0 && [...formas].every((rel) => mp3().includes(rel)), {
          timeout: 20_000,
        })
        .toBe(true)
      expect(
        pedidos.filter((p) => /\/assets\/audio\/pt\/[0-9a-f]{40}\.mp3$/.test(p.url)),
        'sem MP3 PT em EN',
      ).toEqual([])
      expect(
        pedidos.filter((p) => p.origem !== base),
        `pedidos fora do próprio site:\n${pedidos.filter((p) => p.origem !== base).map((p) => p.url).join('\n')}`,
      ).toEqual([])
      expect(
        pedidos.filter((p) => /\/assets\/audio\/en\/[0-9a-f]{40}\.mp3$/.test(p.url) && p.range),
        'o prefetch não usa Range',
      ).toEqual([])
      await expect(page.locator('#opcoes .carta').first()).toBeVisible()
    })

    test('axe 0 violações em EN (início e jogo) e 0 erros de consola; só manifest EN', async ({
      page,
    }, testInfo) => {
      const erros: string[] = []
      page.on('console', (m) => {
        if (m.type() === 'error') erros.push(m.text())
      })
      page.on('pageerror', (e) => erros.push(e.message))
      const manifestsPedidos: string[] = []
      page.on('request', (r) => {
        const u = new URL(r.url())
        if (/\/assets\/audio\/(pt|en)\/manifest/.test(u.pathname)) manifestsPedidos.push(u.pathname)
      })

      await stubVoz(page)
      await stubAudio(page)
      await gotoHomeEN(page)
      await waitManifestEN(page)
      await auditar(page, 'audio-en-home', testInfo.project.name)

      await startGame(page, 'letras')
      await expect
        .poll(async () => (await audios(page)).some((a) => a.src.startsWith('assets/audio/en/')), {
          timeout: 5_000,
        })
        .toBe(true)
      expect(manifestsPedidos, 'manifests EN em EN').toContain(
        '/assets/audio/en/manifest.letras.json',
      )
      expect(
        manifestsPedidos.filter((p) => p.startsWith('/assets/audio/pt/')),
        'nenhum manifest PT em EN',
      ).toEqual([])
      await auditar(page, 'audio-en-jogo', testInfo.project.name)

      expect(erros, 'erros de consola').toEqual([])
    })
  })
})

import { expect, test } from '@playwright/test'
import { gotoHome } from './helpers'
import { abs, fakeResponse, loadSw, newStore, swSource } from './sw-harness'

const SW_SRC = swSource()
const SW_CACHE = /const CACHE = '([^']+)'/.exec(SW_SRC)?.[1] || ''
const AUDIO_CACHE = /const AUDIO_CACHE = '([^']+)'/.exec(SW_SRC)?.[1] || 'sabichao-audio'
/** Próxima versão da cache de casca, para simular um bump de CACHE. */
const nextCache = (v: string): string => v.replace(/^sabichao-v(\d+)$/, (_, n) => `sabichao-v${Number(n) + 1}`)

test.describe('Service worker — cache de áudio persistente (JGP-45)', () => {
  test('bump de CACHE (duas versões) mantém sabichao-audio e migra o áudio da cache de casca', async () => {
    expect(SW_CACHE, 'CACHE em sw.js').toBe('sabichao-v27')
    expect(AUDIO_CACHE, 'cache de áudio dedicada').toBe('sabichao-audio')

    const store = newStore()
    const mp3 = (c: string) => abs(`/assets/audio/pt/${c.repeat(40)}.mp3`)
    const novo = mp3('a') // já na biblioteca persistente
    const daCasca = mp3('b') // numa versão v25 da cache de casca (código antigo)
    const daAntiga = mp3('c') // numa cache versionada antiga (v24)
    store.set(AUDIO_CACHE, new Map([[novo, fakeResponse(200, 'mp3-novo')]]))
    store.set(SW_CACHE, new Map([[daCasca, fakeResponse(200, 'mp3-casca')]]))
    store.set('sabichao-v24', new Map([[daAntiga, fakeResponse(200, 'mp3-antiga')]]))

    const v2 = nextCache(SW_CACHE)
    const sw = loadSw(SW_SRC.replace(SW_CACHE, v2), store)
    expect(sw.consts().CACHE).toBe(v2)
    await sw.install()
    await sw.activate()

    const keys = await sw.cacheKeys()
    expect(keys.sort()).toEqual([AUDIO_CACHE, v2].sort())
    expect(keys, 'a cache de casca antiga é apagada').not.toContain(SW_CACHE)
    expect(keys, 'cache de versão antiga apagada').not.toContain('sabichao-v24')

    const audio = sw.entries(AUDIO_CACHE)
    expect(audio, 'áudio já na biblioteca sobrevive ao bump').toContain(novo)
    expect(audio, 'áudio da cache de casca é migrado').toContain(daCasca)
    expect(audio, 'áudio de versão antiga é migrado').toContain(daAntiga)
    expect(sw.store.get(AUDIO_CACHE)?.get(novo)?.body).toBe('mp3-novo')

    // a cache nova só tem a casca (precache dos ASSETS), nunca MP3
    const casca = sw.entries(v2)
    expect(casca, 'precache da casca').toContain(abs('/assets/app.js'))
    expect(casca, 'precache da casca').toContain(abs('/assets/audio/pt/manifest.comum.json'))
    expect(casca, 'precache da casca EN').toContain(abs('/assets/audio/en/manifest.comum.json'))
    expect(casca.some((k) => k.endsWith('.mp3')), 'MP3 fora da cache versionada').toBe(false)

    // 2.º bump (v2 → v2+1) continua a preservar a biblioteca
    const v3 = nextCache(v2)
    const sw3 = loadSw(SW_SRC.replace(SW_CACHE, v3), store)
    await sw3.install()
    await sw3.activate()
    expect((await sw3.cacheKeys()).sort()).toEqual([AUDIO_CACHE, v3].sort())
    for (const u of [novo, daCasca, daAntiga]) {
      expect(sw3.entries(AUDIO_CACHE), `áudio preservado após 2.º bump: ${u}`).toContain(u)
      expect(sw3.store.get(AUDIO_CACHE)?.has(u)).toBe(true)
    }
  })

  test('fetch /assets/audio: Range pede o ficheiro inteiro, guarda o 200 em sabichao-audio e serve cache-first', async () => {
    const store = newStore()
    const sw = loadSw(SW_SRC, store)
    await sw.install()
    await sw.activate()
    expect(sw.entries(SW_CACHE).some((k) => k.endsWith('.mp3'))).toBe(false)

    const rel = 'assets/audio/pt/' + 'd'.repeat(40) + '.mp3'
    const url = abs(rel)

    // <audio> pede com Range → o SW vai à rede sem Range e guarda o 200 inteiro
    const r1 = await sw.fetch(rel, { headers: { range: 'bytes=0-' } })
    expect(r1.status, 'resposta servida ao <audio>').toBe(200)
    expect(r1.body).toBe(`inteiro:${url}`)
    const pedido = sw.calls.find((c) => c.url === url)
    expect(pedido, 'pedido à rede do MP3').toBeTruthy()
    expect(pedido?.range, 'pedido à rede sem Range').toBe(false)
    expect(sw.entries(AUDIO_CACHE), 'guardado na cache de áudio').toContain(url)
    expect(sw.entries(SW_CACHE).some((k) => k.endsWith('.mp3')), 'não vai para a cache de casca').toBe(false)

    // 2.ª vez (com ou sem Range) sai da cache, sem novo pedido à rede
    const antes = sw.calls.length
    const r2 = await sw.fetch(rel, { headers: { range: 'bytes=0-' } })
    expect(r2.body, 'cache-first').toBe(r1.body)
    const r3 = await sw.fetch(rel)
    expect(r3.body, 'cache-first sem Range').toBe(r1.body)
    expect(sw.calls.length, 'sem pedidos de rede na 2.ª').toBe(antes)
  })

  test('fetch /assets/audio: um 206 parcial não é guardado; entrada antiga na cache de casca é compatível', async () => {
    const store = newStore()
    const sw = loadSw(SW_SRC, store)
    await sw.install()
    await sw.activate()

    // rede que responde 206 mesmo sem Range (não pode entrar na cache)
    const swParcial = loadSw(SW_SRC, store, {
      fetchImpl: () => Promise.resolve(fakeResponse(206, 'parcial')),
    })
    const rel206 = 'assets/audio/pt/' + 'e'.repeat(40) + '.mp3'
    const r = await swParcial.fetch(rel206, { headers: { range: 'bytes=0-' } })
    expect(r.status).toBe(206)
    expect(sw.entries(AUDIO_CACHE), '206 não é guardado').not.toContain(abs(rel206))
    expect(sw.entries(SW_CACHE)).not.toContain(abs(rel206))

    // compatibilidade: MP3 que ficou na CACHE de casca (v24) ainda é servido offline
    const legado = abs('assets/audio/pt/' + 'f'.repeat(40) + '.mp3')
    store.get(SW_CACHE)!.set(legado, fakeResponse(200, 'mp3-legado'))
    const r2 = await sw.fetch('assets/audio/pt/' + 'f'.repeat(40) + '.mp3', {
      headers: { range: 'bytes=0-' },
    })
    expect(r2.body, 'entrada antiga da CACHE servida').toBe('mp3-legado')

    // /api/ nunca é intercetado nem guardado
    let respondeu = false
    const swApi = loadSw(SW_SRC, store)
    await swApi.fetch('/api/ranking').catch(() => {})
    respondeu = swApi.calls.some((c) => c.url.includes('/api/'))
    expect(respondeu, '/api/ passa direto à rede (handler não responde)').toBe(false)
  })
})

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

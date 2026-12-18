/**
 * Harness Node (vm) para o `sw.js` real: simula Cache Storage, fetch, Request e os eventos
 * install/activate/fetch. Serve para testar bumps de CACHE (duas versões) e o truque do
 * Range/206 sem depender do browser (JGP-45).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'

export const ORIGIN = 'https://sabichao.test'
export const BASE = ORIGIN + '/'

export type FakeRes = {
  status: number
  ok: boolean
  type: string
  body: string
  clone(): FakeRes
}

export function fakeResponse(status: number, body: string, type = 'basic'): FakeRes {
  return {
    status,
    ok: status >= 200 && status < 300,
    type,
    body,
    clone: () => fakeResponse(status, body, type),
  }
}

export type Store = Map<string, Map<string, FakeRes>>

export const newStore = (): Store => new Map()

export const abs = (p: string): string => new URL(p, BASE).href

export function keyOf(req: string | { url: string }, ignoreSearch = false): string {
  const raw = typeof req === 'string' ? req : req.url
  const u = new URL(raw, BASE)
  return ignoreSearch ? u.origin + u.pathname : u.href
}

export type FetchCall = { url: string; range: boolean }

type FetchImpl = (arg: string | { url: string; headers?: { has(n: string): boolean } }) => Promise<FakeRes>

function isRange(arg: unknown): boolean {
  const h = (arg as { headers?: { has?: (n: string) => boolean } })?.headers
  return !!(h && typeof h.has === 'function' && h.has('range'))
}

const defaultFetch: FetchImpl = (arg) => {
  const url = typeof arg === 'string' ? abs(arg) : keyOf(arg)
  return Promise.resolve(isRange(arg) ? fakeResponse(206, `parcial:${url}`) : fakeResponse(200, `inteiro:${url}`))
}

class MockRequest {
  url: string
  method = 'GET'
  mode = 'cors'
  headers: { has(n: string): boolean }
  constructor(input: string | { url: string }, init: { headers?: Record<string, string>; mode?: string } = {}) {
    this.url = abs(typeof input === 'string' ? input : input.url)
    if (init.mode) this.mode = init.mode
    const h = new Set(Object.keys(init.headers || {}).map((k) => k.toLowerCase()))
    this.headers = { has: (n: string) => h.has(n.toLowerCase()) }
  }
}

export type SwHarness = {
  store: Store
  calls: FetchCall[]
  install(): Promise<void>
  activate(): Promise<void>
  fetch(path: string, init?: { headers?: Record<string, string>; mode?: string }): Promise<FakeRes>
  cacheKeys(): Promise<string[]>
  entries(name: string): string[]
  value(name: string, path: string): FakeRes | undefined
  consts(): { CACHE: string; AUDIO_CACHE: string }
}

export const swSource = (): string => readFileSync(join(process.cwd(), 'sw.js'), 'utf8')

export function loadSw(source: string, store: Store, opts: { fetchImpl?: FetchImpl } = {}): SwHarness {
  const fetchImpl = opts.fetchImpl || defaultFetch
  const calls: FetchCall[] = []
  const listeners: Record<string, ((ev: unknown) => void)[]> = {}

  const cacheFor = (name: string) => {
    if (!store.has(name)) store.set(name, new Map())
    const map = store.get(name)!
    return {
      async put(req: string | { url: string }, res: FakeRes) {
        map.set(keyOf(req), res)
      },
      async add(req: string | { url: string }) {
        const res = await fetchImpl(req)
        if (!res.ok) throw new Error(`add falhou: ${keyOf(req)} (${res.status})`)
        map.set(keyOf(req), res)
      },
      async addAll(list: string[]) {
        for (const u of list) await this.add(u)
      },
      async match(req: string | { url: string }, o: { ignoreSearch?: boolean } = {}) {
        return map.get(keyOf(req, !!o.ignoreSearch))
      },
      async keys() {
        return [...map.keys()].map((url) => ({ url }))
      },
    }
  }

  const caches = {
    async open(name: string) {
      return cacheFor(name)
    },
    async keys() {
      return [...store.keys()]
    },
    async delete(name: string) {
      return store.delete(name)
    },
    async has(name: string) {
      return store.has(name)
    },
    async match(req: string | { url: string }, o: { ignoreSearch?: boolean } = {}) {
      for (const map of store.values()) {
        const hit = map.get(keyOf(req, !!o.ignoreSearch))
        if (hit) return hit
      }
      return undefined
    },
  }

  const self = {
    location: { origin: ORIGIN },
    addEventListener(type: string, fn: (ev: unknown) => void) {
      ;(listeners[type] ||= []).push(fn)
    },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  }

  const ctx = vm.createContext({
    self,
    caches,
    Request: MockRequest,
    URL,
    Promise,
    setTimeout,
    clearTimeout,
    console,
    fetch: (arg: string | { url: string; headers?: { has(n: string): boolean } }) => {
      calls.push({ url: typeof arg === 'string' ? abs(arg) : keyOf(arg), range: isRange(arg) })
      return fetchImpl(arg)
    },
  })
  vm.runInContext(source, ctx)
  const getConst = (n: string) => vm.runInContext(n, ctx) as string

  const fire = async (type: string, ev: Record<string, unknown>) => {
    const waits: Promise<unknown>[] = []
    const event = {
      ...ev,
      waitUntil(p: Promise<unknown>) {
        waits.push(p)
      },
    }
    for (const fn of listeners[type] || []) fn(event)
    await Promise.all(waits)
  }

  return {
    store,
    calls,
    async install() {
      await fire('install', {})
    },
    async activate() {
      await fire('activate', {})
    },
    async fetch(path, init = {}) {
      const req = new MockRequest(path, init)
      let resposta: Promise<FakeRes> | undefined
      const event = {
        request: req,
        respondWith(p: Promise<FakeRes>) {
          resposta = Promise.resolve(p)
        },
      }
      for (const fn of listeners.fetch || []) fn(event)
      if (!resposta) throw new Error(`fetch não respondido pelo SW: ${path}`)
      return resposta
    },
    async cacheKeys() {
      return caches.keys()
    },
    entries(name) {
      return [...(store.get(name)?.keys() || [])]
    },
    value(name, path) {
      return store.get(name)?.get(keyOf(path))
    },
    consts() {
      return { CACHE: getConst('CACHE'), AUDIO_CACHE: getConst('AUDIO_CACHE') }
    },
  }
}

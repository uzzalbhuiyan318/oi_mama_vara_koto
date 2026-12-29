import { describe, expect, it, vi } from 'vitest'

const saved = new Map<string, Map<string, string>>()
vi.mock('@netlify/blobs', () => ({
  getStore: (o: string | { name: string }) => {
    const name = typeof o === 'string' ? o : o.name
    const m = saved.get(name) ?? new Map<string, string>()
    saved.set(name, m)
    return {
      get: async (k: string) => m.get(k) ?? null,
      set: async (k: string, v: string, x?: { onlyIfNew?: boolean }) => void (x?.onlyIfNew && m.has(k) ? 0 : m.set(k, v)),
      setJSON: async (k: string, v: unknown) => void m.set(k, JSON.stringify(v)),
      list: async ({ prefix = '' } = {}) => ({ blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }),
      delete: async (k: string) => void m.delete(k),
    }
  },
}))
const { network, senderCodes, tooMany } = await import('./guard')
const fares = (await import('../functions/fares.mts')).default
const problems = (await import('../functions/problems.mts')).default
const post = (body: object) => new Request('http://x/api', { method: 'POST', body: JSON.stringify(body) })
const from = (ip: string) => ({ ip }) as never

describe('limits', () => {
  it('stops one address and lets others through, until a minute has passed', () => {
    const t = 1e12
    expect(Array.from({ length: 25 }, () => tooMany('1.1.1.1', 20, t)).filter(Boolean)).toHaveLength(5)
    expect(tooMany('1.1.1.2', 20, t)).toBe(false)
    expect(tooMany('1.1.1.1', 20, t + 61_000)).toBe(false)
  })
  it('treats one home with many IPv6 addresses as one', () => {
    expect(network('2001:DB8:0:1::5')).toBe(network('2001:db8:0:1:ffff:1:2:3'))
    expect(network('2001:db8:0:2::5')).not.toBe(network('2001:db8:0:1::5'))
    expect(network('::ffff:1.2.3.4')).toBe('1.2.3.4')
  })
})

describe('sender codes', () => {
  it('match only for the same connection, subject and month', async () => {
    const [a, b] = [await senderCodes('1.1.1.1', '2026-12'), await senderCodes('1.1.1.2', '2026-12')]
    expect(await a('x')).toBe(await a('x'))
    expect(await a('x')).not.toBe(await b('x'))
    expect(await a('x')).not.toBe(await a('y'))
    const later = await senderCodes('1.1.1.1', '2027-01')
    expect(await later('x')).not.toBe(await a('x'))
    expect([...saved.get('sender-secrets')!.keys()]).toEqual(['2027-01'])
  })
})

describe('sharing a vara', () => {
  const vara = (fare: number, n: number) => post({ vehicle: 'rickshaw', metres: 1500, fare, from: '9039_2373', to: '9040_2374', id: `00000000000${n}` })
  it('shows an average only when different people agree', async () => {
    for (const n of [1, 2, 3]) expect((await fares(vara(205, n), from('2.0.0.1'))).status).toBe(201)
    const read = async () => (await fares(new Request('http://x/api'), from('2.0.0.9'))).json()
    expect((await read()).areas).toEqual({})
    for (const n of [4, 5, 6]) await fares(vara(40, n), from(`2.0.0.${n}`))
    expect(Object.values((await read()).areas)).toMatchObject([{ mid: 40, count: 4 }])
    expect([...saved.get('community-fares')!.keys()].join()).not.toContain('2.0.0.')
  })
})

describe('problem reports', () => {
  it('keep room for everybody', async () => {
    const send = (ip: string) => problems(post({ kind: 'gps', text: 'stops' }), from(ip)).then((r) => r.status)
    expect(await Promise.all(Array.from({ length: 12 }, () => send('3.0.0.1')))).toContain(429)
    expect(await send('3.0.0.2')).toBe(201)
  })
})

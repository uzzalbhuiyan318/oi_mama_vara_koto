import { describe, expect, it } from 'vitest'
import { BN } from './i18n'

const files = import.meta.glob('../{*.tsx,lib/*.ts}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const code = Object.entries(files).filter(([f]) => !/i18n|test/.test(f)).map(([, s]) => s).join('\n')

describe('Bangla text', () => {
  it('exists for every line the app writes directly', () => {
    const used = [...code.matchAll(/\btr\(\s*'([^']+)'/g)].map((m) => m[1])
    expect(used.length).toBeGreaterThan(80)
    expect(used.filter((t) => !(t in BN))).toEqual([])
  })
  it('has no lines the app no longer uses', () => expect(Object.keys(BN).filter((t) => !code.includes(t))).toEqual([]))
  it('fills in the same values as the English', () => {
    const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
    expect(Object.entries(BN).filter(([en, bn]) => slots(en) !== slots(bn))).toEqual([])
  })
})

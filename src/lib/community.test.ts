import { describe, expect, it } from 'vitest'
import { cellOf, checkReport, fromKey, paidFor, summarize, toKey, type Report } from './community'
import type { LngLat } from './geo'

const A: LngLat = [90.3958, 23.7381]
const B: LngLat = [90.3838, 23.7333]
const rep = (fare: number, extra: Partial<Report> = {}): Report => ({ vehicle: 'rickshaw', metres: 2200, fare, from: cellOf(A), to: cellOf(B), ...extra })

describe('shared varas', () => {
  it('keeps only the area, never the exact place', () => {
    expect(cellOf(A)).toBe('9039_2373')
    expect(cellOf([90.3999, 23.7301])).toBe(cellOf(A))
  })
  it('survives storage in a key', () => {
    expect(fromKey(toKey(rep(50), '2026-12', 'abcdefabcdef'))).toEqual(rep(50))
  })
  it('refuses nonsense', () => {
    for (const bad of [null, 'x', {}, rep(0), rep(9000), rep(50, { metres: 50 }), rep(50, { metres: NaN }), rep(50, { from: '../x' }), rep(50, { to: '1000_1000' }), rep(50, { vehicle: 'bus' as never })]) expect(checkReport(bad)).toBeNull()
  })
  it('hides fewer than three reports', () => {
    const c = summarize([rep(40), rep(50)])
    expect(c.total).toBe(2)
    expect(paidFor(c, 'rickshaw', A, B, 2200)).toBeNull()
  })
  it('gives the usual range, both ways, unmoved by one odd fare', () => {
    const back = { from: cellOf(B), to: cellOf(A) }
    const c = summarize([rep(40), rep(45, back), rep(50), rep(50, back), rep(250)])
    const p = paidFor(c, 'rickshaw', B, A, 2200)
    expect(p).toEqual({ same: 'areas', paid: { low: 45, mid: 50, high: 50, count: 5 } })
    expect(paidFor(c, 'tesla', A, B, 2200)).toBeNull()
  })
  it('falls back to trips of the same length', () => {
    const c = summarize([rep(40), rep(45), rep(50)])
    expect(paidFor(c, 'rickshaw', [90.41, 23.79], [90.42, 23.8], 2300)?.same).toBe('distance')
    expect(paidFor(c, 'rickshaw', [90.41, 23.79], [90.42, 23.8], 6000)).toBeNull()
  })
})

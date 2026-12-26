import { describe, expect, it } from 'vitest'
import { byMonth, mapLink, metresLeft, minutesFor, recentOf, share, withRecent, type Places } from './extras'
import type { LngLat } from './geo'
import type { Trip } from './store'

const trip = (date: string, fare: number, demo = false) => ({ startedAt: new Date(date).getTime(), fare, distance: 1000, demo }) as Trip
const A: LngLat = [90.4, 23.75]

describe('extras', () => {
  it('gives a time range, longer for the rickshaw', () => {
    expect(minutesFor(3000, 'rickshaw')).toEqual({ low: 16, high: 26 })
    expect(minutesFor(3000, 'tesla').high).toBeLessThan(26)
    expect(minutesFor(10, 'tesla').low).toBe(1)
  })
  it('counts the road left along the route, and falls back when off it', () => {
    const route: LngLat[] = [A, [90.41, 23.75], [90.41, 23.76]]
    expect(metresLeft([90.405, 23.75], route[2], route)).toBeCloseTo(509 + 1112, -1)
    expect(metresLeft([90.40, 23.76], route[2], route)).toBeCloseTo(1018 * 1.35, -1)
    expect(metresLeft(route[2], route[2], route)).toBeCloseTo(0, 0)
  })
  it('splits so the vara is always covered', () => {
    expect(share(80, 3)).toBe(27)
    expect(share(60, 3)).toBe(20)
  })
  it('adds up each month, newest first, without on-screen rides', () => {
    const m = byMonth([trip('2026-11-30T12:00', 40), trip('2026-12-01T12:00', 50), trip('2026-12-20T12:00', 30), trip('2026-12-21T12:00', 999, true)])
    expect(m.map((x) => [x.key, x.trips, x.fare])).toEqual([['2026-12', 2, 80], ['2026-11', 1, 40]])
  })
  it('keeps recent places short and free of repeats', () => {
    let p: Places = { recent: [] }
    for (let i = 0; i < 6; i++) p = withRecent(p, { name: `P${i}`, at: [90.4 + i / 100, 23.75] })
    p = withRecent(p, { name: 'P4 again', at: [90.44, 23.75] })
    expect(p.recent.map((r) => r.name)).toEqual(['P4 again', 'P5', 'P3', 'P2'])
    expect(recentOf({ ...p, home: { name: 'x', at: [90.45, 23.75] } }).map((r) => r.name)).toEqual(['P4 again', 'P3', 'P2'])
  })
  it('puts latitude first in map links', () => expect(mapLink(A)).toBe('https://maps.google.com/?q=23.75000,90.40000'))
})

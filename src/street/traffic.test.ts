import { describe, expect, it } from 'vitest'
import { Driver, type Other } from '../lib/driver'
import type { City } from './city'
import { Local, snapToRoad, type Pt, type Road } from './tiles'
import { Traffic } from './traffic'

/** A long ride along one road among the real background traffic, thirty pictures a second. */
function ride(road: Road, seconds: number, seed: number, auto: boolean) {
  const random = Math.random
  let s = seed
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647
  try {
    const local = new Local([90.3958, 23.7381])
    const roads = [road]
    const traffic = new Traffic()
    const start: Pt = [road.pts[0][0] - 1.4, road.pts[0][1] - 5]
    const streets = {
      lane: (at: [number, number], h: number, reach: number) => {
        const l = snapToRoad(local.fromLngLat(at), h, roads, reach)
        return l && { ...l, at: local.toLngLat(l.at) }
      },
      kerb: () => null,
      traffic: (): Other[] => traffic.seen().map((o) => ({ ...o, at: local.toLngLat(o.at), heading: (Math.atan2(o.d[0], -o.d[1]) * 180) / Math.PI })),
    }
    const d = new Driver(local.toLngLat(start), 0, 'rickshaw', auto ? road.pts.map(local.toLngLat) : null, 0, streets, () => {}, () => {})
    if (!auto) d.press('up', true)
    const was = new Map<object, number>()
    const out = { passed: 0, passedBy: 0, hits: 0, still: 0, metres: 0 }
    const touching = new Set<object>()
    for (let i = 0; i < seconds * 30; i++) {
      const p = d.frame(1 / 30)
      const at = local.fromLngLat(p.at)
      const h = (p.heading * Math.PI) / 180
      traffic.update(1 / 30, { at: [at[0] + Math.sin(h) * 0.8, at[1] - Math.cos(h) * 0.8], d: [Math.sin(h), -Math.cos(h)], v: p.v, half: 1.35, wide: 0.6 }, { roadsNear: () => roads } as unknown as City)
      if (i > 150 && p.v < 0.3) out.still++
      const live = new Set<object>(traffic.seen())
      for (const o of [...was.keys()]) if (!live.has(o)) was.delete(o)
      for (const o of traffic.seen()) {
        const ahead = at[1] - 0.8 - o.at[1]
        const same = o.d[1] < 0
        if (Math.abs(ahead) < 1.35 + o.half - 0.35 && Math.abs(at[0] - o.at[0]) < 0.6 + o.wide - 0.2) {
          if (!touching.has(o)) out.hits++
          touching.add(o)
        } else touching.delete(o)
        const old = was.get(o)
        if (same && old !== undefined && Math.abs(ahead - old) < 5) {
          if (old > 0 && ahead <= 0) out.passed++
          if (old < 0 && ahead >= 0) out.passedBy++
        }
        was.set(o, ahead)
      }
      out.metres = -at[1]
    }
    out.still /= 30
    return out
  } finally {
    Math.random = random
  }
}
const straight = (width: number, kind: Road['kind']): Road => ({ pts: Array.from({ length: 121 }, (_, i): Pt => [Math.sin(i / 12) * 6, -i * 12]), width, kind, oneway: 0 })

describe('riding among traffic', () => {
  for (const [name, width, kind] of [['a big road', 12, 'main'], ['a side street', 8.5, 'mid'], ['a small street', 6.5, 'mid']] as const) {
    for (const auto of [true, false]) {
      it(`${auto ? 'auto drive' : 'driving by hand'} on ${name}: overtakes, is overtaken, does not bump or get stuck`, () => {
        const all = [11, 77].map((seed) => ride(straight(width, kind), 150, seed, auto))
        const sum = all.reduce((a, r) => ({ passed: a.passed + r.passed, passedBy: a.passedBy + r.passedBy, hits: a.hits + r.hits, still: a.still + r.still, metres: a.metres + r.metres }))
        expect(sum.passed).toBeGreaterThan(0)
        expect(sum.passedBy).toBeGreaterThan(0)
        expect(sum.hits).toBeLessThanOrEqual(1)
        expect(sum.still).toBeLessThan(25)
      }, 30_000)
    }
  }
})

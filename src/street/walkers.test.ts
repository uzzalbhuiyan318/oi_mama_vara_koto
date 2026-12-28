import { describe, expect, it } from 'vitest'
import { Driver } from '../lib/driver'
import { Local, nearest, snapToRoad, type Pt, type Road } from './tiles'
import type { Seen } from './traffic'
import { GIRTH, inTheWay, newWalker, step, type Walker } from './walkers'

const road = (pts: Pt[], width: number, kind: Road['kind'] = 'mid'): Road => ({ pts, width, kind, oneway: 0 })
const main = road([[0, 0], [0, -200]], 8)
const side = road([[-60, -50], [60, -50]], 6)
const on = (r: Road, more: Partial<Walker> = {}): Walker => ({ ...newWalker(1.2), road: r, out: r.width / 2 + 0.4, ...more })
const car = (at: Pt, d: Pt, v: number): Seen => ({ at, d, v, half: 2.1, wide: 0.9 })
/** How deep somebody is inside a vehicle. */
const inside = (w: Walker, c: Seen) => {
  const [dx, dz] = [w.at[0] - c.at[0], w.at[1] - c.at[1]]
  return Math.min(c.half + GIRTH - Math.abs(dx * c.d[0] + dz * c.d[1]), c.wide + GIRTH - Math.abs(dz * c.d[0] - dx * c.d[1]))
}
const drive = (c: Seen, dt: number) => (c.at = [c.at[0] + c.d[0] * c.v * dt, c.at[1] + c.d[1] * c.v * dt])

describe('people on foot', () => {
  it('walk beside the road, not on it', () => {
    const w = on(main)
    for (let i = 0; i < 300; i++) step(w, 0.05, [main], [])
    expect(Math.abs(w.at[0])).toBeCloseTo(4.4, 5)
    expect(w.at[1]).toBeLessThan(-15)
  })

  it('wait for a vehicle before crossing a side road, then cross', () => {
    const w = on(main, { along: 44, side: -1 })
    const c = car([-34, -50], [1, 0], 6)
    let least = Infinity
    let crossed = false
    for (let i = 0; i < 500; i++) {
      drive(c, 0.05)
      step(w, 0.05, [main, side], [c])
      if (Math.abs(c.at[0] - w.at[0]) < 2.4) least = Math.min(least, Math.abs(w.at[1] + 50))
      crossed ||= inTheWay([w]).length > 0
    }
    expect(least).toBeGreaterThan(3) // still on the kerb while it went by
    expect(crossed).toBe(true)
    expect(w.at[1]).toBeLessThan(-54)
    expect(inTheWay([w])).toHaveLength(0)
  })

  it('step aside for a vehicle that cuts the corner, and come back', () => {
    const w = on(main, { pace: 0, v: 0, along: 60 })
    const c = car([w.side * -4.4 + 0.3, -20], [0, -1], 5)
    w.at = [-4.4, -60]
    let fastest = 0
    for (let i = 0; i < 600; i++) {
      drive(c, 0.02)
      const was = w.at
      step(w, 0.02, [main], [c])
      if (i) fastest = Math.max(fastest, Math.hypot(w.at[0] - was[0], w.at[1] - was[1]) / 0.02)
      expect(inside(w, c)).toBeLessThan(0.01)
    }
    expect(fastest).toBeLessThan(2.5) // a step, not a jump
    expect(Math.abs(w.at[0])).toBeCloseTo(4.4, 1)
  })

  it('are never inside a vehicle, whatever it does', () => {
    let s = 5
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let k = 0; k < 200; k++) {
      const w = on(main, { along: 40 + rnd() * 60, pace: rnd() < 0.3 ? 0 : 1.2 })
      const a = rnd() * 6.28
      const c = car([w.side * -4 + rnd() * 16 - 8, -40 - rnd() * 60], [Math.sin(a), -Math.cos(a)], rnd() * 9)
      for (let i = 0; i < 200; i++) {
        drive(c, 0.05)
        if (!step(w, 0.05, [main, side], [c])) break
        expect(inside(w, c)).toBeLessThan(0.01)
      }
    }
  })
})

describe('driving by hand to the end of a road', () => {
  it('takes the turn instead of pushing against the kerb', () => {
    const local = new Local([90.3958, 23.7381])
    const roads = [road([[0, 60], [0, 0]], 6), road([[-150, 0], [150, 0]], 7)]
    const streets = {
      lane: (at: [number, number], h: number, reach: number) => {
        const l = snapToRoad(local.fromLngLat(at), h, roads, reach)
        return l && { ...l, at: local.toLngLat(l.at) }
      },
      kerb: (at: [number, number]) => {
        const p = local.fromLngLat(at)
        const over = roads.map((r) => ({ r, n: nearest(p, r.pts) })).sort((a, b) => a.n.d - a.r.width / 2 - (b.n.d - b.r.width / 2))[0]
        const room = over.r.width / 2 - 0.7
        if (over.n.d <= room) return null
        const k = room / over.n.d
        return local.toLngLat([over.n.at[0] + (p[0] - over.n.at[0]) * k, over.n.at[1] + (p[1] - over.n.at[1]) * k])
      },
    }
    // A blind goli: stop at its end.
    const all = roads.splice(1)
    const stop = new Driver(local.toLngLat([0, 50]), 0, 'rickshaw', null, 0, streets, () => {}, () => {})
    stop.press('up', true)
    let v = 0
    for (let i = 0; i < 30 * 30; i++) v = stop.frame(1 / 30).v
    expect(v).toBeLessThan(0.1)
    expect(Math.abs(local.fromLngLat(stop.at)[1])).toBeLessThan(3)
    roads.push(...all)
    for (const way of [1, -1]) {
      const path = ([[0, 50], [0, 0], [100 * way, 0]] as Pt[]).map(local.toLngLat)
      const d = new Driver(path[0], 0, 'rickshaw', path, 0, streets, () => {}, () => {})
      d.press('up', true)
      for (let i = 0; i < 30 * 30; i++) d.frame(1 / 30)
      expect(local.fromLngLat(d.at)[0] * way).toBeGreaterThan(20)
    }
  })
})

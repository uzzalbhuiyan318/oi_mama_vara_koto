import { describe, expect, it } from 'vitest'
import { Local, type Building, type Road } from '../street/tiles'
import { lanesIn } from './findLanes'
import { pathLength, type LngLat } from './geo'
import { decodeLane, encodeLane, mergeLanes, takeShortcuts } from './lanes'

const O: LngLat = [90.4, 23.75]
const local = new Local(O)
const at = (x: number, z: number) => local.toLngLat([x, z])
const road = (...pts: [number, number][]): Road => ({ pts, width: 6, kind: 'mid', oneway: 0 })
// Two parallel roads 120 m apart, joined at the far end. The lane at x = 0 between them is not on the map.
const roads = [road([-200, 0], [400, 0]), road([-200, 120], [400, 120]), road([400, 0], [400, 120])]
const wobble = (i: number, s: number) => Math.sin(i * 2.1 + s) * 4
const ride = (s = 0) => {
  const p: LngLat[] = []
  for (let x = -100; x < 0; x += 10) p.push(at(x, wobble(x, s) / 3))
  for (let z = 0; z <= 120; z += 10) p.push(at(wobble(z, s), z))
  for (let x = 10; x <= 100; x += 10) p.push(at(x, 120 + wobble(x, s) / 3))
  return p
}
const good = (p: LngLat[]) => p.map(() => 8)

describe('finding lanes', () => {
  it('finds the lane between two known roads', () => {
    const [lane, ...rest] = lanesIn(ride(), good(ride()), roads, [], local)
    expect(rest).toHaveLength(0)
    expect(pathLength(lane)).toBeGreaterThan(105)
    expect(pathLength(lane)).toBeLessThan(150)
  })
  it('ignores a lane that leads to somebody’s door', () => {
    const p = ride().slice(0, 18)
    expect(lanesIn(p, good(p), roads, [], local)).toEqual([])
    const fromHome = ride().slice(14)
    expect(lanesIn(fromHome, good(fromHome), roads, [], local)).toEqual([])
  })
  it('ignores GPS that drifts beside a known road', () => {
    const p = Array.from({ length: 30 }, (_, i) => at(i * 10, i > 8 && i < 20 ? 16 : 1))
    expect(lanesIn(p, good(p), roads, [], local)).toEqual([])
  })
  it('ignores poor accuracy, gaps and rides through walls', () => {
    const p = ride()
    expect(lanesIn(p, p.map(() => 35), roads, [], local)).toEqual([])
    const gap = p.filter((_, i) => i < 13 || i > 18)
    expect(lanesIn(gap, good(gap), roads, [], local)).toEqual([])
    const block: Building = { ring: [[-15, 10], [15, 10], [15, 110], [-15, 110]], height: 10, seed: 0 }
    expect(lanesIn(p, good(p), roads, [block], local)).toEqual([])
  })
})

describe('sharing lanes', () => {
  const lane = (s: number) => lanesIn(ride(s), good(ride()), roads, [], local)[0]
  it('survives being written as text, and refuses nonsense', () => {
    const l = lane(0)
    const back = decodeLane(encodeLane(l))!
    expect(back).toHaveLength(l.length)
    expect(back[1][0]).toBeCloseTo(l[1][0], 4)
    for (const bad of [null, '', 'x', '1.2.3', 'a/../b', encodeLane([O, at(10, 0)]), encodeLane([O, at(9000, 0)]), encodeLane([[0, 0], [0.001, 0]])]) expect(decodeLane(bad)).toBeNull()
  })
  it('counts trips on the same lane together, both ways, and keeps others apart', () => {
    const other = lane(0).map((p) => at(local.fromLngLat(p)[0] + 80, local.fromLngLat(p)[1]))
    expect(mergeLanes([lane(0), lane(1), lane(2)], ['me', 'me', 'you'])[0].trips).toBe(2)
    const merged = mergeLanes([lane(0), [...lane(1)].reverse(), lane(2), other])
    expect(merged.map((l) => l.trips)).toEqual([3, 1])
  })
  it('uses a lane as a shortcut only when it is clearly shorter', () => {
    const route = [at(-100, 0), at(400, 0), at(400, 120), at(-100, 120)]
    const s = takeShortcuts(route, [lane(0)])
    expect(s.saved).toBeGreaterThan(700)
    expect(pathLength(s.path)).toBeLessThan(380)
    expect(s.path.at(-1)![0]).toBeCloseTo(route[3][0], 5)
    expect(takeShortcuts([...route].reverse(), [lane(0)]).saved).toBeGreaterThan(700)
    expect(takeShortcuts([at(-100, 0), at(100, 0)], [lane(0)])).toEqual({ path: [at(-100, 0), at(100, 0)], saved: 0 })
  })
})

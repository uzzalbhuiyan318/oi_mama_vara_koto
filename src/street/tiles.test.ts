import { describe, expect, it } from 'vitest'
import { Local, inside, nearest, signedArea, snapToRoad, type Pt, type Road } from './tiles'

const road = (pts: Pt[], o: Partial<Road> = {}): Road => ({ pts, width: 10, kind: 'main', oneway: 0, ...o })

describe('street geometry', () => {
  it('puts north at -z and east at +x, in metres', () => {
    const l = new Local([90.4, 23.7])
    const [x, z] = l.fromLngLat([90.41, 23.71])
    expect(x).toBeCloseTo(1019, -1)
    expect(z).toBeCloseTo(-1113, -1)
    const back = l.toLngLat([x, z])
    expect(back[0]).toBeCloseTo(90.41, 6)
    expect(back[1]).toBeCloseTo(23.71, 6)
  })
  it('measures areas and containment', () => {
    const sq: Pt[] = [[0, 0], [10, 0], [10, 10], [0, 10]]
    expect(signedArea(sq)).toBe(100)
    expect(inside([5, 5], sq)).toBe(true)
    expect(inside([15, 5], sq)).toBe(false)
  })
  it('finds the closest point on a line', () => {
    expect(nearest([5, 3], [[0, 0], [10, 0]])).toMatchObject({ d: 3, at: [5, 0] })
  })
  it('keeps the rider on the left of a two-way road', () => {
    // heading north (-z): left is west (-x)
    const at = snapToRoad([4, 0], 0, [road([[0, 50], [0, -50]])])!.at
    expect(at[0]).toBeCloseTo(-2.2)
    // heading south: left is east
    expect(snapToRoad([4, 0], 180, [road([[0, 50], [0, -50]])])!.at[0]).toBeCloseTo(2.2)
  })
  it('prefers the road going the same way at a crossing', () => {
    const at = snapToRoad([3, 1], 0, [road([[-50, 0], [50, 0]], { oneway: 1 }), road([[0, 50], [0, -50]], { oneway: 1 })])!.at
    expect(at[0]).toBeCloseTo(0)
  })
  it('follows the road direction when GPS wobbles, but not when turning off', () => {
    const r = [road([[0, 50], [0, -50]])]
    expect(snapToRoad([0, 0], 25, r)!.heading).toBeCloseTo(0)
    expect(snapToRoad([0, 0], 80, r)!.heading).toBeCloseTo(80)
  })
  it('does not snap when no road is mapped nearby', () => {
    expect(snapToRoad([100, 0], 0, [road([[0, 50], [0, -50]])])).toBeNull()
  })
})

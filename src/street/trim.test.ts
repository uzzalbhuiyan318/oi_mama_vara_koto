import { describe, expect, it } from 'vitest'
import { nearest, signedArea, type Pt, type Road } from './tiles'
import { clearOfRoads } from './trim'

const road = (pts: Pt[], width = 6.5): Road => ({ pts, width, kind: 'mid', oneway: 0 })
const house: Pt[] = [[0, 0], [10, 0], [10, 10], [0, 10]]
const area = (r: Pt[] | null) => (r ? Math.abs(signedArea(r)) : 0)
/** Closest that any wall comes to the middle of the road. */
const gap = (ring: Pt[], r: Road) => Math.min(...Array.from({ length: 200 }, (_, i) => nearest([-50 + i / 2, r.pts[0][1]], [...ring, ring[0]]).d))

describe('buildings beside roads', () => {
  it('leaves a building alone when the road has room', () => expect(clearOfRoads(house, [road([[-50, 20], [50, 20]])])).toEqual(house))
  it('trims a building that stands on the road', () => {
    const r = road([[-50, 9], [50, 9]])
    const left = clearOfRoads(house, [r])!
    expect(area(left)).toBeCloseTo(10 * (9 - 4.75), 1)
    expect(gap(left, r)).toBeGreaterThanOrEqual(4.7)
  })
  it('keeps the larger side of a building the road runs through', () => {
    const left = clearOfRoads([[0, 0], [30, 0], [30, 30], [0, 30]], [road([[-50, 8], [50, 8]])])!
    expect(Math.min(...left.map((p) => p[1]))).toBeCloseTo(12.75, 1)
  })
  it('drops what is too small to be a building', () => expect(clearOfRoads(house, [road([[-50, 5], [50, 5]])])).toBeNull())
  it('is not cut by a road that ends before it', () => expect(clearOfRoads(house, [road([[-50, 5], [-20, 5]])])).toEqual(house))
})

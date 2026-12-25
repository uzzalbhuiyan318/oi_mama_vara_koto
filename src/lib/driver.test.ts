import { describe, expect, it } from 'vitest'
import { Driver, type Step } from './driver'
import { bearing, distanceM, type LngLat } from './geo'

const A: LngLat = [90.3958, 23.7381]
const B: LngLat = [90.3958, 23.7371] // about 111 m south
const setup = (path: LngLat[] | null) => {
  const steps: Step[] = []
  let ends = 0
  const d = new Driver(A, 0, path, 0, () => null, (s) => steps.push(s), () => ends++)
  return { d, steps, run: (n: number) => { for (let i = 0; i < n; i++) d.tick() }, ends: () => ends }
}

describe('on-screen driving', () => {
  it('follows the route by itself and stops at the end', () => {
    const { d, run, ends } = setup([A, B])
    run(300)
    expect(distanceM(d.at, B)).toBeLessThan(1)
    expect(ends()).toBe(1)
    expect(d.speed).toBe(0)
  })
  it('stands still without a route until a key is pressed', () => {
    const { d, run } = setup(null)
    run(20)
    expect(d.at).toEqual(A)
    d.press('up', true)
    run(30)
    expect(bearing(A, d.at)).toBeCloseTo(0, 0)
    d.press('up', false)
    run(60)
    expect(d.speed).toBe(0)
  })
  it('steers right, and hands back to the route', () => {
    const { d, run } = setup([A, B])
    d.press('up', true)
    d.press('right', true)
    expect(d.auto).toBe(false)
    run(15)
    expect(d.heading).toBeGreaterThan(30)
    expect(d.heading).toBeLessThan(180)
    d.release()
    d.follow([A, B])
    run(5)
    expect(d.heading).toBeCloseTo(180)
  })
})

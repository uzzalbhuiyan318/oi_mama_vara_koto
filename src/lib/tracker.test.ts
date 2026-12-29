import { describe, expect, it } from 'vitest'
import { bearing, distanceM, formatDuration, pathLength, pointAlong, type LngLat } from './geo'
import { addFix, newTrack, type Fix, type Track } from './tracker'

const START: LngLat = [90.3958, 23.7381]
const north = (m: number): LngLat => [START[0], START[1] + m / 111195]
const fix = (m: number, s: number, acc = 10): Fix => ({ at: north(m), t: s * 1000, acc })
const run = (fixes: Fix[], t: Track = newTrack()) => fixes.reduce((a, f) => addFix(a, f)[0], t)

describe('geo', () => {
  it('measures distance and bearing', () => {
    expect(distanceM(START, north(1000))).toBeCloseTo(1000, 0)
    expect(bearing(START, north(100))).toBeCloseTo(0)
    expect(bearing(START, [90.4058, 23.7381])).toBeCloseTo(90, 1)
  })
  it('walks along a path and clamps at the end', () => {
    const path = [START, north(100), north(300)]
    expect(distanceM(START, pointAlong(path, 150).at)).toBeCloseTo(150, 0)
    expect(distanceM(START, pointAlong(path, 9999).at)).toBeCloseTo(300, 0)
    expect(pathLength(path)).toBeCloseTo(300, 0)
  })
  it('formats durations', () => {
    expect(formatDuration(65_000)).toBe('1:05')
    expect(formatDuration(3_725_000)).toBe('1:02:05')
  })
})

describe('tracker', () => {
  it('adds up a steady ride', () => {
    const t = run(Array.from({ length: 101 }, (_, i) => fix(i * 4, i)))
    expect(t.distance).toBeGreaterThan(390)
    expect(t.distance).toBeLessThanOrEqual(401)
    expect(t.speed).toBeCloseTo(4, 0)
  })
  it('adds nothing while waiting in traffic', () => {
    const t = run(Array.from({ length: 120 }, (_, i) => fix((i % 3) * 2, i, 12)))
    expect(t.distance).toBe(0)
    expect(t.speed).toBe(0)
  })
  it('ignores inaccurate readings', () => {
    const [t, r] = addFix(run([fix(0, 0)]), fix(500, 60, 200))
    expect(r).toBe('weak')
    expect(t.distance).toBe(0)
  })
  it('ignores one GPS jump and carries on', () => {
    const t = run([fix(0, 0), fix(10, 2), fix(2000, 3), ...Array.from({ length: 40 }, (_, i) => fix(20 + i * 5, 4 + i))])
    expect(t.distance).toBeGreaterThan(205)
    expect(t.distance).toBeLessThan(217)
  })
  it('re-anchors after a wrong first reading without counting the hop', () => {
    const t = run([fix(0, 0), ...Array.from({ length: 6 }, (_, i) => fix(5000 + i * 10, i + 1))])
    expect(t.distance).toBeGreaterThan(0)
    expect(t.distance).toBeLessThan(60)
  })
  it('continues after a gap in readings', () => {
    expect(run([fix(0, 0), fix(300, 90)]).distance).toBeCloseTo(300, 0)
  })
})

describe('a poor GPS signal', () => {
  /** Readings that wander like a phone between tall buildings: mostly the same error as a second ago. */
  function wander(speed: number, acc: number, seconds = 600) {
    let seed = 11
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const normal = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd())
    let [ex, ey] = [0, 0]
    const fixes = Array.from({ length: seconds }, (_, i): Fix => {
      const step = acc * 0.4 * Math.sqrt(1 - 0.9 ** 2)
      ;[ex, ey] = [0.9 * ex + step * normal(), 0.9 * ey + step * normal()]
      return { at: [START[0] + ex / 101_800, START[1] + (speed * i + ey) / 111_195], t: i * 1000, acc }
    })
    return run(fixes).distance
  }
  it('adds next to nothing while standing still', () => {
    expect(wander(0, 12)).toBeLessThan(60)
    expect(wander(0, 25)).toBeLessThan(120)
  })
  it('reads a ride nearly right', () => {
    for (const acc of [5, 12, 25]) {
      expect(wander(3.5, acc)).toBeGreaterThan(2094 * 0.96)
      expect(wander(3.5, acc)).toBeLessThan(2094 * 1.12)
    }
  })
  it('keeps up with a fast Bangla Tesla, and with one that stops and goes', () => {
    const fast = run(Array.from({ length: 120 }, (_, i) => fix(i * 12, i, 12)))
    expect(fast.distance).toBeGreaterThan(1428 * 0.97)
    let m = 0
    const jerky = run(Array.from({ length: 300 }, (_, i) => fix((m += i % 20 < 10 ? 8 : 0), i, 8)))
    expect(Math.abs(jerky.distance / m - 1)).toBeLessThan(0.05)
  })
  it('counts a slow ride in a jam', () => expect(wander(0.7, 10)).toBeGreaterThan(380))
})

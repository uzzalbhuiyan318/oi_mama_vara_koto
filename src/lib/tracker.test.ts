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
    const t = run([fix(0, 0), fix(10, 2), fix(2000, 3), fix(20, 4)])
    expect(t.distance).toBeCloseTo(20, 0)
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

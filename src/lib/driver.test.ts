import { describe, expect, it } from 'vitest'
import { Driver, GpsFollower, type Pose, type Step, type Streets } from './driver'
import { distanceM, type LngLat } from './geo'

const A: LngLat = [90.3958, 23.7381]
const off = (e: number, n: number): LngLat => [A[0] + e / (111195 * Math.cos((A[1] * Math.PI) / 180)), A[1] + n / 111195]
const open: Streets = { lane: () => null, kerb: () => null }
const turnOf = (a: number, b: number) => Math.abs(((b - a + 540) % 360) - 180)

function drive(m: { frame(dt: number): Pose }, seconds: number, each?: (p: Pose, i: number) => void) {
  const poses: Pose[] = []
  for (let i = 0; i < seconds * 60; i++) {
    const p = m.frame(1 / 60)
    poses.push(p)
    each?.(p, i)
  }
  return poses
}
/** Nothing may teleport, slide sideways or spin: this is what "moves like a vehicle" means. */
function expectSmooth(poses: Pose[]) {
  for (let i = 1; i < poses.length; i++) {
    const [a, b] = [poses[i - 1], poses[i]]
    expect(distanceM(a.at, b.at)).toBeLessThan(0.35)
    expect(turnOf(a.heading, b.heading)).toBeLessThan(3)
    expect(Math.abs(b.v - a.v)).toBeLessThan(0.1)
    expect(Math.abs(b.steer - a.steer)).toBeLessThan(0.04)
  }
}
const make = (path: LngLat[] | null, heading = 0) => {
  const steps: Step[] = []
  let ends = 0
  const d = new Driver(A, heading, 'rickshaw', path, 0, open, (s) => steps.push(s), () => ends++)
  return { d, steps, ends: () => ends }
}

describe('driving on screen', () => {
  it('takes a right-angle corner smoothly, slows for it, and stops at the end', () => {
    const { d, ends } = make([A, off(0, 60), off(60, 60)])
    const poses = drive(d, 50)
    expectSmooth(poses)
    expect(distanceM(poses.at(-1)!.at, off(60, 60))).toBeLessThan(4)
    expect(ends()).toBe(1)
    const corner = poses.filter((p) => distanceM(p.at, off(0, 60)) < 4)
    expect(Math.min(...corner.map((p) => p.v))).toBeLessThan(3.2)
    expect(Math.max(...poses.map((p) => p.v))).toBeCloseTo(4.2, 1)
    // stays close to the route all the way round
    for (const p of poses) expect(Math.min(...Array.from({ length: 121 }, (_, i) => distanceM(p.at, i < 61 ? off(0, i) : off(i - 60, 60))))).toBeLessThan(2.5)
  })
  it('gathers speed, coasts to a stop and can reverse', () => {
    const { d } = make(null)
    drive(d, 1)
    expect(d.at[1]).toBeCloseTo(A[1], 7)
    d.press('up', true)
    expect(drive(d, 1).at(-1)!.v).toBeLessThan(1.5)
    expect(drive(d, 6).at(-1)!.v).toBeCloseTo(5.6)
    d.press('up', false)
    expect(drive(d, 5).at(-1)!.v).toBe(0)
    d.press('down', true)
    expect(drive(d, 3).at(-1)!.v).toBeLessThan(0)
  })
  it('steers right only while moving, then returns to the route', () => {
    const { d } = make([A, off(0, 200)])
    d.press('right', true)
    expect(drive(d, 1).at(-1)!.heading).toBeCloseTo(0)
    d.press('up', true)
    const poses = drive(d, 2.5)
    expectSmooth(poses)
    expect(poses.at(-1)!.heading).toBeGreaterThan(15)
    expect(poses.at(-1)!.heading).toBeLessThan(180)
    d.release()
    d.follow([A, off(0, 200)])
    const back = drive(d, 25)
    expectSmooth(back)
    expect(d.offRoute()).toBeLessThan(0.5)
  })
  it('keeps ride time in step with the chosen pace', () => {
    const { d, steps } = make([A, off(0, 500)])
    d.pace = 4
    drive(d, 5)
    expect(steps.at(-1)!.t).toBeGreaterThan(19_000)
    expect(steps.at(-1)!.t).toBeLessThan(20_100)
  })
})

describe('following GPS', () => {
  it('moves smoothly through noisy positions once a second', () => {
    const g = new GpsFollower(A, 0, 'rickshaw', open)
    g.push(A, 0)
    const noise = [1.5, -2, 0.5, 2, -1, -1.5, 1]
    const poses = drive(g, 30, (_p, i) => {
      if (i % 60 === 59) g.push(off(noise[(i / 60) % 7 | 0], (i / 60) * 4), 0)
    })
    expectSmooth(poses)
    const last = distanceM(poses.at(-1)!.at, off(0, 119))
    expect(last).toBeLessThan(14)
    expect(poses.slice(600).every((p) => p.v > 1.5)).toBe(true)
  })
  it('keeps an even speed when positions are rare', () => {
    const g = new GpsFollower(A, 0, 'rickshaw', open)
    g.push(A, 0)
    const poses = drive(g, 48, (_p, i) => {
      if (i % 240 === 239) g.push(off(0, ((i + 1) / 240) * 14), 0) // 14 m every 4 s
    })
    expectSmooth(poses)
    const steady = poses.slice(1500, 2640).map((p) => p.v)
    expect(Math.min(...steady)).toBeGreaterThan(2)
    expect(Math.max(...steady)).toBeLessThan(5.5)
  })
  it('stops when positions stop, and jumps after a long gap', () => {
    const g = new GpsFollower(A, 0, 'rickshaw', open)
    g.push(A, 0)
    g.push(off(0, 12), 0)
    expect(drive(g, 12).at(-1)!.v).toBe(0)
    g.push(off(0, 400), 0)
    expect(distanceM(g.at, off(0, 400))).toBeLessThan(1)
  })
})

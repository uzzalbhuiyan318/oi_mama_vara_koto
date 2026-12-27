import { describe, expect, it } from 'vitest'
import { Driver, type Other, type Pose, type Streets } from './driver'
import { distanceM, type LngLat } from './geo'
import { plan, type Me, type Near } from './passing'

const me = (o: Partial<Me> = {}): Me => ({ v: 4.2, want: 4.2, push: 5.6, now: 0, left: 0.9, right: 3.9, half: 1.35, wide: 0.6, ...o })
const slow = (o: Partial<Near> = {}): Near => ({ ahead: 7, side: 0, v: 3, half: 1.35, wide: 0.6, ...o })

describe('overtaking', () => {
  it('keeps to its lane on a free road', () => {
    expect(plan(me(), [])).toEqual({ side: 0, speed: 4.2 })
    expect(plan(me(), [slow({ v: 6, ahead: 15 })]).side).toBe(0)
  })
  it('goes round a slower one on the right, and faster', () => {
    const p = plan(me(), [slow({ ahead: 6 })])
    expect(p.side).toBeGreaterThan(1.5)
    expect(p.speed).toBeGreaterThan(3)
  })
  it('waits behind while somebody is coming, or when the lane is too narrow', () => {
    const wait = plan(me(), [slow({ ahead: 4.5 }), { ahead: 30, side: 3, v: -7, half: 2, wide: 0.9 }])
    expect(wait.side).toBe(0)
    expect(wait.speed).toBeLessThan(4)
    expect(plan(me({ right: 0.8, left: 0.2 }), [slow()]).side).toBe(0)
  })
  it('does not cut in on the one it has just passed', () => {
    expect(plan(me({ now: 1.7 }), [slow({ ahead: -1 })]).side).toBeGreaterThan(1.5)
    expect(plan(me({ now: 1.7 }), [slow({ ahead: -6 })]).side).toBe(0)
  })
  it('does not pull out in front of a faster one from behind', () => {
    expect(plan(me(), [slow({ ahead: 5 }), { ahead: -8, side: 1.8, v: 8, half: 2, wide: 0.9 }]).side).toBe(0)
  })
})

const A: LngLat = [90.3958, 23.7381]
const K = 111195 * Math.cos((A[1] * Math.PI) / 180)
const off = (e: number, n: number): LngLat => [A[0] + e / K, A[1] + n / 111195]
const xy = (p: LngLat) => [(p[0] - A[0]) * K, (p[1] - A[1]) * 111195]

/** A straight road to the north, 9 m wide, with one rickshaw in front. */
function world(v: number, from = 14) {
  const other = { e: -2, n: from }
  const streets: Streets = {
    lane: (at, heading) => {
      const north = Math.cos((heading * Math.PI) / 180) > 0
      return { at: off(north ? -2 : 2, xy(at)[1]), heading: north ? 0 : 180, left: 1.8, right: 5.8 }
    },
    kerb: () => null,
    traffic: (): Other[] => [{ at: off(other.e, other.n), heading: 0, v, half: 1.35, wide: 0.6 }],
  }
  const run = (d: Driver, seconds: number) => {
    const poses: (Pose & { gap: number[] })[] = []
    for (let i = 0; i < seconds * 60; i++) {
      other.n += v / 60
      const p = d.frame(1 / 60)
      const [e, n] = xy(p.at)
      poses.push({ ...p, gap: [e - other.e, n + 0.8 - other.n] })
    }
    return poses
  }
  return { streets, run }
}
const touches = (g: number[]) => Math.abs(g[0]) < 1.05 && Math.abs(g[1]) < 2.4

describe('the rider among other vehicles', () => {
  for (const v of [3, 0]) {
    it(`auto drive passes one going ${v} m/s without touching it, then returns to the left`, () => {
      const { streets, run } = world(v)
      const d = new Driver(off(-2, 0), 0, 'rickshaw', [off(0, 0), off(0, 400)], 0, streets, () => {}, () => {})
      const poses = run(d, 45)
      expect(poses.at(-1)!.gap[1]).toBeGreaterThan(8)
      expect(poses.some((p) => touches(p.gap))).toBe(false)
      expect(xy(poses.at(-1)!.at)[0]).toBeCloseTo(-2, 0)
    })
  }
  it('passes by hand too, just by holding forward', () => {
    const { streets, run } = world(3)
    const d = new Driver(off(-2, 0), 0, 'rickshaw', null, 0, streets, () => {}, () => {})
    d.press('up', true)
    const poses = run(d, 30)
    expect(poses.at(-1)!.gap[1]).toBeGreaterThan(8)
    expect(poses.some((p) => touches(p.gap))).toBe(false)
    expect(distanceM(poses[0].at, poses.at(-1)!.at)).toBeGreaterThan(120)
  })
})

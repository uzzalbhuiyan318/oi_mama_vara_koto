import { nearest, type Pt, type Road } from './tiles'
import type { Seen } from './traffic'

/*
 * How people on foot move: along the edge of the road, not on it. They look before crossing a side road,
 * step aside for a vehicle that comes close, and can never be in the same place as one.
 */

export const GIRTH = 0.24 // half the width of a person
const SIDE_STEP = 1.9 // m/s, one quick step
const LOOK_EVERY = 0.2 // seconds

export interface Walker {
  road: Road | null
  i: number
  along: number
  dir: 1 | -1
  side: 1 | -1
  out: number
  pace: number // m/s they like to walk, 0 for someone standing about
  v: number
  /** How far they have stepped aside from their own line. */
  push: Pt
  at: Pt
  face: Pt
  /** On the tarmac of a road they are crossing. */
  crossing: boolean
  waiting: number
  look: number
}

export const newWalker = (pace: number): Walker => ({ road: null, i: 1, along: 0, dir: 1, side: 1, out: 0, pace, v: pace, push: [0, 0], at: [0, 0], face: [0, -1], crossing: false, waiting: 0, look: 0 })

/** The spot on their line `more` metres further on, or null past its end. Moves them there when `keep` is set. */
export function lineAt(w: Walker, more = 0, keep = false): { p: Pt; d: Pt } | null {
  const pts = w.road!.pts
  let [i, along] = [w.i, w.along + more * w.dir]
  for (;;) {
    const [a, b] = [pts[i - 1], pts[i]]
    if (!a || !b) return null
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (along < 0) {
      if (--i < 1) return null
      along += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    } else if (along > l) {
      along -= l
      if (++i >= pts.length) return null
    } else {
      if (keep) [w.i, w.along] = [i, along]
      const d: Pt = [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)]
      const o = w.side * w.out
      return { p: [a[0] + d[0] * along - d[1] * o, a[1] + d[1] * along + d[0] * o], d: [d[0] * w.dir, d[1] * w.dir] }
    }
  }
}

/** The road, other than their own, whose tarmac covers this spot. */
const tarmac = (p: Pt, own: Road, roads: Road[]) => roads.find((r) => r !== own && nearest(p, r.pts).d < r.width / 2 + 0.1)

/** Is somebody about to drive through this spot? */
const danger = (p: Pt, cars: Seen[], width: number) =>
  cars.some((c) => {
    if (c.v < 0.3) return false
    const [dx, dz] = [p[0] - c.at[0], p[1] - c.at[1]]
    const ahead = dx * c.d[0] + dz * c.d[1]
    return ahead > -c.half - 0.5 && ahead < c.half + 3 + c.v * 4 && Math.abs(dz * c.d[0] - dx * c.d[1]) < width / 2 + c.wide + 1
  })

/** Puts them back outside every vehicle. Returns true when they had to give way. */
function keepOff(w: Walker, p: Pt, cars: Seen[], dt: number): boolean {
  let gave = false
  for (const c of cars) {
    let [x, z] = [p[0] + w.push[0], p[1] + w.push[1]]
    const [dx, dz] = [x - c.at[0], z - c.at[1]]
    if (Math.abs(dx) + Math.abs(dz) > 14) continue
    const ahead = dx * c.d[0] + dz * c.d[1]
    const right = dz * c.d[0] - dx * c.d[1]
    const [long, wide] = [c.half + GIRTH, c.wide + GIRTH]
    const s = right < 0 ? -1 : 1
    let [forth, over] = [0, 0]
    // It is coming at me: step out of its way in good time.
    if (c.v > 0.4 && ahead > -long && ahead < long + 0.6 + c.v * 1.3 && Math.abs(right) < wide + 0.12) over = Math.min(SIDE_STEP * dt, wide + 0.12 - Math.abs(right))
    const [inLong, inWide] = [long - Math.abs(ahead), wide - Math.abs(right) - over]
    if (inLong > 0 && inWide > 0) {
      if (inWide <= inLong || c.v > 0.4) over += inWide
      else forth = inLong * Math.sign(ahead || 1)
    }
    if (!over && !forth) continue
    gave = true
    x += c.d[0] * forth - c.d[1] * over * s
    z += c.d[1] * forth + c.d[0] * over * s
    w.push = [x - p[0], z - p[1]]
  }
  return gave
}

/** One step in time. False when their way ends here. */
export function step(w: Walker, dt: number, roads: Road[], cars: Seen[]): boolean {
  const own = w.road!
  w.look -= dt
  if (w.look <= 0) {
    w.look = LOOK_EVERY
    const here = lineAt(w)
    w.crossing = !!here && !!tarmac(here.p, own, roads)
    const next = lineAt(w, 0.7)
    const into = !w.crossing && next && tarmac(next.p, own, roads)
    w.waiting = into && danger(next.p, cars, into.width) ? w.waiting + LOOK_EVERY : 0
    if (w.waiting > 12) {
      // Too busy: turn round and walk back.
      w.dir = w.dir > 0 ? -1 : 1
      w.waiting = 0
    }
  }
  const want = w.waiting ? 0 : w.pace * (w.crossing ? 1.35 : 1)
  w.v += Math.max(-4 * dt, Math.min(2.5 * dt, want - w.v))
  if (w.waiting) w.v = 0
  const [seg, before] = [w.i, lineAt(w)]
  const line = lineAt(w, w.v * dt, true)
  if (!line) return false
  if (w.i !== seg && before) {
    // On a bend the edge of the road breaks off and starts again elsewhere: walk that gap, do not jump it.
    const [x, z] = [before.p[0] - line.p[0], before.p[1] - line.p[1]]
    if (Math.hypot(x, z) > w.v * dt + 0.05) w.push = [w.push[0] + x, w.push[1] + z]
  }
  // Back to their own line, unless that means walking into someone.
  const far = Math.hypot(...w.push)
  if (far) {
    const back = Math.max(0, far - 1.1 * dt) / far
    const was = w.push
    w.push = [was[0] * back, was[1] * back]
    const at: Pt = [line.p[0] + w.push[0], line.p[1] + w.push[1]]
    const near = cars.some((c) => {
      const [dx, dz] = [at[0] - c.at[0], at[1] - c.at[1]]
      const ahead = dx * c.d[0] + dz * c.d[1]
      return ahead > -c.half - GIRTH - 0.1 && ahead < c.half + GIRTH + 0.6 + Math.max(0, c.v) * 1.3 && Math.abs(dz * c.d[0] - dx * c.d[1]) < c.wide + GIRTH + 0.15
    })
    if (near) w.push = was
  }
  if (keepOff(w, line.p, cars, dt)) keepOff(w, line.p, cars, 0) // two vehicles side by side
  w.at = [line.p[0] + w.push[0], line.p[1] + w.push[1]]
  w.face = line.d
  return Math.hypot(...w.push) < 11 // carried along by something: gone from the picture sooner than dragged
}

/** People crossing, for the drivers: each takes up the ground of their next step too. */
export const inTheWay = (all: Walker[]): Seen[] =>
  all.filter((w) => w.road && w.crossing).map((w) => ({ at: [w.at[0] + w.face[0] * 0.5, w.at[1] + w.face[1] * 0.5], d: w.face, v: 0, half: 0.7, wide: 0.7 }))

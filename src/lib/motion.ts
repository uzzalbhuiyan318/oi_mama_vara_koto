import type { VehicleType } from './geo'

/* How a three-wheeler moves: it can only go where its wheels point, and it needs time to speed up, slow down and turn. */

export type Vec = [number, number]

export interface Spec {
  cruise: number // m/s on a clear road
  top: number
  accel: number // m/s²
  brake: number
  wheelbase: number // m between front and rear axles
}

export const SPECS: Record<VehicleType, Spec> = {
  rickshaw: { cruise: 4.2, top: 5.6, accel: 1.1, brake: 3, wheelbase: 1.8 },
  tesla: { cruise: 6.4, top: 9.2, accel: 1.7, brake: 4, wheelbase: 1.9 },
}

const MAX_STEER = 0.72 // about 41°
const STEER_RATE = 1.7 // how fast the handlebar turns, rad/s
const SIDE_GRIP = 2.2 // m/s² of sideways push a rider would accept

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class Body {
  v = 0
  steer = 0
  /** Position of the rear axle, metres: +x east, +z south. Heading in radians, clockwise from north. */
  constructor(public p: Vec, public heading: number, readonly spec: Spec) {}

  forward = (): Vec => [Math.sin(this.heading), -Math.cos(this.heading)]

  /** Sharpest steering that stays comfortable at this speed. */
  steerLimit(v = this.v) {
    return Math.min(MAX_STEER, Math.atan((SIDE_GRIP * this.spec.wheelbase) / Math.max(0.5, v * v)))
  }

  /** Steering that brings the vehicle in a smooth arc to a point ahead. */
  steerTo(target: Vec): number {
    const [dx, dz] = [target[0] - this.p[0], target[1] - this.p[1]]
    const d = Math.hypot(dx, dz)
    if (d < 0.3) return 0
    const off = wrap(Math.atan2(dx, -dz) - this.heading)
    if (Math.abs(off) > 1.4) return Math.sign(off) * MAX_STEER
    return Math.atan((2 * this.spec.wheelbase * Math.sin(off)) / d)
  }

  step(dt: number, wantV: number, wantSteer: number, brakeHard = false) {
    const { accel, brake, wheelbase } = this.spec
    const slowing = Math.abs(wantV) < Math.abs(this.v) || wantV * this.v < 0
    const rate = slowing ? (brakeHard ? brake : brake * 0.55) : accel
    this.v += clamp(wantV - this.v, -rate * dt, rate * dt)
    const limit = this.steerLimit()
    this.steer += clamp(clamp(wantSteer, -limit, limit) - this.steer, -STEER_RATE * dt, STEER_RATE * dt)
    this.heading = wrap(this.heading + ((this.v * Math.tan(this.steer)) / wheelbase) * dt)
    const [fx, fz] = this.forward()
    this.p = [this.p[0] + fx * this.v * dt, this.p[1] + fz * this.v * dt]
  }
}

/** A line to drive along, measured from its start. */
export class Track2D {
  readonly at: number[] = [0]
  constructor(readonly pts: Vec[]) {
    for (let i = 1; i < pts.length; i++) this.at.push(this.at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  }
  get length() {
    return this.at[this.at.length - 1]
  }
  point(s: number): { p: Vec; heading: number } {
    const { pts, at } = this
    let i = 1
    while (i < pts.length - 1 && at[i] < s) i++
    if (pts.length < 2) return { p: pts[0], heading: 0 }
    const [a, b] = [pts[i - 1], pts[i]]
    const f = clamp((s - at[i - 1]) / (at[i] - at[i - 1] || 1), 0, 1)
    return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }
  }
  /** Closest spot to p between two distances, so a route that crosses itself does not confuse us. */
  closest(p: Vec, from = 0, to = Infinity): { s: number; d: number } {
    let best = { s: from, d: Infinity }
    for (let i = 1; i < this.pts.length; i++) {
      if (this.at[i] < from || this.at[i - 1] > to) continue
      const [a, b] = [this.pts[i - 1], this.pts[i]]
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const len2 = dx * dx + dz * dz
      const f = len2 ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2, 0, 1) : 0
      const d = Math.hypot(p[0] - a[0] - dx * f, p[1] - a[1] - dz * f)
      if (d < best.d) best = { s: clamp(this.at[i - 1] + Math.sqrt(len2) * f, from, to), d }
    }
    return best
  }
}

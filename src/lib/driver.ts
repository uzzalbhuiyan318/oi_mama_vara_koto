import { Local } from '../street/tiles'
import type { LngLat, VehicleType } from './geo'
import { behind, plan, type Me, type Near } from './passing'
import { Body, SPECS, Track2D, wrap, type Vec } from './motion'

/* Two ways to move the same vehicle: driven on screen, or led by GPS. Both run once per drawn frame. */

export interface Controls { up: boolean; down: boolean; left: boolean; right: boolean }
export interface Pose { at: LngLat; heading: number; v: number; steer: number; rolled: number; /** How many times faster than real time. */ pace?: number }
export interface Mover { frame(dt: number): Pose }
export interface Step { at: LngLat; heading: number; speed: number; t: number; auto: boolean }

/** What the vehicle knows about the street. Both return null where no road is mapped. */
export interface Streets {
  /** The lane to use for this position and direction. */
  lane(at: LngLat, heading: number, reach: number): Lane | null
  /** The nearest allowed position, when this one is over the kerb. */
  kerb(at: LngLat): LngLat | null
  /** The other vehicles around. */
  traffic?(): Other[]
}
/** `left` and `right`: how far the vehicle may move over and still be on the road. */
/** `along` is the direction of the road itself, whichever way is closer to the vehicle's. */
export interface Lane { at: LngLat; heading: number; left?: number; right?: number; along?: number }
export interface Other { at: LngLat; heading: number; v: number; half: number; wide: number }

export const PACES = [1, 2, 4]
const MAX_STEP = 1 / 50
const REPORT_MS = 200
const DEG = 180 / Math.PI
const [HALF, WIDE] = [1.35, 0.6] // half the length and width of a rickshaw
const MIDDLE = 0.8 // its middle is this far in front of the rear axle

const steps = (dt: number, fn: (h: number) => void) => {
  const n = Math.max(1, Math.ceil(dt / MAX_STEP))
  for (let i = 0; i < n; i++) fn(dt / n)
}

abstract class Vehicle implements Mover {
  protected body: Body
  protected local: Local
  constructor(at: LngLat, headingDeg: number, kind: VehicleType, protected streets: Streets) {
    this.local = new Local(at)
    this.body = new Body([0, 0], headingDeg / DEG, SPECS[kind])
  }
  get at() {
    return this.local.toLngLat(this.body.p)
  }
  get heading() {
    return (this.body.heading * DEG + 360) % 360
  }
  protected lane(p: Vec, heading: number, reach: number): { p: Vec; heading: number; left: number; right: number } | null {
    const l = this.streets.lane(this.local.toLngLat(p), (heading * DEG + 360) % 360, reach)
    return l && { p: this.local.fromLngLat(l.at), heading: l.heading / DEG, left: l.left ?? 0, right: l.right ?? 0 }
  }

  private others: Near[] = []
  private here: { left: number; right: number; now: number; r: Vec } | null = null

  /** Looks around once per picture; in between, everyone is assumed to keep going. */
  private look() {
    const b = this.body
    this.others = []
    this.here = null
    const seen = this.streets.traffic?.()
    if (!seen) return
    const lane = this.lane(b.p, b.heading, 9)
    if (!lane || Math.abs(wrap(lane.heading - b.heading)) > 1.2) return
    const f: Vec = [Math.sin(lane.heading), -Math.cos(lane.heading)]
    const r: Vec = [-f[1], f[0]]
    const [fx, fz] = b.forward()
    const me: Vec = [b.p[0] + fx * MIDDLE, b.p[1] + fz * MIDDLE]
    this.here = { left: lane.left, right: lane.right, now: (b.p[0] - lane.p[0]) * r[0] + (b.p[1] - lane.p[1]) * r[1], r }
    for (const o of seen) {
      const p = this.local.fromLngLat(o.at)
      const [dx, dz] = [p[0] - me[0], p[1] - me[1]]
      if (Math.hypot(dx, dz) > 50) continue
      const along = Math.cos(o.heading / DEG - lane.heading)
      let side = (p[0] - lane.p[0]) * r[0] + (p[1] - lane.p[1]) * r[1]
      if (Math.abs(along) > 0.5 && Math.hypot(dx, dz) > 6) {
        // On a bend, measure from the lane where they are, not from a straight line ahead of me.
        const there = this.lane(p, lane.heading, 9)
        if (there) side = (p[0] - there.p[0]) * Math.cos(there.heading) + (p[1] - there.p[1]) * Math.sin(there.heading)
      }
      this.others.push({ ahead: dx * f[0] + dz * f[1], side, v: o.v * along, half: o.half, wide: o.wide })
    }
  }

  private me(want: number, push: number): Me {
    const { left, right, now } = this.here!
    return { v: this.body.v, want, push, now, left, right, half: HALF, wide: WIDE }
  }
  /** Room beside the lane and a safe speed, going round slower traffic. */
  protected pass(want: number, push: number): { shift: Vec; side: number; speed: number } | null {
    if (!this.here || !this.others.length) return null
    const { side, speed } = plan(this.me(want, push), this.others)
    return { side, speed, shift: [this.here.r[0] * side, this.here.r[1] * side] }
  }
  protected keepBehind(want: number): number {
    return this.here && this.others.length ? Math.min(want, behind(this.me(want, want), this.others)) : want
  }
  /** Two vehicles cannot be in one place: slide apart when they touch. */
  protected nudge(dt: number) {
    if (!this.here) return
    const { now, r } = this.here
    for (const o of this.others) {
      const d = now - o.side
      if (Math.abs(o.ahead) > HALF + o.half - 0.2 || Math.abs(d) > WIDE + o.wide) continue
      const by = (d < 0 ? -1 : 1) * Math.min(0.9 * dt, WIDE + o.wide - Math.abs(d))
      this.body.p = [this.body.p[0] + r[0] * by, this.body.p[1] + r[1] * by]
    }
  }
  protected abstract advance(dt: number): void
  frame(dt: number): Pose {
    let rolled = 0
    this.look()
    steps(dt, (h) => {
      this.advance(h)
      for (const o of this.others) o.ahead += (o.v - this.body.v) * h
      rolled += this.body.v * h
    })
    return { at: this.at, heading: this.heading, v: this.body.v, steer: this.body.steer, rolled }
  }
}

/** Follows the route by itself, or is steered with keys and buttons. */
export class Driver extends Vehicle {
  controls: Controls = { up: false, down: false, left: false, right: false }
  auto: boolean
  pace = 1
  private route: Track2D | null = null
  private along = 0
  private shift: Vec = [0, 0]
  private sinceReport = 0
  private t: number
  private done = false
  /** Seconds spent against a kerb, and the direction taken to get away from it. */
  private blocked = 0
  private away: number | null = null

  constructor(at: LngLat, headingDeg: number, kind: VehicleType, path: LngLat[] | null, startedAt: number, streets: Streets, private onStep: (s: Step) => void, private onRouteEnd: () => void) {
    super(at, headingDeg, kind, streets)
    this.t = startedAt
    this.auto = false
    if (path) this.follow(path)
  }

  press(k: keyof Controls, on: boolean) {
    this.controls[k] = on
    if (on) this.auto = false
  }

  release() {
    this.controls = { up: false, down: false, left: false, right: false }
  }

  follow(path: LngLat[]) {
    this.route = new Track2D(path.map(this.local.fromLngLat))
    this.along = this.route.closest(this.body.p).s
    this.auto = true
  }

  offRoute = () => this.route?.closest(this.body.p).d ?? Infinity

  frame(dt: number): Pose {
    const pose = { ...super.frame(dt * this.pace), pace: this.pace }
    this.t += dt * 1000 * this.pace
    this.sinceReport += dt * 1000
    if (this.sinceReport >= REPORT_MS) {
      this.sinceReport = 0
      this.onStep({ at: pose.at, heading: pose.heading, speed: Math.abs(pose.v), t: this.t, auto: this.auto })
    }
    if (this.done) {
      this.done = false
      this.auto = false
      this.onRouteEnd()
    }
    return pose
  }

  protected advance(dt: number) {
    if (this.auto && this.route) this.followRoute(dt, this.route)
    else this.steerByHand(dt)
  }

  private followRoute(dt: number, route: Track2D) {
    const b = this.body
    this.along = route.closest(b.p, this.along, this.along + 25).s
    const left = route.length - this.along
    if (left < 1.5) {
      this.done = true
      return b.step(dt, 0, 0, true)
    }
    const ahead = Math.min(9, 3 + b.v * 0.8)
    const aim = route.point(this.along + ahead)
    // Drive in the left lane instead of on the middle of the road.
    const lane = this.lane(aim.p, aim.heading, 6)
    const room = left > 25 ? this.pass(b.spec.cruise, b.spec.top) : null
    const want: Vec = lane && left > 12 ? [lane.p[0] - aim.p[0], lane.p[1] - aim.p[1]] : [0, 0]
    const k = 1 - Math.exp(-dt / 0.9)
    if (room) want.forEach((_, i) => (want[i] += room.shift[i]))
    this.shift = [this.shift[0] + (want[0] - this.shift[0]) * k, this.shift[1] + (want[1] - this.shift[1]) * k]

    // Slow down for the sharpest bend coming up, and to stop at the end.
    let speed = Math.min(room ? room.speed : this.keepBehind(b.spec.cruise), 0.6 + Math.sqrt(2 * left))
    for (const d of [2, 6, 11, 17]) {
      const bend = Math.abs(wrap(route.point(this.along + d + 4).heading - route.point(this.along + d - 3).heading))
      const inBend = Math.sqrt(9 / Math.max(0.05, bend))
      speed = Math.min(speed, Math.sqrt(Math.max(1.7, inBend) ** 2 + 2 * 1.2 * Math.max(0, d - 3)))
    }
    b.step(dt, speed, b.steerTo([aim.p[0] + this.shift[0], aim.p[1] + this.shift[1]]))
  }

  /** Along the road we ran into: the way the route goes, or else the easier turn. */
  private wayOut(): number | null {
    const b = this.body
    // Ask for a road that lies across: the one that ends here fits our direction, but leads nowhere.
    const l = this.streets.lane(this.at, (this.heading + 90) % 360, 14)
    if (l?.along === undefined || Math.abs(Math.sin(l.along / DEG - b.heading)) < 0.3) return null
    // It must be the road we stand on, not one behind a wall at the end of a blind goli.
    const [left, right] = [l.left ?? 0, l.right ?? 0]
    const [h, at] = [l.heading / DEG, this.local.fromLngLat(l.at)]
    const middle: Vec = [at[0] + (Math.cos(h) * (right - left)) / 2, at[1] + (Math.sin(h) * (right - left)) / 2]
    if (Math.hypot(middle[0] - b.p[0], middle[1] - b.p[1]) > (left + right) / 2 + 1.8) return null
    const road = l.along / DEG + (Math.cos(l.along / DEG - b.heading) < -0.05 ? Math.PI : 0) // the easier turn
    const near = this.route?.closest(b.p)
    if (!near || near.d > 15) return road
    const to = this.route!.point(near.s + 12).p
    const way = Math.atan2(to[0] - b.p[0], -(to[1] - b.p[1]))
    return Math.cos(way - road) < 0 ? wrap(road + Math.PI) : road
  }

  private steerByHand(dt: number) {
    const b = this.body
    const { up, down, left, right } = this.controls
    let want = up && !down ? b.spec.top : down && b.v < 0.2 ? -1.4 : 0
    const turn = Number(right) - Number(left)
    let steer = turn * b.steerLimit(Math.max(b.v, 2.2))
    if (turn || want <= 0 || (this.away !== null && Math.abs(wrap(this.away - b.heading)) < 0.35)) this.away = null
    if (this.away !== null) {
      // The road ends in another one: take the turn, slowly.
      steer = Math.sign(wrap(this.away - b.heading)) * b.steerLimit(1)
      want = this.keepBehind(2.2)
    } else if (!turn && b.v > 0.6) {
      // Hands off the turn keys: settle into the lane of the road we are on.
      const lane = this.lane(b.p, b.heading, 9)
      if (lane) {
        const d = 5 + b.v
        const room = want > 0 ? this.pass(want, want) : null
        const [sx, sz] = room?.shift ?? [0, 0]
        steer = b.steerTo([lane.p[0] + sx + Math.sin(lane.heading) * d, lane.p[1] + sz - Math.cos(lane.heading) * d])
        if (room) want = room.speed
      }
    } else if (want > 0) want = this.keepBehind(want)
    b.step(dt, want, steer, down)
    if (b.v) this.nudge(dt)
    if (!b.v) return
    const kerb = this.streets.kerb(this.at)
    this.blocked = kerb ? this.blocked : Math.max(0, this.blocked - dt)
    if (kerb) {
      // Slide along the kerb. From further away, for example a start inside a building, drift back to the road.
      const k = this.local.fromLngLat(kerb)
      const [dx, dz] = [k[0] - b.p[0], k[1] - b.p[1]]
      const [fx, fz] = b.forward()
      const against = -(dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1)
      this.blocked = against > 0.6 ? this.blocked + dt : 0
      if (this.blocked > 0.35 && !turn && up && this.away === null) {
        this.away = this.wayOut()
        if (this.away === null) return void (b.v = 0) // a dead end: stop, the wheels do not spin in place
      }
      const part = Math.min(1, (Math.abs(b.v) * dt + 0.01) / Math.hypot(dx, dz))
      b.p = [b.p[0] + dx * part, b.p[1] + dz * part]
      b.v *= 1 - Math.min(1, 0.8 * dt) // scraping costs speed
    }
  }
}

/** Phones report a position about once a second. This drives smoothly through those positions, slightly behind them. */
export class GpsFollower extends Vehicle {
  private crumbs: Vec[] = []
  private started = false
  private turned = false
  private every = 1.2 // seconds between positions
  private age = 0
  private far = 90
  private jump = 60
  private shift: Vec = [0, 0]

  /** `slow` is for watching someone else's ride: a batch of positions every that many seconds. */
  constructor(at: LngLat, headingDeg: number, vehicle: VehicleType, streets: Streets, private slow = 0) {
    super(at, headingDeg, vehicle, streets)
    if (slow) [this.every, this.far, this.jump] = [slow, 450, 200]
  }

  push(at: LngLat, headingDeg: number) {
    const raw = this.local.fromLngLat(at)
    const p = this.lane(raw, headingDeg / DEG, 18)?.p ?? raw
    const from = this.crumbs.at(-1) ?? this.body.p
    const gap = Math.hypot(p[0] - from[0], p[1] - from[1])
    // The first position, or one after a long silence: appear there instead of racing across the city.
    if (!this.started || gap > this.jump) {
      this.started = true
      this.body.p = p
      this.body.v = 0
      this.crumbs = []
      this.age = 0
      return
    }
    if (gap < 1) return
    if (!this.turned) {
      // Only now is the direction of travel known. Small corrections are steered like any other.
      this.turned = true
      const h = Math.atan2(p[0] - from[0], -(p[1] - from[1]))
      if (Math.abs(wrap(h - this.body.heading)) > 1) this.body.heading = h
    }
    if (!this.slow && this.age < 8) this.every += (Math.max(0.8, this.age) - this.every) * 0.5
    this.age = 0
    this.crumbs.push(p)
  }

  protected advance(dt: number) {
    const b = this.body
    this.age += dt
    const [fx, fz] = b.forward()
    while (this.crumbs.length) {
      const [dx, dz] = [this.crumbs[0][0] - b.p[0], this.crumbs[0][1] - b.p[1]]
      const d = Math.hypot(dx, dz)
      const behind = dx * fx + dz * fz < 0
      if (d < 2 || (behind && d < (this.crumbs.length > 1 ? 9 : 5))) this.crumbs.shift()
      else break
    }
    if (!this.crumbs.length) return b.step(dt, 0, 0)
    const line = new Track2D([b.p, ...this.crumbs])
    if (line.length > this.far) {
      // Far behind, for example after the screen was off.
      b.p = this.crumbs.pop()!
      this.crumbs = []
      return
    }
    // Spread the distance over the time until the next position, so the speed stays even.
    const want = Math.min(17, line.length / Math.max(1, this.every * 1.3 - this.age))
    const rate = want > b.v ? 3.5 : 4.5
    b.v += Math.max(-rate * dt, Math.min(rate * dt, want - b.v))
    // The position decides how fast; traffic in the picture only decides which side to go round.
    const round = b.v > 1 ? this.pass(b.v, b.v + 1)?.shift ?? [0, 0] : [0, 0]
    const k = 1 - Math.exp(-dt / 0.9)
    this.shift = [this.shift[0] + (round[0] - this.shift[0]) * k, this.shift[1] + (round[1] - this.shift[1]) * k]
    const to = line.point(Math.min(line.length, 3 + b.v * 0.7)).p
    b.step(dt, b.v, b.steerTo([to[0] + this.shift[0], to[1] + this.shift[1]]))
  }
}

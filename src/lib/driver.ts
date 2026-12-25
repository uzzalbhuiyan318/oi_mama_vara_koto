import { alongPath, pathLength, pointAlong, type LngLat } from './geo'

/* Moves the vehicle without GPS: along the route by itself, or steered with keys and buttons. */

export interface Controls { up: boolean; down: boolean; left: boolean; right: boolean }
export interface Step { at: LngLat; heading: number; speed: number; t: number; auto: boolean }
/** Keeps a steered vehicle on the street. Returns null where no road is known. */
export type Guide = (at: LngLat, heading: number, steering: boolean) => { at: LngLat; heading: number } | null

export const TICK_MS = 100
export const PACES = [1, 3, 5]
const CRUISE = 4.2 // 15 km/h
const FULL = 5.6 // 20 km/h
const TURN = 75 // degrees a second

export class Driver {
  controls: Controls = { up: false, down: false, left: false, right: false }
  auto: boolean
  pace = 3
  speed = 0
  private along = 0
  private timer: ReturnType<typeof setInterval> | undefined

  constructor(
    public at: LngLat, public heading: number, private path: LngLat[] | null, private t: number,
    private guide: Guide, private onStep: (s: Step) => void, private onRouteEnd: () => void,
  ) {
    this.auto = !!path
    if (path) this.along = alongPath(path, at).along
  }

  start() {
    let last = performance.now()
    this.timer = setInterval(() => {
      // Measure the real gap, so a busy phone does not slow the ride down.
      const now = performance.now()
      this.tick(Math.min(500, now - last))
      last = now
    }, TICK_MS)
  }

  stop() {
    clearInterval(this.timer)
  }

  press(k: keyof Controls, on: boolean) {
    this.controls[k] = on
    if (on) this.auto = false
  }

  release() {
    this.controls = { up: false, down: false, left: false, right: false }
  }

  follow(path: LngLat[]) {
    this.path = path
    this.along = alongPath(path, this.at).along
    this.auto = true
  }

  offRoute = () => (this.path ? alongPath(this.path, this.at).d : Infinity)

  tick(ms = TICK_MS) {
    const real = ms / 1000
    const { up, down, left, right } = this.controls
    const want = this.auto ? CRUISE : up && !down ? FULL : 0
    this.speed += (want - this.speed) * (1 - Math.exp(-real / (down ? 0.2 : 0.5)))
    if (this.speed < 0.05) this.speed = 0
    const metres = this.speed * real * this.pace
    this.t += ms * this.pace

    let ended = false
    if (this.auto && this.path) {
      this.along += metres
      const p = pointAlong(this.path, this.along)
      this.at = p.at
      this.heading = p.heading
      ended = this.along >= pathLength(this.path)
    } else if (metres > 0) {
      const turning = Number(right) - Number(left)
      this.heading = (this.heading + turning * TURN * real * Math.min(1, this.speed / 2) + 360) % 360
      const h = (this.heading * Math.PI) / 180
      const north = 1 / 111195
      this.at = [this.at[0] + (Math.sin(h) * metres * north) / Math.cos((this.at[1] * Math.PI) / 180), this.at[1] + Math.cos(h) * metres * north]
      const g = this.guide(this.at, this.heading, turning !== 0)
      if (g) {
        this.at = g.at
        this.heading = (g.heading + 360) % 360
      }
    }
    this.onStep({ at: this.at, heading: this.heading, speed: this.speed, t: this.t, auto: this.auto })
    if (ended) {
      this.speed = 0
      this.auto = false
      this.onRouteEnd()
    }
  }
}

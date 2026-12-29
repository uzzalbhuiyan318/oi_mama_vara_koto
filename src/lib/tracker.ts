import { bearing, distanceM, type LngLat } from './geo'

/** Where the rider most likely is, given all readings so far: position, speed east and north (m/s), and how sure that is. */
interface Smooth { at: LngLat; v: [number, number]; p: [number, number, number]; t: number }

export interface Fix { at: LngLat; t: number; acc: number; speed?: number | null }

/** Plain data, so an unfinished ride can be saved and resumed as JSON. */
export interface Track {
  path: LngLat[]
  /** GPS accuracy at each point of the path. */
  accuracy?: number[]
  distance: number
  speed: number
  heading: number
  last: Fix | null
  jumps: number
  smooth?: Smooth
}

export type FixResult = 'moved' | 'still' | 'weak' | 'jump'

export const MAX_ACCURACY_M = 60
/** Nothing on three wheels does 72 km/h: a faster hop is a GPS error. */
export const MAX_SPEED_MS = 20
const JUMPS_BEFORE_REANCHOR = 4

export const newTrack = (): Track => ({ path: [], distance: 0, speed: 0, heading: 0, last: null, jumps: 0, accuracy: [] })

const PUSH = 0.5 // how hard a three-wheeler speeds up or brakes, m/s²

/** A reading is only roughly right. Weighs it against where the ride was heading (a Kalman filter), which takes out most of the zigzag. */
function smoothen(s: Smooth | undefined, fix: Fix): Smooth {
  const noise = Math.max(0.1, fix.acc * 0.5) ** 2
  if (!s) return { at: fix.at, v: [0, 0], p: [noise, 0, 9], t: fix.t }
  const dt = (fix.t - s.t) / 1000
  const q = PUSH ** 2
  const [a, b, c] = [s.p[0] + 2 * dt * s.p[1] + dt * dt * s.p[2] + (q * dt ** 4) / 4, s.p[1] + dt * s.p[2] + (q * dt ** 3) / 2, s.p[2] + q * dt * dt]
  const [k, kv] = [a / (a + noise), b / (a + noise)]
  const [mx, my] = [111_320 * Math.cos((fix.at[1] * Math.PI) / 180), 111_195]
  const off = [(fix.at[0] - s.at[0]) * mx - s.v[0] * dt, (fix.at[1] - s.at[1]) * my - s.v[1] * dt]
  return {
    at: [s.at[0] + (s.v[0] * dt + k * off[0]) / mx, s.at[1] + (s.v[1] * dt + k * off[1]) / my],
    v: [s.v[0] + kv * off[0], s.v[1] + kv * off[1]],
    p: [(1 - k) * a, (1 - k) * b, c - kv * b],
    t: fix.t,
  }
}

/** Folds one GPS reading into the track, dropping noise that would inflate the distance. */
export function addFix(t: Track, fix: Fix): [Track, FixResult] {
  if (fix.acc > MAX_ACCURACY_M) return [t, 'weak']
  if (!t.last) return [{ ...t, path: [...t.path, fix.at], accuracy: [fix.acc], last: fix, smooth: smoothen(undefined, fix) }, 'moved']

  const dt = (fix.t - t.last.t) / 1000
  if (dt <= 0) return [t, 'still']
  if (Math.max(0, distanceM(t.last.at, fix.at) - fix.acc) / dt > MAX_SPEED_MS) {
    // Repeated agreement on a far-away spot means the anchor was wrong. Move there without counting the hop.
    if (t.jumps + 1 >= JUMPS_BEFORE_REANCHOR) {
      return [{ ...t, path: [...t.path, fix.at], accuracy: [...(t.accuracy ?? []), fix.acc], last: fix, smooth: smoothen(undefined, fix), jumps: 0, speed: 0 }, 'moved']
    }
    return [{ ...t, jumps: t.jumps + 1 }, 'jump']
  }

  const smooth = t.smooth && fix.t <= t.smooth.t ? t.smooth : smoothen(t.smooth ?? smoothen(undefined, t.last), fix)
  const at = smooth.at
  const d = distanceM(t.last.at, at)

  // While stopped, readings wander about. Keep the anchor until movement is clear: nothing is lost, the whole way from it counts then.
  const wander = d / dt < 0.8 && d < Math.min(60, fix.acc * 2)
  const stopped = typeof fix.speed === 'number' && fix.speed >= 0 && fix.speed < 0.4
  if (stopped || wander || d < Math.min(25, Math.max(4, fix.acc * 0.8))) {
    return [{ ...t, smooth, jumps: 0, speed: fix.speed ?? (dt > 6 ? 0 : t.speed) }, 'still']
  }

  return [
    {
      path: [...t.path, at],
      accuracy: [...(t.accuracy ?? []), fix.acc],
      distance: t.distance + d,
      speed: fix.speed ?? d / dt,
      heading: bearing(t.last.at, at),
      last: { ...fix, at },
      smooth,
      jumps: 0,
    },
    'moved',
  ]
}

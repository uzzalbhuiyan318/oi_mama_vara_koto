import { bearing, distanceM, type LngLat } from './geo'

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
}

export type FixResult = 'moved' | 'still' | 'weak' | 'jump'

export const MAX_ACCURACY_M = 60
/** Nothing on three wheels does 72 km/h: a faster hop is a GPS error. */
export const MAX_SPEED_MS = 20
const JUMPS_BEFORE_REANCHOR = 4

export const newTrack = (): Track => ({ path: [], distance: 0, speed: 0, heading: 0, last: null, jumps: 0, accuracy: [] })

/** Folds one GPS reading into the track, dropping noise that would inflate the distance. */
export function addFix(t: Track, fix: Fix): [Track, FixResult] {
  if (fix.acc > MAX_ACCURACY_M) return [t, 'weak']
  if (!t.last) return [{ ...t, path: [...t.path, fix.at], accuracy: [fix.acc], last: fix }, 'moved']

  const dt = (fix.t - t.last.t) / 1000
  if (dt <= 0) return [t, 'still']
  const d = distanceM(t.last.at, fix.at)

  if (Math.max(0, d - fix.acc) / dt > MAX_SPEED_MS) {
    // Repeated agreement on a far-away spot means the anchor was wrong. Move there without counting the hop.
    if (t.jumps + 1 >= JUMPS_BEFORE_REANCHOR) {
      return [{ ...t, path: [...t.path, fix.at], accuracy: [...(t.accuracy ?? []), fix.acc], last: fix, jumps: 0, speed: 0 }, 'moved']
    }
    return [{ ...t, jumps: t.jumps + 1 }, 'jump']
  }

  // While stopped, readings wander by a fraction of their accuracy. Keep the anchor until movement is clear.
  const minMove = Math.min(15, Math.max(4, fix.acc * 0.5))
  if (d < minMove) return [{ ...t, jumps: 0, speed: fix.speed ?? (dt > 6 ? 0 : t.speed) }, 'still']

  return [
    {
      path: [...t.path, fix.at],
      accuracy: [...(t.accuracy ?? []), fix.acc],
      distance: t.distance + d,
      speed: fix.speed ?? d / dt,
      heading: bearing(t.last.at, fix.at),
      last: fix,
      jumps: 0,
    },
    'moved',
  ]
}

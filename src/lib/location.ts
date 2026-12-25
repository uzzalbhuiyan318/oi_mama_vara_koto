import { pathLength, pointAlong, type LngLat } from './geo'
import type { Fix } from './tracker'

export type GpsProblem = 'denied' | 'unavailable'
type OnFix = (f: Fix) => void

export function watchGps(onFix: OnFix, onProblem: (p: GpsProblem) => void): () => void {
  if (!navigator.geolocation) {
    onProblem('unavailable')
    return () => {}
  }
  const id = navigator.geolocation.watchPosition(
    ({ coords: c, timestamp }) => onFix({ at: [c.longitude, c.latitude], t: timestamp, acc: c.accuracy, speed: c.speed }),
    (e) => onProblem(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable'),
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 20_000 },
  )
  return () => navigator.geolocation.clearWatch(id)
}

export const locateOnce = () =>
  new Promise<LngLat>((ok, fail) => {
    if (!navigator.geolocation) return fail('unavailable' satisfies GpsProblem)
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => ok([c.longitude, c.latitude]),
      (e) => fail((e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable') satisfies GpsProblem),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 15_000 },
    )
  })

export const DEMO_SPEEDUP = 5
export const DEMO_TICK_MS = 250
const DEMO_SPEED_MS = 4.2 // about 15 km/h

/** Plays a ride along a path. Time inside the ride runs DEMO_SPEEDUP times faster than the clock. */
export function playDemo(path: LngLat[], startedAt: number, onFix: OnFix): () => void {
  const total = pathLength(path)
  let step = 0
  const tick = () => {
    const rideMs = step++ * DEMO_TICK_MS * DEMO_SPEEDUP
    const gone = (rideMs / 1000) * DEMO_SPEED_MS
    onFix({ at: pointAlong(path, gone).at, t: startedAt + rideMs, acc: 5, speed: DEMO_SPEED_MS })
    if (gone >= total) clearInterval(timer)
  }
  const timer = setInterval(tick, DEMO_TICK_MS)
  return () => clearInterval(timer)
}

/** Keeps the screen on, because phones stop sending GPS to a web page once the screen locks. */
export function holdScreen(): () => void {
  let lock: WakeLockSentinel | null = null
  let done = false
  const ask = async () => {
    if (document.visibilityState !== 'visible') return
    try {
      const l = await navigator.wakeLock?.request('screen')
      if (done) void l?.release()
      else lock = l ?? null
    } catch {
      // low battery or unsupported
    }
  }
  void ask()
  document.addEventListener('visibilitychange', ask)
  return () => {
    done = true
    document.removeEventListener('visibilitychange', ask)
    void lock?.release()
  }
}

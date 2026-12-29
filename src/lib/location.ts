import type { LngLat } from './geo'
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
  new Promise<{ at: LngLat; acc: number }>((ok, fail) => {
    if (!navigator.geolocation) return fail('unavailable' satisfies GpsProblem)
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => ok({ at: [c.longitude, c.latitude], acc: c.accuracy }),
      (e) => fail((e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable') satisfies GpsProblem),
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 15_000 },
    )
  })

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

/** Computers know only roughly where they are, and they do not travel. */
export const isPhone = () => matchMedia('(pointer: coarse)').matches

/** Room for the sheet beside the map instead of below it: computers, and phones held sideways. The same as in styles.css. */
export const sideBySide = () => matchMedia('(min-width: 860px), (min-width: 560px) and (max-height: 480px)').matches

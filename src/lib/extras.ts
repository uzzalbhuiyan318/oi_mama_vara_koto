import { alongPath, distanceM, pathLength, type LngLat, type Place, type VehicleType } from './geo'
import { roughRoad, type Range } from './fare'
import type { Trip } from './store'

/* Travel time, saved places, monthly totals and splitting a fare. Everything here stays on the phone. */

/** Our own estimate of speed in city traffic, km/h: slow and quick. Not measured data. */
const PACE: Record<VehicleType, [number, number]> = { rickshaw: [7, 11], tesla: [10, 16] }
export const minutesFor = (metres: number, v: VehicleType): Range => ({
  low: Math.max(1, Math.round((metres / 1000 / PACE[v][1]) * 60)),
  high: Math.max(1, Math.round((metres / 1000 / PACE[v][0]) * 60)),
})

/** Road still to go, along the route when the rider is on it. */
export function metresLeft(at: LngLat, goal: LngLat, route: LngLat[] | null): number {
  if (route && route.length > 1) {
    const here = alongPath(route, at)
    if (here.d < 60) return Math.max(0, pathLength(route) - here.along)
  }
  return distanceM(at, goal) < 100 ? distanceM(at, goal) : roughRoad(at, goal)
}

/** Everyone's equal part, rounded up to a whole taka so the vara is always covered. */
export const share = (fare: number, people: number) => Math.ceil(fare / people)

export interface Month { key: string; start: number; trips: number; metres: number; fare: number }
export function byMonth(trips: Trip[]): Month[] {
  const months = new Map<string, Month>()
  for (const t of trips) {
    if (t.demo) continue
    const d = new Date(t.startedAt)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const m = months.get(key) ?? { key, start: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), trips: 0, metres: 0, fare: 0 }
    months.set(key, { ...m, trips: m.trips + 1, metres: m.metres + t.distance, fare: m.fare + t.fare })
  }
  return [...months.values()].sort((a, b) => b.key.localeCompare(a.key))
}

export interface Places { home?: Place; work?: Place; recent: Place[] }
const SAME_M = 60
/** Puts a place first in the recent ones, without repeating it or the saved ones. */
export const withRecent = (p: Places, place: Place): Places => ({
  ...p,
  recent: [{ name: place.name, at: place.at }, ...p.recent.filter((r) => distanceM(r.at, place.at) > SAME_M)].slice(0, 4),
})
export const recentOf = (p: Places) => p.recent.filter((r) => ![p.home, p.work].some((s) => s && distanceM(s.at, r.at) <= SAME_M)).slice(0, 3)

const KEY = 'vara-koto-places'
export function loadPlaces(): Places {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return p && Array.isArray(p.recent) ? p : { recent: [] }
  } catch {
    return { recent: [] }
  }
}
export function savePlaces(p: Places) {
  try {
    if (p.home || p.work || p.recent.length) localStorage.setItem(KEY, JSON.stringify(p))
    else localStorage.removeItem(KEY)
  } catch {
    // storage blocked: they last until the page closes
  }
}

/** Sends text through the phone's own share menu, or copies it where there is none. */
export async function sendText(text: string): Promise<'sent' | 'copied' | 'cancelled' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ text })
      return 'sent'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

export const mapLink = ([lng, lat]: LngLat) => `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`

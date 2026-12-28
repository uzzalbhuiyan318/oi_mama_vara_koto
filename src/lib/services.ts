import type { Problem } from './problem'
import { cellOf, checkReport, type Community, type Report } from './community'
import { lang } from './i18n'
import { findPlace, isShortLink, readHint, type Sources } from './findPlace'
import { decodeLane, encodeLane, type Lane } from './lanes'
import type { Trip } from './store'
/*
 * Free, keyless public services. All are shared community servers with fair-use limits,
 * so requests are kept few. Swap the URLs here to use your own or a paid provider later.
 */
import { pathLength, type LngLat, type Place } from './geo'

export const TILES_URL = 'https://tiles.openfreemap.org/planet'
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
const PHOTON = 'https://photon.komoot.io'
// Backup only. Its usage policy forbids searching while the user types, so call it on an explicit request.
const NOMINATIM = 'https://nominatim.openstreetmap.org'
const ROUTERS = [
  'https://routing.openstreetmap.de/routed-bike/route/v1/driving/', // rickshaws use lanes like bikes do
  'https://router.project-osrm.org/route/v1/driving/',
]
const BANGLADESH = '88.0,20.5,92.7,26.7'

async function getJson(url: string, signal?: AbortSignal, ms = 10_000) {
  const timeout = AbortSignal.timeout(ms)
  const res = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

function toPlace(f: any): Place {
  const p = f.properties
  const name = p.name ?? ([p.housenumber, p.street].filter(Boolean).join(' ') || p.district || p.city || 'Unnamed place')
  const detail = [...new Set([p.street, p.district ?? p.locality, p.city ?? p.county])].filter((x) => x && x !== name).join(', ')
  return { name, detail, at: f.geometry.coordinates }
}

const sources = (near: LngLat, signal: AbortSignal): Sources => ({
  open: async (link) => (await getJson(`/api/place?u=${encodeURIComponent(link)}`, signal, 8000)).url ?? null,
  quick: (q) => searchPlaces(q, near, signal),
  full: (q) => searchPlacesBackup(q, near, signal),
})

/** The best place for what the rider typed or pasted, so a journey can start without choosing from a list. */
export const lookUp = (text: string, near: LngLat) => findPlace(text, near, sources(near, AbortSignal.timeout(15_000)))

export async function searchPlaces(q: string, near: LngLat, signal: AbortSignal): Promise<Place[]> {
  if (isShortLink(q) || readHint(q, near)) {
    // A pasted link or code: read it here, and never send it to the search server.
    const p = await findPlace(q, near, sources(near, signal))
    return p ? [p.place] : []
  }
  const params = new URLSearchParams({ q, limit: '6', lang: lang === 'bn' ? 'default' : 'en', bbox: BANGLADESH, lon: near[0].toFixed(3), lat: near[1].toFixed(3) })
  return (await getJson(`${PHOTON}/api?${params}`, signal, 5000)).features.map(toPlace)
}

function fromNominatim(r: any): Place {
  const parts = String(r.display_name).split(', ')
  const name = r.name || parts[0]
  return { name, detail: parts.filter((x) => x !== name).slice(0, 3).join(', '), at: [Number(r.lon), Number(r.lat)] }
}

/** For when the user presses Enter or the search button. */
export async function searchPlacesBackup(q: string, near: LngLat, signal: AbortSignal): Promise<Place[]> {
  const [x, y] = near
  const params = new URLSearchParams({
    q, format: 'jsonv2', limit: '6', countrycodes: 'bd', 'accept-language': lang, viewbox: [x - 0.3, y + 0.3, x + 0.3, y - 0.3].map((n) => n.toFixed(2)).join(),
  })
  return (await getJson(`${NOMINATIM}/search?${params}`, signal)).map(fromNominatim)
}

export async function placeName(at: LngLat): Promise<string | null> {
  try {
    const r = await getJson(`${PHOTON}/reverse?lon=${at[0]}&lat=${at[1]}&lang=${lang === 'bn' ? 'default' : 'en'}`, undefined, 4000)
    if (r.features[0]) return toPlace(r.features[0]).name
  } catch {
    // ask the backup
  }
  try {
    const r = await getJson(`${NOMINATIM}/reverse?format=jsonv2&lon=${at[0]}&lat=${at[1]}&accept-language=${lang}&zoom=17`, undefined, 6000)
    return r.display_name ? fromNominatim(r).name : null
  } catch {
    return null
  }
}

/** Road route, or null when no router answers: the ride works without one. */
export async function findRoute(from: LngLat, to: LngLat): Promise<{ path: LngLat[]; distance: number } | null> {
  for (const base of ROUTERS) {
    try {
      const r = await getJson(`${base}${from.join(',')};${to.join(',')}?overview=full&geometries=geojson`)
      const path: LngLat[] | undefined = r.routes?.[0]?.geometry.coordinates
      if (path && path.length > 1) return { path, distance: pathLength(path) }
    } catch {
      // try the next one
    }
  }
  return null
}

/** What other riders paid. Null when there is no answer: the rest of the app works without it. */
export const loadCommunity = async (): Promise<Community | null> => {
  try {
    const c = await getJson('/api/fares', undefined, 8000)
    return c?.areas && c?.bands ? c : null
  } catch {
    return null
  }
}

/** What would be shared from this trip, or null if it is not a real, complete ride. */
export function reportOf(t: Trip): Report | null {
  if (t.demo || t.path.length < 2) return null
  return checkReport({ vehicle: t.vehicle, metres: t.distance, fare: t.fare, from: cellOf(t.path[0]), to: cellOf(t.path[t.path.length - 1]) })
}

export async function sendReport(t: Trip): Promise<boolean> {
  return post('/api/fares', { ...reportOf(t), id: t.id.replace(/-/g, '').slice(0, 12) })
}

export async function sendProblem(p: Problem): Promise<'sent' | 'failed' | 'many'> {
  try {
    const r = await fetch('/api/problems', { method: 'POST', body: JSON.stringify(p), signal: AbortSignal.timeout(12_000) })
    return r.status === 201 ? 'sent' : r.status === 429 ? 'many' : 'failed'
  } catch {
    return 'failed'
  }
}

async function post(url: string, body: object): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) })
    return r.status === 201
  } catch {
    return false
  }
}

/** Lanes that enough riders have found. */
export async function loadLanes(): Promise<Lane[]> {
  try {
    const r = await getJson('/api/roads', undefined, 8000)
    return (r.lanes as [string, number][]).flatMap(([text, trips]) => {
      const path = decodeLane(text)
      return path ? [{ path, trips }] : []
    })
  } catch {
    return []
  }
}

/** The number is new, not the trip's, so a lane cannot be matched to a shared fare. */
export const sendLanes = (lanes: LngLat[][]) =>
  post('/api/roads', { id: crypto.randomUUID().replace(/-/g, '').slice(0, 12), lanes: lanes.map(encodeLane) })

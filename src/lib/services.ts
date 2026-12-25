/*
 * Free, keyless public services. All are shared community servers with fair-use limits,
 * so requests are kept few. Swap the URLs here to use your own or a paid provider later.
 */
import { pathLength, type LngLat, type Place } from './geo'

export const TILES_URL = 'https://tiles.openfreemap.org/planet'
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
const PHOTON = 'https://photon.komoot.io'
const ROUTERS = [
  'https://routing.openstreetmap.de/routed-bike/route/v1/driving/', // rickshaws use lanes like bikes do
  'https://router.project-osrm.org/route/v1/driving/',
]
const BANGLADESH = '88.0,20.5,92.7,26.7'

async function getJson(url: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(10_000)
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

export async function searchPlaces(q: string, near: LngLat, signal: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({ q, limit: '6', lang: 'en', bbox: BANGLADESH, lon: near[0].toFixed(3), lat: near[1].toFixed(3) })
  return (await getJson(`${PHOTON}/api?${params}`, signal)).features.map(toPlace)
}

export async function placeName(at: LngLat): Promise<string | null> {
  try {
    const r = await getJson(`${PHOTON}/reverse?lon=${at[0]}&lat=${at[1]}&lang=en`)
    return r.features[0] ? toPlace(r.features[0]).name : null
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

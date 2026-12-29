import type { LngLat, Place, VehicleType } from './geo'
import type { Share } from './live'
import type { Track } from './tracker'

export interface Trip {
  id: string
  vehicle: VehicleType
  from: string
  to: string
  startedAt: number
  durationMs: number
  distance: number
  fare: number
  path: LngLat[]
  demo: boolean
  /** The rider told others what they paid. */
  shared?: boolean
  accuracy?: number[]
  /** Lanes on this trip that the map did not have. Missing until they have been looked for. */
  lanes?: LngLat[][]
  lanesShared?: boolean
}

export interface ActiveRide {
  id: string
  vehicle: VehicleType
  from: string
  destination: Place | null
  /** What the rider typed, when it could not be found on the map. */
  goal?: string
  agreedFare: number | null
  /** What the app offered, when the rider did not set a vara. Never counted as agreed or paid. */
  suggestedFare?: number
  startedAt: number
  endedAt: number | null
  track: Track
  /** Set while others can follow this ride. */
  share?: Share
  demo: boolean
}

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open('vara-koto', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('trips', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  try {
    return await new Promise<T>((ok, fail) => {
      const tx = d.transaction('trips', mode)
      const req = fn(tx.objectStore('trips'))
      tx.oncomplete = () => ok(req.result)
      tx.onerror = tx.onabort = () => fail(tx.error)
    })
  } finally {
    d.close()
  }
}

export const saveTrip = (t: Trip) => run('readwrite', (s) => s.put(t))
export const deleteTrip = (id: string) => run('readwrite', (s) => s.delete(id))
export const listTrips = async () => (await run<Trip[]>('readonly', (s) => s.getAll())).sort((a, b) => b.startedAt - a.startedAt)

/** Everything the app has kept on this phone. */
export async function eraseAll() {
  await run('readwrite', (s) => s.clear()).catch(() => {})
  // The saved copy of the app itself also remembers which links were opened.
  if ('caches' in globalThis) await caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).catch(() => {})
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('vara-koto')) localStorage.removeItem(k)
  } catch {
    // storage blocked: nothing was kept
  }
}

// The ride in progress survives a reload, a crash or the browser dropping the tab.
const ACTIVE = 'vara-koto-active'
export function keepActive(r: ActiveRide | null) {
  try {
    if (r) localStorage.setItem(ACTIVE, JSON.stringify(r))
    else localStorage.removeItem(ACTIVE)
  } catch {
    // storage full or blocked: the ride still runs in memory
  }
}
export function loadActive(): ActiveRide | null {
  try {
    const r = JSON.parse(localStorage.getItem(ACTIVE) ?? 'null')
    // Something half written must not keep the app from opening.
    return r?.id && r.vehicle && r.startedAt && Array.isArray(r.track?.path) ? r : null
  } catch {
    return null
  }
}

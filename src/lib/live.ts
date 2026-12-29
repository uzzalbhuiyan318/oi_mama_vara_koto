import { giveUp } from './signals'
import type { LngLat, VehicleType } from './geo'
import { SITE } from './tripLink'

/*
 * Following a ride. The rider's app sends its position while sharing is on; anyone with the link can read it until
 * the journey ends. Used by the app and netlify/functions/live.mts.
 */

/** Seconds between two positions, for the rider and for the people following. */
export const EVERY_S = 15
/** A position older than this is no longer shown to anyone. */
export const KEEP_MS = 2 * 3600_000
const TAIL = 24

export interface LiveRide {
  vehicle: VehicleType
  /** The latest stretch of the ride, newest last. */
  path: LngLat[]
  heading: number
  to?: { name?: string; at: LngLat }
  /** Metres to go. */
  left?: number
  /** Driven on screen: not where anybody really is. */
  demo: boolean
}
export interface Share { id: string; key: string }

const hex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')
export const dayOf = (t: number) => new Date(t).toISOString().slice(2, 10).replace(/-/g, '')
/** The id starts with the day, so old ones are easy to clear. Its 128 random bits cannot be guessed. The key never leaves the rider's app and our server. */
export const newShare = (now = Date.now()): Share => ({ id: dayOf(now) + hex(16), key: hex(16) })
export const isLiveId = (id: unknown): id is string => typeof id === 'string' && /^\d{6}[\da-f]{32}$/.test(id)
export const isLiveKey = (key: unknown): key is string => typeof key === 'string' && /^[\da-f]{32}$/.test(key)
export const liveLink = (id: string) => `https://${SITE}/?live=${id}`

const round = ([x, y]: LngLat): LngLat => [Number(x.toFixed(5)), Number(y.toFixed(5))]
export const packRide = (r: LiveRide): LiveRide => ({ ...r, path: r.path.slice(-TAIL).map(round), heading: Math.round(r.heading), left: r.left === undefined ? undefined : Math.round(r.left) })

const isAt = (p: unknown): p is LngLat => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n)) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90

/** Anyone can send anything, so keep only what a ride can hold. */
export function checkRide(b: any): LiveRide | null {
  if (!b || typeof b !== 'object' || (b.vehicle !== 'rickshaw' && b.vehicle !== 'tesla')) return null
  if (!Array.isArray(b.path) || !b.path.length || b.path.length > TAIL || !b.path.every(isAt) || !Number.isFinite(b.heading)) return null
  const name = typeof b.to?.name === 'string' ? b.to.name.replace(/[\p{C}<>]/gu, '').trim().slice(0, 80) : ''
  const safe = name && !/:\/\/|www\.|\.\p{L}{2,}/iu.test(name)
  return packRide({
    vehicle: b.vehicle, path: b.path, heading: ((b.heading % 360) + 360) % 360, demo: b.demo === true,
    ...(isAt(b.to?.at) ? { to: { at: round(b.to.at), ...(safe ? { name } : {}) } } : {}),
    ...(Number.isFinite(b.left) && b.left >= 0 && b.left < 1e6 ? { left: b.left } : {}),
  })
}

/** Points of `next` that come after what was already seen. */
export function newPoints(seen: LngLat | undefined, next: LngLat[]): LngLat[] {
  const i = seen ? next.map((p) => p[0] === seen[0] && p[1] === seen[1]).lastIndexOf(true) : -1
  return next.slice(i + 1)
}

export type Answer = { state: 'live'; ride: LiveRide; age: number } | { state: 'ended' | 'missing' | 'offline' }

export async function readLive(id: string): Promise<Answer> {
  try {
    const r = await fetch(`/api/live?id=${id}`, { signal: giveUp(10_000), cache: 'no-store' })
    if (r.status === 404) return { state: 'missing' }
    if (r.status === 410) return { state: 'ended' }
    if (!r.ok) return { state: 'offline' }
    const b = await r.json()
    const ride = checkRide(b.ride)
    return ride ? { state: 'live', ride, age: Number(b.age) || 0 } : { state: 'offline' }
  } catch {
    return { state: 'offline' }
  }
}

/** `ride` null ends the sharing and removes the position. It goes out even while the rider is switching to another app. */
export async function sendLive(s: Share, ride: LiveRide | null): Promise<boolean> {
  try {
    const r = await fetch('/api/live', { method: 'POST', keepalive: true, signal: giveUp(10_000), body: JSON.stringify({ ...s, ...(ride ? { ride: packRide(ride) } : { end: true }) }) })
    return r.ok
  } catch {
    return false
  }
}

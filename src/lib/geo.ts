import { lang, num } from './i18n'

export type LngLat = [number, number]
export type VehicleType = 'rickshaw' | 'tesla'
export interface Place { name: string; detail?: string; at: LngLat }

const RAD = Math.PI / 180

export function distanceM(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * RAD
  const dLng = (b[0] - a[0]) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Compass bearing from a to b, 0–360, clockwise from north. */
export function bearing(a: LngLat, b: LngLat): number {
  const dLng = (b[0] - a[0]) * RAD
  const y = Math.sin(dLng) * Math.cos(b[1] * RAD)
  const x = Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos(dLng)
  return (Math.atan2(y, x) / RAD + 360) % 360
}

export const pathLength = (p: LngLat[]) => p.reduce((s, c, i) => (i ? s + distanceM(p[i - 1], c) : 0), 0)

/** Point and direction of travel after `metres` along a path, clamped to its ends. */
export function pointAlong(path: LngLat[], metres: number): { at: LngLat; heading: number } {
  let left = Math.max(0, metres)
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const d = distanceM(a, b)
    if (d > 0 && (left <= d || i === path.length - 1)) {
      const f = Math.min(1, left / d)
      return { at: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], heading: bearing(a, b) }
    }
    left -= d
  }
  return { at: path[path.length - 1], heading: 0 }
}

/** How far along a path the closest point to p is, and how far away that point lies. */
export function alongPath(path: LngLat[], p: LngLat): { along: number; d: number } {
  const k = Math.cos(p[1] * RAD)
  let best = { along: 0, d: Infinity }
  let done = 0
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const [dx, dy] = [(b[0] - a[0]) * k, b[1] - a[1]]
    const len2 = dx * dx + dy * dy
    const f = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * k * dx + (p[1] - a[1]) * dy) / len2)) : 0
    const d = distanceM(p, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f])
    const l = distanceM(a, b)
    if (d < best.d) best = { along: done + l * f, d }
    done += l
  }
  return best
}

const unit = (en: string, bn: string) => (lang === 'bn' ? bn : en)
export const formatDistance = (m: number) =>
  m < 1000 ? `${num(Math.round(m))} ${unit('m', 'মি')}` : `${num((m / 1000).toFixed(m < 10000 ? 2 : 1))} ${unit('km', 'কিমি')}`

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return num(h ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`)
}

export const taka = (n: number) => `৳${num(n.toLocaleString('en-US', { maximumFractionDigits: 1 }))}`
export const takaRange = (r: { low: number; high: number }) => (r.low === r.high ? taka(r.low) : `${taka(r.low)}–${num(r.high)}`)

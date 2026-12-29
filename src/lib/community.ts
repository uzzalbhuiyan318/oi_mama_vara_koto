import type { LngLat, VehicleType } from './geo'

/*
 * Varas that riders chose to share. A report holds only what is needed: vehicle, distance, fare,
 * the two areas (squares of about 1 km) and the month. No name, no exact place, no time, no path.
 * Used by both the app and netlify/functions/fares.mts.
 */

export interface Report { vehicle: VehicleType; metres: number; fare: number; from: string; to: string }
/** `area` and `band` are codes made by our server: equal for two reports about the same areas, or the same length, from one connection. */
export interface Filed extends Report { area: string; band: string }
export interface Paid { low: number; mid: number; high: number; count: number }
export interface Community { areas: Record<string, Paid>; bands: Record<string, Paid>; total: number }

/** So many different people. Fewer is shown to nobody: it would be a guess, and could point to one person's trip. */
export const MIN_REPORTS = 3
const VEHICLES: VehicleType[] = ['rickshaw', 'tesla']
const CELL = /^\d{4}_\d{4}$/

export const cellOf = ([x, y]: LngLat) => `${Math.floor(x * 100)}_${Math.floor(y * 100)}`
const inBangladesh = (cell: string) => {
  const [x, y] = cell.split('_').map(Number)
  return x >= 8800 && x <= 9270 && y >= 2050 && y <= 2670
}

/** Returns a clean report, or null for anything a real ride could not produce. */
export function checkReport(raw: unknown): Report | null {
  const r = raw as Report
  if (!r || typeof r !== 'object' || !VEHICLES.includes(r.vehicle)) return null
  if (![r.from, r.to].every((c) => typeof c === 'string' && CELL.test(c) && inBangladesh(c))) return null
  const [metres, fare] = [Math.round(Number(r.metres) / 100) * 100, Math.round(Number(r.fare))]
  if (!(metres >= 200 && metres <= 30_000) || !(fare >= 5)) return null
  if (fare > 60 + (metres / 1000) * 100) return null
  return { vehicle: r.vehicle, metres, fare, from: r.from, to: r.to }
}

/** The whole report lives in its storage key, so reading many needs only a listing. */
export const toKey = (r: Filed, month: string, id: string) => `v2/${month}/${r.vehicle}/${r.metres}/${r.fare}/${r.from}/${r.to}/${r.area}/${r.band}/${id}`
export function fromKey(key: string): Filed | null {
  const [, , vehicle, metres, fare, from, to, area, band, id] = key.split('/')
  const r = id ? checkReport({ vehicle, metres, fare, from, to }) : null
  return r && { ...r, area, band }
}

export const areaKey = (v: VehicleType, a: string, b: string) => `${v}|${[a, b].sort().join('|')}`
export const bandKey = (v: VehicleType, metres: number) => `${v}|${metres < 5000 ? Math.floor(metres / 500) * 500 : Math.floor(metres / 1000) * 1000}`

/** The middle half of what people paid, so one odd entry cannot move it far. */
function summary(fares: number[]): Paid {
  const s = [...fares].sort((a, b) => a - b)
  const at = (q: number) => Math.round(s[Math.floor((s.length - 1) * q)] + (s[Math.ceil((s.length - 1) * q)] - s[Math.floor((s.length - 1) * q)]) * (((s.length - 1) * q) % 1))
  return { low: at(0.25), mid: at(0.5), high: at(0.75), count: s.length }
}

/** However often somebody reports the same trip, they count as one person, with their own middle fare. */
export function summarize(reports: Filed[]): Community {
  type Group = Map<string, Map<string, number[]>>
  const groups: { areas: Group; bands: Group } = { areas: new Map(), bands: new Map() }
  const put = (g: Group, k: string, who: string, fare: number) => {
    const people = g.get(k) ?? new Map<string, number[]>()
    g.set(k, people.set(who, [...(people.get(who) ?? []), fare]))
  }
  for (const r of reports) {
    put(groups.areas, areaKey(r.vehicle, r.from, r.to), r.area, r.fare)
    put(groups.bands, bandKey(r.vehicle, r.metres), r.band, r.fare)
  }
  const pack = (g: Group) => Object.fromEntries([...g].filter(([, p]) => p.size >= MIN_REPORTS).map(([k, p]) => [k, summary([...p.values()].map((f) => summary(f).mid))]))
  return { areas: pack(groups.areas), bands: pack(groups.bands), total: reports.length }
}

export function paidFor(c: Community, vehicle: VehicleType, from: LngLat, to: LngLat, metres: number): { paid: Paid; same: 'areas' | 'distance' } | null {
  const area = c.areas[areaKey(vehicle, cellOf(from), cellOf(to))]
  if (area) return { paid: area, same: 'areas' }
  const band = c.bands[bandKey(vehicle, metres)]
  return band ? { paid: band, same: 'distance' } : null
}

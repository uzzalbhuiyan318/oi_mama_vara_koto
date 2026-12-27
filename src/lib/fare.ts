import { distanceM, type LngLat, type VehicleType } from './geo'
import type { Trip } from './store'

/*
 * Government e-rickshaw rate for Dhaka city, announced on 23 December 2026:
 * ৳20 up to half a kilometre, ৳30 for the first kilometre, ৳15 for each further one.
 * The reports do not say how part of a kilometre is charged, so `fareRange` gives both readings.
 */
export const RATE_SOURCE = 'https://www.thedailystar.net/news/transport/news/govt-fixes-e-rickshaw-fares-dhaka-4368331'
const SHORT_M = 500
const SHORT = 20
const FIRST_KM = 30
const NEXT_KM = 15

export interface Range { low: number; high: number }

/** Reading along the way, with part of a kilometre charged in proportion. */
export function meter(metres: number): number {
  if (metres <= SHORT_M) return SHORT
  return Math.round(FIRST_KM + NEXT_KM * Math.max(0, metres / 1000 - 1))
}

export function fareRange(metres: number): Range {
  if (metres <= 1000) return { low: meter(metres), high: meter(metres) }
  // 50 m over a full kilometre is within the error of any measurement.
  return { low: meter(metres), high: Math.max(meter(metres), FIRST_KM + NEXT_KM * Math.ceil((metres - 50) / 1000 - 1)) }
}

/** One amount to offer: halfway between the government rate and what riders usually paid, to the nearest ৳5. */
export function suggestFare(official: Range, usuallyPaid: number | null): number {
  const government = (official.low + official.high) / 2
  return Math.max(SHORT, Math.round((usuallyPaid === null ? government : (government + usuallyPaid) / 2) / 5) * 5)
}

/** Taka above (+) or below (−) the range, 0 inside it. */
export const compareFare = (fare: number, r: Range) => (fare > r.high ? fare - r.high : fare < r.low ? fare - r.low : 0)

/** The rate is for Dhaka city only. */
export const inDhaka = ([x, y]: LngLat) => x > 90.32 && x < 90.52 && y > 23.66 && y < 23.91

/** What this rider really paid for trips of about the same length. */
export function ownRange(trips: Trip[], vehicle: VehicleType, metres: number): (Range & { count: number }) | null {
  const fares = trips.filter((t) => !t.demo && t.vehicle === vehicle && Math.abs(t.distance - metres) <= Math.max(250, metres * 0.25)).map((t) => t.fare)
  return fares.length ? { low: Math.min(...fares), high: Math.max(...fares), count: fares.length } : null
}

/** Streets are never straight; used only when no router answers. */
export const roughRoad = (a: LngLat, b: LngLat) => distanceM(a, b) * 1.35

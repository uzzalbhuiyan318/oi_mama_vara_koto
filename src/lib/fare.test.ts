import { describe, expect, it } from 'vitest'
import { compareFare, fareRange, inDhaka, meter, ownRange, suggestFare } from './fare'
import type { Trip } from './store'

describe('suggested fare', () => {
  it('is the government rate until riders have shared, then halfway to theirs', () => {
    expect(suggestFare({ low: 38, high: 45 }, null)).toBe(40)
    expect(suggestFare({ low: 38, high: 45 }, 60)).toBe(50)
    expect(suggestFare({ low: 20, high: 20 }, null)).toBe(20)
    expect(suggestFare({ low: 20, high: 20 }, 10)).toBe(20)
  })
})

describe('vara guide', () => {
  it('matches the published examples', () => {
    expect(fareRange(400)).toEqual({ low: 20, high: 20 })
    expect(fareRange(1000)).toEqual({ low: 30, high: 30 })
    expect(fareRange(2000)).toEqual({ low: 45, high: 45 })
    expect(fareRange(3000)).toEqual({ low: 60, high: 60 })
  })
  it('gives a range for part of a kilometre', () => {
    expect(fareRange(2400)).toEqual({ low: 51, high: 60 })
    expect(fareRange(2030)).toEqual({ low: 45, high: 45 })
  })
  it('never goes down as the ride goes on', () => {
    for (let m = 0; m < 9000; m += 10) {
      expect(meter(m + 10)).toBeGreaterThanOrEqual(meter(m))
      expect(fareRange(m).high).toBeGreaterThanOrEqual(fareRange(m).low)
    }
  })
  it('compares a paid fare', () => {
    const r = { low: 51, high: 60 }
    expect([80, 55, 40].map((f) => compareFare(f, r))).toEqual([20, 0, -11])
  })
  it('covers Dhaka, not Chattogram', () => {
    expect(inDhaka([90.3958, 23.7381])).toBe(true)
    expect(inDhaka([91.8, 22.35])).toBe(false)
  })
  it('learns only from real trips of the same kind and length', () => {
    const t = (fare: number, distance: number, extra = {}) => ({ fare, distance, vehicle: 'rickshaw', demo: false, ...extra }) as Trip
    const trips = [t(40, 2000), t(50, 2200), t(500, 2000, { demo: true }), t(90, 2000, { vehicle: 'tesla' }), t(150, 6000)]
    expect(ownRange(trips, 'rickshaw', 2100)).toEqual({ low: 40, high: 50, count: 2 })
    expect(ownRange(trips, 'rickshaw', 12000)).toBeNull()
  })
})

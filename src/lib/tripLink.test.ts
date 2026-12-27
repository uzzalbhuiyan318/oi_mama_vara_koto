import { describe, expect, it } from 'vitest'
import { readTripLink, tripLine, tripLink, type TripCard } from './tripLink'

const t: TripCard = { vehicle: 'rickshaw', fare: 45, metres: 3210, from: 'Shahbag', to: 'Sir & Sons "New" Market', demo: false, bn: false }
const back = (c: TripCard) => readTripLink(new URL(tripLink(c)).searchParams)

describe('trip links', () => {
  it('carries the trip', () => {
    expect(back(t)).toEqual(t)
    expect(tripLine(t)).toBe('Rickshaw: Shahbag → Sir & Sons "New" Market, 3.2 km, ৳45')
    expect(tripLine({ ...t, from: 'শাহবাগ', to: 'নিউ মার্কেট', bn: true })).toBe('রিকশা: শাহবাগ → নিউ মার্কেট, ৩.২ কিমি, ৳৪৫')
  })
  it('leaves the places out when asked', () => {
    const link = tripLink({ ...t, from: undefined, to: undefined })
    expect(link).not.toContain('Shahbag')
    expect(tripLine(readTripLink(new URL(link).searchParams)!)).toBe('Rickshaw: 3.2 km, ৳45')
  })
  it('refuses what no trip can hold', () => {
    const read = (s: string) => readTripLink(new URLSearchParams(s))
    for (const bad of ['', 'v=car&f=1&m=1', 'v=tesla&f=-5&m=1', 'v=tesla&f=1e9&m=1', 'v=tesla&f=20&m=x']) expect(read(bad)).toBeNull()
    expect(read('v=tesla&f=20&m=900&a=evil.com&b=Shahbag')!.from).toBeUndefined()
    expect(read('v=tesla&f=20&m=900&a=<b>Hi&b=Shahbag')!.from).toBe('bHi')
  })
})

import { describe, expect, it } from 'vitest'
import { checkRide, isLiveId, isLiveKey, liveLink, newPoints, newShare, type LiveRide } from './live'

const ride: LiveRide = { vehicle: 'rickshaw', path: [[90.39, 23.73], [90.391, 23.731]], heading: 40, to: { name: 'New Market', at: [90.38, 23.73] }, left: 900, demo: false }

describe('live sharing', () => {
  it('makes ids nobody can guess, starting with the day', () => {
    const [a, b] = [newShare(Date.UTC(2026, 11, 27)), newShare()]
    expect(a.id).toMatch(/^261227/)
    expect(isLiveId(a.id) && isLiveKey(a.key)).toBe(true)
    expect(a.id.slice(6)).not.toBe(b.id.slice(6))
    expect(liveLink(a.id)).not.toContain(a.key)
  })
  it('keeps a good ride and nothing extra', () => expect(checkRide({ ...ride, phone: '01' })).toEqual(ride))
  it('refuses what is not a ride', () => {
    for (const bad of [null, 5, {}, { ...ride, vehicle: 'bus' }, { ...ride, path: [] }, { ...ride, path: [[200, 5]] }, { ...ride, path: [['a', 1]] }, { ...ride, heading: 'x' }, { ...ride, path: Array(99).fill([90, 23]) }]) expect(checkRide(bad)).toBeNull()
  })
  it('drops links and markup from a place name', () => {
    expect(checkRide({ ...ride, to: { name: 'win at bad.example', at: [90, 23] } })?.to).toEqual({ at: [90, 23] })
    expect(checkRide({ ...ride, to: { name: '<b>Shahbag', at: [90, 23] } })?.to?.name).toBe('bShahbag')
  })
  it('gives only the points not seen before', () => {
    expect(newPoints([1, 1], [[0, 0], [1, 1], [2, 2]])).toEqual([[2, 2]])
    expect(newPoints([9, 9], [[0, 0], [1, 1]])).toEqual([[0, 0], [1, 1]])
    expect(newPoints([1, 1], [[1, 1]])).toEqual([])
  })
})

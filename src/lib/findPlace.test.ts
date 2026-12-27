import { describe, expect, it, vi } from 'vitest'
import { findPlace, isShortLink, readHint, readPlusCode, shorter, type Sources } from './findPlace'
import { distanceM, type LngLat, type Place } from './geo'

const DHAKA: LngLat = [90.3958, 23.7381]
const none: Sources = { open: async () => null, quick: async () => [], full: async () => [] }
const at = (text: string) => readHint(text, DHAKA)?.at

describe('reading Google Maps', () => {
  it('takes the pinned place, not the middle of the screen', () => {
    const h = readHint('https://www.google.com/maps/place/Lalbagh+Fort/@23.70,90.30,17z/data=!3m1!4b1!4m6!8m2!3d23.7189!4d90.3881', DHAKA)
    expect(h).toEqual({ at: [90.3881, 23.7189], name: 'Lalbagh Fort' })
  })
  it('reads other kinds of links and plain coordinates', () => {
    expect(at('https://maps.google.com/?q=23.7189,90.3881')).toEqual([90.3881, 23.7189])
    expect(at('https://www.google.com/maps/search/?api=1&query=23.7189%2C90.3881')).toEqual([90.3881, 23.7189])
    expect(at('https://www.google.com/maps/@23.7189,90.3881,15z')).toEqual([90.3881, 23.7189])
    expect(at('https://www.google.com/maps/search/23.7189,+90.3881?entry=tts')).toEqual([90.3881, 23.7189])
    expect(at('Look here: 23.7189, 90.3881')).toEqual([90.3881, 23.7189])
  })
  it('gives the name when a link has no coordinates', () => {
    expect(readHint('https://maps.google.com/?q=Abdullahpur+Bus+Stand,+Dhaka&ftid=0x1:0x2', DHAKA)).toEqual({ at: null, name: 'Abdullahpur Bus Stand, Dhaka' })
  })
  it('ignores places outside Bangladesh and ordinary text', () => {
    expect(at('48.8584, 2.2945')).toBeUndefined()
    expect(readHint('Mirpur 10', DHAKA)).toBeNull()
    expect(readHint('House 12, Road 5', DHAKA)).toBeNull()
  })
  it('knows its short links', () => {
    expect(isShortLink('Lalbagh https://maps.app.goo.gl/AbC123')).toBe('https://maps.app.goo.gl/AbC123')
    expect(isShortLink('https://evil.example/maps.app.goo.gl/x')).toBeNull()
  })
})

describe('plus codes', () => {
  it('reads a full code', () => {
    // The well-known example of the open standard.
    expect(readPlusCode('8FVC9G8F+6X', DHAKA)).toBeNull() // Zürich
    const p = readPlusCode('7MMGP9QW+6J', DHAKA)!
    expect(p[1]).toBeCloseTo(23.738, 2)
    expect(p[0]).toBeCloseTo(90.3966, 2)
  })
  it('reads a short code near the rider the same way', () => {
    const [full, short] = [readPlusCode('7MMGP9QW+6J', DHAKA)!, readPlusCode('P9QW+6J Dhaka', DHAKA)!]
    expect(distanceM(full, short)).toBeLessThan(1)
  })
})

describe('finding a place by name', () => {
  const place = (name: string, p: LngLat = DHAKA): Place => ({ name, at: p })
  it('asks the second search only when the first has nothing', async () => {
    const full = vi.fn(async () => [place('B')])
    expect(await findPlace('Mirpur', DHAKA, { ...none, quick: async () => [place('A')], full })).toMatchObject({ place: { name: 'A' }, exact: true })
    expect(full).not.toHaveBeenCalled()
    expect(await findPlace('Mirpur', DHAKA, { ...none, full })).toMatchObject({ place: { name: 'B' }, exact: true })
  })
  it('falls back to a similar name and says so', async () => {
    const quick = async (q: string) => (q === 'Shapla Tower Kamarpara' ? [] : q.includes('Kamarpara') ? [place('Kamarpara')] : [])
    expect(await findPlace('Shapla Tower Kamarpara', DHAKA, { ...none, quick })).toMatchObject({ place: { name: 'Kamarpara' }, exact: false })
  })
  it('never searches for a kind of place alone', () => {
    expect(shorter('Green Tower')).toEqual(['Green'])
    expect(shorter('Sector 10 Mosque')).toEqual([])
  })
  it('opens a short link, and gives up politely', async () => {
    const open = async () => 'https://www.google.com/maps/place/X/@1,1/data=!3d23.7189!4d90.3881'
    expect((await findPlace('https://maps.app.goo.gl/abc', DHAKA, { ...none, open }))?.place).toEqual({ name: 'X', at: [90.3881, 23.7189] })
    expect(await findPlace('https://maps.app.goo.gl/abc', DHAKA, none)).toBeNull()
    expect(await findPlace('zzzz', DHAKA, { ...none, quick: async () => Promise.reject(new Error('down')) })).toBeNull()
  })
})

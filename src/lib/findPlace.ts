import { distanceM, type LngLat, type Place } from './geo'

/*
 * Turns whatever the rider typed or pasted into a place: a Google Maps link, coordinates, a plus code or a name.
 * When the exact name is not on the map, it looks for the closest match instead of giving up.
 */

const IN_BD = ([x, y]: LngLat) => x >= 88 && x <= 92.8 && y >= 20.4 && y <= 26.8
const point = (lat: string | number, lng: string | number): LngLat | null => {
  const p: LngLat = [Number(lng), Number(lat)]
  return IN_BD(p) ? p : null
}

/** What a link or text says by itself: a spot, a name to search for, or both. */
export interface Hint { at: LngLat | null; name: string }

const CODE = '23456789CFGHJMPQRVWX'
/** Reads a plus code such as “QCX5+4R Dhaka”, which Google Maps shows for every place. Short ones are taken as near the rider. */
export function readPlusCode(text: string, near: LngLat): LngLat | null {
  const m = new RegExp(`(?:^|[\\s,])([${CODE}]{4}|[${CODE}]{8})\\+([${CODE}]{2,3})(?=$|[\\s,])`, 'i').exec(text)
  if (!m) return null
  const digits = (m[1] + m[2]).toUpperCase()
  const full = m[1].length === 8
  const pairs = full ? digits.slice(0, 10) : digits.slice(0, 6)
  let [lat, lng, size] = [0, 0, full ? 20 : 1 / 20]
  for (let i = 0; i < pairs.length; i += 2) {
    lat += CODE.indexOf(pairs[i]) * size
    lng += CODE.indexOf(pairs[i + 1]) * size
    size /= 20
  }
  const half = (size * 20) / 2
  if (full) return point(lat - 90 + half, lng - 180 + half)
  // The first four letters are left out: they name a one-degree square. Take the one closest to the rider.
  const pick = (part: number, here: number, base: number) => {
    const h = here + base
    const v = Math.floor(h) + part + half
    return (v - h > 0.5 ? v - 1 : v - h < -0.5 ? v + 1 : v) - base
  }
  return point(pick(lat, near[1], 90), pick(lng, near[0], 180))
}

/** The place inside a Google Maps address, or in any text with coordinates. */
export function readHint(text: string, near: LngLat): Hint | null {
  const raw = text.trim()
  const link = /https?:\/\/\S+/.exec(raw)?.[0]
  if (link) {
    let url: URL
    let all = ''
    try {
      url = new URL(link)
      all = decodeURIComponent(url.pathname) + url.hash
    } catch {
      return null
    }
    const inner = url.searchParams.get('continue')
    if (inner && url.hostname.startsWith('consent.')) return readHint(inner, near)
    const q = ['query', 'destination', 'daddr', 'q'].map((k) => url.searchParams.get(k)).find(Boolean) ?? ''
    const pin = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(all) // the place itself; “@” is only the middle of the screen
    const typed = readHint(q, near)
    const middle = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(all) ?? /\/(-?\d+\.\d+),\+?(-?\d+\.\d+)/.exec(all)
    const name = (/\/(?:place|search)\/([^/@]+)/.exec(all)?.[1] ?? typed?.name ?? q).replace(/\+/g, ' ').trim()
    const at = (pin && point(pin[1], pin[2])) ?? typed?.at ?? readPlusCode(name, near) ?? (middle && point(middle[1], middle[2]))
    return at || name ? { at, name: /^-?[\d.]+,/.test(name) ? '' : name } : null
  }
  const pair = /(?:^|\s|\()(-?\d{1,2}\.\d{3,})\s*°?\s*N?\s*,\s*(-?\d{1,3}\.\d{3,})/i.exec(raw)
  const at = (pair && point(pair[1], pair[2])) ?? readPlusCode(raw, near)
  return at ? { at, name: pair ? '' : raw } : null
}

export const isShortLink = (text: string) => /https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)\/\S+/.exec(text)?.[0] ?? null

// Words that name a kind of place. Alone they would match something at random.
const KINDS = new Set(('road rd street lane goli sarani avenue house block sector section market bazar bazaar school college university madrasa hospital clinic mosque masjid jame central tower plaza building shop store '
  + 'more mor circle gate stand station bus park field lake office bank new old north south east west dhaka bangladesh near the of no '
  + 'রোড সড়ক গলি বাড়ি ব্লক সেক্টর বাজার মার্কেট স্কুল কলেজ মাদ্রাসা হাসপাতাল মসজিদ জামে টাওয়ার মোড় গেট স্ট্যান্ড পার্ক মাঠ অফিস ব্যাংক ঢাকা বাংলাদেশ নতুন পুরান').split(' '))
const telling = (words: string[]) => words.some((w) => w.length > 2 && !/^[\d০-৯/-]+$/.test(w) && !KINDS.has(w.toLowerCase()))

/** Shorter versions of a name, most exact first. */
export function shorter(text: string): string[] {
  const parts = text.split(/[,،।;|]+/).map((p) => p.trim()).filter(Boolean)
  const out: string[] = []
  for (let i = 1; i < parts.length; i++) out.push(parts.slice(i).join(', '))
  const words = parts.join(' ').replace(/[()"“”.#]+/g, ' ').split(/\s+/).filter(Boolean)
  for (let n = words.length - 1; n > 0; n--) for (let i = 0; i + n <= words.length; i++) out.push(words.slice(i, i + n).join(' '))
  return [...new Set(out)].filter((q) => q !== text && telling(q.split(/[\s,]+/))).slice(0, 6)
}

/** The first answer, unless it is far away while another is close. */
export function nearestOf(found: Place[], near: LngLat): Place | null {
  const first = found[0]
  if (!first) return null
  return distanceM(first.at, near) <= 40_000 ? first : (found.find((p) => distanceM(p.at, near) <= 40_000) ?? first)
}

export interface Sources {
  open(link: string): Promise<string | null>
  quick(q: string): Promise<Place[]>
  full(q: string): Promise<Place[]>
}

/** `exact` is false when only a similar name was found, so the rider must be told. */
export async function findPlace(text: string, near: LngLat, from: Sources): Promise<{ place: Place; exact: boolean } | null> {
  const short = isShortLink(text)
  const hint = readHint((short && (await from.open(short).catch(() => null))) ?? text, near)
  if (hint?.at) return { place: { name: hint.name || 'Pinned place', at: hint.at }, exact: true }
  const name = hint?.name || text.trim()
  if (name.length < 2 || /^https?:/.test(name)) return null
  for (const ask of [from.quick, from.full]) {
    const p = nearestOf(await ask(name).catch(() => []), near)
    if (p) return { place: p, exact: true }
  }
  for (const q of shorter(name)) {
    // Part of a name says little, so only somewhere close by can be meant.
    const p = (await from.quick(q).catch(() => [])).find((x) => distanceM(x.at, near) <= 40_000)
    if (p) return { place: p, exact: false }
  }
  return null
}

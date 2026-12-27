import type { VehicleType } from './geo'

/*
 * Facebook and others show a card made from the page behind a link, so a shared trip gets a link of its own.
 * Everything on the card is in the link itself; nothing is stored. Used by the app and netlify/functions/trip.mts.
 */
export const SITE = 'oi-mama-vara-koto.netlify.app'

export interface TripCard { vehicle: VehicleType; fare: number; metres: number; from?: string; to?: string; demo: boolean; bn: boolean }

export function tripLink(t: TripCard): string {
  const q = new URLSearchParams({ v: t.vehicle, f: String(t.fare), m: String(Math.round(t.metres)) })
  if (t.from && t.to) {
    q.set('a', t.from.slice(0, 50))
    q.set('b', t.to.slice(0, 50))
  }
  if (t.demo) q.set('s', '1')
  if (t.bn) q.set('l', 'bn')
  return `https://${SITE}/t?${q}`
}

/** Anyone can write a link, so take only what a trip can hold. */
export function readTripLink(q: URLSearchParams): TripCard | null {
  const [v, f, m] = [q.get('v'), Number(q.get('f')), Number(q.get('m'))]
  if ((v !== 'rickshaw' && v !== 'tesla') || !Number.isInteger(f) || f < 1 || f > 99999 || !Number.isInteger(m) || m < 0 || m > 200_000) return null
  const name = (k: string) => {
    const s = (q.get(k) ?? '').replace(/[\p{C}<>]/gu, '').trim().slice(0, 50)
    return s && !/:\/\/|www\.|\.\p{L}{2,}/iu.test(s) ? s : undefined
  }
  const [from, to] = [name('a'), name('b')]
  return { vehicle: v, fare: f, metres: m, ...(from && to ? { from, to } : {}), demo: q.get('s') === '1', bn: q.get('l') === 'bn' }
}

const digits = (s: string, bn: boolean) => (bn ? s.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]) : s)

/** One line about the trip, for a post or the card's title. */
export function tripLine(t: TripCard): string {
  const km = t.metres < 1000 ? `${t.metres} ${t.bn ? 'মি' : 'm'}` : `${(t.metres / 1000).toFixed(1)} ${t.bn ? 'কিমি' : 'km'}`
  const way = t.from && t.to ? `${t.from} → ${t.to}, ` : ''
  const v = t.bn ? (t.vehicle === 'tesla' ? 'বাংলা টেসলা' : 'রিকশা') : t.vehicle === 'tesla' ? 'Bangla Tesla' : 'Rickshaw'
  const screen = t.demo ? (t.bn ? ' (স্ক্রিনে)' : ' (on screen)') : ''
  return `${v}${screen}: ${way}${digits(`${km}, ৳${t.fare}`, t.bn)}`
}

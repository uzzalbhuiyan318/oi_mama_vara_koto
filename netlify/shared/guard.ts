import { getStore } from '@netlify/blobs'

/*
 * Netlify accepts the `rateLimit` of each function, but was seen not to apply it (December 2026: 45 quick requests got
 * through a limit of 20). So every function also counts for itself.
 */

const MINUTE = 60_000
const seen = new Map<string, number[]>()

/** True when this address asked more than `limit` times in the last minute. Each running copy of a function counts separately. */
export function tooMany(ip: string | undefined, limit: number, now = Date.now()): boolean {
  const key = network(ip)
  const recent = (seen.get(key) ?? []).filter((t) => now - t < MINUTE)
  if (recent.length >= limit) return true
  recent.push(now)
  seen.delete(key) // so the oldest visitors stay at the front
  seen.set(key, recent)
  if (seen.size > 5000) seen.delete(seen.keys().next().value!)
  return false
}
export const busy = () => new Response('Too many requests', { status: 429, headers: { 'retry-after': '60', 'cache-control': 'no-store' } })

/** One home or phone holds a whole block of IPv6 addresses (/64), so only that part counts. */
export function network(ip = 'unknown'): string {
  if (!ip.includes(':') || ip.includes('.')) return ip.split(':').at(-1) || ip
  const [head, tail] = ip.toLowerCase().split('::')
  const [h, t] = [head ? head.split(':') : [], tail ? tail.split(':') : []]
  const all = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t]
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':')
}

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

/**
 * Makes short codes that tell whether two reports about the same thing (`about`) came from the same connection.
 * The secret behind them is new every month and old ones are erased, so a code cannot be turned back into an address,
 * and codes about different things cannot be matched to each other.
 */
export async function senderCodes(ip: string | undefined, month: string): Promise<(about: string) => Promise<string>> {
  const store = getStore({ name: 'sender-secrets', consistency: 'strong' })
  let secret: string | null = await store.get(month, { type: 'text' })
  if (!secret) {
    await store.set(month, hex(crypto.getRandomValues(new Uint8Array(32))), { onlyIfNew: true })
    secret = await store.get(month, { type: 'text' }) // whichever came first
    const { blobs } = await store.list()
    await Promise.all(blobs.filter((b) => b.key < month).map((b) => store.delete(b.key)))
  }
  if (!secret) throw new Error('No secret for this month')
  const text = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return async (about) => hex(await crypto.subtle.sign('HMAC', key, text.encode(`${about}|${network(ip)}`))).slice(0, 12)
}

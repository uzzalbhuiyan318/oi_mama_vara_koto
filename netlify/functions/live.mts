import { getStore } from '@netlify/blobs'
import type { Config, Context } from '@netlify/functions'
import { checkRide, dayOf, isLiveId, isLiveKey, KEEP_MS, type LiveRide } from '../../src/lib/live'
import { busy, tooMany } from '../shared/guard'

/** `k` is a fingerprint of the rider's key: only they can move or end their ride. Without `ride` it has ended. */
interface Saved { k: string; t: number; ride?: LiveRide }

const DAY = 86_400_000
const open = (check: boolean) => getStore({ name: check ? 'live-rides-check' : 'live-rides', consistency: 'strong' })
const place = (id: string) => `v1/${id.slice(0, 6)}/${id.slice(6)}`
const fresh = { headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } }
const say = (text: string, status: number) => new Response(text, { status, ...fresh })

async function read(url: URL) {
  const id = url.searchParams.get('id')
  if (!isLiveId(id)) return say('Not a valid link', 404)
  const store = open(url.searchParams.has('check'))
  const s: Saved | null = await store.get(place(id), { type: 'json' })
  if (!s) return say('No such journey', 404)
  if (s.ride && Date.now() - s.t > KEEP_MS) {
    await store.setJSON(place(id), { k: s.k, t: s.t } satisfies Saved)
    return say('Ended', 410)
  }
  if (!s.ride) return say('Ended', 410)
  return Response.json({ ride: s.ride, age: Math.round((Date.now() - s.t) / 1000) }, fresh)
}

/** Positions from before yesterday are erased whenever somebody starts sharing. */
async function clearOld(store: ReturnType<typeof open>) {
  const keep = [dayOf(Date.now() - DAY), dayOf(Date.now()), dayOf(Date.now() + DAY)]
  const { directories } = await store.list({ prefix: 'v1/', directories: true })
  for (const d of directories.filter((x) => !keep.includes(x.replace(/\/$/, '').split('/').at(-1)!))) {
    const { blobs } = await store.list({ prefix: `${d.replace(/\/$/, '')}/` })
    await Promise.all(blobs.slice(0, 200).map((b) => store.delete(b.key)))
  }
}

async function write(req: Request, later: (p: Promise<unknown>) => void) {
  const text = await req.text()
  if (text.length > 4000) return say('Too long', 413)
  let body: any = null
  try {
    body = JSON.parse(text)
  } catch {
    // answered below
  }
  const ride = body?.end === true ? undefined : checkRide(body?.ride)
  if (!isLiveId(body?.id) || !isLiveKey(body?.key) || ride === null) return say('Not a valid ride', 400)
  const store = open(body.check === true)
  const k = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.key)))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const found = await store.getWithMetadata(place(body.id), { type: 'json' })
  const old = (found?.data ?? null) as Saved | null
  if (old && old.k !== k) return say('Not your ride', 403)
  if (old && !old.ride) return say('Ended', 410) // a late position never brings an ended ride back
  if (!old) {
    const day = body.id.slice(0, 6)
    if (![-DAY, 0, DAY].some((d) => dayOf(Date.now() + d) === day)) return say('Not a valid ride', 400)
    later(clearOld(store).catch((e) => console.error('clearing old rides', e)))
  }
  const next: Saved = { k, t: Date.now(), ...(ride ? { ride } : {}) }
  // An end always wins. A position is stored only if nothing changed meanwhile, so it cannot undo an end that arrived with it.
  const { modified } = await store.setJSON(place(body.id), next, !ride ? {} : found?.etag ? { onlyIfMatch: found.etag } : { onlyIfNew: true })
  return modified || !ride ? Response.json({ ok: true }, fresh) : say('Changed meanwhile', 409)
}

export default async (req: Request, context: Context) =>
  tooMany(context.ip, 200) ? busy() : req.method === 'POST' ? write(req, (p) => (context.waitUntil ? context.waitUntil(p) : void p)) : read(new URL(req.url))

export const config: Config = {
  path: '/api/live',
  method: ['GET', 'POST'],
  // Many phones in Bangladesh share one address, so the limit is roomy.
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 200 },
}

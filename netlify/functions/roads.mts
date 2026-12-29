import { getStore } from '@netlify/blobs'
import type { Config, Context } from '@netlify/functions'
import { decodeLane, encodeLane, mergeLanes, MIN_TRIPS } from '../../src/lib/lanes'
import { busy, senderCodes, tooMany } from '../shared/guard'

const MAX_PER_TRIP = 5

/** Lanes that enough trips agree on. The same answer for everybody, kept by the CDN. */
async function read() {
  const { blobs } = await getStore('community-lanes').list({ prefix: 'v2/' })
  const found = blobs.flatMap((b) => {
    const [, who, , , text] = b.key.split('/')
    const path = decodeLane(text)
    return path ? [{ who, path }] : []
  })
  const lanes = mergeLanes(found.map((f) => f.path), found.map((f) => f.who)).filter((l) => l.trips >= MIN_TRIPS).map((l) => [encodeLane(l.path), l.trips])
  return Response.json({ lanes }, {
    headers: {
      'cache-control': 'public, max-age=600',
      'netlify-cdn-cache-control': 'public, durable, s-maxage=3600, stale-while-revalidate=86400',
    },
  })
}

async function write(req: Request, ip?: string) {
  const text = await req.text()
  if (text.length > 4000) return new Response('Too long', { status: 413 })
  let body: { id?: unknown; lanes?: unknown; check?: unknown } | null = null
  try {
    body = JSON.parse(text)
  } catch {
    // answered below
  }
  const lanes = Array.isArray(body?.lanes) ? body.lanes.map(decodeLane) : []
  const id = body?.id
  if (!lanes.length || lanes.length > MAX_PER_TRIP || lanes.some((l) => !l) || typeof id !== 'string' || !/^[\da-f]{12}$/.test(id)) {
    return new Response('Not a valid lane', { status: 400 })
  }
  // One trip counts once for a lane, even if it was ridden there and back.
  const own = mergeLanes(lanes as NonNullable<(typeof lanes)[number]>[])
  const store = getStore(body?.check === true ? 'community-lanes-check' : 'community-lanes')
  const who = await (await senderCodes(ip, new Date().toISOString().slice(0, 7)))('lane')
  await Promise.all(own.map((l, i) => store.set(`v2/${who}/${id}/${i}/${encodeLane(l.path)}`, '1')))
  return Response.json({ ok: true }, { status: 201 })
}

export default async (req: Request, { ip }: Context) => (tooMany(ip, 20) ? busy() : req.method === 'POST' ? write(req, ip) : read())

export const config: Config = {
  path: '/api/roads',
  method: ['GET', 'POST'],
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 20 },
}

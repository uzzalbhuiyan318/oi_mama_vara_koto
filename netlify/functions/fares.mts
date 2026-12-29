import { getStore } from '@netlify/blobs'
import type { Config, Context } from '@netlify/functions'
import { areaKey, bandKey, checkReport, fromKey, summarize, toKey, type Filed } from '../../src/lib/community'
import { busy, senderCodes, tooMany } from '../shared/guard'

const MONTHS = 6
const month = (back: number) => {
  const d = new Date()
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1)).toISOString().slice(0, 7)
}

/** One answer for everybody, kept by the CDN: the app never says where its rider is going, and visits cost next to nothing. */
async function read() {
  const store = getStore('community-fares')
  const lists = await Promise.all(Array.from({ length: MONTHS }, (_, i) => store.list({ prefix: `v2/${month(i)}/` })))
  const reports = lists.flatMap((l) => l.blobs.map((b) => fromKey(b.key))).filter((r): r is Filed => !!r)
  return Response.json(summarize(reports), {
    headers: {
      'cache-control': 'public, max-age=600',
      'netlify-cdn-cache-control': 'public, durable, s-maxage=1800, stale-while-revalidate=86400',
    },
  })
}

async function write(req: Request, ip?: string) {
  const text = await req.text()
  if (text.length > 500) return new Response('Too long', { status: 413 })
  let body: { id?: unknown; check?: unknown } | null = null
  try {
    body = JSON.parse(text)
  } catch {
    // answered below
  }
  const report = checkReport(body)
  const id = body?.id
  if (!report || typeof id !== 'string' || !/^[\da-f]{12}$/.test(id)) return new Response('Not a valid report', { status: 400 })
  const code = await senderCodes(ip, month(0))
  const filed = { ...report, area: await code(areaKey(report.vehicle, report.from, report.to)), band: await code(bandKey(report.vehicle, report.metres)) }
  // `check` tries the whole path after a deploy without touching the riders' data.
  await getStore(body?.check === true ? 'community-fares-check' : 'community-fares').set(toKey(filed, month(0), id), '1')
  return Response.json({ ok: true }, { status: 201 })
}

export default async (req: Request, { ip }: Context) => (tooMany(ip, 20) ? busy() : req.method === 'POST' ? write(req, ip) : read())

export const config: Config = {
  path: '/api/fares',
  method: ['GET', 'POST'],
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 20 },
}

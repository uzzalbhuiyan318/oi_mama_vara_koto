import type { Config, Context } from '@netlify/functions'
import { busy, tooMany } from '../shared/guard'

/*
 * Google Maps' “Share” gives a short link that says nothing by itself, and a browser may not look behind it.
 * This follows it and returns the full address, which holds the place. Nothing is stored.
 */

const SHORT = /^https:\/\/(maps\.app\.goo\.gl\/[\w-]+|goo\.gl\/maps\/[\w-]+|g\.co\/kgs\/[\w-]+)/
const HOSTS = /^(maps\.app\.goo\.gl|goo\.gl|g\.co|((www|maps|consent)\.)?google\.(com|com\.bd))$/

export default async (req: Request, { ip }: Context) => {
  if (tooMany(ip, 20)) return busy()
  let link = new URL(req.url).searchParams.get('u') ?? ''
  if (link.length > 300 || !SHORT.test(link)) return new Response('Not a Google Maps link', { status: 400 })
  for (let i = 0; i < 5; i++) {
    const r = await fetch(link, { redirect: 'manual', signal: AbortSignal.timeout(5000) }).catch(() => null)
    void r?.body?.cancel()
    const to = r?.headers.get('location')
    if (!to) break
    const next = new URL(to, link)
    if (next.protocol !== 'https:' || next.port || !HOSTS.test(next.hostname)) break // never fetch any other site
    link = next.href
    if (/google\./.test(next.hostname)) return Response.json({ url: link }, { headers: { 'cache-control': 'private, max-age=600' } })
  }
  return new Response('No place found', { status: 404 })
}

export const config: Config = {
  path: '/api/place',
  method: 'GET',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 20 },
}

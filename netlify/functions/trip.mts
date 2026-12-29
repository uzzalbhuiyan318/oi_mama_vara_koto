import type { Config, Context } from '@netlify/functions'
import { readTripLink, SITE, tripLine } from '../../src/lib/tripLink'
import { busy, tooMany } from '../shared/guard'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** The page behind a shared trip: a card for Facebook, X and the like. People go straight on to the app. */
export default async (req: Request, { ip }: Context) => {
  if (tooMany(ip, 60)) return busy()
  const url = new URL(req.url)
  const trip = readTripLink(url.searchParams)
  if (!trip) return Response.redirect(`https://${SITE}/`, 302)
  const title = esc(tripLine(trip))
  const about = trip.bn ? 'ওই মামা, ভাড়া কত? রিকশায় ওঠার আগেই ভাড়া জানুন।' : 'Oi mama, vara koto? Know the vara before you ride.'
  const html = `<!doctype html>
<html lang="${trip.bn ? 'bn' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${title}</title><meta name="description" content="${about}">
<meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${about}">
<meta property="og:url" content="${esc(`https://${SITE}/t${url.search}`)}">
<meta property="og:image" content="https://${SITE}/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"></head>
<body><p>${title}</p><p><a href="/">${about}</a></p><script>location.replace('/')</script></body></html>`
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=3600',
      'netlify-cdn-cache-control': 'public, durable, s-maxage=604800',
    },
  })
}

export const config: Config = {
  path: '/t',
  method: 'GET',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 60 },
}

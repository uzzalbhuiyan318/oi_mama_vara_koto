import { getStore } from '@netlify/blobs'
import type { Config } from '@netlify/functions'
import { checkProblem, isOld, problemKey } from '../../src/lib/problem'

/** Problems that riders report. They can be sent here but not read here: the owner reads them in Netlify, under Blobs. */

const MAX_PER_DAY = 300 // enough for real riders, and keeps a prank small

export default async (req: Request) => {
  const text = await req.text()
  if (text.length > 6000) return new Response('Too long', { status: 413 })
  let body: any = null
  try {
    body = JSON.parse(text)
  } catch {
    // answered below
  }
  const problem = checkProblem(body)
  if (!problem) return new Response('Not a valid report', { status: 400 })
  // `check` tries the whole path after a deploy without adding to the real reports.
  const store = getStore(body.check === true ? 'problem-reports-check' : 'problem-reports')
  const now = new Date()
  const { blobs } = await store.list({ prefix: `v1/${now.toISOString().slice(0, 10)}/` })
  if (blobs.length >= MAX_PER_DAY) return new Response('Too many reports today', { status: 429 })
  await store.setJSON(problemKey(problem, now, crypto.randomUUID().slice(0, 8)), { ...problem, sent: now.toISOString() })
  if (!blobs.length) {
    // The first report of a day clears out the old ones.
    const all = await store.list({ prefix: 'v1/' })
    await Promise.all(all.blobs.filter((b) => isOld(b.key.split('/')[1], now)).slice(0, 200).map((b) => store.delete(b.key)))
  }
  return Response.json({ ok: true }, { status: 201 })
}

export const config: Config = {
  path: '/api/problems',
  method: 'POST',
  rateLimit: { action: 'rate_limit', aggregateBy: ['ip', 'domain'], windowSize: 60, windowLimit: 10 },
}

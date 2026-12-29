/*
 * Ways to give up on a request that also work on phones that are a few years old:
 * AbortSignal.any needs iOS 17.4 or Chrome 116, and AbortSignal.timeout needs iOS 16 or Chrome 103.
 */

/** Ends after `ms`, or when `other` ends. */
export function giveUp(ms: number, other?: AbortSignal): AbortSignal {
  const c = new AbortController()
  const end = () => {
    clearTimeout(timer)
    c.abort()
  }
  const timer = setTimeout(end, ms)
  if (other?.aborted) end()
  else other?.addEventListener('abort', end, { once: true })
  return c.signal
}

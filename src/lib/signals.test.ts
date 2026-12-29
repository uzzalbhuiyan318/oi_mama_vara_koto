import { afterEach, describe, expect, it, vi } from 'vitest'
import { giveUp } from './signals'

afterEach(() => void vi.useRealTimers())

describe('giving up on a request', () => {
  it('works on phones without AbortSignal.any or AbortSignal.timeout', () => {
    vi.useFakeTimers()
    const old = [AbortSignal.any, AbortSignal.timeout]
    Object.assign(AbortSignal, { any: undefined, timeout: undefined })
    try {
      const typing = new AbortController()
      const [slow, replaced] = [giveUp(5000), giveUp(5000, typing.signal)]
      typing.abort()
      expect([slow.aborted, replaced.aborted]).toEqual([false, true])
      vi.advanceTimersByTime(5000)
      expect(slow.aborted).toBe(true)
      expect(giveUp(5000, typing.signal).aborted).toBe(true)
    } finally {
      Object.assign(AbortSignal, { any: old[0], timeout: old[1] })
    }
  })
})

import { describe, expect, it } from 'vitest'
import { checkProblem, isOld, MAX_TEXT, problemKey } from './problem'

const good = { kind: 'gps', text: 'It stops when I turn', app: 'index-abc.js', device: 'Android 10', lang: 'en' }

describe('problem reports', () => {
  it('keeps a proper report, in either language', () => {
    expect(checkProblem(good)).toEqual(good)
    expect(checkProblem({ ...good, text: 'রাস্তা ভুল\nদেখাচ্ছে, র‌্যাম্প', lang: 'bn' })?.text).toBe('রাস্তা ভুল\nদেখাচ্ছে, র‌্যাম্প')
  })
  it('refuses empty and made-up ones', () => {
    for (const bad of [null, 'x', {}, { ...good, kind: 'spam' }, { ...good, text: '  a ' }, { ...good, text: 5 }]) expect(checkProblem(bad)).toBeNull()
  })
  it('drops everything it was not asked for', () => {
    const p = checkProblem({ ...good, text: `${'a'.repeat(5000)}\u0000`, at: [90.4, 23.7], device: 7 })!
    expect(Object.keys(p).sort()).toEqual(['app', 'device', 'kind', 'lang', 'text'])
    expect(p.text).toHaveLength(MAX_TEXT)
    expect(p.device).toBe('')
  })
  it('is filed by day and erased after half a year', () => {
    const now = new Date('2026-12-28T09:05:00Z')
    expect(problemKey(checkProblem(good)!, now, 'ab12')).toBe('v1/2026-12-28/gps/09-05-ab12')
    expect(isOld('2026-12-01', now)).toBe(false)
    expect(isOld('2026-06-01', now)).toBe(true)
    expect(isOld('nonsense', now)).toBe(false)
  })
})

/*
 * A problem that a rider tells us about. It holds what they typed and which phone and version it was, and nothing about
 * where they are. Used by the app and netlify/functions/problems.mts.
 */

export const KINDS = ['place', 'vara', 'road', 'gps', 'app', 'other'] as const
export type Kind = (typeof KINDS)[number]
export const MAX_TEXT = 800

export interface Problem { kind: Kind; text: string; app: string; device: string; lang: 'en' | 'bn' }

const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/[^\P{C}\n\u200c\u200d]/gu, '').trim().slice(0, max) : '')

/** Returns a clean report, or null when there is nothing to act on. */
export function checkProblem(raw: unknown): Problem | null {
  const r = raw as Problem
  if (!r || typeof r !== 'object' || !KINDS.includes(r.kind)) return null
  const text = clean(r.text, MAX_TEXT)
  if (text.length < 3) return null
  return { kind: r.kind, text, app: clean(r.app, 40), device: clean(r.device, 220), lang: r.lang === 'bn' ? 'bn' : 'en' }
}

/** Reports are filed by day and kind, so they are easy to look through. */
export const problemKey = (p: Problem, at: Date, id: string) => `v1/${at.toISOString().slice(0, 10)}/${p.kind}/${at.toISOString().slice(11, 16).replace(':', '-')}-${id}`

const KEEP_DAYS = 180
/** Old enough to be erased. */
export const isOld = (day: string, now: Date) => /^\d{4}-\d\d-\d\d$/.test(day) && now.getTime() - Date.parse(day) > KEEP_DAYS * 86_400_000

export type Mood = 'day' | 'night' | 'rain'
export const MOODS: Mood[] = ['day', 'night', 'rain']

/** Dark from six in the evening to half past five, Dhaka time (UTC+6, no summer time). */
export function moodNow(now = Date.now()): Mood {
  const hour = (now / 3_600_000 + 6) % 24
  return hour >= 18 || hour < 5.5 ? 'night' : 'day'
}

export const LOOK = {
  day: { haze: '#d6dbdc', near: 70, far: 330, sky: '#dbe7f2', earth: '#8f8577', fill: 1.0, sun: '#fff0d8', beam: 3.6, exposure: 0.92, lamps: 0, glint: 0.55 },
  night: { haze: '#2a2f3f', near: 45, far: 260, sky: '#7f98cf', earth: '#3a3a4a', fill: 1.7, sun: '#9db4e6', beam: 0.8, exposure: 1.15, lamps: 1, glint: 0.5 },
  rain: { haze: '#a3abad', near: 25, far: 170, sky: '#cfdadf', earth: '#7d7c74', fill: 2.5, sun: '#dfe6e8', beam: 0.8, exposure: 1.08, lamps: 0.35, glint: 0.9 },
} satisfies Record<Mood, object>

export type Mood = 'day' | 'night' | 'rain'
export const MOODS: Mood[] = ['day', 'night', 'rain']

/** Dark from six in the evening to half past five, Dhaka time (UTC+6, no summer time). */
export function moodNow(now = Date.now()): Mood {
  const hour = (now / 3_600_000 + 6) % 24
  return hour >= 18 || hour < 5.5 ? 'night' : 'day'
}

export const LOOK = {
  day: { haze: '#d3e4e6', near: 90, far: 330, sky: '#dff0ff', earth: '#a59a82', fill: 2.1, sun: '#fff0d2', beam: 2.6, exposure: 1.12, lamps: 0 },
  night: { haze: '#18233a', near: 45, far: 260, sky: '#7f98cf', earth: '#3a3a4a', fill: 1.7, sun: '#9db4e6', beam: 0.8, exposure: 1.15, lamps: 1 },
  rain: { haze: '#98a5aa', near: 25, far: 170, sky: '#cfdadf', earth: '#7d7c74', fill: 2.5, sun: '#dfe6e8', beam: 0.8, exposure: 1.08, lamps: 0.35 },
} satisfies Record<Mood, object>

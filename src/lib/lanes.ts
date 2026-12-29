import { alongPath, distanceM, pathLength, pointAlong, type LngLat } from './geo'

/*
 * Lanes that are missing from the map, learned from riders. Used by the app and netlify/functions/roads.mts.
 * A lane is only its own line: nothing says whose trip it came from, or where that trip began or ended.
 */

export interface Lane { path: LngLat[]; trips: number }

/** One phone can be wrong. A lane is shown to others only when this many people agree. */
export const MIN_TRIPS = 3
export const MIN_LANE_M = 60
const MAX_LANE_M = 3000
const MAX_POINTS = 40

/** Drops points that lie within `tolerance` metres of the line through their neighbours. */
export function simplify(path: LngLat[], tolerance: number): LngLat[] {
  if (path.length < 3) return path
  const [a, b] = [path[0], path[path.length - 1]]
  let far = { i: 0, d: 0 }
  for (let i = 1; i < path.length - 1; i++) {
    const { d } = alongPath([a, b], path[i])
    const gap = Number.isFinite(d) ? d : distanceM(a, path[i])
    if (gap > far.d) far = { i, d: gap }
  }
  if (far.d <= tolerance) return [a, b]
  return [...simplify(path.slice(0, far.i + 1), tolerance).slice(0, -1), ...simplify(path.slice(far.i), tolerance)]
}

/** Short text for a line, to about one metre. */
export function encodeLane(path: LngLat[]): string {
  let [x, y] = [0, 0]
  return path.flatMap((p) => {
    const [nx, ny] = [Math.round(p[0] * 1e5), Math.round(p[1] * 1e5)]
    const out = [(nx - x).toString(36), (ny - y).toString(36)]
    ;[x, y] = [nx, ny]
    return out
  }).join('.')
}

/** Reads such text back, or null for anything that cannot be a lane in Bangladesh. */
export function decodeLane(text: unknown): LngLat[] | null {
  if (typeof text !== 'string' || text.length > 480 || !/^-?[\da-z]+(\.-?[\da-z]+){3,}$/.test(text)) return null
  const n = text.split('.').map((s) => parseInt(s, 36))
  if (n.length % 2 || n.length > MAX_POINTS * 2) return null
  let [x, y] = [0, 0]
  const path: LngLat[] = []
  for (let i = 0; i < n.length; i += 2) {
    x += n[i]
    y += n[i + 1]
    path.push([x / 1e5, y / 1e5])
  }
  if (path.some(([a, b]) => !(a >= 88 && a <= 92.7 && b >= 20.5 && b <= 26.7))) return null
  const length = pathLength(path)
  return length >= MIN_LANE_M && length <= MAX_LANE_M ? path : null
}

const SAMPLES = 24
const sample = (path: LngLat[]) => {
  const l = pathLength(path)
  return Array.from({ length: SAMPLES + 1 }, (_, i) => pointAlong(path, (l * i) / SAMPLES).at)
}
const agree = (a: LngLat[], b: LngLat[]) => {
  const d = a.map((p, i) => distanceM(p, b[i]))
  return Math.max(...d) <= 30 && d.reduce((s, x) => s + x, 0) / d.length <= 15
}

/** Puts reports of the same lane together, whichever way they were ridden, and averages out the GPS error. `who` says whose each one is: somebody counts once. */
export function mergeLanes(paths: LngLat[][], who?: string[]): Lane[] {
  const groups: (LngLat[][] & { who?: Set<string> })[] = []
  for (const [n, path] of paths.entries()) {
    const s = sample(path)
    const back = [...s].reverse()
    let home = false
    for (const g of groups) {
      const same = agree(g[0], s) ? s : agree(g[0], back) ? back : null
      if (!same) continue
      home = true
      if (who && g.who!.has(who[n])) break
      g.who?.add(who![n])
      g.push(same)
      break
    }
    if (!home) groups.push(Object.assign([s], who && { who: new Set([who[n]]) }))
  }
  return groups.map((g) => ({
    trips: g.length,
    path: simplify(g[0].map((_, i) => [g.reduce((a, l) => a + l[i][0], 0) / g.length, g.reduce((a, l) => a + l[i][1], 0) / g.length] as LngLat), 2),
  }))
}

function cut(path: LngLat[], from: number, to: number): LngLat[] {
  const out: LngLat[] = [pointAlong(path, from).at]
  let done = 0
  for (let i = 1; i < path.length; i++) {
    done += distanceM(path[i - 1], path[i])
    if (done > from && done < to) out.push(path[i])
  }
  return [...out, pointAlong(path, to).at]
}

/** Uses a lane wherever it joins two places on the route by a clearly shorter way. */
export function takeShortcuts(route: LngLat[], lanes: LngLat[][]): { path: LngLat[]; saved: number } {
  let path = route
  let saved = 0
  for (const lane of lanes) {
    const [a, b] = [alongPath(path, lane[0]), alongPath(path, lane[lane.length - 1])]
    if (a.d > 20 || b.d > 20) continue
    const gain = Math.abs(a.along - b.along) - pathLength(lane) - a.d - b.d
    if (gain < 60) continue
    const way = a.along < b.along ? lane : [...lane].reverse()
    const [s, e] = [Math.min(a.along, b.along), Math.max(a.along, b.along)]
    path = [...cut(path, 0, s), ...way, ...cut(path, e, pathLength(path))]
    saved += gain
  }
  return { path, saved }
}

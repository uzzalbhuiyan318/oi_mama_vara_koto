import { inside, loadTile, Local, nearest, type Building, type Pt, type Road } from '../street/tiles'
import { distanceM, pathLength, type LngLat } from './geo'
import { MIN_LANE_M, simplify } from './lanes'

const GOOD_ACCURACY_M = 20
const BIGGEST_GAP_M = 45

/**
 * Finds where a ride left the known roads and came back to them.
 * The parts before the first known road and after the last one are never used: they lead to somebody's door.
 */
export function lanesIn(path: LngLat[], accuracy: number[], roads: Road[], buildings: Building[], local: Local): LngLat[][] {
  const pts = path.map(local.fromLngLat)
  const near = pts.map((p) => {
    let best = { gap: Infinity, at: p }
    for (const r of roads) {
      const n = nearest(p, r.pts)
      if (n.d - r.width / 2 < best.gap) best = { gap: n.d - r.width / 2, at: n.at }
    }
    return best
  })
  const found: LngLat[][] = []
  let lastOn = -1
  for (let i = 0; i < pts.length; i++) {
    if (near[i].gap > 5) continue
    const from = lastOn
    lastOn = i
    if (from < 0 || i - from < 4) continue
    const between = Array.from({ length: i - from - 1 }, (_, k) => from + 1 + k)
    // A parallel line a few metres off is GPS error on the known road, not a new lane.
    if (Math.max(...between.map((k) => near[k].gap)) < 18) continue
    if (between.some((k) => !(accuracy[k] <= GOOD_ACCURACY_M))) continue
    const line = [local.toLngLat(near[from].at), ...between.map((k) => path[k]), local.toLngLat(near[i].at)]
    if (line.some((p, k) => k > 0 && distanceM(line[k - 1], p) > BIGGEST_GAP_M)) continue
    // Nobody rides through walls. A few hits are normal with GPS error.
    const hits = between.filter((k) => buildings.some((b) => inside(pts[k] as Pt, b.ring))).length
    if (hits > between.length * 0.35) continue
    let lane = simplify(line, 3)
    if (lane.length > 40) lane = simplify(line, 8)
    if (lane.length <= 40 && pathLength(lane) >= MIN_LANE_M) found.push(lane)
  }
  return found
}

/** Looks up the map around a finished ride and returns the lanes it does not have. */
export async function findLanes(path: LngLat[], accuracy: number[]): Promise<LngLat[][]> {
  if (path.length < 6 || accuracy.length !== path.length) return []
  const local = new Local(path[0])
  const keys = new Set<string>()
  for (const p of path) {
    const [x, z] = local.fromLngLat(p)
    for (const [dx, dz] of [[-60, -60], [60, -60], [-60, 60], [60, 60]]) keys.add(local.tileAt([x + dx, z + dz]).join('/'))
  }
  if (keys.size > 16) return []
  const tiles = await Promise.all([...keys].map((k) => loadTile(Number(k.split('/')[0]), Number(k.split('/')[1]), local)))
  return lanesIn(path, accuracy, tiles.flatMap((t) => t.roads), tiles.flatMap((t) => t.buildings), local)
}

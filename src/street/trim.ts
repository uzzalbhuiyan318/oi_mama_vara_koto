import { nearest, signedArea, type Pt, type Road } from './tiles'

/** Space kept free beside each road, for its pavement or shoulder. */
const MARGIN: Record<Road['kind'], number> = { main: 2.6, mid: 1.5, lane: 0.7, path: 0.4 }

/** Keeps the part of a ring where side(p) ≥ 0. */
function cut(ring: Pt[], side: (p: Pt) => number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]]
    const [da, db] = [side(a), side(b)]
    if (da >= 0) out.push(a)
    if (da * db < 0) out.push([a[0] + ((b[0] - a[0]) * da) / (da - db), a[1] + ((b[1] - a[1]) * da) / (da - db)])
  }
  return out
}

/** The part of a–b inside the ring's bounding box, or null when it misses it. */
function overlap(a: Pt, b: Pt, box: number[], grow: number): [Pt, Pt] | null {
  let [t0, t1] = [0, 1]
  for (const k of [0, 1] as const) {
    const [d, lo, hi] = [b[k] - a[k], box[k] - grow - a[k], box[k + 2] + grow - a[k]]
    if (Math.abs(d) < 1e-9) {
      if (lo > 0 || hi < 0) return null
      continue
    }
    t0 = Math.max(t0, Math.min(lo / d, hi / d))
    t1 = Math.min(t1, Math.max(lo / d, hi / d))
  }
  const at = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  return t0 < t1 ? [at(t0), at(t1)] : null
}

/** How near a stretch of road comes to a building, looking every metre and at the building's corners. */
function gapTo(ring: Pt[], a: Pt, b: Pt): number {
  const closed = [...ring, ring[0]]
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))
  let d = Infinity
  for (let i = 0; i <= n; i++) d = Math.min(d, nearest([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], closed).d)
  for (const p of ring) d = Math.min(d, nearest(p, [a, b]).d)
  return d
}

/**
 * Many building outlines on the map were traced from the air and lie a few metres off, some of them across a road.
 * The road is the surer of the two, so a building gives way. Null when nothing useful is left of it.
 */
export function clearOfRoads(ring: Pt[], roads: Road[]): Pt[] | null {
  const full = Math.abs(signedArea(ring))
  for (const r of roads) {
    const room = r.width / 2 + MARGIN[r.kind]
    for (let i = 1; i < r.pts.length; i++) {
      const box = [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))]
      const [p, q] = [r.pts[i - 1], r.pts[i]]
      const l = Math.hypot(q[0] - p[0], q[1] - p[1])
      const near = l > 0.01 && overlap(p, q, box, room)
      if (!near) continue
      const cross = [...ring, ring[0]].some((_, k, c) => k > 0 && meets(c[k - 1], c[k], near[0], near[1]))
      if (!cross && gapTo(ring, near[0], near[1]) >= room - 0.05) continue
      // Keep the larger side of the road.
      const side = (s: number) => (v: Pt) => s * (-(v[0] - p[0]) * (q[1] - p[1]) + (v[1] - p[1]) * (q[0] - p[0])) / l - room
      const [left, right] = [cut(ring, side(1)), cut(ring, side(-1))]
      const [A, B] = [left, right].map((c) => (c.length > 2 ? Math.abs(signedArea(c)) : 0))
      ring = A >= B ? left : right
      if (Math.max(A, B) < Math.max(10, full * 0.12)) return null
    }
  }
  return ring
}

function meets(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const s = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  return s(a, b, c) * s(a, b, d) < 0 && s(c, d, a) * s(c, d, b) < 0
}

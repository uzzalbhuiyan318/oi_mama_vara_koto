import { giveUp } from '../lib/signals'
import { VectorTile, type VectorTileFeature } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import type { LngLat } from '../lib/geo'
import { TILES_URL } from '../lib/services'

/* Reads the same free map tiles as the flat map and turns them into metres around a starting point: +x east, +z south. */

export type Pt = [number, number]
export interface Road { pts: Pt[]; width: number; kind: 'main' | 'mid' | 'lane' | 'path'; oneway: number; dirt?: boolean }
export interface Building { ring: Pt[]; height: number; seed: number }
export interface Area { rings: Pt[][]; box: [number, number, number, number] }
export interface Sign { at: Pt; name: string; rank: number }
export interface StreetTile { key: string; roads: Road[]; buildings: Building[]; green: Area[]; water: Area[]; viaducts: { pts: Pt[]; wide: number }[]; signs: Sign[]; names: { pts: Pt[]; name: string }[] }

const Z = 14
const N = 2 ** Z
const WIDTH: Record<string, [Road['kind'], number]> = {
  motorway: ['main', 14], trunk: ['main', 13], primary: ['main', 12], secondary: ['main', 10.5], tertiary: ['mid', 8.5],
  minor: ['mid', 6.5], busway: ['mid', 7], service: ['lane', 4.2], track: ['path', 3], path: ['path', 2],
}

const worldX = (lng: number) => ((lng + 180) / 360) * N
const worldY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180)
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N
}

/** Converts between coordinates and local metres. Accurate enough across a city. */
export class Local {
  private x0: number
  private y0: number
  readonly tileM: number
  constructor(origin: LngLat) {
    this.x0 = worldX(origin[0])
    this.y0 = worldY(origin[1])
    this.tileM = (40075016.686 * Math.cos((origin[1] * Math.PI) / 180)) / N
  }
  fromLngLat = (p: LngLat): Pt => [(worldX(p[0]) - this.x0) * this.tileM, (worldY(p[1]) - this.y0) * this.tileM]
  toLngLat = (p: Pt): LngLat => {
    const n = Math.PI * (1 - (2 * (this.y0 + p[1] / this.tileM)) / N)
    return [((this.x0 + p[0] / this.tileM) / N) * 360 - 180, (Math.atan(Math.sinh(n)) * 180) / Math.PI]
  }
  fromTile = (tx: number, ty: number, px: number, py: number, extent: number): Pt => [
    (tx + px / extent - this.x0) * this.tileM, (ty + py / extent - this.y0) * this.tileM,
  ]
  tileAt = (p: Pt): Pt => [Math.floor(this.x0 + p[0] / this.tileM), Math.floor(this.y0 + p[1] / this.tileM)]
}

export function signedArea(r: Pt[]): number {
  let a = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]
  return a / 2
}

export function inside(p: Pt, ring: Pt[]): boolean {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}

export const inArea = (p: Pt, a: Area) =>
  p[0] >= a.box[0] && p[0] <= a.box[2] && p[1] >= a.box[1] && p[1] <= a.box[3] && inside(p, a.rings[0]) && !a.rings.slice(1).some((h) => inside(p, h))

let template: Promise<string> | null = null
const tileTemplate = () =>
  (template ??= fetch(TILES_URL).then(async (r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return (await r.json()).tiles[0] as string
  }).catch((e) => {
    template = null
    throw e
  }))

export async function loadTile(tx: number, ty: number, local: Local): Promise<StreetTile> {
  const url = (await tileTemplate()).replace('{z}', String(Z)).replace('{x}', String(tx)).replace('{y}', String(ty))
  const res = await fetch(url, { signal: giveUp(20_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const vt = new VectorTile(new PbfReader(new Uint8Array(await res.arrayBuffer())))
  const out: StreetTile = { key: `${tx}/${ty}`, roads: [], buildings: [], green: [], water: [], viaducts: [], signs: [], names: [] }

  const each = (layer: string, fn: (f: VectorTileFeature, parts: Pt[][], p: Record<string, any>) => void) => {
    const l = vt.layers[layer]
    for (let i = 0; i < (l?.length ?? 0); i++) {
      const f = l.feature(i)
      fn(f, f.loadGeometry().map((r) => r.map((q) => local.fromTile(tx, ty, q.x, q.y, l.extent))), f.properties)
    }
  }
  const nameOf = (p: Record<string, any>): string => p['name:en'] ?? p.name_en ?? p['name:latin'] ?? p.name ?? ''
  const areas = (parts: Pt[][], into: Area[]) => {
    for (const ring of parts) {
      if (ring.length < 4) continue
      const open = ring.slice(0, -1)
      if (signedArea(open) > 0) {
        const [xs, zs] = [open.map((q) => q[0]), open.map((q) => q[1])]
        into.push({ rings: [open], box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] })
      } else into.at(-1)?.rings.push(open)
    }
  }

  each('transportation', (f, parts, p) => {
    if (f.type !== 2) return
    if (p.class === 'rail' || p.class === 'transit') {
      if (p.brunnel === 'bridge') out.viaducts.push(...parts.map((pts) => ({ pts, wide: 4.6 })))
      return
    }
    // Expressways run above the street. Rickshaws are not allowed up there.
    if (/^motorway/.test(p.class) && p.brunnel === 'bridge') return void out.viaducts.push(...parts.map((pts) => ({ pts, wide: p.ramp ? 4 : 8.5 })))
    const w = WIDTH[p.class]
    if (!w || p.brunnel === 'tunnel') return
    for (const pts of parts) if (pts.length > 1) out.roads.push({ pts, kind: w[0], width: p.oneway && w[0] === 'main' ? w[1] * 0.75 : w[1], oneway: Number(p.oneway) || 0, dirt: p.surface === 'unpaved' })
  })
  each('building', (_f, parts, p) => {
    for (const r of parts) {
      const ring = r.slice(0, -1)
      const area = signedArea(ring)
      if (ring.length < 3 || area < 12) continue
      const cx = ring.reduce((s, q) => s + q[0], 0) / ring.length
      const cz = ring.reduce((s, q) => s + q[1], 0) / ring.length
      const [hx, hy] = local.tileAt([cx, cz])
      if (hx !== tx || hy !== ty) continue // the neighbouring tile draws it
      const seed = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453) % 1
      // Tiles give 5 m when nobody recorded a height. Vary those a little so streets do not look like one long wall.
      const known = p.render_height > 5
      out.buildings.push({ ring, seed, height: known ? p.render_height : area < 40 ? 3.4 : 3.4 + 3.2 * Math.floor(1 + seed * 4) })
    }
  })
  each('landcover', (_f, parts, p) => ['grass', 'wood', 'farmland', 'wetland'].includes(p.class) && areas(parts, out.green))
  each('park', (f, parts) => f.type === 3 && areas(parts, out.green))
  each('water', (_f, parts) => areas(parts, out.water))
  each('poi', (_f, parts, p) => {
    const name = nameOf(p)
    if (name && parts[0]?.[0]) out.signs.push({ at: parts[0][0], name, rank: Number(p.rank) || 99 })
  })
  each('transportation_name', (_f, parts, p) => {
    const name = /^motorway/.test(p.class) ? '' : nameOf(p)
    if (name) for (const pts of parts) out.names.push({ pts, name })
  })
  fitRoads(out.roads, out.buildings)
  return out
}

/** Closest point on a line, with its distance and the direction of that segment. */
export function nearest(p: Pt, pts: Pt[]): { d: number; at: Pt; dir: Pt } {
  let best = { d: Infinity, at: pts[0], dir: [0, -1] as Pt }
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
    const len2 = dx * dx + dz * dz
    if (!len2) continue
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2))
    const at: Pt = [a[0] + dx * t, a[1] + dz * t]
    const d = Math.hypot(p[0] - at[0], p[1] - at[1])
    if (d < best.d) best = { d, at, dir: [dx / Math.sqrt(len2), dz / Math.sqrt(len2)] }
  }
  return best
}

interface Snap { at: Pt; heading: number; left: number; right: number; along: number }
/** GPS wanders several metres, so draw the rider on the road they are most likely using: near, and heading the same way. */
export function snapToRoad(p: Pt, headingDeg: number, roads: Road[], reach = 18): Snap | null {
  const h: Pt = [Math.sin((headingDeg * Math.PI) / 180), -Math.cos((headingDeg * Math.PI) / 180)]
  let best: Snap | null = null
  let bestCost = Infinity
  for (const r of roads) {
    const n = nearest(p, r.pts)
    if (n.d > reach) continue
    const along = n.dir[0] * h[0] + n.dir[1] * h[1]
    const cost = n.d + 14 * (1 - Math.abs(along)) + (r.kind === 'path' ? 3 : 0)
    if (cost >= bestCost) continue
    bestCost = cost
    // Traffic keeps left. The rider's left is (h.z, -h.x).
    const side = r.oneway || r.kind === 'path' ? 0 : r.width * 0.22
    // Follow the road's own direction unless the rider is clearly crossing or turning.
    const sign = along < 0 ? -1 : 1
    const dir: Pt = Math.abs(along) > 0.75 ? [n.dir[0] * sign, n.dir[1] * sign] : h
    best = { at: [n.at[0] + dir[1] * side, n.at[1] - dir[0] * side], heading: (Math.atan2(dir[0], -dir[1]) * 180) / Math.PI, left: Math.max(0, r.width / 2 - 0.7 - side), right: Math.max(0, r.width / 2 - 0.7 + side), along: (Math.atan2(n.dir[0] * sign, -n.dir[1] * sign) * 180) / Math.PI }
  }
  return best
}

const median = (n: number[]) => n.sort((a, b) => a - b)[Math.floor(n.length / 2)]
/**
 * The map does not say how wide a small street is, but the houses along it do. In a narrow goli they stand
 * three or four metres apart, so the street is drawn that narrow instead of cutting the houses back.
 */
export function fitRoads(roads: Road[], buildings: Building[]) {
  const [size, reach] = [16, 9]
  const grid = new Map<string, [Pt, Pt][]>()
  const key = (x: number, z: number) => `${Math.floor(x / size)},${Math.floor(z / size)}`
  for (const b of buildings) {
    b.ring.forEach((p, i) => {
      const q = b.ring[(i + 1) % b.ring.length]
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8))
      for (const k of new Set(Array.from({ length: n + 1 }, (_, j) => key(p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n)))) grid.get(k)?.push([p, q]) ?? grid.set(k, [[p, q]])
    })
  }
  /** Distance from p to the first wall in direction d. */
  const wall = (p: Pt, d: Pt) => {
    let best = Infinity
    for (const k of new Set([0, reach / 2, reach].map((t) => key(p[0] + d[0] * t, p[1] + d[1] * t)))) {
      for (const [a, b] of grid.get(k) ?? []) {
        const [ex, ez, ax, az] = [b[0] - a[0], b[1] - a[1], a[0] - p[0], a[1] - p[1]]
        const det = ex * d[1] - ez * d[0]
        if (Math.abs(det) < 1e-9) continue
        const [t, u] = [(ex * az - ez * ax) / det, (d[0] * az - d[1] * ax) / det]
        if (t > 0 && t < best && u >= 0 && u <= 1) best = t
      }
    }
    return best
  }
  for (const r of roads) {
    if (r.kind !== 'lane' && !(r.kind === 'mid' && r.width < 7)) continue
    const [left, right]: number[][] = [[], []]
    let looks = 0
    for (let i = 1; i < r.pts.length; i++) {
      const [a, b] = [r.pts[i - 1], r.pts[i]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      const n: Pt = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
      for (let s = Math.min(5, l / 2); s < l; s += 10) {
        const p: Pt = [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l]
        looks++
        const [x, y] = [wall(p, n), wall(p, [-n[0], -n[1]])]
        if (Math.min(x, y) < 0.8) continue // the outline lies on the road, so it says nothing about the width
        if (x < reach) left.push(x)
        if (y < reach) right.push(y)
      }
    }
    if (Math.min(left.length, right.length) < Math.max(1, looks * 0.35)) continue
    r.width = Math.max(3, Math.min(r.width, median(left) + median(right) - 1.4))
    if (r.width < 5.2) r.kind = 'lane'
  }
}

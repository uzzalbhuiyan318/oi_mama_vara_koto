import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildVehicle } from '../map/vehicles'
import type { City } from './city'
import { nearest, type Pt, type Road } from './tiles'
import { plan, type Near } from '../lib/passing'

/* Background vehicles, for atmosphere only. They are not real traffic. */

export const paintMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.15 })

/** Folds a many-part model into one mesh with the colours stored in its corners. */
export function bake(model: T.Object3D): T.BufferGeometry {
  model.updateMatrixWorld(true)
  const parts: T.BufferGeometry[] = []
  model.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld)
    g.deleteAttribute('uv')
    const c = (o.material as T.MeshStandardMaterial).color
    const n = g.attributes.position.count
    g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3))
    parts.push(g)
  })
  return mergeGeometries(parts)
}

function block(parts: [w: number, h: number, d: number, x: number, y: number, z: number, color: string][], wheels: Pt[], r: number, extra: [T.BufferGeometry, string][] = []): T.BufferGeometry {
  // `extra` holds shapes that are not boxes.
  const g = new T.Group()
  const mesh = (geo: T.BufferGeometry, color: string) => {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color }))
    g.add(m)
    return m
  }
  for (const [w, h, d, x, y, z, c] of parts) mesh(new T.BoxGeometry(w, h, d), c).position.set(x, y, z)
  for (const [geo, c] of extra) mesh(geo, c)
  for (const [x, z] of wheels) mesh(new T.CylinderGeometry(r * 0.55, r * 0.55, 0.24, 12).rotateZ(Math.PI / 2), '#a9adae').position.set(x, r, z)
  for (const [x, z] of wheels) mesh(new T.CylinderGeometry(r, r, 0.22, 14).rotateZ(Math.PI / 2), '#1c2023').position.set(x, r, z)
  return bake(g)
}

const GLASS = '#1c2529'
/** A body cut from its side view, with rounded edges. Points are [along, height]; the front is at −. */
function body(side: Pt[], width: number, round: number): T.BufferGeometry {
  const shape = new T.Shape(side.map(([z, y]) => new T.Vector2(z, y)))
  const g = new T.ExtrudeGeometry(shape, { depth: width - round * 2, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 3, curveSegments: 4 })
  return g.translate(0, 0, -(width - round * 2) / 2).rotateY(-Math.PI / 2)
}
const LOW: Pt[] = [[-2.1, 0.32], [-2.12, 0.62], [-2.0, 0.8], [-1.05, 0.95], [1.5, 0.98], [2.05, 0.93], [2.12, 0.6], [2.08, 0.32]]
const CABIN: Pt[] = [[-1.2, 0.9], [-0.45, 1.42], [0.95, 1.45], [1.75, 0.93]]
const ROOF: Pt[] = [[-0.5, 1.38], [-0.42, 1.47], [0.95, 1.5], [1.05, 1.4]]
const car = (c: string) =>
  block([[1.34, 0.12, 0.05, 0, 0.78, 2.11, '#8f1f1c'], [0.3, 0.13, 0.05, 0.6, 0.7, -2.1, '#fff8e0'], [0.3, 0.13, 0.05, -0.6, 0.7, -2.1, '#fff8e0'], [0.5, 0.12, 0.03, 0, 0.55, 2.13, '#e9e9e2'], [1.6, 0.1, 0.05, 0, 0.4, 2.12, '#25282a'], [0.16, 0.1, 0.16, 0.92, 1.0, -0.75, c], [0.16, 0.1, 0.16, -0.92, 1.0, -0.75, c]],
    [[-0.76, -1.32], [0.76, -1.32], [-0.76, 1.32], [0.76, 1.32]], 0.32, [[body(LOW, 1.74, 0.1), c], [body(CABIN, 1.52, 0.09), '#1c2529'], [body(ROOF, 1.42, 0.04), c]])
const bus = () =>
  block([[2.4, 1.0, 8.6, 0, 1.05, 0, '#93352e'], [2.36, 0.9, 8.4, 0, 1.95, 0, GLASS], [2.4, 0.45, 8.6, 0, 2.6, 0, '#cfc9bb'], [2.0, 0.08, 7.6, 0, 2.86, 0, '#a9a498'], [2.43, 0.12, 8.63, 0, 1.5, 0, '#c9a245'], ...[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].map((z): [number, number, number, number, number, number, string] => [2.41, 0.9, 0.12, 0, 1.95, z, '#93352e']), [2.0, 0.2, 0.06, 0, 0.9, 4.33, '#ffdb70']],
    [[-1.1, -2.8], [1.1, -2.8], [-1.1, 2.6], [1.1, 2.6]], 0.5)
const cng = () =>
  block([[1.25, 0.75, 1.5, 0, 0.75, 0.45, '#2c8a45'], [0.9, 0.7, 0.8, 0, 0.72, -0.75, '#2c8a45'], [1.2, 0.62, 1.9, 0, 1.42, 0.15, GLASS], [1.3, 0.12, 2.1, 0, 1.78, 0.15, '#237339'], [1.0, 0.3, 0.05, 0, 0.9, 1.21, '#ffc928']],
    [[-0.55, 0.75], [0.55, 0.75], [0, -1.0]], 0.24)

/** `off` is how far it has moved over from its own lane, to the right. */
interface Mover { mesh: T.Mesh; road: Road | null; s: number; dir: 1 | -1; speed: number; v: number; at: Pt; d: Pt; off: number; half: number; wide: number; still: number; last: number; lean: number }
export interface Seen { at: Pt; d: Pt; v: number; half: number; wide: number }

function pointOn(pts: Pt[], s: number): { at: Pt; dir: Pt } | null {
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (l && s <= l) return { at: [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }
    s -= l
  }
  return null
}

const lengthOf = (pts: Pt[]) => pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0)

export class Traffic {
  readonly group = new T.Group()
  private movers: Mover[]
  constructor() {
    const rick = bake(buildVehicle('rickshaw', false))
    const tesla = bake(buildVehicle('tesla', false))
    // shape, speed, half its length and half its width
    const all: [T.BufferGeometry, number, number, number][] = [
      [rick, 3.3, 1.35, 0.6], [car('#d9dde0'), 7, 2.15, 0.9], [cng(), 6.5, 1.3, 0.65], [tesla, 4.6, 1.4, 0.65], [bus(), 6, 4.35, 1.2], [rick, 2.9, 1.35, 0.6],
      [car('#8c1f2b'), 7.5, 2.15, 0.9], [rick, 3.7, 1.35, 0.6], [cng(), 6, 1.3, 0.65], [car('#22303c'), 7, 2.15, 0.9], [rick, 3.1, 1.35, 0.6], [tesla, 5, 1.4, 0.65],
    ]
    this.movers = all.map(([geo, speed, half, wide]) => {
      const mesh = new T.Mesh(geo, paintMat)
      mesh.castShadow = true
      mesh.visible = false
      this.group.add(mesh)
      return { mesh, road: null, s: 0, dir: 1, speed, v: speed, at: [0, 0], d: [0, -1], off: 0, half, wide, still: 0, last: speed, lean: 0 }
    })
  }

  /** Everyone on the road now, so the rider can go round them. */
  seen = (): Seen[] => this.movers.filter((m) => m.road)

  /** Where the vehicle keeps when the road is free: left on a two-way road. Metres right of the middle. */
  private home = (m: Mover, r: Road) => (r.oneway ? (m.speed < 5.5 ? -0.24 : 0.18) : -0.25) * r.width

  update(dt: number, rider: Seen, city: City, people: Seen[] = []) {
    const me = rider.at
    const roads = city.roadsNear(me, 130).filter((r) => r.kind === 'main' || r.kind === 'mid')
    const glide = 1 - Math.exp(-dt / 0.3)
    for (const m of this.movers) {
      const fresh = !m.road
      if (!m.road) this.enter(m, me, roads)
      if (!m.road) continue
      m.s += m.v * dt * m.dir
      let p = m.s >= 0 ? pointOn(m.road.pts, m.s) : null
      if (!p && this.nextRoad(m, roads)) p = pointOn(m.road.pts, m.s)
      if (!p) {
        this.leave(m)
        continue
      }
      const d: Pt = [p.dir[0] * m.dir, p.dir[1] * m.dir]
      const [r, home] = [m.road, this.home(m, m.road)]
      const far = Math.hypot(rider.at[0] - m.at[0], rider.at[1] - m.at[1])
      m.still = m.v < 0.3 ? m.still + dt : 0
      if (far > 220 || (m.still > 8 && far > 25)) {
        this.leave(m)
        continue
      }

      const near: Near[] = []
      for (const o of [rider, ...this.seen(), ...people]) {
        if (o === (m as Seen)) continue
        const [dx, dz] = [o.at[0] - m.at[0], o.at[1] - m.at[1]]
        if (Math.hypot(dx, dz) > 45) continue
        // Across the road, measured where they are: right on bends too.
        const n = nearest(o.at, r.pts)
        const along = n.dir[0] * m.dir * o.d[0] + n.dir[1] * m.dir * o.d[1]
        const side = n.d < r.width / 2 + 1 && (o.half < 1 || Math.abs(along) > 0.5)
          ? ((o.at[1] - n.at[1]) * n.dir[0] - (o.at[0] - n.at[0]) * n.dir[1]) * m.dir - home
          : dz * d[0] - dx * d[1] + m.off
        near.push({ ahead: dx * d[0] + dz * d[1], side, v: o.v * (d[0] * o.d[0] + d[1] * o.d[1]), half: o.half, wide: o.wide })
      }
      const mine = near.length && near[0].half === rider.half && far < 45 ? near[0] : null
      if (mine && Math.abs(mine.ahead) < (m.half + mine.half) * 0.7 && Math.abs(mine.side - m.off) < (m.wide + mine.wide) * 0.6) {
        this.leave(m) // last resort: never drive through the rider
        continue
      }
      const edge = r.width / 2 - m.wide - 0.15
      const go = near.length
        ? plan({ v: m.v, want: m.speed, push: m.speed * 1.25, now: m.off, left: Math.max(0, edge + home), right: Math.max(0, edge - home), half: m.half, wide: m.wide }, near)
        : { side: 0, speed: m.speed }
      m.v += Math.max(-5 * dt, Math.min(2 * dt, go.speed - m.v))
      const over = Math.min(1.2, m.v * 0.3)
      const slide = Math.max(-over * dt, Math.min(over * dt, go.side - m.off))
      m.off += slide

      const o = home + m.off
      const lane: Pt = [p.at[0] - d[1] * o, p.at[1] + d[0] * o]
      m.at = fresh ? lane : [m.at[0] + d[0] * m.v * dt, m.at[1] + d[1] * m.v * dt]
      m.at = [m.at[0] + (lane[0] - m.at[0]) * glide, m.at[1] + (lane[1] - m.at[1]) * glide]
      m.d = d
      m.mesh.position.set(m.at[0], 0.08, m.at[1])
      const yaw = Math.atan2(-d[0], -d[1]) - (dt > 0 && m.v > 0.5 ? Math.atan2(slide / dt, m.v) : 0)
      m.mesh.rotation.y += Math.atan2(Math.sin(yaw - m.mesh.rotation.y), Math.cos(yaw - m.mesh.rotation.y)) * (fresh ? 1 : glide)
      this.sway(m, dt)
      m.mesh.visible = true
    }
  }

  /** At the end of its road a vehicle continues onto one that joins there. */
  private nextRoad(m: Mover, roads: Road[]): boolean {
    const old = m.road!
    const end = m.dir > 0 ? old.pts[old.pts.length - 1] : old.pts[0]
    for (const r of roads) {
      if (r === old) continue
      for (const dir of [1, -1] as const) {
        const start = dir > 0 ? r.pts[0] : r.pts[r.pts.length - 1]
        if ((r.oneway && r.oneway !== dir) || Math.hypot(start[0] - end[0], start[1] - end[1]) > 0.8) continue
        m.road = r
        m.dir = dir
        m.s = dir > 0 ? 0 : lengthOf(r.pts) - 0.01
        return true
      }
    }
    return false
  }

  /** How a body sits on its springs: down at the front when braking, and never quite still on a bad road. */
  private sway(m: Mover, dt: number) {
    const pull = dt > 0 ? (m.v - m.last) / dt : 0
    m.last = m.v
    m.lean += (Math.max(-4, Math.min(2, pull)) * 0.01 - m.lean) * (1 - Math.exp(-dt / 0.2))
    const shake = Math.min(1, m.v / 4)
    m.mesh.rotation.x = m.lean + Math.sin(m.s * 2.1) * 0.006 * shake
    m.mesh.rotation.z = Math.sin(m.s * 1.3 + m.speed) * 0.008 * shake
    m.mesh.position.y = 0.08 + Math.sin(m.s * 3.7) * 0.008 * shake
  }

  private leave(m: Mover) {
    m.road = null
    m.mesh.visible = false
  }

  private enter(m: Mover, me: Pt, roads: Road[]) {
    const r = roads[Math.floor(Math.random() * roads.length)]
    if (!r) return
    const s = Math.random() * lengthOf(r.pts)
    const p = pointOn(r.pts, s)
    if (!p) return
    const gap = Math.hypot(p.at[0] - me[0], p.at[1] - me[1])
    if (gap < 60 || gap > 180 || (m.half > 4 && r.kind !== 'main')) return
    if (this.movers.some((o) => o.road && Math.hypot(o.at[0] - p.at[0], o.at[1] - p.at[1]) < 14)) return
    m.off = m.still = 0
    m.road = r
    m.s = s
    m.v = m.last = m.speed
    m.at = p.at
    m.dir = r.oneway ? (r.oneway as 1 | -1) : Math.random() < 0.5 ? 1 : -1
  }

  dispose() {
    for (const m of this.movers) m.mesh.geometry.dispose()
  }
}

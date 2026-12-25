import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildVehicle } from '../map/vehicles'
import type { City } from './city'
import type { Pt, Road } from './tiles'

/* Background vehicles, for atmosphere only. They are not real traffic. */

const paintMat = new T.MeshLambertMaterial({ vertexColors: true })

/** Folds a many-part model into one mesh with the colours stored in its corners. */
function bake(model: T.Object3D): T.BufferGeometry {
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

function block(parts: [w: number, h: number, d: number, x: number, y: number, z: number, color: string][], wheels: Pt[], r: number): T.BufferGeometry {
  const g = new T.Group()
  const mesh = (geo: T.BufferGeometry, color: string) => {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color }))
    g.add(m)
    return m
  }
  for (const [w, h, d, x, y, z, c] of parts) mesh(new T.BoxGeometry(w, h, d), c).position.set(x, y, z)
  for (const [x, z] of wheels) mesh(new T.CylinderGeometry(r, r, 0.22, 14).rotateZ(Math.PI / 2), '#1c2023').position.set(x, r, z)
  return bake(g)
}

const GLASS = '#33474f'
const car = (c: string) =>
  block([[1.7, 0.6, 4.1, 0, 0.62, 0, c], [1.5, 0.5, 2.1, 0, 1.16, 0.2, GLASS], [1.52, 0.08, 1.7, 0, 1.44, 0.2, c], [1.5, 0.14, 0.06, 0, 0.72, 2.06, '#c22f2a'], [1.5, 0.14, 0.06, 0, 0.72, -2.06, '#fff3c4']],
    [[-0.78, -1.3], [0.78, -1.3], [-0.78, 1.3], [0.78, 1.3]], 0.32)
const bus = () =>
  block([[2.4, 1.0, 8.6, 0, 1.05, 0, '#c8322b'], [2.36, 0.9, 8.4, 0, 1.95, 0, GLASS], [2.4, 0.5, 8.6, 0, 2.6, 0, '#f3efe4'], [2.44, 0.16, 8.64, 0, 1.5, 0, '#ffc928'], [2.0, 0.2, 0.06, 0, 0.9, 4.33, '#ffdb70']],
    [[-1.1, -2.8], [1.1, -2.8], [-1.1, 2.6], [1.1, 2.6]], 0.5)
const cng = () =>
  block([[1.25, 0.75, 1.5, 0, 0.75, 0.45, '#2c8a45'], [0.9, 0.7, 0.8, 0, 0.72, -0.75, '#2c8a45'], [1.2, 0.62, 1.9, 0, 1.42, 0.15, GLASS], [1.3, 0.12, 2.1, 0, 1.78, 0.15, '#237339'], [1.0, 0.3, 0.05, 0, 0.9, 1.21, '#ffc928']],
    [[-0.55, 0.75], [0.55, 0.75], [0, -1.0]], 0.24)

interface Mover { mesh: T.Mesh; road: Road | null; s: number; dir: 1 | -1; speed: number; v: number; at: Pt }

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
    const rick = bake(buildVehicle('rickshaw'))
    const tesla = bake(buildVehicle('tesla'))
    const all: [T.BufferGeometry, number][] = [[rick, 3.6], [car('#d9dde0'), 7], [cng(), 6.5], [tesla, 5], [bus(), 6], [rick, 3.2], [car('#8c1f2b'), 7.5], [rick, 4], [cng(), 6], [car('#22303c'), 7]]
    this.movers = all.map(([geo, speed]) => {
      const mesh = new T.Mesh(geo, paintMat)
      mesh.castShadow = true
      mesh.visible = false
      this.group.add(mesh)
      return { mesh, road: null, s: 0, dir: 1, speed, v: speed, at: [0, 0] }
    })
  }

  update(dt: number, me: Pt, myYaw: number, mySpeed: number, city: City) {
    const roads = city.roadsNear(me, 130).filter((r) => r.kind === 'main' || r.kind === 'mid')
    const facing: Pt = [-Math.sin(myYaw), -Math.cos(myYaw)]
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
      const side = m.road.oneway ? -m.road.width * 0.25 : m.road.width * 0.25
      const lane: Pt = [p.at[0] + d[1] * side, p.at[1] - d[0] * side]
      m.at = fresh ? lane : [m.at[0] + d[0] * m.v * dt, m.at[1] + d[1] * m.v * dt]
      m.at = [m.at[0] + (lane[0] - m.at[0]) * glide, m.at[1] + (lane[1] - m.at[1]) * glide]

      const [dx, dz] = [me[0] - m.at[0], me[1] - m.at[1]]
      const ahead = dx * d[0] + dz * d[1]
      const inLane = Math.abs(dx * d[1] - dz * d[0]) < 1.9
      const sameWay = facing[0] * d[0] + facing[1] * d[1] > 0.5
      if (Math.hypot(dx, dz) > 220 || (inLane && Math.abs(ahead) < 2.4)) {
        this.leave(m) // last resort: never drive through the rider
        continue
      }
      let want = m.speed
      if (inLane && ahead > 0 && ahead < 18) want = Math.min(want, Math.max(0, (ahead - 6) * 0.7)) // brake behind the rider
      if (inLane && sameWay && ahead < 0 && ahead > -16) want = Math.max(want, mySpeed + 1.5) // keep clear in front
      for (const o of this.movers) {
        if (o === m || !o.road) continue
        const [ox, oz] = [o.at[0] - m.at[0], o.at[1] - m.at[1]]
        const gap = ox * d[0] + oz * d[1]
        if (gap > 0 && gap < 16 && Math.abs(ox * d[1] - oz * d[0]) < 1.6) want = Math.min(want, Math.max(0, (gap - 7.5) * 0.7))
      }
      m.v += Math.max(-5 * dt, Math.min(2 * dt, want - m.v))
      m.mesh.position.set(m.at[0], 0.08, m.at[1])
      const yaw = Math.atan2(-d[0], -d[1])
      m.mesh.rotation.y += Math.atan2(Math.sin(yaw - m.mesh.rotation.y), Math.cos(yaw - m.mesh.rotation.y)) * (fresh ? 1 : glide)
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
    if (gap < 60 || gap > 180) return
    m.road = r
    m.s = s
    m.v = m.speed
    m.at = p.at
    m.dir = r.oneway ? (r.oneway as 1 | -1) : Math.random() < 0.5 ? 1 : -1
  }

  dispose() {
    for (const m of this.movers) m.mesh.geometry.dispose()
  }
}

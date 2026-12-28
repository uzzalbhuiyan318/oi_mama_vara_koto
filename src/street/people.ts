import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { PAVEMENT, type City } from './city'
import { nearest, type Pt, type Road } from './tiles'
import type { Seen } from './traffic'
import { inTheWay, lineAt, newWalker, step, type Walker } from './walkers'

/* People walking along the road or standing about. Drawn as a few shared shapes, so a crowd costs little. */

const COUNT = 48
const CLOTH = ['#e8e4d8', '#3d5a80', '#8c2f39', '#2f6b4f', '#c98a2b', '#6d597a', '#b9c3c9', '#1f2f46', '#c2566f', '#4f7c82']
const LEGS = ['#2b2f38', '#5b4a3a', '#3f4d63', '#7a2f45', '#38513f', '#4a4a4a']
const WRAPS = ['#5a6f8c', '#9c3b4c', '#4d7a58', '#b07a3a', '#7b4f86', '#6b6f73']
const SKIN = ['#8d5a3a', '#7a4a2e', '#a06c48', '#6b4028']
/** Every third person wears a lungi or a sari instead of trousers. */
const wraps = (n: number) => n % 3 === 1

export class People {
  readonly group = new T.Group()
  private all: Walker[] = Array.from({ length: COUNT }, (_, i) => newWalker(i % 4 ? 0.9 + (i % 5) * 0.12 : 0))
  /** How far each has walked, for the swing of legs and arms. */
  private strides = this.all.map((_, i) => i)
  private level = this.all.map(() => 0)
  private turns = this.all.map(() => 0)
  private meshes: Record<'body' | 'skin' | 'hair' | 'wrap' | 'legs' | 'arms', T.InstancedMesh>
  private o = new T.Object3D()
  private shown = COUNT

  constructor() {
    const torso = mergeGeometries([new T.CylinderGeometry(0.17, 0.19, 0.6, 12).scale(1, 1, 0.66).translate(0, 1.09, 0), new T.SphereGeometry(0.17, 12, 6).scale(1.12, 0.5, 0.7).translate(0, 1.39, 0)])
    const bare = mergeGeometries([new T.SphereGeometry(0.105, 12, 9).scale(0.92, 1.15, 1).translate(0, 1.6, 0), new T.SphereGeometry(0.022, 6, 5).translate(0, 1.59, -0.105), new T.CylinderGeometry(0.05, 0.05, 0.12, 6).translate(0, 1.47, 0)])
    const mop = new T.SphereGeometry(0.115, 10, 7, 0, Math.PI * 2, 0, 1.7).translate(0, 1.63, 0.02)
    const leg = mergeGeometries([new T.CylinderGeometry(0.075, 0.055, 0.78, 7).translate(0, -0.39, 0), new T.BoxGeometry(0.09, 0.06, 0.24).translate(0, -0.79, -0.05)])
    const arm = mergeGeometries([new T.CylinderGeometry(0.048, 0.036, 0.54, 6).translate(0, -0.27, 0), new T.SphereGeometry(0.045, 6, 5).translate(0, -0.57, 0)])
    const wrap = new T.CylinderGeometry(0.19, 0.225, 0.72, 12).scale(1, 1, 0.78).translate(0, 0.5, 0)
    const many = (g: T.BufferGeometry, each: number, colors: string[]) => {
      const m = new T.InstancedMesh(g, new T.MeshLambertMaterial(), COUNT * each)
      for (let i = 0; i < COUNT * each; i++) m.setColorAt(i, new T.Color(colors[(Math.floor(i / each) * 7) % colors.length]))
      m.frustumCulled = false
      m.castShadow = true
      this.group.add(m)
      return m
    }
    this.meshes = { body: many(torso, 1, CLOTH), skin: many(bare, 1, SKIN), hair: many(mop, 1, ['#17120f', '#17120f', '#241a14', '#8b8b88']), wrap: many(wrap, 1, WRAPS), legs: many(leg, 2, LEGS), arms: many(arm, 2, SKIN) }
  }

  /** People on the tarmac, so that drivers brake for them. */
  crossing = (): Seen[] => inTheWay(this.all.slice(0, this.shown))
  /** Where everyone is, for their shadows. */
  spots = (): { at: Pt; y: number }[] => this.all.flatMap((w, k) => (w.road ? [{ at: w.at, y: this.level[k] }] : []))

  update(dt: number, me: Pt, cars: Seen[], city: City, first: boolean) {
    const roads = city.roadsNear(me, 90).filter((r) => r.kind !== 'path')
    const n = Math.max(1, Math.ceil(dt / 0.05))
    for (let k = 0; k < this.shown; k++) {
      const w = this.all[k]
      if (!w.road) this.enter(w, me, roads, first)
      for (let j = 0; w.road && j < n; j++) if (!step(w, dt / n, roads, cars)) w.road = null
      if (w.road && Math.hypot(w.at[0] - me[0], w.at[1] - me[1]) > 125) w.road = null
      this.draw(k, w, dt)
    }
    for (const m of Object.values(this.meshes)) m.instanceMatrix.needsUpdate = true
  }

  private draw(k: number, w: Walker, dt: number) {
    const { body, skin, hair, wrap, legs, arms } = this.meshes
    const { o } = this
    if (!w.road) {
      o.scale.setScalar(0)
      o.updateMatrix()
      for (const m of [body, skin, hair, wrap]) m.setMatrixAt(k, o.matrix)
      for (const m of [legs, arms]) for (const s of [0, 1]) m.setMatrixAt(k * 2 + s, o.matrix)
      return
    }
    this.strides[k] += w.v * dt
    const swing = Math.sin(this.strides[k] * 4.6) * Math.min(1, w.v)
    // Someone who waits or stands about looks across the road; a walker looks where they go.
    const yaw = Math.atan2(-w.face[0], -w.face[1]) + (w.pace ? 0 : w.side * w.dir * 1.4)
    this.turns[k] += Math.atan2(Math.sin(yaw - this.turns[k]), Math.cos(yaw - this.turns[k])) * (1 - Math.exp(-dt / 0.2))
    // Up on the pavement, or down on the road while crossing or stepping aside.
    const ground = w.road.kind === 'lane' ? 0.05 : w.crossing || Math.hypot(...w.push) > 0.45 ? 0.09 : PAVEMENT
    this.level[k] += (ground - this.level[k]) * (1 - Math.exp(-dt / 0.09))
    const tall = 0.92 + (k % 6) * 0.025
    const set = (scale: number, x: number, y: number, z: number, rx: number, ry: number, rz = 0) => {
      o.scale.setScalar(scale)
      o.position.set(x, y, z)
      o.rotation.set(rx, ry, rz)
      o.updateMatrix()
      return o.matrix
    }
    const base = set(tall, w.at[0], this.level[k] - Math.abs(swing) * 0.025, w.at[1], 0, this.turns[k]).clone()
    for (const m of [body, skin, hair]) m.setMatrixAt(k, base)
    wrap.setMatrixAt(k, wraps(k) ? base : set(0, 0, 0, 0, 0, 0))
    for (const s of [0, 1]) {
      const way = s ? 1 : -1
      legs.setMatrixAt(k * 2 + s, set(1, way * 0.085, 0.82, 0, way * swing * (wraps(k) ? 0.26 : 0.46), 0).premultiply(base))
      arms.setMatrixAt(k * 2 + s, set(1, way * 0.2, 1.38, 0, -way * swing * 0.4, 0, way * 0.1).premultiply(base))
    }
  }

  /** For slow phones: fewer people, without shadows. */
  simplify() {
    this.shown = COUNT / 2
    for (let k = this.shown; k < COUNT; k++) this.all[k].road = null
    for (const m of Object.values(this.meshes)) {
      m.count /= 2
      m.castShadow = false
    }
  }

  private enter(w: Walker, me: Pt, roads: Road[], first: boolean) {
    // Half of them on the road the rider is on.
    const here = Math.random() < 0.5 ? roads.reduce((a, q) => (nearest(me, q.pts).d < nearest(me, a.pts).d ? q : a), roads[0]) : null
    const r = here ?? roads[Math.floor(Math.random() * roads.length)]
    if (!r) return
    w.i = 1 + Math.floor(Math.random() * (r.pts.length - 1))
    const [a, b] = [r.pts[w.i - 1], r.pts[w.i]]
    w.along = Math.random() * Math.hypot(b[0] - a[0], b[1] - a[1])
    w.dir = Math.random() < 0.5 ? 1 : -1
    w.side = Math.random() < 0.5 ? 1 : -1
    // On the pavement, or on the strip between a goli and its walls: never on the tarmac.
    w.out = r.width / 2 + (r.kind === 'lane' ? 0.36 : 0.36 + Math.random() * 0.2)
    Object.assign(w, { road: r, push: [0, 0], v: w.pace, waiting: 0, look: 0, crossing: false })
    const at = lineAt(w)
    const gap = at ? Math.hypot(at.p[0] - me[0], at.p[1] - me[1]) : 0
    // They appear at a distance, and never in the middle of a crossing road.
    if (!at || gap < (first ? 9 : 55) || gap > 115 || roads.some((q) => q !== r && nearest(at.p, q.pts).d < q.width / 2 + 0.3)) w.road = null
  }

  dispose() {
    for (const m of Object.values(this.meshes)) {
      m.geometry.dispose()
      ;(m.material as T.Material).dispose()
      m.dispose()
    }
  }
}

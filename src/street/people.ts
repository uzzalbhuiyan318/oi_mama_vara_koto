import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { City } from './city'
import { nearest, type Pt, type Road } from './tiles'

/* People walking along the road or standing about. Drawn as a few shared shapes, so a crowd costs little. */

const COUNT = 48
const CLOTH = ['#e8e4d8', '#3d5a80', '#8c2f39', '#2f6b4f', '#c98a2b', '#6d597a', '#b9c3c9', '#1f2f46', '#c2566f', '#4f7c82']
const LEGS = ['#2b2f38', '#5b4a3a', '#3f4d63', '#7a2f45', '#38513f', '#4a4a4a']
const SKIN = ['#8d5a3a', '#7a4a2e', '#a06c48', '#6b4028']

interface Walker { road: Road | null; i: number; along: number; dir: 1 | -1; side: 1 | -1; out: number; speed: number; step: number; tall: number }

export class People {
  readonly group = new T.Group()
  private all: Walker[] = []
  private body: T.InstancedMesh
  private skin: T.InstancedMesh
  private hair: T.InstancedMesh
  private legs: T.InstancedMesh
  private o = new T.Object3D()
  private shown = COUNT

  constructor() {
    const mat = (color = '#ffffff') => new T.MeshLambertMaterial({ color })
    const arm = (s: number) => new T.CylinderGeometry(0.045, 0.04, 0.52, 6).rotateZ(s * 0.13).translate(s * 0.235, 1.1, 0)
    const torso = mergeGeometries([new T.CylinderGeometry(0.17, 0.2, 0.62, 10).scale(1, 1, 0.68).translate(0, 1.08, 0), new T.SphereGeometry(0.17, 10, 6).scale(1.1, 0.5, 0.72).translate(0, 1.39, 0)])
    const bare = mergeGeometries([new T.SphereGeometry(0.105, 12, 9).scale(0.92, 1.15, 1).translate(0, 1.6, 0), new T.CylinderGeometry(0.05, 0.05, 0.12, 6).translate(0, 1.47, 0), arm(1), arm(-1)])
    const mop = new T.SphereGeometry(0.115, 10, 7, 0, Math.PI * 2, 0, 1.7).translate(0, 1.63, 0.02)
    const leg = new T.CylinderGeometry(0.075, 0.055, 0.8, 7).translate(0, -0.4, 0)
    const many = (g: T.BufferGeometry, n: number, colors: string[]) => {
      const m = new T.InstancedMesh(g, mat(), n)
      for (let i = 0; i < n; i++) m.setColorAt(i, new T.Color(colors[Math.floor(i / (n / COUNT)) * 7 % colors.length]))
      m.frustumCulled = false
      m.castShadow = true
      this.group.add(m)
      return m
    }
    this.body = many(torso, COUNT, CLOTH)
    this.skin = many(bare, COUNT, SKIN)
    this.hair = many(mop, COUNT, ['#17120f', '#17120f', '#241a14', '#8b8b88'])
    this.legs = many(leg, COUNT * 2, LEGS)
    for (let i = 0; i < COUNT; i++) this.all.push({ road: null, i: 1, along: 0, dir: 1, side: 1, out: 0, speed: i % 4 ? 0.9 + (i % 5) * 0.12 : 0, step: i, tall: 0.92 + (i % 6) * 0.025 })
  }

  update(dt: number, me: Pt, city: City, first: boolean) {
    const roads = city.roadsNear(me, 90).filter((r) => r.kind !== 'path')
    this.all.forEach((w, n) => {
      if (n >= this.shown) return
      if (!w.road) this.enter(w, me, roads, first)
      const at = w.road && this.walk(w, dt)
      if (!at || Math.hypot(at.p[0] - me[0], at.p[1] - me[1]) > 125) {
        w.road = null
        return this.hide(n)
      }
      const swing = w.speed ? Math.sin(w.step * 5.2) : 0
      const yaw = Math.atan2(-at.d[0], -at.d[1]) + (w.speed ? 0 : w.side * 1.4)
      this.o.scale.setScalar(w.tall)
      this.o.rotation.set(0, yaw, 0)
      this.o.position.set(at.p[0], Math.abs(swing) * -0.02, at.p[1])
      this.o.updateMatrix()
      for (const m of [this.body, this.skin, this.hair]) m.setMatrixAt(n, this.o.matrix)
      const base = this.o.matrix.clone()
      for (const s of [0, 1]) {
        this.o.scale.setScalar(1)
        this.o.rotation.set((s ? 1 : -1) * swing * 0.42, 0, 0)
        this.o.position.set(s ? 0.085 : -0.085, 0.82, 0)
        this.o.updateMatrix()
        this.legs.setMatrixAt(n * 2 + s, this.o.matrix.premultiply(base))
      }
    })
    for (const m of [this.body, this.skin, this.hair, this.legs]) m.instanceMatrix.needsUpdate = true
  }

  /** For slow phones: fewer people, without shadows. */
  simplify() {
    this.shown = COUNT / 2
    for (const m of [this.body, this.skin, this.hair, this.legs]) {
      m.count = m === this.legs ? COUNT : COUNT / 2
      m.castShadow = false
    }
  }

  private hide(n: number) {
    this.o.scale.setScalar(0)
    this.o.updateMatrix()
    for (const m of [this.body, this.skin, this.hair]) m.setMatrixAt(n, this.o.matrix)
    this.legs.setMatrixAt(n * 2, this.o.matrix)
    this.legs.setMatrixAt(n * 2 + 1, this.o.matrix)
  }

  /** Moves on along the edge of the road, or null at its end. */
  private walk(w: Walker, dt: number): { p: Pt; d: Pt } | null {
    w.step += dt
    w.along += w.speed * dt * w.dir
    const pts = w.road!.pts
    for (;;) {
      const [a, b] = [pts[w.i - 1], pts[w.i]]
      if (!a || !b) return null
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (w.along < 0) {
        if (--w.i < 1) return null
        const [c, e] = [pts[w.i - 1], pts[w.i]]
        w.along += Math.hypot(e[0] - c[0], e[1] - c[1])
      } else if (w.along > l) {
        w.along -= l
        if (++w.i >= pts.length) return null
      } else {
        const d: Pt = [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)]
        const o = w.side * w.out
        return { p: [a[0] + d[0] * w.along - d[1] * o, a[1] + d[1] * w.along + d[0] * o], d: [d[0] * w.dir, d[1] * w.dir] }
      }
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
    // On the pavement of a street, or close to the wall in a goli.
    w.out = r.kind === 'lane' ? r.width / 2 - 0.12 : r.width / 2 + 0.7 + Math.random() * 0.7
    w.road = r
    const at = this.walk(w, 0)
    const gap = at ? Math.hypot(at.p[0] - me[0], at.p[1] - me[1]) : 0
    // They appear at a distance, and never in the middle of a crossing road.
    if (!at || gap < (first ? 9 : 55) || gap > 115 || roads.some((q) => q !== r && nearest(at.p, q.pts).d < q.width / 2 + 0.3)) w.road = null
  }

  dispose() {
    for (const m of [this.body, this.skin, this.hair, this.legs]) {
      m.geometry.dispose()
      ;(m.material as T.Material).dispose()
      m.dispose()
    }
  }
}

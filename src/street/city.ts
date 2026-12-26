import * as T from 'three'
import * as tex from './textures'
import { inArea, nearest, type Area, type Building, type Pt, type Road, type StreetTile } from './tiles'

export const CELL = 140
const Y = { green: -0.05, water: -0.03, walk: 0, kerb: 0.04, road: 0.08, mark: 0.12 }
const UP: [number, number, number] = [0, 1, 0]

/** Collects triangles, then becomes one mesh: few draw calls is what keeps phones smooth. */
class Geo {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  idx: number[] = []
  quad(p: number[][], n: number[], uv: number[][], c?: T.Color) {
    const i = this.pos.length / 3
    for (let k = 0; k < 4; k++) {
      this.pos.push(...p[k])
      this.nor.push(...n)
      this.uv.push(...uv[k])
      this.col.push(c?.r ?? 1, c?.g ?? 1, c?.b ?? 1)
    }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  flat(ring: Pt[], holes: Pt[][], y: number, c?: T.Color, scale = 0.25) {
    const all = [ring, ...holes].flat()
    const i = this.pos.length / 3
    for (const [x, z] of all) {
      this.pos.push(x, y, z)
      this.nor.push(...UP)
      this.uv.push(x * scale, z * scale)
      this.col.push(c?.r ?? 1, c?.g ?? 1, c?.b ?? 1)
    }
    const v = (r: Pt[]) => r.map((p) => new T.Vector2(...p))
    for (const [a, b, d] of T.ShapeUtils.triangulateShape(v(ring), holes.map(v))) {
      const [A, B, D] = [all[a], all[b], all[d]]
      const up = (B[1] - A[1]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[1] - A[1]) > 0
      this.idx.push(i + a, i + (up ? b : d), i + (up ? d : b))
    }
  }
  mesh(m: T.Material, shadow: 'cast' | 'receive' | 'both' | 'none' = 'receive'): T.Mesh | null {
    if (!this.idx.length) return null
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    const mesh = new T.Mesh(g, m)
    mesh.castShadow = shadow === 'cast' || shadow === 'both'
    mesh.receiveShadow = shadow === 'receive' || shadow === 'both'
    return mesh
  }
}

/** Unit sideways vector at each point, widened at bends so ribbons keep their width. Points to the right of travel. */
function sides(pts: Pt[]): Pt[] {
  const dirs = pts.slice(1).map((b, i): Pt => {
    const l = Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]) || 1
    return [(b[0] - pts[i][0]) / l, (b[1] - pts[i][1]) / l]
  })
  return pts.map((_, i) => {
    const a = dirs[Math.max(0, i - 1)]
    const b = dirs[Math.min(dirs.length - 1, i)]
    const [x, z] = [-(a[1] + b[1]), a[0] + b[0]]
    const l = Math.hypot(x, z) || 1
    const k = Math.min(1.8, 1 / Math.max(0.3, (x * -b[1] + z * b[0]) / l))
    return [(x / l) * k, (z / l) * k]
  })
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

/** Evenly spaced points along a line, with the direction of travel. */
export function* walk(pts: Pt[], step: number, start = step / 2): Generator<{ at: Pt; dir: Pt; s: number }> {
  let next = start
  let done = 0
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (; l > 0 && next <= done + l; next += step) yield { at: lerp(a, b, (next - done) / l), dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s: next }
    done += l
  }
}

const TINTS = {
  plaster: ['#f3e3c3', '#f0c9a4', '#cfe3d2', '#c5d9e6', '#f2c6c4', '#efe9dc', '#e6d58f', '#d9cfe6'],
  brick: ['#c56a4c', '#b65c45', '#cc7f5f'],
  glass: ['#dcecf0', '#c9dfe8', '#e6eeee'],
}
const FACADES = ['plaster', 'brick', 'glass'] as const

interface Cell { roads: Road[]; buildings: Building[]; names: string }
const cellKey = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`

export class City {
  readonly group = new T.Group()
  readonly tiles = new Map<string, StreetTile>()
  private cells = new Map<string, Cell>()
  private built = new Map<string, T.Group>()
  private tileMeshes: T.Object3D[] = []
  private mat
  private shape

  constructor() {
    const std = (o: T.MeshLambertMaterialParameters) => new T.MeshLambertMaterial(o)
    const shops = tex.shops()
    this.mat = {
      road: std({ map: tex.asphalt() }),
      walk: std({ map: tex.bricks() }),
      kerb: std({ map: tex.kerb() }),
      dirt: std({ color: '#b39a78' }),
      mark: std({ color: '#f4f4ee' }),
      green: std({ color: '#6fae4c' }),
      water: std({ color: '#4f9fb5' }),
      plaster: std({ map: tex.facade('plaster'), vertexColors: true, emissive: '#ffffff', emissiveMap: tex.litWindows('plaster'), emissiveIntensity: 0 }),
      brick: std({ map: tex.facade('brick'), vertexColors: true, emissive: '#ffffff', emissiveMap: tex.litWindows('brick'), emissiveIntensity: 0 }),
      glass: std({ map: tex.facade('glass'), vertexColors: true, emissive: '#ffffff', emissiveMap: tex.litWindows('glass'), emissiveIntensity: 0 }),
      shop: std({ map: shops, emissive: '#ffffff', emissiveMap: shops, emissiveIntensity: 0 }),
      lamp: new T.MeshBasicMaterial({ color: '#ffe2a8', fog: false, visible: false }),
      pool: new T.MeshBasicMaterial({ map: tex.glow(), blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, visible: false }),
      roof: std({ vertexColors: true }),
      concrete: std({ color: '#c3beb3' }),
      bark: std({ color: '#7a5a3f' }),
      leaf: std({ color: '#ffffff' }),
      steel: std({ color: '#8f989c' }),
      tank: std({ color: '#23282c' }),
      wire: new T.LineBasicMaterial({ color: '#1f262b' }),
    }
    const crown = new T.IcosahedronGeometry(1, 1)
    this.shape = {
      trunk: new T.CylinderGeometry(0.14, 0.2, 1, 6).translate(0, 0.5, 0),
      crown,
      pole: new T.CylinderGeometry(0.11, 0.15, 8, 6).translate(0, 4, 0),
      lamp: new T.BoxGeometry(0.6, 0.12, 0.26),
      pool: new T.CircleGeometry(6.5, 24).rotateX(-Math.PI / 2),
      arm: new T.BoxGeometry(1.7, 0.12, 0.12),
      tank: new T.CylinderGeometry(0.7, 0.7, 1.5, 10).translate(0, 0.95, 0),
    }
  }

  /** How brightly windows, shops and street lamps are lit, 0–1, and how wet the road is. */
  light(on: number, wet: boolean) {
    for (const k of FACADES) this.mat[k].emissiveIntensity = on * 0.9
    this.mat.shop.emissiveIntensity = on * 0.75
    this.mat.lamp.visible = this.mat.pool.visible = on > 0
    this.mat.pool.color.setScalar(on * 0.42)
    this.mat.road.color.set(wet ? '#8d979d' : '#ffffff')
    this.mat.walk.color.set(wet ? '#a9aeb0' : '#ffffff')
  }

  private cell(k: string) {
    let c = this.cells.get(k)
    if (!c) this.cells.set(k, (c = { roads: [], buildings: [], names: '' }))
    return c
  }

  addRoads(roads: Road[]) {
    // A road goes to every cell it passes, and each cell then draws only its own stretch.
    for (const r of roads) for (const k of new Set([...walk(r.pts, 20, 0)].map((w) => cellKey(...w.at)).concat(cellKey(...r.pts.at(-1)!)))) this.cell(k).roads.push(r)
  }

  addTile(t: StreetTile) {
    this.tiles.set(t.key, t)
    this.addRoads(t.roads)
    for (const b of t.buildings) this.cell(cellKey(...b.ring[0])).buildings.push(b)

    const [green, water, deck, pillar] = [new Geo(), new Geo(), new Geo(), new Geo()]
    for (const a of t.green) green.flat(a.rings[0], a.rings.slice(1), Y.green)
    for (const a of t.water) water.flat(a.rings[0], a.rings.slice(1), Y.water)
    for (const v of t.viaducts) this.viaduct(v, deck, pillar)
    for (const m of [green.mesh(this.mat.green), water.mesh(this.mat.water), deck.mesh(this.mat.concrete, 'both'), pillar.mesh(this.mat.concrete, 'both')]) {
      if (!m) continue
      this.tileMeshes.push(m)
      this.group.add(m)
    }
    // Neighbouring cells may have been drawn before this tile arrived.
    for (const [k, g] of this.built) {
      this.drop(g)
      this.built.delete(k)
    }
  }

  /** The metro line, raised on pillars. */
  private viaduct(pts: Pt[], deck: Geo, pillar: Geo) {
    if (pts.length < 2) return
    const s = sides(pts)
    const [lo, hi, w] = [9, 10.6, 4.6]
    for (let i = 1; i < pts.length; i++) {
      const e = (k: number, side: number, y: number) => [pts[k][0] + s[k][0] * side, y, pts[k][1] + s[k][1] * side]
      const uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
      const n = s[i]
      deck.quad([e(i - 1, -w, hi), e(i - 1, w, hi), e(i, w, hi), e(i, -w, hi)], UP, uv)
      deck.quad([e(i - 1, w, lo), e(i - 1, -w, lo), e(i, -w, lo), e(i, w, lo)], [0, -1, 0], uv)
      deck.quad([e(i - 1, w, lo), e(i, w, lo), e(i, w, hi), e(i - 1, w, hi)], [n[0], 0, n[1]], uv)
      deck.quad([e(i, -w, lo), e(i - 1, -w, lo), e(i - 1, -w, hi), e(i, -w, hi)], [-n[0], 0, -n[1]], uv)
    }
    for (const { at, dir } of walk(pts, 30)) {
      const box = (hw: number, y0: number, y1: number, hd: number) => {
        const c = (a: number, b: number): Pt => [at[0] - dir[1] * a + dir[0] * b, at[1] + dir[0] * a + dir[1] * b]
        const ring = [c(-hw, -hd), c(-hw, hd), c(hw, hd), c(hw, -hd)]
        this.walls(ring, y0, y1, pillar, 0)
      }
      box(0.95, 0, 8.2, 0.95)
      box(3.4, 8.1, 9, 1.1)
    }
  }

  private walls(ring: Pt[], y0: number, y1: number, g: Geo, perBay: number, tint?: T.Color, shift = 0) {
    let area = 0
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
    const r = area > 0 ? ring : [...ring].reverse()
    for (let i = 0; i < r.length; i++) {
      const [a, b] = [r[i], r[(i + 1) % r.length]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (l < 0.05) continue
      const u = perBay ? Math.max(l < 1.6 ? 0.05 : 1, Math.round(l / 3.3)) * perBay : 1
      const [v0, v1] = perBay === 0.25 ? [0, Math.round((y1 - y0) / 3.2) / 4] : [0, 1]
      // Seen from outside, a is on the right and b on the left.
      g.quad(
        [[b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]],
        [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l],
        [[shift, v0], [shift + u, v0], [shift + u, v1], [shift, v1]], tint,
      )
    }
  }

  roadsNear(p: Pt, reach = 30): Road[] {
    const seen = new Set<Road>()
    for (const dx of [-reach, 0, reach]) for (const dz of [-reach, 0, reach]) for (const r of this.cells.get(cellKey(p[0] + dx, p[1] + dz))?.roads ?? []) seen.add(r)
    return [...seen]
  }

  /** Draws at most one missing cell per call, nearest first, and forgets the far ones. */
  update(p: Pt, radius = 2): boolean {
    const [cx, cz] = [Math.floor(p[0] / CELL), Math.floor(p[1] / CELL)]
    for (const [k, g] of this.built) {
      const [x, z] = k.split(',').map(Number)
      if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > radius + 1) {
        this.drop(g)
        this.built.delete(k)
      }
    }
    for (let ring = 0; ring <= radius; ring++) {
      for (let x = cx - ring; x <= cx + ring; x++) {
        for (let z = cz - ring; z <= cz + ring; z++) {
          const k = `${x},${z}`
          if (this.built.has(k)) continue
          const g = this.build(x, z)
          this.built.set(k, g)
          this.group.add(g)
          return true
        }
      }
    }
    return false
  }

  private drop(g: T.Object3D) {
    this.group.remove(g)
    g.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose() // its geometry is shared
      else if (o instanceof T.Mesh || o instanceof T.LineSegments) o.geometry.dispose()
    })
  }

  dispose() {
    for (const g of [...this.built.values(), ...this.tileMeshes]) this.drop(g)
    for (const s of Object.values(this.shape)) s.dispose()
    for (const m of Object.values(this.mat)) {
      if ('map' in m) (m.map as T.Texture | null)?.dispose()
      if ('emissiveMap' in m) (m.emissiveMap as T.Texture | null)?.dispose()
      m.dispose()
    }
  }

  private build(cx: number, cz: number): T.Group {
    const out = new T.Group()
    const cell = this.cells.get(`${cx},${cz}`)
    const mine = (p: Pt) => Math.floor(p[0] / CELL) === cx && Math.floor(p[1] / CELL) === cz
    let s = Math.abs(cx * 73856093 + cz * 19349663) % 2147483647 || 1
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
    const put = (m: T.Object3D | null) => m && out.add(m)

    const g = { road: new Geo(), walk: new Geo(), kerb: new Geo(), dirt: new Geo(), mark: new Geo(), roof: new Geo(), shop: new Geo(), plaster: new Geo(), brick: new Geo(), glass: new Geo() }
    const roads = cell?.roads ?? []
    const buildings = cell?.buildings ?? []
    const near = this.roadsNear([(cx + 0.5) * CELL, (cz + 0.5) * CELL], CELL * 0.55)
    const clear = (p: Pt, gap: number) => near.every((r) => nearest(p, r.pts).d > r.width / 2 + gap)
    const boxes = buildings.map((b) => {
      const [xs, zs] = [b.ring.map((q) => q[0]), b.ring.map((q) => q[1])]
      return [Math.min(...xs) - 1.5, Math.min(...zs) - 1.5, Math.max(...xs) + 1.5, Math.max(...zs) + 1.5]
    })
    const open = (p: Pt) => boxes.every((b) => p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3])

    const trees: { at: Pt; h: number; r: number }[] = []
    const poles: { at: Pt; dir: Pt }[] = []
    const wires: number[] = []

    for (const r of roads) {
      const side = sides(r.pts)
      const strip = (geo: Geo, i: number, from: number, to: number, y: number, uv: (p: Pt, s: number, edge: number) => number[]) => {
        const e = (k: number, o: number): Pt => [r.pts[k][0] + side[k][0] * o, r.pts[k][1] + side[k][1] * o]
        const c = [e(i - 1, from), e(i - 1, to), e(i, to), e(i, from)]
        const l = Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1])
        geo.quad(c.map((q) => [q[0], y, q[1]]), UP, [uv(c[0], 0, 0), uv(c[1], 0, 1), uv(c[2], l, 1), uv(c[3], l, 0)])
      }
      const h = r.width / 2
      const ground = (p: Pt) => [p[0] / 14, p[1] / 14]
      for (let i = 1; i < r.pts.length; i++) {
        if (!mine(lerp(r.pts[i - 1], r.pts[i], 0.5))) continue
        if (r.kind === 'path') {
          strip(g.dirt, i, -h, h, Y.walk + 0.02, ground)
          continue
        }
        if (r.kind !== 'lane') {
          const w = h + (r.kind === 'main' ? 3.4 : 2)
          strip(g.walk, i, -w, w, Y.walk, (p) => [p[0] / 2.2, p[1] / 2.2])
          strip(g.kerb, i, -h - 0.35, h + 0.35, Y.kerb, (_p, l) => [l / 1.8, 0.5])
        }
        strip(g.road, i, -h, h, Y.road, ground)
      }
      if (r.kind === 'main' || (r.kind === 'mid' && r.width > 8)) {
        const length = r.pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - r.pts[i][0], q[1] - r.pts[i][1]), 0)
        for (const { at, dir, s: along } of walk(r.pts, 7)) {
          if (along < 8 || along > length - 8 || !mine(at)) continue
          const [rx, rz] = [-dir[1] * 0.09, dir[0] * 0.09]
          const [fx, fz] = [dir[0] * 1.4, dir[1] * 1.4]
          const m = (a: number, b: number) => [at[0] + rx * a + fx * b, Y.mark, at[1] + rz * a + fz * b]
          g.mark.quad([m(-1, -1), m(1, -1), m(1, 1), m(-1, 1)], UP, [[0, 0], [1, 0], [1, 1], [0, 1]])
        }
      }
      if (r.kind === 'main' || r.kind === 'mid') {
        let last: { at: Pt; dir: Pt } | null = null
        for (const w of walk(r.pts, 28, 9)) {
          const o = h + 1.1
          const at: Pt = [w.at[0] + w.dir[1] * o, w.at[1] - w.dir[0] * o]
          if (!clear(at, 0.5)) {
            last = null
            continue
          }
          const here = { at, dir: w.dir }
          if (mine(at)) poles.push(here)
          if (last && (mine(at) || mine(last.at))) {
            for (const [k, y] of [[-0.7, 7.55], [0, 7.6], [0.7, 7.5], [0.3, 6.7], [-0.3, 6.3]]) {
              const a: Pt = [last.at[0] - last.dir[1] * k, last.at[1] + last.dir[0] * k]
              const b: Pt = [at[0] - w.dir[1] * k, at[1] + w.dir[0] * k]
              for (let q = 0; q < 6; q++) {
                for (const f of [q / 6, (q + 1) / 6]) {
                  const c = lerp(a, b, f)
                  wires.push(c[0], y - 4 * f * (1 - f) * (0.7 + (8 - y) * 0.35), c[1])
                }
              }
            }
          }
          last = here
        }
        for (const w of walk(r.pts, r.kind === 'main' ? 17 : 31, 4)) {
          const o = h + (r.kind === 'main' ? 2.3 : 1.7)
          const at: Pt = [w.at[0] - w.dir[1] * o, w.at[1] + w.dir[0] * o]
          if (mine(at) && clear(at, 1) && open(at)) trees.push({ at, h: 2.6 + rnd() * 1.3, r: 1.5 + rnd() * 0.8 })
        }
      }
    }

    const tanks: { at: Pt; y: number }[] = []
    for (const b of buildings) {
      const kind = b.height > 24 ? (b.seed > 0.45 ? 'glass' : 'plaster') : FACADES[b.seed > 0.66 ? 1 : 0]
      const tint = new T.Color(TINTS[kind][Math.floor(b.seed * 97) % TINTS[kind].length])
      const base = Math.min(3.4, b.height)
      this.walls(b.ring, 0, base, g.shop, 0.125, undefined, Math.floor(b.seed * 8) / 8)
      if (b.height > base) this.walls(b.ring, base, b.height, g[kind], 0.25, tint, Math.floor(b.seed * 40) / 4)
      g.roof.flat(b.ring, [], b.height, new T.Color('#b9b2a6').lerp(tint, 0.25))
      if (b.height > 6 && b.seed > 0.5) tanks.push({ at: lerp(b.ring[0], b.ring[Math.floor(b.ring.length / 2)], 0.3), y: b.height })
    }

    const greens: Area[] = [...this.tiles.values()].flatMap((t) => t.green)
    if (greens.length) {
      for (let x = 0; x < CELL; x += 15) {
        for (let z = 0; z < CELL; z += 15) {
          const p: Pt = [cx * CELL + x + rnd() * 13, cz * CELL + z + rnd() * 13]
          if (rnd() < 0.6 && greens.some((a) => inArea(p, a)) && clear(p, 3) && open(p) && ![...this.tiles.values()].some((t) => t.water.some((a) => inArea(p, a)))) {
            trees.push({ at: p, h: 2.4 + rnd() * 2.4, r: 2 + rnd() * 1.6 })
          }
        }
      }
    }

    put(g.walk.mesh(this.mat.walk))
    put(g.kerb.mesh(this.mat.kerb))
    put(g.dirt.mesh(this.mat.dirt))
    put(g.road.mesh(this.mat.road))
    put(g.mark.mesh(this.mat.mark))
    put(g.shop.mesh(this.mat.shop, 'both'))
    put(g.roof.mesh(this.mat.roof, 'both'))
    for (const k of FACADES) put(g[k].mesh(this.mat[k], 'both'))

    const many = (geo: T.BufferGeometry, m: T.Material, n: number, set: (i: number, o: T.Object3D) => void, color?: (i: number) => string) => {
      if (!n) return
      const im = new T.InstancedMesh(geo, m, n)
      const o = new T.Object3D()
      for (let i = 0; i < n; i++) {
        o.position.set(0, 0, 0)
        o.rotation.set(0, 0, 0)
        o.scale.set(1, 1, 1)
        set(i, o)
        o.updateMatrix()
        im.setMatrixAt(i, o.matrix)
        if (color) im.setColorAt(i, new T.Color(color(i)))
      }
      im.castShadow = m !== this.mat.pool && m !== this.mat.lamp
      im.computeBoundingSphere()
      out.add(im)
    }
    many(this.shape.trunk, this.mat.bark, trees.length, (i, o) => {
      o.position.set(trees[i].at[0], 0, trees[i].at[1])
      o.scale.y = trees[i].h
    })
    const greensTone = ['#4f9440', '#5fa548', '#3f8440', '#76b04c']
    many(this.shape.crown, this.mat.leaf, trees.length * 3, (i, o) => {
      const t = trees[Math.floor(i / 3)]
      const k = i % 3
      const a = t.at[0] * 3 + k * 2.1
      o.position.set(t.at[0] + Math.cos(a) * t.r * 0.45, t.h + t.r * (0.35 + k * 0.22), t.at[1] + Math.sin(a) * t.r * 0.45)
      o.scale.set(t.r * (1 - k * 0.12), t.r * 0.72, t.r * (1 - k * 0.12))
      o.rotation.y = a
    }, (i) => greensTone[(Math.floor(i / 3) + (i % 3)) % 4])
    many(this.shape.pole, this.mat.steel, poles.length, (i, o) => o.position.set(poles[i].at[0], 0, poles[i].at[1]))
    many(this.shape.arm, this.mat.steel, poles.length, (i, o) => {
      o.position.set(poles[i].at[0], 7.45, poles[i].at[1])
      o.rotation.y = Math.atan2(-poles[i].dir[0], -poles[i].dir[1])
    })
    many(this.shape.lamp, this.mat.lamp, poles.length, (i, o) => {
      o.position.set(poles[i].at[0], 7.32, poles[i].at[1])
      o.rotation.y = Math.atan2(-poles[i].dir[0], -poles[i].dir[1])
    })
    // Just above the road and pavement, so the light falls on both.
    many(this.shape.pool, this.mat.pool, poles.length, (i, o) => o.position.set(poles[i].at[0], 0.2, poles[i].at[1]))
    many(this.shape.tank, this.mat.tank, tanks.length, (i, o) => o.position.set(tanks[i].at[0], tanks[i].y - 0.2, tanks[i].at[1]))
    if (wires.length) {
      const wg = new T.BufferGeometry()
      wg.setAttribute('position', new T.Float32BufferAttribute(wires, 3))
      out.add(new T.LineSegments(wg, this.mat.wire))
    }
    return out
  }
}

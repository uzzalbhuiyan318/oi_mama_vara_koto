import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as tex from './textures'
import { clearOfRoads } from './trim'
import { bake, paintMat } from './traffic'
import { buildVehicle } from '../map/vehicles'
import { inArea, nearest, signedArea, type Area, type Building, type Pt, type Road, type StreetTile } from './tiles'

export const CELL = 140
const Y = { green: -0.05, water: -0.03, walk: 0, kerb: 0.04, road: 0.08, mark: 0.12 }
/** Height of the raised pavements. */
export const PAVEMENT = 0.2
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
  plaster: ['#e9dfc9', '#dcc9ac', '#cfd2c6', '#c8cfd3', '#dcc3b8', '#e4dfd4', '#d8caa0', '#bdb8ae'],
  brick: ['#ffffff', '#e8dcd4', '#f3e9e0'],
  glass: ['#ffffff', '#e6ebee', '#f2efe8'],
}
const FACADES = ['plaster', 'brick', 'glass'] as const

interface Cell { roads: Road[]; buildings: Building[]; names: string }
const cellKey = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`

/** A tree top: leafy cards pointing every way, lit as if it were round. */
function canopy(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const n = 11
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n
    const [a, r] = [i * 2.4, Math.sqrt(1 - y * y)]
    const out = new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    const card = new T.PlaneGeometry(1.6, 1.6)
    card.rotateZ(i * 1.7)
    card.lookAt(new T.Vector3(out.x + Math.sin(i * 5) * 0.8, out.y * 0.6 + 0.5, out.z + Math.cos(i * 3) * 0.8))
    card.translate(out.x * 0.55, out.y * 0.5, out.z * 0.55)
    const [pos, nor] = [card.attributes.position, card.attributes.normal]
    for (let k = 0; k < 4; k++) {
      const v = new T.Vector3().fromBufferAttribute(pos, k)
      v.y += 0.35
      v.normalize()
      nor.setXYZ(k, v.x, v.y, v.z)
    }
    parts.push(card)
  }
  return mergeGeometries(parts)
}

/** A tea stall: a counter with jars under a plastic sheet on bamboo. */
function stall(): T.BufferGeometry {
  const g = new T.Group()
  const put = (geo: T.BufferGeometry, color: string, x: number, y: number, z: number, rx = 0) => {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color }))
    m.position.set(x, y, z)
    m.rotation.x = rx
    g.add(m)
  }
  const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d)
  put(box(1.7, 0.85, 0.7), '#7a5636', 0, 0.43, 0)
  put(box(1.8, 0.05, 0.8), '#a98657', 0, 0.88, 0)
  put(box(2.3, 0.04, 1.9), '#2a6aa8', 0, 2.05, -0.15, 0.16)
  for (const [x, z] of [[-1.05, -0.95], [1.05, -0.95], [-1.05, 0.65], [1.05, 0.65]]) put(new T.CylinderGeometry(0.03, 0.03, 2.1, 5), '#b59a63', x, 1.03, z)
  ;['#d9b25f', '#b5542f', '#e6dcc0', '#c23b3b', '#6f9a4e'].forEach((c, i) => put(new T.CylinderGeometry(0.09, 0.09, 0.26, 8), c, -0.6 + i * 0.22, 1.03, -0.12))
  put(new T.CylinderGeometry(0.13, 0.15, 0.24, 10), '#a7abab', 0.6, 1.02, 0.05)
  put(box(1.5, 0.05, 0.28), '#8a6a45', 0, 0.42, -1.15)
  for (const x of [-0.65, 0.65]) put(box(0.06, 0.42, 0.24), '#6a4e31', x, 0.21, -1.15)
  return bake(g)
}

export class City {
  readonly group = new T.Group()
  readonly tiles = new Map<string, StreetTile>()
  private cells = new Map<string, Cell>()
  private built = new Map<string, T.Group>()
  private tileMeshes: T.Object3D[] = []
  private mat
  private shape

  constructor() {
    const std = (o: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o })
    const wall = (k: tex.Facade) => std({
      map: tex.facade(k), bumpMap: tex.facadeRelief(k), bumpScale: k === 'glass' ? 1 : 5, vertexColors: true, roughness: k === 'glass' ? 0.35 : 0.9,
      emissive: '#ffffff', emissiveMap: tex.litWindows(k), emissiveIntensity: 0,
    })
    const [shops, bumps] = [tex.shops(), new T.Vector2(0.4, 0.4)]
    this.mat = {
      road: std({ map: tex.asphalt(), normalMap: tex.roadBumps(), normalScale: bumps }),
      dust: std({ map: tex.dust(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      puddle: std({ map: tex.puddle(), color: '#6b757b', roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, visible: false }),
      walk: std({ map: tex.slabs() }),
      kerb: std({ map: tex.kerb() }),
      dirt: std({ map: tex.earth(), normalMap: tex.earthBumps(), color: '#e8e2d8' }),
      mark: std({ color: '#cfcbbd', transparent: true, opacity: 0.72 }),
      green: std({ map: tex.grass() }),
      water: std({ color: '#4c5f57', roughness: 0.12 }),
      plaster: wall('plaster'), brick: wall('brick'), glass: wall('glass'),
      shop: std({ map: shops, emissive: '#ffffff', emissiveMap: shops, emissiveIntensity: 0 }),
      home: std({ map: tex.homes(), vertexColors: true }),
      lamp: new T.MeshBasicMaterial({ color: '#ffe2a8', fog: false, visible: false }),
      pool: new T.MeshBasicMaterial({ map: tex.glow(), blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false, visible: false }),
      roof: std({ map: tex.concrete(), vertexColors: true }),
      concrete: std({ map: tex.concrete(), color: '#aeaaa2' }),
      bark: std({ map: tex.bark() }),
      leaf: std({ map: tex.leaves(), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.75 }),
      steel: std({ color: '#7d8284', roughness: 0.6, metalness: 0.4 }),
      tank: std({ color: '#1d2022', roughness: 0.5 }),
      wire: new T.LineBasicMaterial({ color: '#23282b' }),
    }
    this.shape = {
      trunk: new T.CylinderGeometry(0.12, 0.2, 1, 8).translate(0, 0.5, 0),
      crown: canopy(),
      pole: new T.CylinderGeometry(0.11, 0.15, 8, 6).translate(0, 4, 0),
      lamp: new T.BoxGeometry(0.6, 0.12, 0.26),
      pool: new T.CircleGeometry(6.5, 24).rotateX(-Math.PI / 2),
      arm: new T.BoxGeometry(1.7, 0.12, 0.12),
      parked: bake(buildVehicle('rickshaw', false)),
      stall: stall(),
      tank: new T.CylinderGeometry(0.7, 0.7, 1.5, 10).translate(0, 0.95, 0),
    }
  }

  /** How brightly windows, shops and street lamps are lit, 0–1, and how wet the road is. */
  light(on: number, wet: boolean) {
    for (const k of FACADES) this.mat[k].emissiveIntensity = on * 0.9
    this.mat.shop.emissiveIntensity = on * 0.75
    this.mat.lamp.visible = this.mat.pool.visible = on > 0
    this.mat.pool.color.setScalar(on * 0.42)
    this.mat.road.color.set(wet ? '#9a9ea2' : '#ffffff')
    if ('roughness' in this.mat.road) {
      this.mat.road.roughness = wet ? 0.46 : 0.92
      if (wet) this.mat.road.color.set('#6c7074') // wet tarmac is dark under its shine
    }
    this.mat.puddle.visible = wet
    this.mat.dust.visible = !wet // rain washes it away
    // The plain materials of slow phones reflect nothing, so there the water is a faint sheen of sky.
    if (!('roughness' in (this.mat.puddle as object))) Object.assign(this.mat.puddle, { color: new T.Color('#8d999f'), opacity: 0.42 })
    this.mat.walk.color.set(wet ? '#9a9c9c' : '#ffffff')
    if ('roughness' in this.mat.walk) this.mat.walk.roughness = wet ? 0.45 : 0.92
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
    for (const v of t.viaducts) this.viaduct(v.pts, v.wide, deck, pillar)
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

  /** The metro line or an expressway, raised on pillars. */
  private viaduct(pts: Pt[], w: number, deck: Geo, pillar: Geo) {
    if (pts.length < 2) return
    const s = sides(pts)
    const [lo, hi] = [9, 10.6]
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
      const box = (hw: number, y0: number, y1: number, hd: number, o = 0) => {
        const c = (a: number, b: number): Pt => [at[0] - dir[1] * (a + o) + dir[0] * b, at[1] + dir[0] * (a + o) + dir[1] * b]
        const ring = [c(-hw, -hd), c(-hw, hd), c(hw, hd), c(hw, -hd)]
        this.walls(ring, y0, y1, pillar, 0)
      }
      // Over a road it stands on a leg at each side, so the way below stays free.
      const spot = (o: number): Pt => [at[0] - dir[1] * o, at[1] + dir[0] * o]
      const free = (o: number) => this.roadsNear(spot(o)).every((r) => nearest(spot(o), r.pts).d > r.width / 2 + 1.1)
      if (free(0)) {
        box(0.95, 0, 8.2, 0.95)
        box(Math.max(3.4, w * 0.8), 8.1, 9, 1.1)
        continue
      }
      const leg = (s: 1 | -1) => [4, 5.5, 7, 8.5, 10, 12, 14].find((o) => free(o * s))
      const [a, b] = [leg(-1), leg(1)]
      if (a) box(0.8, 0, 8.2, 0.9, -a)
      if (b) box(0.8, 0, 8.2, 0.9, b)
      const [from, to] = [-(a ?? w * 0.8) - 1, (b ?? w * 0.8) + 1]
      box((to - from) / 2, 8, 9, 1.1, (from + to) / 2)
    }
  }

  /** For slow phones: the same street and pictures with much cheaper light. */
  simplify() {
    const swap = new Map<T.Material, T.Material>()
    for (const [k, m] of Object.entries(this.mat)) {
      if (!(m instanceof T.MeshStandardMaterial)) continue
      const plain = new T.MeshLambertMaterial({
        map: m.map, color: m.color, vertexColors: m.vertexColors, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
        transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, depthWrite: m.depthWrite, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor,
      })
      swap.set(m, plain)
      ;(this.mat as Record<string, T.Material>)[k] = plain
      m.normalMap?.dispose()
      m.bumpMap?.dispose()
      m.dispose()
    }
    this.group.traverse((o) => {
      if (o instanceof T.Mesh) o.material = swap.get(o.material) ?? o.material
    })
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

  /** Parapet, floor edges and balconies: the parts that make a wall look built and not painted. */
  private details(b: Building, g: Geo, tint: T.Color, balconies: boolean) {
    const r = signedArea(b.ring) > 0 ? b.ring : [...b.ring].reverse()
    const pale = tint.clone().multiplyScalar(0.92)
    // A box on the wall: from u0 to u1 along it, out by `deep`.
    const shelf = (a: Pt, d: Pt, u0: number, u1: number, y0: number, y1: number, deep: number, c: T.Color) => {
      const n: Pt = [d[1], -d[0]]
      const q = (u: number, o: number, y: number) => [a[0] + d[0] * u + n[0] * o, y, a[1] + d[1] * u + n[1] * o]
      const uv = (w: number, h: number) => [[0, 0], [w / 4, 0], [w / 4, h / 4], [0, h / 4]]
      const w = u1 - u0
      g.quad([q(u1, deep, y0), q(u0, deep, y0), q(u0, deep, y1), q(u1, deep, y1)], [n[0], 0, n[1]], uv(w, y1 - y0), c)
      g.quad([q(u0, 0, y1), q(u1, 0, y1), q(u1, deep, y1), q(u0, deep, y1)], UP, uv(w, deep), c)
      if (deep > 0.5) g.quad([q(u0, deep, y0), q(u1, deep, y0), q(u1, 0, y0), q(u0, 0, y0)], [0, -1, 0], uv(w, deep), c)
      if (deep < 0.1) return // a thin railing: its ends do not show
      g.quad([q(u0, deep, y0), q(u0, 0, y0), q(u0, 0, y1), q(u0, deep, y1)], [-d[0], 0, -d[1]], uv(deep, y1 - y0), c)
      g.quad([q(u1, 0, y0), q(u1, deep, y0), q(u1, deep, y1), q(u1, 0, y1)], [d[0], 0, d[1]], uv(deep, y1 - y0), c)
    }
    for (let i = 0; i < r.length; i++) {
      const [a, z] = [r[i], r[(i + 1) % r.length]]
      const l = Math.hypot(z[0] - a[0], z[1] - a[1])
      if (l < 1.2) continue
      const d: Pt = [(z[0] - a[0]) / l, (z[1] - a[1]) / l]
      const n: Pt = [d[1], -d[0]]
      shelf(a, d, 0, l, b.height - 0.15, b.height + 0.8, 0.12, pale)
      // Inside of the parapet, seen from higher roofs only, is left out.
      const middle: Pt = [(a[0] + z[0]) / 2 + n[0] * 3, (a[1] + z[1]) / 2 + n[1] * 3]
      const street = this.roadsNear(middle, 14).some((q) => nearest(middle, q.pts).d < q.width / 2 + 7)
      if (!street || !balconies || l < 5) continue
      const bays = Math.max(1, Math.round(l / 3.3))
      const top = Math.min(7, Math.round((b.height - 3.4) / 3.2))
      for (let f = 0; f < top; f++) {
        const y = 3.4 + f * ((b.height - 3.4) / Math.max(1, Math.round((b.height - 3.4) / 3.2)))
        for (let k = 0; k < bays; k++) {
          if ((k + Math.floor(b.seed * 10)) % 3 !== 0) continue
          const [u0, u1] = [(k / bays) * l + 0.25, ((k + 1) / bays) * l - 0.25]
          shelf(a, d, u0, u1, y - 0.1, y + 0.06, 1.05, pale)
          shelf([a[0] + n[0] * 0.97, a[1] + n[1] * 0.97], d, u0, u1, y + 0.06, y + 0.95, 0.08, b.seed > 0.5 ? tint : pale)
        }
      }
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
      for (const t of Object.values(m)) if (t instanceof T.Texture) t.dispose()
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

    const g = { road: new Geo(), walk: new Geo(), kerb: new Geo(), dirt: new Geo(), dust: new Geo(), puddle: new Geo(), home: new Geo(), mark: new Geo(), roof: new Geo(), shop: new Geo(), plaster: new Geo(), brick: new Geo(), glass: new Geo() }
    const roads = cell?.roads ?? []
    const near = this.roadsNear([(cx + 0.5) * CELL, (cz + 0.5) * CELL], CELL * 0.55)
    const buildings = (cell?.buildings ?? []).flatMap((b) => {
      const [xs, zs] = [b.ring.map((q) => q[0]), b.ring.map((q) => q[1])]
      const [x, z] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]
      const reach = Math.max(30, (Math.max(...xs) - Math.min(...xs)) / 2 + 12, (Math.max(...zs) - Math.min(...zs)) / 2 + 12)
      const ring = clearOfRoads(b.ring, this.roadsNear([x, z], reach))
      return ring ? [{ ...b, ring }] : []
    })
    const clear = (p: Pt, gap: number) => near.every((r) => nearest(p, r.pts).d > r.width / 2 + gap)
    const boxes = buildings.map((b) => {
      const [xs, zs] = [b.ring.map((q) => q[0]), b.ring.map((q) => q[1])]
      return [Math.min(...xs) - 1.5, Math.min(...zs) - 1.5, Math.max(...xs) + 1.5, Math.max(...zs) + 1.5]
    })
    const open = (p: Pt) => boxes.every((b) => p[0] < b[0] || p[0] > b[2] || p[1] < b[1] || p[1] > b[3])

    const trees: { at: Pt; h: number; r: number }[] = []
    const poles: { at: Pt; dir: Pt }[] = []
    const wires: number[] = []
    const parked: { at: Pt; turn: number }[] = []
    const stalls: { at: Pt; turn: number }[] = []

    for (const r of roads) {
      const side = sides(r.pts)
      const strip = (geo: Geo, i: number, from: number, to: number, y: number, uv: (p: Pt, s: number, edge: number) => number[]) => {
        const e = (k: number, o: number): Pt => [r.pts[k][0] + side[k][0] * o, r.pts[k][1] + side[k][1] * o]
        const c = [e(i - 1, from), e(i - 1, to), e(i, to), e(i, from)]
        const l = Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1])
        geo.quad(c.map((q) => [q[0], y, q[1]]), UP, [uv(c[0], 0, 0), uv(c[1], 0, 1), uv(c[2], l, 1), uv(c[3], l, 0)])
      }
      const h = r.width / 2
      /** Like strip, but in short pieces that leave out every place where another road runs. Heights may differ, for the faces of the kerb. */
      const box = (pts: Pt[], grow: number) => [Math.min(...pts.map((q) => q[0])) - grow, Math.min(...pts.map((q) => q[1])) - grow, Math.max(...pts.map((q) => q[0])) + grow, Math.max(...pts.map((q) => q[1])) + grow]
      const alongside = (i: number, draw: (s: 1 | -1, piece: (geo: Geo, from: number, to: number, y0: number, y1: number, uv: (p: Pt, l: number, edge: number) => number[]) => void, free: (o: number) => boolean) => void) => {
        const [a, b] = [r.pts[i - 1], r.pts[i]]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1])
        const mineBox = box([a, b], h + 4)
        const cross = near.filter((q) => {
          if (q === r || q.kind === 'path') return false
          const o = box(q.pts, q.width / 2)
          return o[0] < mineBox[2] && o[2] > mineBox[0] && o[1] < mineBox[3] && o[3] > mineBox[1]
        })
        const n = cross.length ? Math.max(1, Math.ceil(l / 1.4)) : Math.max(1, Math.ceil(l / 12))
        const e = (t: number, o: number): Pt => [a[0] + (b[0] - a[0]) * t + (side[i - 1][0] * (1 - t) + side[i][0] * t) * o, a[1] + (b[1] - a[1]) * t + (side[i - 1][1] * (1 - t) + side[i][1] * t) * o]
        for (let k = 0; k < n; k++) {
          const [t0, t1] = [k / n, (k + 1) / n]
          for (const s of [1, -1] as const) {
            const free = (o: number) => cross.every((q) => nearest(e((t0 + t1) / 2, o * s), q.pts).d > q.width / 2 + 0.15)
            draw(s, (geo, from, to, y0, y1, uv) => {
              // From left to right, so the face always looks up or towards us.
              const [A, B, ya, yb] = s > 0 ? [from, to, y0, y1] : [-to, -from, y1, y0]
              const c = [e(t0, A), e(t0, B), e(t1, B), e(t1, A)]
              const [run, rise] = [B - A, yb - ya]
              const len = Math.hypot(run, rise) || 1
              const across = side[i - 1]
              const nor: [number, number, number] = [(-rise / len) * across[0], run / len, (-rise / len) * across[1]]
              const [ea, eb] = s > 0 ? [0, 1] : [1, 0]
              geo.quad(c.map((q, j) => [q[0], j === 1 || j === 2 ? yb : ya, q[1]]), nor, [uv(c[0], t0 * l, ea), uv(c[1], t0 * l, eb), uv(c[2], t1 * l, eb), uv(c[3], t1 * l, ea)])
            }, free)
          }
        }
      }
      const ground = (p: Pt) => [p[0] / 9, p[1] / 9]
      for (let i = 1; i < r.pts.length; i++) {
        if (!mine(lerp(r.pts[i - 1], r.pts[i], 0.5))) continue
        if (r.kind === 'path') {
          strip(g.dirt, i, -h, h, Y.walk + 0.02, (p) => [p[0] / 5, p[1] / 5])
          continue
        }
        if (r.kind !== 'lane') {
          const w = h + (r.kind === 'main' ? 3.4 : 2)
          strip(g.walk, i, -w, w, Y.walk, (p) => [p[0] / 3.2, p[1] / 3.2])
          const slab = (p: Pt) => [p[0] / 3.2, p[1] / 3.2]
          alongside(i, (_s, piece, free) => {
            if (!free(h + 0.25)) return
            const out = [w, h + 1.3, h + 0.8].find(free)
            piece(g.kerb, h, h, Y.road - 0.02, PAVEMENT, (_p, l, edge) => [l / 4, 0.3 + edge * 0.3])
            piece(g.kerb, h, h + 0.2, PAVEMENT, PAVEMENT, (_p, l) => [l / 4, 0.5])
            if (!out) return
            piece(g.walk, h + 0.2, out, PAVEMENT, PAVEMENT, slab)
            piece(g.walk, out, out, PAVEMENT, -0.1, (_p, l, edge) => [l / 3.2, edge * 0.1])
          })
        }
        else strip(g.kerb, i, -h - 0.3, h + 0.3, Y.kerb, (_p, l) => [l / 4, 0.5]) // the drain beside a goli
        if (r.dirt) {
          strip(g.dirt, i, -h, h, Y.road, (p) => [p[0] / 5, p[1] / 5])
          continue
        }
        strip(g.road, i, -h, h, Y.road, ground)
        const d = Math.min(1.5, h * 0.55)
        alongside(i, (s, piece, free) => {
          if (free(h - d) && free(h)) piece(g.dust, h - d, h, Y.road + 0.015, Y.road + 0.015, (_p, l, edge) => [l / 6 + i * (s > 0 ? 0.61 : 0.37), 1 - edge])
        })
      }
      // Rainwater stands near the edges, where Dhaka's roads dip.
      if (r.kind !== 'path') {
        for (const { at, dir } of walk(r.pts, 7, 3)) {
          const [side, long, wide] = [(rnd() < 0.5 ? -1 : 1) * h * (0.35 + rnd() * 0.4), 0.9 + rnd() * 1.9, 0.45 + rnd() * h * 0.2]
          if (rnd() > 0.6 || !mine(at)) continue
          const m = (a: number, b: number) => [at[0] - dir[1] * (side + wide * a) + dir[0] * long * b, Y.road + 0.03, at[1] + dir[0] * (side + wide * a) + dir[1] * long * b]
          g.puddle.quad([m(-1, -1), m(1, -1), m(1, 1), m(-1, 1)], UP, [[0, 0], [1, 0], [1, 1], [0, 1]])
        }
      }
      if (r.kind === 'main' || (r.kind === 'mid' && r.width > 8)) {
        const length = r.pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - r.pts[i][0], q[1] - r.pts[i][1]), 0)
        for (const { at, dir, s: along } of walk(r.pts, 7)) {
          if (along < 8 || along > length - 8 || !mine(at) || near.some((q) => q !== r && q.kind !== 'path' && nearest(at, q.pts).d < q.width / 2 + 1.5)) continue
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
        // Waiting rickshaws and tea stalls at the edge of the road.
        for (const w of walk(r.pts, 23, 14)) {
          const [k, s] = [rnd(), rnd() < 0.5 ? -1 : 1]
          const o = (h + (k < 0.3 ? 1.35 : 2.6)) * s
          const at: Pt = [w.at[0] - w.dir[1] * o, w.at[1] + w.dir[0] * o]
          if (k > 0.45 || !mine(at) || !clear(at, k < 0.3 ? 0.8 : 1.4) || !open(at)) continue
          const along = Math.atan2(-w.dir[0], -w.dir[1])
          if (k < 0.3) parked.push({ at, turn: along + (s > 0 ? 0 : Math.PI) + (rnd() - 0.5) * 0.25 })
          else stalls.push({ at, turn: along + (s > 0 ? Math.PI / 2 : -Math.PI / 2) })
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
      const kind = b.height > 24 ? (b.seed > 0.45 ? 'glass' : 'plaster') : FACADES[b.seed > 0.72 ? 1 : 0]
      const tint = new T.Color(TINTS[kind][Math.floor(b.seed * 97) % TINTS[kind].length])
      const base = Math.min(3.4, b.height)
      // Shops line the busy roads; side streets are mostly homes.
      const middle = b.ring.reduce((a, q): Pt => [a[0] + q[0] / b.ring.length, a[1] + q[1] / b.ring.length], [0, 0] as Pt)
      const busy = near.some((r) => (r.kind === 'main' || r.width > 8) && nearest(middle, r.pts).d < 32)
      const shop = (b.seed * 7.3) % 1 < (busy ? 0.85 : 0.22)
      this.walls(b.ring, 0, base, shop ? g.shop : g.home, 0.125, shop ? undefined : tint, Math.floor(b.seed * 8) / 8)
      if (b.height > base) this.walls(b.ring, base, b.height, g[kind], 0.25, tint, Math.floor(b.seed * 40) / 4)
      const roof = new T.Color('#a09a90').lerp(tint, 0.3)
      g.roof.flat(b.ring, [], b.height, roof)
      if (b.height > 4) this.details(b, g.roof, tint, kind !== 'glass')
      if (b.height > 6 && b.seed > 0.35) tanks.push({ at: lerp(b.ring[0], middle, 0.45), y: b.height })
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
    put(g.dust.mesh(this.mat.dust))
    put(g.puddle.mesh(this.mat.puddle))
    put(g.mark.mesh(this.mat.mark))
    put(g.home.mesh(this.mat.home, 'both'))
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
    const greensTone = ['#ffffff', '#e6ecd6', '#f4e9c8', '#dfe8dc']
    many(this.shape.crown, this.mat.leaf, trees.length * 2, (i, o) => {
      const t = trees[Math.floor(i / 2)]
      const a = t.at[0] * 3 + (i % 2) * 2.6
      o.position.set(t.at[0] + Math.cos(a) * t.r * 0.35, t.h + t.r * (0.4 + (i % 2) * 0.45), t.at[1] + Math.sin(a) * t.r * 0.35)
      o.scale.set(t.r * 1.15, t.r * 0.95, t.r * 1.15)
      o.rotation.y = a
    }, (i) => greensTone[Math.floor(i / 2) % 4])
    for (const [geo, list] of [[this.shape.parked, parked], [this.shape.stall, stalls]] as const) {
      many(geo, paintMat, list.length, (i, o) => {
        o.position.set(list[i].at[0], list === parked ? PAVEMENT : 0.05, list[i].at[1])
        o.rotation.y = list[i].turn
      })
    }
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

import * as T from 'three'
import { distanceM, type LngLat, type VehicleType } from '../lib/geo'
import { buildVehicle } from '../map/vehicles'
import { City } from './city'
import * as tex from './textures'
import { loadTile, Local, nearest, snapToRoad, type Pt, type Sign } from './tiles'
import { Traffic } from './traffic'

const SIGNS = 7

/** The street-level ride: a Dhaka street built from real map roads and buildings, seen from behind the vehicle. */
export class StreetView {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(58, 1, 0.4, 700)
  private sun = new T.DirectionalLight('#fff0d2', 2.6)
  private city = new City()
  private traffic = new Traffic()
  private ground: T.Mesh
  private rider = new T.Group()
  private wheels: T.Object3D[] = []
  private route: T.Mesh
  private goal = new T.Group()
  private boards = new Map<Sign, T.Sprite>()
  private local: Local
  private loading = new Set<string>()
  private failed = new Map<string, number>()
  private at: Pt | null = null
  private heading = 0
  private look = 0
  private dragging = false
  private size = [0, 0, 0, 0]
  private frames = 0
  private slowMs = 0
  private lastSlow = 0
  private roadName = ''
  private dead = false

  constructor(private canvas: HTMLCanvasElement, origin: LngLat, vehicle: VehicleType, private on: { road(name: string): void; trouble(): void }) {
    this.local = new Local(origin)
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.12

    this.scene.fog = new T.Fog(tex.HAZE, 90, 330)
    const dome = new T.Mesh(new T.SphereGeometry(600, 32, 16), new T.MeshBasicMaterial({ map: tex.sky(), side: T.BackSide, fog: false, depthWrite: false, toneMapped: false }))
    dome.name = 'dome'
    dome.renderOrder = -1
    this.ground = new T.Mesh(new T.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: '#b9ab8f' }))
    this.ground.position.y = -0.1
    this.ground.receiveShadow = true
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1536, 1536)
    this.sun.shadow.normalBias = 0.06
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 220 })

    const model = buildVehicle(vehicle)
    model.traverse((o) => (o.castShadow = true))
    this.wheels = model.children.filter((c) => c.name === 'wheel')
    this.rider.add(model)
    this.rider.position.y = 0.09

    this.route = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#2f7be0', transparent: true, opacity: 0.55, depthWrite: false }))
    this.route.renderOrder = 1
    const pin = new T.Mesh(new T.ConeGeometry(1.5, 3.6, 20).rotateX(Math.PI), new T.MeshLambertMaterial({ color: '#d31a54', emissive: '#7a0d30' }))
    pin.position.y = 7.6
    const ball = new T.Mesh(new T.SphereGeometry(1.75, 20, 14), pin.material)
    ball.position.y = 10
    const ring = new T.Mesh(new T.RingGeometry(2.4, 3.2, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#d31a54' }))
    ring.position.y = 0.2
    this.goal.add(pin, ball, ring)
    this.goal.visible = false

    this.scene.add(dome, this.ground, new T.HemisphereLight('#dff0ff', '#a59a82', 2.1), this.sun, this.sun.target, this.city.group, this.traffic.group, this.rider, this.route, this.goal)
    this.watchDrag()
  }

  /** Drag sideways to look around; the camera returns behind the vehicle on release. */
  private watchDrag() {
    let x = 0
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true
      x = e.clientX
      this.canvas.setPointerCapture(e.pointerId)
    })
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return
      this.look = Math.max(-Math.PI, Math.min(Math.PI, this.look + (e.clientX - x) * 0.008))
      x = e.clientX
    })
    for (const n of ['pointerup', 'pointercancel'] as const) this.canvas.addEventListener(n, () => (this.dragging = false))
  }

  resize(w: number, h: number, left: number) {
    if (this.size.join() === [w, h, left, 1].join()) return
    this.size = [w, h, left, 1]
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.fov = w < h ? 64 : 54
    // The panel covers the left side on wide screens, so centre the ride in what is left.
    this.camera.setViewOffset(w, h, -left / 2, 0, w, h)
  }

  setGoal(at: LngLat | null) {
    this.goal.visible = !!at
    if (at) {
      const [x, z] = this.local.fromLngLat(at)
      this.goal.position.set(x, 0, z)
    }
  }

  setRoute(path: LngLat[]) {
    const pos: number[] = []
    const pts = path.map(this.local.fromLngLat)
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (!l) continue
      const [rx, rz] = [(-(b[1] - a[1]) / l) * 0.6, ((b[0] - a[0]) / l) * 0.6]
      const y = 0.15
      const [L0, R0, R1, L1] = [[a[0] - rx, y, a[1] - rz], [a[0] + rx, y, a[1] + rz], [b[0] + rx, y, b[1] + rz], [b[0] - rx, y, b[1] - rz]]
      pos.push(...L0, ...R0, ...R1, ...L0, ...R1, ...L1)
    }
    this.route.geometry.dispose()
    this.route.geometry = new T.BufferGeometry()
    this.route.geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    this.route.visible = pos.length > 0
    this.route.frustumCulled = false
  }

  private fetchAround(p: Pt) {
    // Load a tile a little before the rider can see into it.
    for (const dx of [0, -340, 340]) {
      for (const dz of [0, -340, 340]) {
        const [tx, ty] = this.local.tileAt([p[0] + dx, p[1] + dz])
        const key = `${tx}/${ty}`
        if (this.city.tiles.has(key) || this.loading.has(key) || performance.now() < (this.failed.get(key) ?? 0)) continue
        this.loading.add(key)
        loadTile(tx, ty, this.local).then(
          (t) => {
            if (!this.dead) this.city.addTile(t)
          },
          () => {
            this.failed.set(key, performance.now() + 15_000)
            if (!this.dead && !this.city.tiles.size) this.on.trouble()
          },
        ).finally(() => this.loading.delete(key))
      }
    }
  }

  /** Real place names on boards, for the few places closest to the rider. */
  private placeBoards(p: Pt) {
    const near = [...this.city.tiles.values()].flatMap((t) => t.signs)
      .map((s) => ({ s, d: Math.hypot(s.at[0] - p[0], s.at[1] - p[1]) }))
      .filter((q) => q.d < 110 && q.d > 6).sort((a, b) => a.d + a.s.rank * 1.5 - (b.d + b.s.rank * 1.5)).slice(0, SIGNS)
    const keep = new Set(near.map((q) => q.s))
    for (const [s, sprite] of this.boards) {
      if (keep.has(s)) continue
      this.scene.remove(sprite)
      sprite.material.map?.dispose()
      sprite.material.dispose()
      this.boards.delete(s)
    }
    for (const s of keep) {
      if (this.boards.has(s)) continue
      const { texture, ratio } = tex.board(s.name)
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: texture, depthTest: false, fog: false, toneMapped: false }))
      sprite.scale.set(1.35 * ratio, 1.35, 1)
      sprite.position.set(s.at[0], 6.2, s.at[1])
      sprite.renderOrder = 2
      this.boards.set(s, sprite)
      this.scene.add(sprite)
    }
    let best = { d: 22, name: '' }
    for (const t of this.city.tiles.values()) {
      for (const n of t.names) {
        const { d } = nearest(p, n.pts)
        if (d < best.d) best = { d, name: n.name }
      }
    }
    if (best.name !== this.roadName) this.on.road((this.roadName = best.name))
  }

  /** For steering by hand: stay between the kerbs, and straighten along the road when not turning. */
  guide(where: LngLat, headingDeg: number, steering: boolean): { at: LngLat; heading: number } | null {
    let p = this.local.fromLngLat(where)
    const roads = this.city.roadsNear(p, 40)
    if (!roads.length) return null
    let edge = { over: Infinity, at: p, half: 0, d: 0 }
    for (const r of roads) {
      const n = nearest(p, r.pts)
      if (n.d - r.width / 2 < edge.over) edge = { over: n.d - r.width / 2, at: n.at, half: r.width / 2, d: n.d }
    }
    // Further out than this means no road is mapped here, so let the rider move freely.
    if (edge.over > 0.5 && edge.over < 14) {
      const k = (edge.half + 0.5) / edge.d
      p = [edge.at[0] + (p[0] - edge.at[0]) * k, edge.at[1] + (p[1] - edge.at[1]) * k]
    }
    let heading = headingDeg
    const lane = steering ? null : snapToRoad(p, headingDeg, roads, 12)
    if (lane) {
      const turn = ((lane.heading - heading + 540) % 360) - 180
      heading += turn * 0.18
      p = [p[0] + (lane.at[0] - p[0]) * 0.08, p[1] + (lane.at[1] - p[1]) * 0.08]
    }
    return { at: this.local.toLngLat(p), heading }
  }

  frame(where: LngLat, headingDeg: number, dtMs: number, last: LngLat, steered = false) {
    const dt = dtMs / 1000
    const raw = this.local.fromLngLat(where)
    const snapped = steered ? null : snapToRoad(raw, headingDeg, this.city.roadsNear(raw))
    const want = snapped?.at ?? raw
    const jump = !this.at || Math.hypot(want[0] - this.at[0], want[1] - this.at[1]) > 60
    const k = jump ? 1 : 1 - Math.exp(-dt / 0.25)
    this.at = jump ? want : [this.at![0] + (want[0] - this.at![0]) * k, this.at![1] + (want[1] - this.at![1]) * k]
    const p = this.at

    const target = (-(snapped?.heading ?? headingDeg) * Math.PI) / 180
    this.heading += Math.atan2(Math.sin(target - this.heading), Math.cos(target - this.heading)) * (jump ? 1 : 1 - Math.exp(-dt / 0.35))
    const rolled = distanceM(last, where)
    for (const w of this.wheels) w.rotation.x -= rolled / w.userData.r
    this.rider.position.set(p[0], 0.09 + (rolled > 0.002 ? Math.sin(performance.now() / 70) * 0.008 : 0), p[1])
    this.rider.rotation.y = this.heading

    if (!this.dragging) this.look *= Math.exp(-dt / 0.4)
    const yaw = this.heading + this.look
    const [bx, bz] = [Math.sin(yaw), Math.cos(yaw)] // straight behind
    const portrait = this.camera.aspect < 1
    const back = portrait ? 7.4 : 6.6
    this.camera.position.set(p[0] + bx * back, 3.3, p[1] + bz * back)
    this.camera.lookAt(p[0] - bx * 9, 1.5, p[1] - bz * 9)
    this.scene.getObjectByName('dome')!.position.set(this.camera.position.x, 0, this.camera.position.z)
    this.ground.position.set(p[0], -0.1, p[1])
    // Move the shadow area in steps so its edges do not shimmer.
    const [sx, sz] = [Math.round((p[0] - bx * 24) / 4) * 4, Math.round((p[1] - bz * 24) / 4) * 4]
    this.sun.target.position.set(sx, 0, sz)
    this.sun.position.set(sx - 45, 85, sz + 38)
    this.goal.children[1].position.y = 10 + Math.sin(performance.now() / 400) * 0.25

    this.city.update(p)
    this.traffic.update(Math.min(dt, 0.1), p, this.city)
    if (performance.now() - this.lastSlow > 700) {
      this.lastSlow = performance.now()
      this.fetchAround(p)
      this.placeBoards(p)
    }
    this.renderer.render(this.scene, this.camera)
    this.adapt(dtMs)
  }

  /** Slower phones get a simpler picture instead of a jerky one. */
  private adapt(ms: number) {
    this.slowMs += ms
    if (++this.frames < 90) return
    const average = this.slowMs / this.frames
    this.frames = this.slowMs = 0
    if (average < 36) return
    if (this.renderer.getPixelRatio() > 1) {
      this.renderer.setPixelRatio(1)
      this.renderer.setSize(this.size[0], this.size[1], false)
    } else if (this.sun.castShadow) this.sun.castShadow = false
  }

  destroy() {
    this.dead = true
    this.city.dispose()
    this.traffic.dispose()
    for (const s of this.boards.values()) {
      s.material.map?.dispose()
      s.material.dispose()
    }
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

import * as T from 'three'
import type { Lane, Other, Pose } from '../lib/driver'
import type { LngLat, VehicleType } from '../lib/geo'
import { Rig } from '../map/vehicles'
import { City } from './city'
import { LOOK, type Mood } from './mood'
import * as tex from './textures'
import { loadTile, Local, nearest, snapToRoad, type Pt, type Sign } from './tiles'
import { People } from './people'
import { Shade } from './shade'
import { Traffic, type Seen } from './traffic'

const SIGNS = 7

/** The street-level ride: a Dhaka street built from real map roads and buildings, seen from behind the vehicle. */
/** How much this device has had to give up, kept for its next ride. 0 is the full picture. */
let level = 0
const STEPS = 4

export class StreetView {
  private renderer: T.WebGLRenderer
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(58, 1, 0.4, 700)
  private sun = new T.DirectionalLight('#fff0d2', 2.6)
  private fill = new T.HemisphereLight()
  private lamp = new T.SpotLight('#ffe3ad', 0, 34, 0.5, 0.7, 1.2)
  private dome!: T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>
  private skies: Partial<Record<Mood, T.Texture>> = {}
  private settled = false
  private drawn = false
  private plain = false
  private env: T.WebGLRenderTarget | null = null
  private splash: T.InstancedMesh | null = null
  private drops: { x: number; z: number; age: number }[] = []
  private rain: T.LineSegments | null = null
  private mood: Mood = 'day'
  private city = new City()
  private traffic = new Traffic()
  private people = new People()
  private shade = new Shade(70)
  private began = 0
  private ground: T.Mesh
  private rig: Rig
  private route: T.Mesh
  private goal = new T.Group()
  private boards = new Map<Sign, T.Sprite>()
  private local: Local
  private loading = new Set<string>()
  private failed = new Map<string, number>()
  private at: Pt | null = null
  private yaw = 0
  private pull = 0
  private bend = 0
  private rolled = 0
  private look = 0
  private dragging = false
  private size = [0, 0, 0, 0]
  private frames = 0
  private slowMs = 0
  private lastSlow = 0
  private roadName = ''
  private dead = false

  constructor(private canvas: HTMLCanvasElement, origin: LngLat, vehicle: VehicleType, mood: Mood, private on: { road(name: string): void; trouble(): void }) {
    this.local = new Local(origin)
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.toneMapping = T.ACESFilmicToneMapping

    this.scene.fog = new T.Fog(tex.HAZE, 90, 330)
    const dome = (this.dome = new T.Mesh(new T.SphereGeometry(600, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2 + 0.02), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false, toneMapped: false })))
    dome.renderOrder = -1
    const [earth, bumps] = [tex.earth(), tex.earthBumps()]
    for (const t of [earth, bumps]) t.repeat.set(1400 / 6, 1400 / 6)
    this.ground = new T.Mesh(new T.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: earth, normalMap: bumps, roughness: 1 }))
    this.ground.position.y = -0.1
    this.ground.receiveShadow = true
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1536, 1536)
    this.sun.shadow.normalBias = 0.06
    Object.assign(this.sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 1, far: 220 })

    this.rig = new Rig(vehicle)

    this.route = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#2f7be0', transparent: true, opacity: 0.42, depthWrite: false }))
    this.route.renderOrder = 1
    const pin = new T.Mesh(new T.ConeGeometry(1.5, 3.6, 20).rotateX(Math.PI), new T.MeshLambertMaterial({ color: '#d31a54', emissive: '#7a0d30' }))
    pin.position.y = 7.6
    const ball = new T.Mesh(new T.SphereGeometry(1.75, 20, 14), pin.material)
    ball.position.y = 10
    const ring = new T.Mesh(new T.RingGeometry(2.4, 3.2, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#d31a54' }))
    ring.position.y = 0.2
    this.goal.add(pin, ball, ring)
    this.goal.visible = false

    this.scene.add(dome, this.ground, this.fill, this.sun, this.sun.target, this.city.group, this.traffic.group, this.people.group, this.shade.mesh, this.rig.group, this.route, this.goal)
    // The lamp hangs under the front of the vehicle and lights the road ahead.
    this.lamp.position.set(0, 1.5, -1.6)
    this.lamp.target.position.set(0, 0, -14)
    this.rig.group.add(this.lamp, this.lamp.target)
    this.setMood(mood)
    this.lower(level)
    this.watchDrag()
  }

  setMood(m: Mood) {
    this.mood = m
    const l = LOOK[m]
    this.dome.material.map = this.skies[m] ??= m === 'day' ? tex.sky(() => this.mood === 'day' && !this.dead && this.reflect()) : { cloudy: tex.cloudySky, rain: tex.rainSky, night: tex.nightSky }[m]()
    this.dome.material.needsUpdate = true
    Object.assign(this.scene.fog as T.Fog, { near: l.near, far: l.far }).color.set(l.haze)
    this.fill.color.set(l.sky)
    this.fill.groundColor.set(l.earth)
    // Plain materials do not see the sky's light, so the lamp of the sky makes up for it.
    this.fill.intensity = l.fill + (this.plain ? (m === 'night' ? 0.1 : 1.4 * l.glint) : 0)
    this.sun.color.set(l.sun)
    this.sun.intensity = l.beam
    this.renderer.toneMappingExposure = l.exposure
    this.scene.environmentIntensity = l.glint
    this.reflect()
    this.lamp.intensity = m === 'night' ? 60 : 0
    this.city.light(l.lamps, m === 'rain')
    if (m === 'rain' && !this.rain) this.scene.add((this.rain = this.makeRain()))
    if (this.rain) this.rain.visible = m === 'rain'
    if (m === 'rain' && !this.splash) this.scene.add((this.splash = this.makeSplash()))
    if (this.splash) this.splash.visible = m === 'rain'
    if (m === 'day' || m === 'night') this.dome.rotation.y = 0 // the sun and moon stay in their place
  }

  /** The sky lights the street from every side and shows in glass, paint and wet roads. */
  private reflect() {
    const [pm, sky] = [new T.PMREMGenerator(this.renderer), new T.Scene()]
    const dome = this.dome.clone()
    dome.position.set(0, 0, 0)
    dome.scale.setScalar(0.1)
    const floor = new T.Mesh(new T.CircleGeometry(62, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: LOOK[this.mood].earth }))
    floor.position.y = -1
    sky.add(dome, floor)
    this.env?.dispose()
    this.env = pm.fromScene(sky, 0.02, 0.1, 100)
    this.scene.environment = this.env.texture
    pm.dispose()
    floor.geometry.dispose()
    floor.material.dispose()
  }

  /** Streaks in a box that goes along with the camera. */
  private makeRain() {
    const pos: number[] = []
    for (let i = 0; i < 900; i++) {
      const [x, y, z] = [(Math.random() - 0.5) * 36, Math.random() * 16, (Math.random() - 0.5) * 36]
      pos.push(x, y, z, x + 0.13, y + 0.75, z + 0.04) // a little wind
    }
    const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    const r = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#eaf3f6', transparent: true, opacity: 0.42, fog: false, depthWrite: false }))
    r.frustumCulled = false
    return r
  }

  private fall(dt: number) {
    const p = this.rain!.geometry.attributes.position as T.BufferAttribute
    const a = p.array as Float32Array
    const drop = Math.min(dt, 0.1) * 15
    for (let i = 1; i < a.length; i += 6) {
      const up = a[i] - drop < 0 ? 16 : 0
      a[i] += up - drop
      a[i + 3] += up - drop
    }
    p.needsUpdate = true
    this.rain!.position.set(this.camera.position.x, 0, this.camera.position.z)

    const m = new T.Matrix4()
    this.drops.forEach((d, i) => {
      d.age += dt / 0.4
      if (d.age >= 1) {
        const [a, r] = [Math.random() * Math.PI * 2, 1.5 + Math.random() * 11]
        Object.assign(d, { x: this.at![0] + Math.cos(a) * r, z: this.at![1] + Math.sin(a) * r, age: Math.random() * 0.3 })
      }
      const s = 0.02 + d.age * 0.1
      this.splash!.setMatrixAt(i, m.makeScale(s, 1, s).setPosition(d.x, 0.14, d.z))
    })
    this.splash!.instanceMatrix.needsUpdate = true
  }

  /** Rings where drops hit the ground around the vehicle. */
  private makeSplash() {
    this.drops = Array.from({ length: 150 }, () => ({ x: 0, z: 0, age: 1 + Math.random() }))
    const s = new T.InstancedMesh(new T.RingGeometry(0.72, 1, 12).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#e6eef1', transparent: true, opacity: 0.24, depthWrite: false }), this.drops.length)
    s.frustumCulled = false
    return s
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
    // A new size empties the canvas. Fill it at once, or the street blinks.
    if (this.drawn) this.renderer.render(this.scene, this.camera)
  }

  /** Lanes learned from riders, drawn and driven like any other small road. */
  addLanes(lanes: LngLat[][]) {
    this.city.addRoads(lanes.map((l) => ({ pts: l.map(this.local.fromLngLat), width: 3.4, kind: 'lane', oneway: 0 })))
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
      const [rx, rz] = [(-(b[1] - a[1]) / l) * 0.13, ((b[0] - a[0]) / l) * 0.13]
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

  lane(where: LngLat, headingDeg: number, reach: number): Lane | null {
    const p = this.local.fromLngLat(where)
    const l = snapToRoad(p, headingDeg, this.city.roadsNear(p), reach)
    return l && { ...l, at: this.local.toLngLat(l.at) }
  }

  others = (): Other[] => [...this.traffic.seen(), ...this.people.crossing()].map((o) => ({ at: this.local.toLngLat(o.at), heading: (Math.atan2(o.d[0], -o.d[1]) * 180) / Math.PI, v: o.v, half: o.half, wide: o.wide }))

  kerb(where: LngLat): LngLat | null {
    const p = this.local.fromLngLat(where)
    let edge = { over: Infinity, at: p, room: 0, d: 0 }
    for (const r of this.city.roadsNear(p)) {
      const n = nearest(p, r.pts)
      const room = Math.max(0.5, r.width / 2 - 0.7) // the vehicle is about 1.2 m wide
      if (n.d - room < edge.over) edge = { over: n.d - room, at: n.at, room, d: n.d }
    }
    // Further out than this means no road is mapped here, so let the rider move freely.
    if (edge.over <= 0 || edge.over > 14) return null
    const k = edge.room / edge.d
    return this.local.toLngLat([edge.at[0] + (p[0] - edge.at[0]) * k, edge.at[1] + (p[1] - edge.at[1]) * k])
  }

  frame(pose: Pose, dt: number) {
    const p = this.local.fromLngLat(pose.at)
    const heading = (-pose.heading * Math.PI) / 180
    const jump = !this.at || Math.hypot(p[0] - this.at[0], p[1] - this.at[1]) > 30
    this.at = p
    const ease = (seconds: number) => (jump ? 1 : 1 - Math.exp(-dt / seconds))

    this.rolled += pose.rolled
    this.rig.move(dt, pose.rolled, pose.v, pose.steer)
    // Uneven tarmac: the shake comes from the ground covered, so a standing vehicle is still.
    const bumps = Math.sin(this.rolled * 2.3) * 0.006 + Math.sin(this.rolled * 5.9) * 0.004
    this.rig.group.position.set(p[0], 0.09 + bumps * Math.min(1, Math.abs(pose.v) / 3), p[1])
    this.rig.group.rotation.y = heading

    // The camera trails the vehicle: it swings round after a turn, drops back with speed and looks into the bend.
    this.yaw += Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw)) * ease(0.42)
    this.pull += (Math.max(0, pose.v) - this.pull) * ease(0.8)
    this.bend += (pose.steer * Math.min(1, Math.abs(pose.v) / 2) - this.bend) * ease(0.35)
    if (!this.dragging) this.look *= Math.exp(-dt / 0.4)
    const yaw = this.yaw + this.look
    const [bx, bz] = [Math.sin(yaw), Math.cos(yaw)] // straight behind
    // Look at the middle of the vehicle, not at its rear axle.
    const [mx, mz] = [p[0] - Math.sin(heading) * 0.8, p[1] - Math.cos(heading) * 0.8]
    const back = (this.camera.aspect < 1 ? 7.4 : 6.6) + this.pull * 0.14
    this.camera.position.set(mx + bx * back, 3.1 + this.pull * 0.05, mz + bz * back)
    const ahead = yaw - this.bend * 0.35
    this.camera.lookAt(mx - Math.sin(ahead) * 9, 1.5, mz - Math.cos(ahead) * 9)
    if (this.mood === 'rain') this.fall(dt)
    if (this.mood === 'rain' || this.mood === 'cloudy') this.dome.rotation.y += dt * 0.006 // clouds drift
    this.dome.position.set(this.camera.position.x, 0, this.camera.position.z)
    // In whole repeats of its picture, so the earth stays put while the plane follows.
    this.ground.position.set(Math.round(p[0] / 6) * 6, -0.1, Math.round(p[1] / 6) * 6)
    // Move the shadow area in steps so its edges do not shimmer.
    const [sx, sz] = [Math.round((p[0] - bx * 24) / 4) * 4, Math.round((p[1] - bz * 24) / 4) * 4]
    this.sun.target.position.set(sx, 0, sz)
    this.sun.position.set(sx + 57, 78, sz - 41)
    this.goal.children[1].position.y = 10 + Math.sin(performance.now() / 400) * 0.25

    this.city.update(p)
    // At 2× or 4× the whole street runs faster, or everyone else would seem to crawl.
    const time = Math.min(dt, 0.1) * (pose.pace ?? 1)
    const n = Math.max(1, Math.ceil(time / 0.06))
    const rider: Seen = { at: [mx, mz], d: [-Math.sin(heading), -Math.cos(heading)], v: pose.v, half: 1.35, wide: 0.62 }
    const people = this.people.crossing()
    for (let i = 0; i < n; i++) this.traffic.update(time / n, rider, this.city, people)
    if (this.city.tiles.size) this.began += dt
    this.people.update(time, p, [rider, ...this.traffic.seen()], this.city, this.began < 2)
    this.shade.start()
    for (const c of [rider, ...this.traffic.seen()]) this.shade.add(c.at, c.d, c.half, c.wide)
    for (const s of this.people.spots()) this.shade.add(s.at, [0, -1], 0.3, 0.27, s.y + 0.02)
    this.shade.end()
    if (performance.now() - this.lastSlow > 700) {
      this.lastSlow = performance.now()
      this.fetchAround(p)
      this.placeBoards(p)
    }
    this.adapt(dt * 1000)
    this.renderer.render(this.scene, this.camera)
    this.drawn = true
  }

  /** Slower phones get a simpler picture instead of a jerky one, one step at a time. */
  private adapt(ms: number) {
    this.slowMs += ms
    this.frames++
    if (this.slowMs < 2500 || this.frames < 12) return
    const average = this.slowMs / this.frames
    this.frames = this.slowMs = 0
    // The first look also measures the loading of the street.
    if (!this.settled) return void (this.settled = true)
    if (average > 36 && level < STEPS) this.lower(++level)
  }

  private lower(to: number) {
    if (to >= 1) this.sharp(1)
    if (to >= 2 && !this.plain) {
      this.plain = true
      this.city.simplify()
      this.people.simplify()
      const full = this.ground.material as T.MeshStandardMaterial
      this.ground.material = new T.MeshLambertMaterial({ map: full.map })
      full.normalMap?.dispose()
      full.dispose()
      this.setMood(this.mood)
    }
    if (to >= 3) this.sun.castShadow = false
    if (to >= 4) this.sharp(0.7)
  }

  private sharp(ratio: number) {
    if (this.renderer.getPixelRatio() <= ratio) return
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(this.size[0], this.size[1], false)
  }

  destroy() {
    this.dead = true
    this.city.dispose()
    this.people.dispose()
    this.shade.dispose()
    this.traffic.dispose()
    for (const s of this.boards.values()) {
      s.material.map?.dispose()
      s.material.dispose()
    }
    for (const t of Object.values(this.skies)) t.dispose()
    this.env?.dispose()
    this.splash?.geometry.dispose()
    this.splash?.dispose()
    this.rain?.geometry.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

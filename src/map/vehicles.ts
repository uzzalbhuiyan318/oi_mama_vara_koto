import * as T from 'three'
import type { VehicleType } from '../lib/geo'

/* Vehicles are built from simple shapes, in metres. Front is -Z, up is +Y. */

const PINK = '#e0245e', YELLOW = '#ffc928', TEAL = '#0f8f8c', DARK = '#23303a', STEEL = '#c9d2d6', SKIN = '#8d5a3a'

const mat = (color: string, extra: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, roughness: 0.6, ...extra })

function add(g: T.Object3D, geo: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  const mesh = new T.Mesh(geo, m)
  mesh.position.set(x, y, z)
  mesh.rotation.set(rx, ry, rz)
  g.add(mesh)
  return mesh
}
const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d)
/** Background vehicles are small on the screen, so they are built with fewer corners. */
let fine = true
const cut = (n: number) => (fine ? n : Math.max(4, Math.round(n * 0.45)))
const ball = (r: number) => new T.SphereGeometry(r, cut(16), cut(12))

function tube(g: T.Object3D, a: number[], b: number[], r: number, m: T.Material) {
  const [p, q] = [new T.Vector3(...a), new T.Vector3(...b)]
  const mesh = new T.Mesh(new T.CylinderGeometry(r, r, p.distanceTo(q), cut(8)), m)
  mesh.position.copy(p).add(q).multiplyScalar(0.5)
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize())
  g.add(mesh)
}

function wheel(g: T.Object3D, r: number, thick: number, x: number, z: number, spokes: number, y = r) {
  const w = new T.Group()
  w.name = 'wheel'
  w.userData.r = r
  w.position.set(x, y, z)
  add(w, new T.TorusGeometry(r - thick, thick, cut(8), cut(28)), mat(DARK), 0, 0, 0, 0, Math.PI / 2)
  add(w, new T.CylinderGeometry(thick * 1.4, thick * 1.4, thick * 3, 10), mat(YELLOW), 0, 0, 0, 0, 0, Math.PI / 2)
  for (let i = 0; i < spokes; i++) add(w, box(0.02, (r - thick) * 2, spokes > 4 ? 0.018 : 0.07), mat(STEEL), 0, 0, 0, (i * Math.PI) / spokes)
  g.add(w)
}

/** The part that turns with the handlebar. It pivots on the front wheel's centre, around the fork. */
function steering(g: T.Object3D, y: number, z: number, axis: T.Vector3) {
  const s = new T.Group()
  s.name = 'steering'
  s.position.set(0, y, z)
  s.userData.axis = axis.normalize()
  g.add(s)
  return s
}

const [CRANK, PEDAL, BONE] = [new T.Vector3(0, 0.42, -0.47), 0.15, 0.44] // where the pedals turn, their reach, and half a leg
/** Puts the puller's legs on the pedals, `turn` radians round. */
function pedal(legs: T.Object3D, turn: number) {
  legs.children.forEach((part) => {
    const s = part.userData.side as number
    const a = turn + (s > 0 ? Math.PI : 0)
    const hip = new T.Vector3(s * 0.08, 1.13, -0.33)
    const foot = new T.Vector3(s * 0.13, CRANK.y + 0.07 + Math.sin(a) * PEDAL, CRANK.z - Math.cos(a) * PEDAL)
    const way = foot.clone().sub(hip)
    const half = way.length() / 2
    // The knee sits in front of the line from hip to foot.
    const out = Math.sqrt(Math.max(0, BONE * BONE - half * half))
    const knee = hip.clone().addScaledVector(way.normalize(), half).add(new T.Vector3(0, way.z, -way.y).normalize().multiplyScalar(-out))
    if (part.userData.part === 'foot') return void part.position.copy(foot).add(new T.Vector3(0, -0.04, -0.05))
    if (part.userData.part === 'crank') return void part.position.set(s * 0.1, CRANK.y + Math.sin(a) * PEDAL, CRANK.z - Math.cos(a) * PEDAL)
    const [p, q] = part.userData.part === 'thigh' ? [hip, knee] : [knee, foot]
    part.position.copy(p).add(q).multiplyScalar(0.5)
    part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.clone().sub(p).normalize())
  })
}

function pedalling(g: T.Object3D, cloth: string) {
  const legs = new T.Group()
  legs.name = 'legs'
  for (const side of [-1, 1]) {
    const part = (name: string, geo: T.BufferGeometry, m: T.Material) => (add(legs, geo, m, 0, 0, 0).userData = { side, part: name })
    part('thigh', new T.CylinderGeometry(0.06, 0.08, BONE, cut(10)), mat(cloth))
    part('shin', new T.CylinderGeometry(0.04, 0.055, BONE, cut(8)), mat(SKIN))
    part('foot', box(0.09, 0.05, 0.22), mat(DARK))
    part('crank', box(0.1, 0.03, 0.08), mat(STEEL))
  }
  pedal(legs, 0.6)
  g.add(legs)
}

function person(g: T.Object3D, x: number, seat: number, z: number, shirt: string, legs: string | null, hands?: number[]) {
  add(g, new T.CapsuleGeometry(0.15, 0.32, cut(6), cut(12)), mat(shirt), x, seat + 0.3, z)
  add(g, ball(0.125), mat(SKIN), x, seat + 0.74, z)
  add(g, ball(0.13), mat('#17120f'), x, seat + 0.79, z + 0.02).scale.set(1, 0.75, 1)
  for (const s of [-1, 1]) {
    if (legs) {
      tube(g, [x + s * 0.08, seat + 0.05, z], [x + s * 0.11, seat - 0.05, z - 0.36], 0.07, mat(legs))
      tube(g, [x + s * 0.11, seat - 0.05, z - 0.36], [x + s * 0.11, seat - 0.46, z - 0.34], 0.05, mat(SKIN))
    }
    const hand = hands ? [x + s * hands[0], hands[1], hands[2]] : [x + s * 0.12, seat + 0.1, z - 0.32]
    tube(g, [x + s * 0.17, seat + 0.46, z], hand, 0.045, mat(SKIN))
  }
}

function rickshaw(): T.Group {
  const g = new T.Group()
  const frame = mat(TEAL, { metalness: 0.3 })
  for (const x of [-0.56, 0.56]) wheel(g, 0.4, 0.035, x, 0.55, 8)
  const front = steering(g, 0.4, -1.25, new T.Vector3(0, 0.78, 0.3))
  wheel(front, 0.4, 0.035, 0, 0, 8, 0)
  tube(g, [-0.56, 0.4, 0.55], [0.56, 0.4, 0.55], 0.03, frame)
  tube(g, [0, 0.45, 0.4], [0, 0.42, -0.45], 0.035, frame)
  tube(g, [0, 0.42, -0.45], [0, 1.0, -0.33], 0.035, frame)
  tube(g, [0, 0.42, -0.45], [0, 0.95, -1.0], 0.035, frame)
  tube(g, [0, 0.93, -0.35], [0, 1.0, -1.0], 0.03, frame)
  tube(front, [0, 0, 0], [0, 0.78, 0.3], 0.03, frame)
  tube(front, [-0.28, 0.78, 0.33], [0.28, 0.78, 0.33], 0.025, mat(STEEL, { metalness: 0.6 }))
  add(g, box(0.18, 0.07, 0.28), mat(DARK), 0, 1.03, -0.33)
  // passenger bench, painted panels and footboard
  add(g, box(0.96, 0.08, 0.5), mat(TEAL), 0, 0.5, 0.02)
  add(g, box(0.96, 0.36, 0.56), mat(PINK), 0, 0.7, 0.55)
  add(g, box(0.9, 0.12, 0.54), mat(YELLOW), 0, 0.93, 0.52)
  add(g, box(0.96, 0.55, 0.08), mat(PINK), 0, 1.2, 0.84)
  add(g, box(1.0, 0.42, 0.03), mat(TEAL), 0, 0.72, 0.86)
  const petals = [PINK, YELLOW, '#ffffff']
  for (const px of [-0.3, 0, 0.3]) {
    for (let i = 0; i < 6; i++) add(g, ball(0.05), mat(petals[(i + (px ? 0 : 1)) % 2]), px + Math.cos(i * 1.047) * 0.075, 0.72 + Math.sin(i * 1.047) * 0.075, 0.875).scale.z = 0.3
    add(g, ball(0.045), mat('#ffffff'), px, 0.72, 0.885).scale.z = 0.4
  }
  // folding hood: ribs of alternating colour, open to the front
  const parts = 6
  // bamboo ribs under the cloth show as thin raised lines
  for (let i = 0; i <= parts; i++) {
    const a = (i * Math.PI * 0.95) / parts
    const rib = new T.CylinderGeometry(0.014, 0.014, 1.04, 6).rotateZ(Math.PI / 2)
    const pivot = new T.Group()
    pivot.position.set(0, 1.42, 0.38)
    pivot.rotation.x = 1.15
    add(pivot, rib, mat('#4a3423', { roughness: 0.9 }), 0, 0, 0).position.setFromCylindricalCoords(0.645, a, 0).applyAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2)
    g.add(pivot)
  }
  for (let i = 0; i < parts; i++) {
    const arc = (Math.PI * 0.95) / parts
    const geo = new T.CylinderGeometry(0.64, 0.64, 1.02, 6, 1, true, i * arc, arc)
    geo.rotateZ(Math.PI / 2)
    add(g, geo, mat(['#b8274f', '#c99a2c', '#15706e'][i % 3], { side: T.DoubleSide, roughness: 0.85 }), 0, 1.42, 0.38, 1.15)
  }
  person(g, 0, 1.08, -0.33, '#f4f6f7', null, [0.24, 1.2, -0.9])
  pedalling(g, '#3b6fb5')
  person(g, 0, 1.0, 0.45, '#2f8f5b', '#33415c')
  return g
}

function tesla(): T.Group {
  const g = new T.Group()
  const body = mat('#13a0a8', { metalness: 0.2, roughness: 0.4 })
  const glass = mat('#bfe6f2', { transparent: true, opacity: 0.45, roughness: 0.1 })
  for (const x of [-0.56, 0.56]) wheel(g, 0.27, 0.06, x, 0.75, 3)
  wheel(steering(g, 0.27, -1.15, new T.Vector3(0, 1, 0)), 0.27, 0.06, 0, 0, 3, 0)
  add(g, box(1.16, 0.1, 2.2), mat(DARK), 0, 0.36, 0.05)
  add(g, box(1.2, 0.42, 0.95), body, 0, 0.6, 0.72)
  // rounded nose with a headlamp
  add(g, new T.CylinderGeometry(0.42, 0.52, 0.72, 20, 1, false, Math.PI / 2, Math.PI), body, 0, 0.76, -0.95)
  add(g, box(0.86, 0.72, 0.06), body, 0, 0.76, -0.93)
  add(g, ball(0.11), mat('#fffbe0', { emissive: '#ffe9a0', emissiveIntensity: 0.7 }), 0, 0.88, -1.38)
  add(g, box(0.3, 0.05, 0.36), mat(YELLOW), 0, 0.6, -1.32)
  add(g, box(0.94, 0.62, 0.03), glass, 0, 1.44, -0.88, 0.12)
  // benches facing each other, posts and a bright roof
  add(g, box(1.06, 0.12, 0.42), mat(PINK), 0, 0.86, 0.88)
  add(g, box(1.06, 0.4, 0.09), mat(PINK), 0, 1.08, 1.12)
  add(g, box(0.9, 0.34, 0.34), mat(DARK), 0, 0.58, -0.22)
  add(g, box(0.92, 0.1, 0.36), mat(PINK), 0, 0.8, -0.22)
  for (const x of [-0.55, 0.55]) for (const z of [-0.82, 0.1, 1.12]) tube(g, [x, 0.42, z], [x * 0.98, 1.84, z], 0.028, mat(STEEL, { metalness: 0.5 }))
  add(g, box(1.3, 0.08, 2.35), mat(YELLOW), 0, 1.86, 0.12)
  add(g, box(1.12, 0.07, 2.1), mat(PINK), 0, 1.93, 0.12)
  add(g, box(1.22, 0.14, 0.05), mat('#ffffff'), 0, 1.72, 1.18)
  for (const x of [-0.48, 0.48]) add(g, box(0.14, 0.12, 0.04), mat('#ff3b30', { emissive: '#c40000', emissiveIntensity: 0.6 }), x, 0.66, 1.21)
  person(g, 0, 0.88, -0.2, '#f4f6f7', '#3b6fb5', [0.22, 1.12, -0.72])
  person(g, 0.24, 0.92, 0.88, '#d9663b', '#33415c')
  person(g, -0.26, 0.92, 0.88, '#5a4fb0', '#33415c')
  return g
}

export function buildVehicle(type: VehicleType, detail = true) {
  fine = detail
  const g = type === 'rickshaw' ? rickshaw() : tesla()
  fine = true
  return g
}

const REAR_AXLE = { rickshaw: 0.55, tesla: 0.75 }
const ease = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds)

/** A vehicle whose wheels roll, handlebar turns and body leans. Its origin is the ground under the rear axle. */
export class Rig {
  readonly group = new T.Group()
  private model: T.Group
  private wheels: T.Object3D[] = []
  private front: T.Object3D | undefined
  private legs: T.Object3D | undefined
  private turned = 0.6
  private lastV = 0
  private push = 0

  constructor(kind: VehicleType) {
    this.model = buildVehicle(kind)
    this.model.position.z = -REAR_AXLE[kind]
    this.model.traverse((o) => {
      o.castShadow = true
      if (o.name === 'wheel') this.wheels.push(o)
      if (o.name === 'steering') this.front = o
      if (o.name === 'legs') this.legs = o
    })
    this.group.add(this.model)
  }

  move(dt: number, rolled: number, v: number, steer: number) {
    for (const w of this.wheels) w.rotation.x -= rolled / w.userData.r
    // The puller pedals while pulling, and lets it roll when slowing down.
    if (this.legs && rolled > 0 && this.push > -0.35) pedal(this.legs, (this.turned -= rolled / 0.62))
    this.front?.quaternion.setFromAxisAngle(this.front.userData.axis, -steer)
    // The body leans out of a bend, and rocks back when pulling away.
    const side = (v * v * Math.tan(steer)) / 1.85
    this.model.rotation.z += (side * 0.02 - this.model.rotation.z) * ease(dt, 0.18)
    if (dt > 0) this.push += (Math.max(-4, Math.min(4, (v - this.lastV) / dt)) - this.push) * ease(dt, 0.2)
    this.lastV = v
    this.model.rotation.x = this.push * 0.009
  }
}

export function lights(): T.Object3D[] {
  const sun = new T.DirectionalLight('#fff3d6', 2.4)
  sun.position.set(-3, 6, 4)
  const fill = new T.DirectionalLight('#cfe8ff', 0.8)
  fill.position.set(4, 3, -4)
  return [sun, fill, new T.HemisphereLight('#ffffff', '#9fb4a8', 1.7)]
}

/** Pictures of the same models for the vehicle picker. */
export function vehiclePictures(): Record<VehicleType, string> {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(480, 360)
  const camera = new T.PerspectiveCamera(26, 4 / 3, 0.1, 50)
  camera.position.set(-5.2, 2.5, -4.6)
  camera.lookAt(0, 0.98, -0.12)
  const shot = (type: VehicleType) => {
    const scene = new T.Scene()
    scene.add(...lights(), buildVehicle(type))
    renderer.render(scene, camera)
    return renderer.domElement.toDataURL()
  }
  const out = { rickshaw: shot('rickshaw'), tesla: shot('tesla') }
  renderer.dispose()
  renderer.forceContextLoss()
  return out
}

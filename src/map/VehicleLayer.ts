import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MlMap } from 'maplibre-gl'
import * as T from 'three'
import type { Pose } from '../lib/driver'
import type { LngLat, VehicleType } from '../lib/geo'
import { lights, Rig } from './vehicles'

/** Draws the moving 3D vehicle inside the map's own WebGL scene. */
export class VehicleLayer implements CustomLayerInterface {
  readonly id = 'vehicle'
  readonly type = 'custom' as const
  readonly renderingMode = '3d' as const
  at: LngLat = [0, 0]
  heading = 0
  private map!: MlMap
  private renderer!: T.WebGLRenderer
  private scene = new T.Scene()
  private ground = new T.Scene()
  private camera = new T.Camera()
  private rig: Rig | null = null
  private kind: VehicleType | null = null

  onAdd(map: MlMap, gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.map = map
    this.renderer = new T.WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true })
    this.renderer.autoClear = false
    this.scene.add(...lights())
    const shadow = new T.Mesh(new T.CircleGeometry(1, 32), new T.MeshBasicMaterial({ color: '#10242b', transparent: true, opacity: 0.28, depthTest: false, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.set(0.8, 1.6, 1)
    shadow.position.z = -0.7
    this.ground.add(shadow)
  }

  show(kind: VehicleType | null) {
    if (kind === this.kind) return
    if (this.rig) this.scene.remove(this.rig.group)
    this.kind = kind
    this.rig = kind ? new Rig(kind) : null
    if (this.rig) this.scene.add(this.rig.group)
    this.map?.triggerRepaint()
  }

  move(dt: number, pose: Pose) {
    this.at = pose.at
    this.heading = pose.heading
    this.rig?.move(dt, pose.rolled, pose.v, pose.steer)
  }

  render(_gl: WebGLRenderingContext | WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.rig) return
    const c = MercatorCoordinate.fromLngLat(this.at)
    // Drawn larger than life so it stays about the same size on screen at any zoom.
    const metresPerPixel = (78271.5 * Math.cos((this.at[1] * Math.PI) / 180)) / 2 ** this.map.getZoom()
    const s = c.meterInMercatorCoordinateUnits() * Math.max(1, (115 * metresPerPixel) / 2.8)
    const place = new T.Matrix4()
      .makeTranslation(c.x, c.y, c.z)
      .scale(new T.Vector3(s, -s, s))
      .multiply(new T.Matrix4().makeRotationX(Math.PI / 2))
      .multiply(new T.Matrix4().makeRotationY((-this.heading * Math.PI) / 180))
    this.camera.projectionMatrix = new T.Matrix4().fromArray(args.defaultProjectionData.mainMatrix as unknown as number[]).multiply(place)
    this.renderer.resetState()
    this.renderer.clearDepth() // never hidden behind a building
    this.renderer.render(this.ground, this.camera)
    this.renderer.render(this.scene, this.camera)
    this.renderer.resetState()
  }
}

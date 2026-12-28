import * as T from 'three'
import type { Pt } from './tiles'

/** The soft dark patch where something touches the ground. Without it things seem to float. */
export class Shade {
  readonly mesh: T.InstancedMesh
  private o = new T.Object3D()
  private n = 0

  constructor(private most: number) {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    const fade = g.createRadialGradient(32, 32, 4, 32, 32, 32)
    fade.addColorStop(0, 'rgba(0,0,0,1)')
    fade.addColorStop(0.55, 'rgba(0,0,0,.62)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = fade
    g.fillRect(0, 0, 64, 64)
    const map = new T.CanvasTexture(c)
    this.mesh = new T.InstancedMesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map, color: '#000000', transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), most)
    this.mesh.frustumCulled = false
  }

  start() {
    this.n = 0
  }
  add(at: Pt, d: Pt, half: number, wide: number, y = 0.13) {
    if (this.n >= this.most) return
    this.o.position.set(at[0], y, at[1])
    this.o.rotation.y = Math.atan2(-d[0], -d[1])
    this.o.scale.set(wide * 1.3, 1, half * 1.16)
    this.o.updateMatrix()
    this.mesh.setMatrixAt(this.n++, this.o.matrix)
  }
  end() {
    this.mesh.count = this.n
    this.mesh.instanceMatrix.needsUpdate = true
  }
  dispose() {
    this.mesh.geometry.dispose()
    const m = this.mesh.material as T.MeshBasicMaterial
    m.map?.dispose()
    m.dispose()
    this.mesh.dispose()
  }
}

import { LngLatBounds, Map as MlMap, Marker, setWorkerUrl, type GeoJSONSource, type PaddingOptions } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { distanceM, type LngLat, type VehicleType } from '../lib/geo'
import { StreetView } from '../street/StreetView'
import { mapStyle } from './style'
import { VehicleLayer } from './VehicleLayer'

setWorkerUrl(workerUrl)

export type View = 'street' | 'ride' | 'top' | 'free'
export const DHAKA: LngLat = [90.3958, 23.7381]

const VIEWS = { ride: { pitch: 64, zoom: 18.1 }, top: { pitch: 0, zoom: 17.2 } }
const turn = (from: number, to: number) => ((to - from + 540) % 360) - 180
const line = (path: LngLat[]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: path } })

interface Events { onTap(at: LngLat): void; onView(v: View): void; onTrouble(broken: boolean): void; onRoad(name: string): void }

/** Everything the app asks of the map. React only ever talks to this class. */
export class RideMap {
  private map: MlMap
  private vehicle = new VehicleLayer()
  private destination = new Marker({ element: pin('pin'), anchor: 'bottom' })
  private me = new Marker({ element: pin('me') })
  private start = new Marker({ element: pin('pin start'), anchor: 'bottom' })
  private steered = false
  private trail: LngLat[] | null = null
  private ready: Promise<void>
  private view: View = 'free'
  private street: StreetView | null = null
  private routePath: LngLat[] = []
  private goal: LngLat | null = null
  private pad: PaddingOptions = { top: 0, right: 0, bottom: 0, left: 0 }
  private raf = 0
  private lastFrame = 0
  private from: LngLat = DHAKA
  private to: LngLat = DHAKA
  private legStart = 0
  private legMs = 1
  private heading = 0
  private aim: () => void = () => {}
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(el: HTMLElement, private streetEl: HTMLElement, private on: Events) {
    this.map = new MlMap({
      container: el, style: mapStyle, center: DHAKA, zoom: 15.6, pitch: 55, bearing: -20, maxPitch: 75,
      attributionControl: { compact: true, customAttribution: 'Search: Photon, Nominatim · Routes: FOSSGIS, OSRM' },
    })
    this.ready = new Promise((ok) => {
      this.map.on('style.load', () => {
        for (const [id, color, width] of [['route', '#3c7dd9', 9], ['trail', '#e0245e', 7]] as const) {
          this.map.addSource(id, { type: 'geojson', data: line([]) })
          this.map.addLayer({
            id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: { 'line-color': color, 'line-width': width, 'line-opacity': 0.85 },
          }, 'buildings')
        }
        this.map.addLayer(this.vehicle)
        ok()
      })
    })
    let tilesSeen = false
    this.map.on('sourcedata', (e) => {
      if (e.sourceId === 'osm' && e.isSourceLoaded) {
        tilesSeen = true
        on.onTrouble(false)
      }
    })
    this.map.on('error', () => !tilesSeen && on.onTrouble(true))
    this.map.on('click', (e) => on.onTap(e.lngLat.toArray() as LngLat))
    this.watchTouch()
  }

  /** Moving the map by hand stops the camera from following until the rider asks for it again. */
  private watchTouch() {
    const canvas = this.map.getCanvasContainer()
    let start: [number, number] | null = null
    const free = () => {
      this.aim = () => {}
      if (this.raf && this.view !== 'free') this.setView('free')
    }
    canvas.addEventListener('pointerdown', (e) => (start = [e.clientX, e.clientY]))
    canvas.addEventListener('pointermove', (e) => {
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 6) free()
    })
    for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, () => (start = null))
    canvas.addEventListener('wheel', free, { passive: true })
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    this.closeStreet()
    this.map.remove()
  }

  center = () => this.map.getCenter().toArray() as LngLat

  setPadding(p: PaddingOptions) {
    this.pad = p
    this.fitStreet()
    this.map.setPadding(p)
    // Changing the padding cancels a camera move, so finish it with the new space.
    if (!this.raf) this.aim()
  }

  private fitStreet() {
    const { left = 0, bottom = 0 } = this.pad
    // The canvas runs a little under the panel's fringe.
    this.street?.resize(innerWidth, Math.round(innerHeight - (bottom ? bottom - 14 : 0)), left)
  }

  private openStreet(vehicle: VehicleType, at: LngLat): boolean {
    this.closeStreet()
    const canvas = document.createElement('canvas')
    this.streetEl.append(canvas)
    try {
      this.street = new StreetView(canvas, at, vehicle, {
        road: this.on.onRoad,
        trouble: () => this.view === 'street' && this.setView('ride'),
      })
    } catch {
      canvas.remove() // this device cannot open a second 3D scene
      return false
    }
    this.street.setRoute(this.routePath)
    this.street.setGoal(this.goal)
    this.fitStreet()
    return true
  }

  private closeStreet() {
    this.street?.destroy()
    this.street = null
    this.streetEl.replaceChildren()
    this.streetEl.hidden = true
    this.on.onRoad('')
  }

  private flyTo(at: LngLat, zoom: number) {
    this.aim = () => void this.map.easeTo({ center: at, zoom, duration: this.calm ? 0 : 900 })
    this.aim()
  }

  showMe(at: LngLat | null, fly = false) {
    if (at) this.me.setLngLat(at).addTo(this.map)
    else this.me.remove()
    if (at && fly) this.flyTo(at, 16.5)
  }

  showDestination(at: LngLat | null, fly = false) {
    this.goal = at
    this.street?.setGoal(at)
    if (at) this.destination.setLngLat(at).addTo(this.map)
    else this.destination.remove()
    if (at && fly) this.flyTo(at, 16)
  }

  showStart(at: LngLat | null, fly = false) {
    if (at) this.start.setLngLat(at).addTo(this.map)
    else this.start.remove()
    if (at && fly) this.flyTo(at, 16.5)
  }

  guide = (at: LngLat, heading: number, steering: boolean) => this.street?.guide(at, heading, steering) ?? null

  private async setLine(id: 'route' | 'trail', path: LngLat[]) {
    await this.ready
    void this.map.getSource<GeoJSONSource>(id)?.setData(line(path))
  }

  showRoute(path: LngLat[]) {
    this.routePath = path
    this.street?.setRoute(path)
    void this.setLine('route', path)
  }

  fit(path: LngLat[]) {
    if (!path.length) return
    const b = path.reduce((a, c) => a.extend(c), new LngLatBounds(path[0], path[0]))
    this.aim = () => void this.map.fitBounds(b, { padding: 44, maxZoom: 17, pitch: 30, bearing: 0, duration: this.calm ? 0 : 900 })
    this.aim()
  }

  startRide(vehicle: VehicleType, at: LngLat, heading: number) {
    this.from = this.to = this.vehicle.at = at
    this.heading = this.vehicle.heading = heading
    void this.ready.then(() => this.vehicle.show(vehicle))
    this.setView(this.openStreet(vehicle, at) ? 'street' : 'ride')
    cancelAnimationFrame(this.raf)
    this.lastFrame = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  /** The vehicle glides to each new position over the time until the next one is expected. */
  moveTo(at: LngLat, heading: number, trail: LngLat[], ms: number, steered = false) {
    this.steered = steered
    this.from = this.vehicle.at
    this.to = at
    this.heading = heading
    this.legStart = performance.now()
    this.legMs = ms
    if (trail === this.trail) return
    this.trail = trail
    void this.setLine('trail', trail.length > 1 ? trail : [])
  }

  setView(v: View) {
    if (v === 'street' && !this.street) v = 'ride'
    this.view = v
    this.streetEl.hidden = v !== 'street'
    this.on.onView(v)
  }

  /** Stops the vehicle and shows the whole trip from above. */
  endRide(path: LngLat[]) {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.view = 'free'
    this.closeStreet()
    void this.ready.then(() => this.vehicle.show(null))
    void this.setLine('trail', path.length > 1 ? path : [])
    if (path.length) this.showStart(path[0])
    this.fit(path)
  }

  clear() {
    this.endRide([])
    this.showRoute([])
    this.showStart(null)
    this.showDestination(null)
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(100, now - this.lastFrame)
    this.lastFrame = now
    const f = Math.min(1, (now - this.legStart) / this.legMs)
    const at: LngLat = [this.from[0] + (this.to[0] - this.from[0]) * f, this.from[1] + (this.to[1] - this.from[1]) * f]
    const last = this.vehicle.at
    this.vehicle.at = at
    if (this.view === 'street') {
      this.vehicle.heading = this.heading
      this.street?.frame(at, this.heading, dt, last, this.steered)
      return
    }
    this.vehicle.roll(distanceM(last, at))
    const ease = (ms: number) => (this.calm ? 1 : 1 - Math.exp(-dt / ms))
    this.vehicle.heading += turn(this.vehicle.heading, this.heading) * ease(180)
    if (this.view === 'free') {
      this.map.triggerRepaint()
      return
    }
    const want = VIEWS[this.view]
    const bearing = this.map.getBearing()
    this.map.jumpTo({
      center: at,
      zoom: this.map.getZoom() + (want.zoom - this.map.getZoom()) * ease(350),
      pitch: this.map.getPitch() + (want.pitch - this.map.getPitch()) * ease(350),
      bearing: bearing + turn(bearing, this.view === 'top' ? 0 : this.vehicle.heading) * ease(500),
    })
  }
}

function pin(cls: string) {
  const el = document.createElement('div')
  el.className = cls
  return el
}

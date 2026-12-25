import { useCallback, useEffect, useRef, useState } from 'react'
import { distanceM, pointAlong, type LngLat, type Place, type VehicleType } from './lib/geo'
import { DEMO_TICK_MS, holdScreen, locateOnce, playDemo, watchGps, type GpsProblem } from './lib/location'
import { findRoute, placeName } from './lib/services'
import { deleteTrip, keepActive, listTrips, loadActive, saveTrip, type ActiveRide, type Trip } from './lib/store'
import { addFix, newTrack, type Fix } from './lib/tracker'
import { DHAKA, RideMap, type View } from './map/RideMap'
import { vehiclePictures } from './map/vehicles'
import { FarePanel, HistoryPanel, HomePanel, RidePanel, SummaryPanel } from './panels'

const ARRIVED_M = 45
const DEMO_END: Place = { name: 'New Market', at: [90.3838, 23.7333] }
// Used when no router answers, so the demo always works.
const DEMO_PATH: LngLat[] = [DHAKA, [90.3957, 23.7326], [90.3869, 23.7325], DEMO_END.at]

const GPS_TEXT: Record<GpsProblem, string> = {
  denied: 'Location is blocked. Allow location for this site in your browser settings, or try the demo ride.',
  unavailable: 'Your phone could not find its position. Turn on location and move near open sky.',
}

type Screen = 'home' | 'ride' | 'fare' | 'summary' | 'history'

export function App() {
  const holder = useRef<HTMLDivElement>(null)
  const street = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const map = useRef<RideMap | null>(null)
  const ride = useRef<ActiveRide | null>(null)
  const stop = useRef<() => void>(() => {})
  const keepRiding = useRef(false)
  const screenRef = useRef<Screen>('home')

  const [screen, setScreenState] = useState<Screen>('home')
  const [pics, setPics] = useState<Record<VehicleType, string> | null>(null)
  const [vehicle, setVehicle] = useState<VehicleType>('rickshaw')
  const [destination, setDestination] = useState<Place | null>(null)
  const [me, setMe] = useState<LngLat | null>(null)
  const [agreed, setAgreed] = useState('')
  const [view, setView] = useState<View>('street')
  const [road, setRoad] = useState('')
  const [live, setLive] = useState<ActiveRide | null>(null)
  const [routeLength, setRouteLength] = useState<number | null>(null)
  const [arrived, setArrived] = useState(false)
  const [notice, setNotice] = useState('')
  const [mapBroken, setMapBroken] = useState(false)
  const [busy, setBusy] = useState(false)
  const [trips, setTrips] = useState<Trip[]>([])
  const [trip, setTrip] = useState<Trip | null>(null)

  const setScreen = (s: Screen) => {
    screenRef.current = s
    setScreenState(s)
  }

  const chooseDestination = useCallback((p: Place | null, fly = true) => {
    setDestination(p)
    map.current?.showDestination(p?.at ?? null, fly)
  }, [])

  const locate = useCallback(async () => {
    try {
      const at = await locateOnce()
      setMe(at)
      setNotice('')
      map.current?.showMe(at, true)
      return at
    } catch (p) {
      setNotice(GPS_TEXT[p as GpsProblem])
      return null
    }
  }, [])

  function onFix(fix: Fix) {
    const r = ride.current
    if (!r || r.endedAt) return
    const [track, result] = addFix(r.track, fix)
    if (result === 'weak') return setNotice('Weak GPS signal. Your ride continues when it improves.')
    setNotice('')
    const next = (ride.current = { ...r, track })
    setLive(next)
    if (result !== 'moved') return
    map.current?.moveTo(fix.at, track.heading, track.path, r.demo ? DEMO_TICK_MS : 1100)
    if (!r.demo) keepActive(next)
    const left = r.destination ? distanceM(fix.at, r.destination.at) : Infinity
    if (left < ARRIVED_M && track.distance > 0 && !keepRiding.current) finish(true)
  }

  function follow(r: ActiveRide, path: LngLat[] | null) {
    ride.current = r
    keepRiding.current = false
    setLive(r)
    setNotice(r.demo ? '' : 'Finding your GPS position…')
    map.current?.showMe(null)
    const at = r.track.path.at(-1) ?? path?.[0] ?? me ?? DHAKA
    map.current?.startRide(r.vehicle, at, path ? pointAlong(path, 1).heading : r.track.heading)
    setScreen('ride')
    listen(r, path)
  }

  function listen(r: ActiveRide, path: LngLat[] | null) {
    stop.current()
    const release = holdScreen()
    const end = r.demo && path ? playDemo(path, r.startedAt, onFix) : watchGps(onFix, (p) => setNotice(GPS_TEXT[p]))
    stop.current = () => {
      end()
      release()
    }
  }

  async function start(demo: boolean) {
    if (busy) return
    setBusy(true)
    const at = demo ? (destination && me) || DHAKA : (me ?? (await locate()))
    if (!at) return setBusy(false)
    const goal = demo ? (destination ?? DEMO_END) : destination
    const [route, name] = await Promise.all([goal && findRoute(at, goal.at), demo && !(destination && me) ? 'Shahbag' : placeName(at)])
    const path = route?.path ?? (demo ? (goal === DEMO_END ? DEMO_PATH : [at, goal!.at]) : null)
    map.current?.showRoute(path ?? [])
    map.current?.showDestination(goal?.at ?? null)
    setDestination(goal)
    setRouteLength(route?.distance ?? null)
    setBusy(false)
    const fare = Number(agreed)
    const r: ActiveRide = {
      id: crypto.randomUUID(), vehicle, from: name ?? 'Start point', destination: goal, agreedFare: fare > 0 ? fare : null,
      startedAt: Date.now(), endedAt: null, track: newTrack(), demo,
    }
    if (!demo) keepActive(r)
    follow(r, demo ? path : null)
  }

  function finish(byArrival: boolean) {
    const r = ride.current
    if (!r) return
    // A demo runs faster than the clock, so its length comes from its own readings.
    const endedAt = r.demo ? (r.track.last?.t ?? r.startedAt) : Date.now()
    const done = (ride.current = { ...r, endedAt })
    setLive(done)
    setArrived(byArrival)
    if (!byArrival || r.demo) stop.current()
    if (!r.demo) keepActive(done)
    map.current?.endRide(done.track.path)
    setNotice('')
    setScreen('fare')
  }

  function backToRide() {
    const r = ride.current
    if (!r) return
    const open = { ...r, endedAt: null }
    keepActive(open)
    follow(open, null)
    keepRiding.current = true
  }

  async function save(fare: number) {
    const r = ride.current
    if (!r?.endedAt) return
    const end = r.track.last?.at
    const reached = r.destination && (!end || distanceM(end, r.destination.at) < 200)
    const to = reached ? r.destination!.name : ((end && (await placeName(end))) ?? 'End point')
    const done: Trip = {
      id: r.id, vehicle: r.vehicle, from: r.from, to, startedAt: r.startedAt,
      durationMs: r.endedAt - r.startedAt, distance: r.track.distance, fare, path: r.track.path, demo: r.demo,
    }
    try {
      await saveTrip(done)
    } catch {
      return setNotice('This trip could not be saved. Check that your browser allows storage and is not in private mode.')
    }
    closeRide()
    setTrips(await listTrips().catch(() => []))
    setTrip(done)
    setScreen('summary')
  }

  function closeRide() {
    stop.current()
    if (!ride.current?.demo) keepActive(null)
    ride.current = null
    setLive(null)
  }

  function home() {
    closeRide()
    map.current?.clear()
    map.current?.showMe(me, true)
    setDestination(null)
    setAgreed('')
    setNotice('')
    setTrip(null)
    setScreen('home')
  }

  function openTrip(t: Trip) {
    map.current?.clear()
    map.current?.endRide(t.path)
    if (t.path.length) map.current?.showDestination(t.path.at(-1)!)
    setTrip(t)
    setScreen('summary')
  }

  async function removeTrip(t: Trip) {
    await deleteTrip(t.id)
    setTrips(await listTrips())
    map.current?.clear()
    setTrip(null)
    setScreen('history')
  }

  useEffect(() => {
    try {
      setPics(vehiclePictures())
    } catch {
      // no WebGL: names are enough
    }
    let m: RideMap
    try {
      m = map.current = new RideMap(holder.current!, street.current!, {
        onTap: async (at) => {
          if (screenRef.current !== 'home') return
          chooseDestination({ name: 'Pinned place', at }, false)
          const name = await placeName(at)
          if (name) setDestination((d) => (d?.at === at ? { name: `Near ${name}`, at } : d))
        },
        onView: setView,
        onTrouble: setMapBroken,
        onRoad: setRoad,
      })
    } catch {
      setMapBroken(true)
    }
    listTrips().then(setTrips, () => {})
    const left = loadActive()
    if (left) {
      setDestination(left.destination)
      setVehicle(left.vehicle)
      map.current?.showDestination(left.destination?.at ?? null)
      if (left.endedAt) {
        ride.current = left
        setLive(left)
        map.current?.endRide(left.track.path)
        setScreen('fare')
      } else follow(left, null)
    } else {
      // Only look up the position unasked when permission was already given.
      navigator.permissions?.query({ name: 'geolocation' }).then((p) => p.state === 'granted' && void locate(), () => {})
    }
    return () => {
      stop.current()
      m?.destroy()
      map.current = null
    }
    // Runs once: the map lives as long as the page.
  }, [])

  // Keep the vehicle in the part of the map that the sheet does not cover.
  useEffect(() => {
    const el = sheet.current!
    const fit = () => {
      const wide = innerWidth >= 860
      map.current?.setPadding(wide ? { left: el.offsetWidth + 24, bottom: 0, top: 0, right: 0 } : { left: 0, right: 0, top: 40, bottom: Math.min(el.offsetHeight, innerHeight * 0.62) })
    }
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      removeEventListener('resize', fit)
    }
  }, [])

  const alert = notice || (mapBroken ? 'The map could not load. Check your internet connection. Ride tracking still works.' : '')

  return (
    <div className={`app on-${screen}`}>
      <div ref={holder} className="map" aria-label="Map" />
      <div ref={street} className="street" hidden />
      {alert && <p className="notice" role="status">{alert}</p>}
      {screen === 'ride' && view === 'street' && (
        <>
          {road && !alert && <p className="road">{road}</p>}
          <a className="credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap, OpenMapTiles, OpenFreeMap</a>
        </>
      )}
      {screen === 'ride' && (
        <div className="views" role="group" aria-label="Map view">
          <button aria-pressed={view === 'street'} onClick={() => map.current?.setView('street')}>Street</button>
          <button aria-pressed={view === 'ride'} onClick={() => map.current?.setView('ride')}>3D map</button>
          <button aria-pressed={view === 'top'} onClick={() => map.current?.setView('top')}>From above</button>
        </div>
      )}
      <main ref={sheet} className="sheet">
        {screen === 'home' && (
          <HomePanel
            pics={pics} vehicle={vehicle} onVehicle={setVehicle} destination={destination} onDestination={chooseDestination}
            near={() => me ?? map.current?.center() ?? DHAKA} agreed={agreed} onAgreed={setAgreed} busy={busy}
            onLocate={locate} onStart={() => start(false)} onDemo={() => start(true)}
            tripCount={trips.length} onHistory={() => setScreen('history')}
          />
        )}
        {screen === 'ride' && live && <RidePanel ride={live} routeLength={routeLength} onEnd={() => finish(false)} />}
        {screen === 'fare' && live && (
          <FarePanel ride={live} arrived={arrived} onSave={save} onBack={live.demo ? null : backToRide} onDiscard={home} />
        )}
        {screen === 'summary' && trip && (
          <SummaryPanel trip={trip} pic={pics?.[trip.vehicle]} onNew={home} onHistory={() => setScreen('history')} onDelete={() => removeTrip(trip)} />
        )}
        {screen === 'history' && <HistoryPanel trips={trips} pics={pics} onOpen={openTrip} onBack={home} />}
      </main>
    </div>
  )
}

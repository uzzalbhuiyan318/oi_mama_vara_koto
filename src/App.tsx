import { useCallback, useEffect, useRef, useState } from 'react'
import { Driver, GpsFollower, type Controls } from './lib/driver'
import { distanceM, formatDistance, pathLength, pointAlong, type LngLat, type Place, type VehicleType } from './lib/geo'
import { fareRange, inDhaka, roughRoad, suggestFare } from './lib/fare'
import { placeText, setLang, tr, type Lang } from './lib/i18n'
import { holdScreen, isPhone, locateOnce, watchGps, type GpsProblem, sideBySide } from './lib/location'
import { findLanes } from './lib/findLanes'
import { MIN_LANE_M, takeShortcuts, type Lane } from './lib/lanes'
import { loadPlaces, metresLeft, savePlaces, withRecent, type Places } from './lib/extras'
import { MOODS, moodNow, type Mood } from './street/mood'
import { paidFor, type Community } from './lib/community'
import { findRoute, loadCommunity, loadLanes, lookUp, placeName, sendLanes, sendReport } from './lib/services'
import { EVERY_S, liveLink, newShare, sendLive, type LiveRide } from './lib/live'
import { ring } from './lib/sound'
import { deleteTrip, eraseAll, keepActive, listTrips, loadActive, saveTrip, type ActiveRide, type Trip } from './lib/store'
import { addFix, newTrack, type Fix } from './lib/tracker'
import { DHAKA, RideMap, type View } from './map/RideMap'
import { vehiclePictures } from './map/vehicles'
import { HelpLinks, Privacy, ReportProblem, Tour, tourSeen, type Help } from './Help'
import type { Sharing } from './LiveShare'
import { BellButton, DrivePad, FarePanel, HistoryPanel, HomePanel, inText, RidePanel, SummaryPanel } from './panels'

const ARRIVED_M = 45
const ARRIVED_ON_SCREEN_M = 14
const DEMO_END: Place = { name: 'New Market', at: [90.3838, 23.7333] }
// Used when no router answers, so the demo always works.
const DEMO_PATH: LngLat[] = [DHAKA, [90.3957, 23.7326], [90.3869, 23.7325], DEMO_END.at]

const GPS_TEXT: Record<GpsProblem, string> = {
  denied: 'Location access is blocked. Allow location for this site in your browser settings, or choose your start point yourself.',
  unavailable: 'Your phone could not find your location. Turn on location and move to an open area, or choose your start point yourself.',
}

const KEYS: Record<string, keyof Controls> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
}

/** Where the journey begins. `live` means it is where the rider really is. */
export interface Start extends Place { live: boolean }
/** The way from start to destination, looked up before the ride for the vara guide. `metres` is null while busy. */
export interface Quote { key: string; metres: number | null; rough: boolean; path: LngLat[] | null; inDhaka: boolean; from: LngLat; to: LngLat; saved: number }
const quoteKey = (a: LngLat, b: LngLat) => `${a}|${b}`
type Screen = 'home' | 'ride' | 'fare' | 'summary' | 'history'

/** The map moves the vehicle with every picture it draws. Without a map, a clock does. */
function driveUnseen(d: Driver) {
  let then = performance.now()
  return setInterval(() => {
    const now = performance.now()
    d.frame(Math.min(0.5, (now - then) / 1000))
    then = now
  }, 100)
}

export function App() {
  const holder = useRef<HTMLDivElement>(null)
  const street = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const map = useRef<RideMap | null>(null)
  const ride = useRef<ActiveRide | null>(null)
  const stop = useRef<() => void>(() => {})
  const keepRiding = useRef(false)
  const keepNotice = useRef(0)
  const screenRef = useRef<Screen>('home')
  const driver = useRef<Driver | null>(null)
  const gps = useRef<GpsFollower | null>(null)
  const route = useRef<LngLat[] | null>(null)
  const pickingRef = useRef<'from' | 'to'>('to')

  const [screen, setScreenState] = useState<Screen>('home')
  const [pics, setPics] = useState<Record<VehicleType, string> | null>(null)
  const [vehicle, setVehicle] = useState<VehicleType>('rickshaw')
  const [destination, setDestination] = useState<Place | null>(null)
  const [from, setFrom] = useState<Start | null>(null)
  const [locating, setLocating] = useState(false)
  const [auto, setAuto] = useState(false)
  const [pace, setPace] = useState(3)
  const [agreed, setAgreed] = useState<string | null>(null)
  const [view, setView] = useState<View>('street')
  const [road, setRoad] = useState('')
  const [live, setLive] = useState<ActiveRide | null>(null)
  const [routeLength, setRouteLength] = useState<number | null>(null)
  const [arrived, setArrived] = useState(false)
  const [notice, setNotice] = useState('')
  const [mapBroken, setMapBroken] = useState(false)
  const [busy, setBusy] = useState(false)
  const [trips, setTrips] = useState<Trip[]>([])
  const [community, setCommunity] = useState<Community | null>(null)
  const [found, setFound] = useState<Lane[]>([])
  const lanes = useRef<LngLat[][]>([])
  const [quote, setQuote] = useState<Quote | null>(null)
  const [mood, setMood] = useState<Mood>(moodNow)
  const [places, setPlacesState] = useState<Places>(loadPlaces)
  const setPlaces = (p: Places) => (savePlaces(p), setPlacesState(p))
  const [, setLangState] = useState<Lang>('en')
  const [sharing, setSharing] = useState<Sharing>('off')
  const [help, setHelp] = useState<Help | null>(() => (new URLSearchParams(location.search).has('privacy') ? 'privacy' : null))
  const [trip, setTrip] = useState<Trip | null>(null)

  const setScreen = (s: Screen) => {
    screenRef.current = s
    setScreenState(s)
  }

  const chooseDestination = useCallback((p: Place | null, fly = true) => {
    setDestination(p)
    map.current?.showDestination(p?.at ?? null, fly)
  }, [])

  const chooseStart = useCallback((p: Start | null, fly = true) => {
    setFrom(p)
    map.current?.showMe(p?.live ? p.at : null, fly)
    map.current?.showStart(p && !p.live ? p.at : null, fly)
    if (p) pickingRef.current = 'to'
  }, [])

  /** One click: the rider's live location becomes the start of the journey. */
  const locate = useCallback(async (): Promise<Start | null> => {
    setLocating(true)
    try {
      const { at, acc } = await locateOnce()
      const rough = acc > 100 ? tr('Accurate to about {d}', { d: formatDistance(Math.round(acc / 10) * 10) }) : undefined
      const start: Start = { name: 'Your live location', detail: rough, at, live: true }
      setNotice('')
      chooseStart(start)
      void placeName(at).then((name) => name && setFrom((f) => (f?.at === at ? { ...f, name: tr('Near {p}', { p: name }) } : f)))
      return start
    } catch (p) {
      setNotice(GPS_TEXT[p as GpsProblem])
      return null
    } finally {
      setLocating(false)
    }
  }, [chooseStart])

  /** Adds one position to the ride, whether it came from GPS or from driving on screen. */
  function record(fix: Fix): 'weak' | 'moved' | 'other' {
    const r = ride.current
    if (!r || r.endedAt) return 'other'
    const [track, result] = addFix(r.track, fix)
    if (result === 'weak') return 'weak'
    const next = (ride.current = { ...r, track })
    setLive(next)
    return result === 'moved' ? 'moved' : 'other'
  }

  function checkArrival(at: LngLat, within: number) {
    const r = ride.current
    if (!r?.destination || r.endedAt || keepRiding.current || r.track.distance === 0) return
    // The road can end a little before the place itself, so reaching either one counts.
    const ends = [r.destination.at, ...(route.current ? [route.current.at(-1)!] : [])]
    if (Math.min(...ends.map((e) => distanceM(at, e))) < within) finish(true)
  }

  function onGps(fix: Fix) {
    const result = record(fix)
    if (result === 'weak') return setNotice('Weak GPS signal. Move to an open area, or tap Drive on screen.')
    if (Date.now() > keepNotice.current) setNotice('')
    const r = ride.current
    if (result !== 'moved' || !r) return
    gps.current?.push(fix.at, r.track.heading)
    map.current?.showTrail(r.track.path)
    keepActive(r)
    checkArrival(fix.at, ARRIVED_M)
  }

  function follow(r: ActiveRide, path: LngLat[] | null) {
    ride.current = r
    setSharing(r.share ? 'on' : 'off')
    route.current = path
    keepRiding.current = false
    setLive(r)
    setNotice(r.demo ? '' : 'Finding your GPS position…')
    map.current?.showMe(null)
    map.current?.showRoute(path ?? [])
    // Without a map (no 3D on this phone) the ride is still followed and measured.
    const m = map.current
    const streets = m?.streets ?? { lane: () => null, kerb: () => null }
    // On screen the ride begins on the road itself, not inside the building the rider may be in.
    const at = r.track.path.at(-1) ?? (r.demo ? path?.[0] : undefined) ?? from?.at ?? path?.[0] ?? DHAKA
    const heading = path && r.track.path.length < 2 ? pointAlong(path, 1).heading : r.track.heading
    m?.showStart(r.track.path[0] ?? at)

    stop.current()
    const release = holdScreen()
    let end: () => void
    if (r.demo) {
      const d = (driver.current = new Driver(
        at, heading, r.vehicle, path, r.track.last?.t ?? r.startedAt, streets,
        (s) => {
          record({ at: s.at, t: s.t, acc: 0, speed: s.speed })
          setAuto(s.auto)
          const now = ride.current
          if (!now || now.endedAt) return
          m?.showTrail(now.track.path)
          // Driving by itself, it goes on to the very end of the route and stops there.
          if (!s.auto) checkArrival(s.at, ARRIVED_ON_SCREEN_M)
        },
        () => (keepRiding.current ? setAuto(false) : finish(true)),
      ))
      setAuto(d.auto)
      setPace(d.pace)
      m?.startRide(r.vehicle, at, heading, d)
      const alone = m ? 0 : driveUnseen(d)
      end = () => {
        clearInterval(alone)
        driver.current = null
      }
    } else {
      const g = (gps.current = new GpsFollower(at, heading, r.vehicle, streets))
      m?.startRide(r.vehicle, at, heading, g)
      const unwatch = watchGps(onGps, (p) => setNotice(GPS_TEXT[p]))
      end = () => {
        unwatch()
        gps.current = null
      }
    }
    setScreen('ride')
    stop.current = () => {
      stop.current = () => {}
      end()
      release()
    }
  }

  const paid = quote?.metres != null && community ? paidFor(community, vehicle, quote.from, quote.to, quote.metres)?.paid ?? null : null
  const suggestion = quote?.metres != null ? { fare: suggestFare(fareRange(quote.metres), paid?.mid ?? null), paid } : null

  async function start(demo: boolean, typed: { from: string; to: string } = { from: '', to: '' }) {
    if (busy) return
    setBusy(true)
    let begin = from
    let goal = destination
    let say = ''
    if (demo && !(from && destination)) {
      begin = { name: 'Shahbag', at: DHAKA, live: false }
      goal = DEMO_END
    }
    // A name that was typed but not chosen from the list is looked up now, so the journey can start anyway.
    const near = begin?.at ?? map.current?.center() ?? DHAKA
    if (!begin && typed.from) {
      const p = await lookUp(typed.from, near)
      if (!p) {
        setNotice('Your start point was not found. Tap it on the map, or use your live location.')
        pickingRef.current = 'from'
        return setBusy(false)
      }
      begin = { ...p.place, live: false }
    }
    begin ??= await locate()
    if (!begin) {
      pickingRef.current = 'from'
      return setBusy(false)
    }
    if (!goal && !demo && typed.to) {
      const p = await lookUp(typed.to, begin.at)
      if (p) {
        goal = p.place
        if (!p.exact) say = tr('“{q}” is not on the map. Going to the closest match: {p}.', { q: typed.to, p: placeText(goal.name) })
      } else say = tr('“{q}” is not on the map, so there is no route line. Your vara is counted by the km you travel.', { q: typed.to })
    }
    if (goal && distanceM(begin.at, goal.at) < ARRIVED_M) {
      setNotice('Your start and destination are the same place. Choose another destination.')
      return setBusy(false)
    }
    const known = goal && quote?.key === quoteKey(begin.at, goal.at) ? quote.path : null
    const found = known ? { path: known } : goal && (await findRoute(begin.at, goal.at))
    // GPS only helps when the rider really is at the start with a phone. Otherwise they drive on screen.
    const onScreen = demo || !begin.live || !isPhone()
    const path = found?.path ?? (onScreen && goal ? (goal === DEMO_END ? DEMO_PATH : [begin.at, goal.at]) : null)
    setFrom(begin)
    setDestination(goal)
    map.current?.showDestination(goal?.at ?? null)
    setRouteLength(found ? pathLength(found.path) : null)
    setBusy(false)
    if (goal && goal !== DEMO_END) setPlaces(withRecent(places, goal))
    const fare = Number(agreed)
    // The vara follows the length of the road, from the quote or from the route just found.
    let offer = goal && quote?.key === quoteKey(begin.at, goal.at) ? suggestion?.fare : undefined
    if (goal && offer === undefined) {
      const metres = found ? pathLength(found.path) : roughRoad(begin.at, goal.at)
      offer = suggestFare(fareRange(metres), community ? paidFor(community, vehicle, begin.at, goal.at, metres)?.paid.mid ?? null : null)
    }
    const r: ActiveRide = {
      id: crypto.randomUUID(), vehicle, from: begin.name, destination: goal, goal: goal ? undefined : typed.to.slice(0, 80) || undefined, agreedFare: fare > 0 ? fare : null, suggestedFare: agreed === null ? offer : undefined,
      startedAt: Date.now(), endedAt: null, track: newTrack(), demo: onScreen,
    }
    if (!onScreen) keepActive(r)
    follow(r, path)
    if (say) {
      setNotice(say)
      keepNotice.current = Date.now() + 12_000
      setTimeout(() => setNotice((n) => (n === say ? '' : n)), 12_000)
    }
    else if (goal && !found) setNotice('No road route found, so the line to your destination is straight.')
  }

  /** The rider is not travelling, or GPS is no use here: carry on from this spot by driving on screen. */
  function driveOnScreen() {
    const r = ride.current
    if (!r) return
    keepActive(null)
    follow({ ...r, demo: true }, route.current)
  }

  async function toggleAuto() {
    const d = driver.current
    const goal = ride.current?.destination
    if (!d || !goal) return
    if (d.auto) return void (d.auto = false)
    if (d.offRoute() > 15) {
      const again = await findRoute(d.at, goal.at)
      if (driver.current !== d) return
      if (again) {
        route.current = again.path
        map.current?.showRoute(again.path)
      }
    }
    if (route.current) d.follow(route.current)
  }

  function changePace(n: number) {
    if (driver.current) driver.current.pace = n
    setPace(n)
  }

  function finish(byArrival: boolean) {
    stopSharing()
    const r = ride.current
    if (!r) return
    // Driving on screen can run faster than the clock, so its length comes from its own readings.
    const endedAt = r.demo ? (r.track.last?.t ?? r.startedAt) : Date.now()
    const done = (ride.current = { ...r, endedAt })
    setLive(done)
    setArrived(byArrival)
    stop.current()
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
    follow(open, route.current)
    keepRiding.current = true
  }

  async function save(fare: number, share: boolean) {
    const r = ride.current
    if (!r?.endedAt) return
    const end = r.track.last?.at
    const reached = r.destination && (!end || distanceM(end, r.destination.at) < 200)
    const to = reached ? r.destination!.name : (r.goal ?? (end && (await placeName(end))) ?? 'End point')
    // The start was still being named when the ride began.
    const nameless = r.from === 'Your live location' || r.from === 'Pinned place'
    const near = nameless && r.track.path[0] ? await placeName(r.track.path[0]) : null
    const begin = near ? tr('Near {p}', { p: near }) : r.from
    const done: Trip = {
      id: r.id, vehicle: r.vehicle, from: begin, to, startedAt: r.startedAt,
      durationMs: r.endedAt - r.startedAt, distance: r.track.distance, fare, path: r.track.path, accuracy: r.track.accuracy, demo: r.demo,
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
    if (done.demo) return
    // One after the other: both change the saved trip.
    if (share) await tellOthers(done)
    void lookForLanes(done)
  }

  /** Checks the finished ride for lanes the map does not have. Without internet it is simply left for the next look. */
  async function lookForLanes(t: Trip) {
    const list = await findLanes(t.path, t.accuracy ?? []).catch(() => null)
    if (list) await update(t.id, { lanes: list })
  }

  async function update(id: string, change: Partial<Trip>) {
    const old = (await listTrips().catch(() => [])).find((x) => x.id === id)
    if (!old) return
    const next = { ...old, ...change }
    await saveTrip(next).catch(() => {})
    setTrip((now) => (now?.id === id ? next : now))
    setTrips(await listTrips().catch(() => []))
  }

  function closeRide() {
    stopSharing()
    stop.current()
    if (!ride.current?.demo) keepActive(null)
    ride.current = null
    setLive(null)
  }

  function home() {
    closeRide()
    screenRef.current = 'home'
    setQuote(null)
    route.current = null
    map.current?.clear()
    // A live start point may be out of date after a ride, so look it up again.
    chooseStart(null)
    if (from?.live) void locate()
    setDestination(null)
    setAgreed(null)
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
    if (!t.demo && !t.lanes && t.accuracy) void lookForLanes(t)
  }

  async function tellOthers(t: Trip): Promise<boolean> {
    if (!(await sendReport(t))) return false
    await update(t.id, { shared: true })
    return true
  }

  async function addLanes(t: Trip): Promise<boolean> {
    if (!t.lanes?.length || !(await sendLanes(t.lanes))) return false
    await update(t.id, { lanesShared: true })
    return true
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
          const isStart = pickingRef.current === 'from'
          if (isStart) chooseStart({ name: 'Pinned place', at, live: false }, false)
          else chooseDestination({ name: 'Pinned place', at }, false)
          const name = await placeName(at)
          if (!name) return
          if (isStart) setFrom((f) => (f?.at === at ? { ...f, name: tr('Near {p}', { p: name }) } : f))
          else setDestination((d) => (d?.at === at ? { name: tr('Near {p}', { p: name }), at } : d))
        },
        onView: setView,
        onTrouble: setMapBroken,
        onRoad: setRoad,
      })
    } catch {
      setMapBroken(true)
    }
    listTrips().catch(() => []).then((t) => {
      setTrips(t)
      // The guide is for new riders: not for someone with trips, in the middle of one, or here to read about privacy.
      if (!t.length && !loadActive() && !tourSeen() && screenRef.current === 'home') setHelp((h) => h ?? 'tour')
    })
    void loadCommunity().then(setCommunity)
    void loadLanes().then(setFound)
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
      } else {
        follow(left, null)
        const at = left.track.last?.at
        if (at && left.destination) {
          // The phone closed the page during the ride: find the rest of the way again.
          void findRoute(at, left.destination.at).then((way) => {
            if (!way || ride.current?.id !== left.id || ride.current.endedAt || route.current) return
            route.current = way.path
            map.current?.showRoute(way.path)
            setLive({ ...ride.current })
          })
        }
      }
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

  // As soon as both ends are known, find the way: it gives the vara guide and shows the route on the map.
  const [a, b] = [from?.at, destination?.at]
  useEffect(() => {
    if (screenRef.current !== 'home') return
    map.current?.showRoute([])
    setAgreed(null) // a vara agreed for another trip means nothing here
    if (!a || !b || distanceM(a, b) < ARRIVED_M) return setQuote(null)
    const key = quoteKey(a, b)
    const base = { key, from: a, to: b, inDhaka: inDhaka(a) && inDhaka(b) }
    setQuote({ ...base, metres: null, rough: false, path: null, saved: 0 })
    let gone = false
    void findRoute(a, b).then((r) => {
      if (gone) return
      const way = r && takeShortcuts(r.path, lanes.current)
      setQuote({ ...base, metres: way ? pathLength(way.path) : roughRoad(a, b), rough: !way, path: way?.path ?? null, saved: way?.saved ?? 0 })
      if (!way || screenRef.current !== 'home') return
      map.current?.showRoute(way.path)
      map.current?.fit(way.path)
    })
    return () => void (gone = true)
  }, [a, b])

  // The rider's own finds work for them at once. Everyone else's wait until enough people agree.
  useEffect(() => {
    lanes.current = [...found.map((l) => l.path), ...trips.flatMap((t) => t.lanes ?? [])].filter((l) => pathLength(l) >= MIN_LANE_M)
    void map.current?.showLanes(lanes.current)
  }, [found, trips])

  const left = live?.destination && live.track.last ? metresLeft(live.track.last.at, live.destination.at, route.current) : null

  const liveRide = (r: ActiveRide): LiveRide => ({
    vehicle: r.vehicle, path: r.track.path, heading: r.track.heading, demo: r.demo,
    to: r.destination ? { name: r.destination.name, at: r.destination.at } : undefined,
    left: r.destination && r.track.last ? metresLeft(r.track.last.at, r.destination.at, route.current) : undefined,
  })
  const push = async () => {
    const r = ride.current
    if (!r?.share || r.endedAt || !r.track.path.length) return
    const ok = await sendLive(r.share, liveRide(r))
    if (ride.current?.share?.id === r.share.id) setSharing(ok ? 'on' : 'failed')
  }

  /** The rider picked an app: from now on their position goes out, and this is the message to send. */
  function startSharing() {
    const r = ride.current
    if (!r || !r.track.path.length) return null
    const share = r.share ?? newShare()
    if (!r.share) {
      const next = (ride.current = { ...r, share })
      setLive(next)
      if (!r.demo) keepActive(next)
      setSharing('on')
      void push()
    }
    const v = tr(r.vehicle === 'tesla' ? 'Bangla Tesla' : 'rickshaw')
    const text = r.demo ? tr('Follow my on-screen journey live:')
      : `${(r.destination?.name ?? r.goal ?? 'Pinned place') !== 'Pinned place' ? tr('I am in a {v}, going to {p}.', { v, p: inText(placeText(r.destination?.name ?? r.goal!)) }) : tr('I am on the way in a {v}.', { v })} ${tr('Follow my live location:')}`
    return { text, url: liveLink(share.id) }
  }

  function stopSharing() {
    const r = ride.current
    setSharing('off')
    if (!r?.share) return
    const { share, ...rest } = r
    ride.current = rest
    setLive(rest)
    if (!r.demo) keepActive(rest)
    // Try once more if the first message is lost; after two hours without news the server ends it anyway.
    void sendLive(share, null).then((ok) => ok || setTimeout(() => void sendLive(share, null), 5000))
  }

  const isSharing = !!live?.share
  useEffect(() => {
    if (!isSharing) return
    const t = setInterval(push, EVERY_S * 1000)
    document.addEventListener('visibilitychange', push)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', push)
    }
  }, [isSharing])

  function changeMood() {
    const next = MOODS[(MOODS.indexOf(mood) + 1) % MOODS.length]
    setMood(next)
    map.current?.setMood(next)
  }

  async function erase() {
    if (ride.current?.share) stopSharing()
    stop.current()
    ride.current = null
    keepActive(null)
    await eraseAll()
    location.replace('./')
  }

  const bell = () => ring(ride.current?.vehicle ?? 'rickshaw')

  // Arrow keys and WASD steer while driving on screen.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'KeyB' && e.type === 'keydown' && !e.repeat && screenRef.current === 'ride') bell()
      const k = KEYS[e.code]
      if (!k || !driver.current || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      driver.current.press(k, e.type === 'keydown')
    }
    const release = () => driver.current?.release()
    addEventListener('keydown', key)
    addEventListener('keyup', key)
    addEventListener('blur', release)
    return () => {
      removeEventListener('keydown', key)
      removeEventListener('keyup', key)
      removeEventListener('blur', release)
    }
  }, [])

  // Keep the vehicle in the part of the map that the sheet does not cover.
  useEffect(() => {
    const el = sheet.current!
    const fit = () => {
      const wide = sideBySide()
      el.parentElement!.style.setProperty('--sheet', `${wide ? 0 : el.offsetHeight}px`)
      map.current?.setPadding(wide ? { left: el.offsetWidth + 24, bottom: 0, top: 0, right: 0 } : { left: 0, right: 0, top: 40, bottom: Math.min(el.offsetHeight, innerHeight * 0.82) })
    }
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      removeEventListener('resize', fit)
    }
  }, [])

  const changeLang = (l: Lang) => (setLang(l), setLangState(l))
  const showHelp = (h: Help) => {
    if (h === 'tour' && screenRef.current !== 'home') home() // it points at the first screen
    setHelp(h)
  }
  const closePrivacy = () => {
    // The page has its own address, for people who come from a link to it.
    if (new URLSearchParams(location.search).has('privacy')) history.replaceState(null, '', './')
    setHelp(null)
  }

  // The keyboard covers half of a phone. Lift the sheet above it, and bring the search box and its answers into view.
  useEffect(() => {
    const el = sheet.current!
    const vv = window.visualViewport
    const lift = () => {
      const keys = vv && vv.scale < 1.05 ? innerHeight - vv.height - vv.offsetTop : 0
      el.style.setProperty('--keys', `${keys > 80 ? Math.round(keys) : 0}px`)
      if ((!sideBySide() || innerHeight <= 480) && el.querySelector('.search input:focus')) el.querySelector('.field:focus-within')?.scrollIntoView({ block: 'start' })
    }
    const typing = () => setTimeout(lift, 60) // after the page has made room
    vv?.addEventListener('resize', lift)
    el.addEventListener('focusin', typing)
    return () => {
      vv?.removeEventListener('resize', lift)
      el.removeEventListener('focusin', typing)
    }
  }, [])

  const alert = tr(notice) || (mapBroken ? tr('The map could not load. Check your internet connection. Ride tracking still works.') : '')

  return (
    <div className={`app on-${screen}`}>
      <div ref={holder} className="map" aria-label={tr('Map')} />
      <div ref={street} className="street" hidden />
      {alert && <p className="notice" role="status">{alert}</p>}
      {screen === 'ride' && view === 'street' && (
        <>
          <button className="mood" onClick={changeMood}>{tr({ day: 'Day', cloudy: 'Cloudy', night: 'Night', rain: 'Rain' }[mood])}</button>
          {road && !alert && <p className="road">{road}</p>}
          <a className="credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap, OpenMapTiles, OpenFreeMap</a>
        </>
      )}
      {screen === 'ride' && (
        <div className="views" role="group" aria-label={tr('Map view')}>
          <button aria-pressed={view === 'street'} onClick={() => map.current?.setView('street')}>{tr('Street')}</button>
          <button aria-pressed={view === 'ride'} onClick={() => map.current?.setView('ride')}>{tr('3D map')}</button>
          <button aria-pressed={view === 'top'} onClick={() => map.current?.setView('top')}>{tr('From above')}</button>
        </div>
      )}
      {screen === 'ride' && live && (live.demo
        ? <DrivePad onPress={(k, on) => driver.current?.press(k, on)} onBell={<BellButton vehicle={live.vehicle} onRing={bell} />} />
        : <div className="pad"><BellButton vehicle={live.vehicle} onRing={bell} /></div>)}
      <main ref={sheet} className="sheet">
        {screen === 'home' && (
          <HomePanel
            pics={pics} vehicle={vehicle} onVehicle={setVehicle} from={from} onFrom={chooseStart} locating={locating}
            onPick={(w) => (pickingRef.current = w)} destination={destination} onDestination={chooseDestination}
            near={() => from?.at ?? map.current?.center() ?? DHAKA} suggestion={suggestion} agreed={agreed} onAgreed={setAgreed} busy={busy}
            onLocate={locate} onStart={(typed) => start(false, typed)} onDemo={() => start(true)}
            trips={trips} quote={quote} community={community} places={places} onPlaces={setPlaces} onLang={changeLang} onHistory={() => setScreen('history')}
          />
        )}
        {screen === 'ride' && live && <RidePanel ride={live} left={left} sharing={sharing} onShare={startSharing} onStopShare={stopSharing} routeLength={routeLength} auto={auto} pace={pace} onAuto={toggleAuto} onPace={changePace} onScreen={driveOnScreen} onEnd={() => finish(false)} />}
        {screen === 'fare' && live && (
          <FarePanel community={community} ride={live} arrived={arrived} onSave={save} onBack={live.demo ? null : backToRide} onDiscard={home} />
        )}
        {screen === 'summary' && trip && (
          <SummaryPanel key={trip.id} onTell={() => tellOthers(trip)} onAddLanes={() => addLanes(trip)} trip={trip} pic={pics?.[trip.vehicle]} onNew={home} onHistory={() => setScreen('history')} onDelete={() => removeTrip(trip)} />
        )}
        {screen === 'history' && <HistoryPanel trips={trips} pics={pics} onOpen={openTrip} onBack={home} />}
        <HelpLinks all={screen === 'home' || screen === 'history'} onHelp={showHelp} />
      </main>
      {help === 'tour' && <Tour onClose={() => setHelp(null)} onDemo={() => void start(true)} onLang={changeLang} />}
      {help === 'privacy' && <Privacy onClose={closePrivacy} onErase={() => void erase()} onLang={changeLang} onReport={() => setHelp('report')} />}
      {help === 'report' && <ReportProblem onClose={() => setHelp(null)} onPrivacy={() => setHelp('privacy')} />}
    </div>
  )
}

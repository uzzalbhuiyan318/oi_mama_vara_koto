import { sideBySide } from './lib/location'
import { useEffect, useRef, useState } from 'react'
import { GpsFollower } from './lib/driver'
import { mapLink, minutesFor } from './lib/extras'
import { formatDistance, type LngLat } from './lib/geo'
import { lang, placeText, setLang, tr } from './lib/i18n'
import { EVERY_S, isLiveId, newPoints, readLive, type LiveRide } from './lib/live'
import { RideMap, type View } from './map/RideMap'

/** What someone sees who opens a rider's live link. */
export function Watch({ id }: { id: string }) {
  const holder = useRef<HTMLDivElement>(null)
  const street = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const map = useRef<RideMap | null>(null)
  const [state, setState] = useState<'wait' | 'live' | 'ended' | 'missing' | 'offline'>('wait')
  const [ride, setRide] = useState<LiveRide | null>(null)
  const [seen, setSeen] = useState(0) // when the rider's app last sent a position, on this device's clock
  const [now, setNow] = useState(Date.now())
  const [view, setView] = useState<View>('ride')
  const [, redraw] = useState(0)

  useEffect(() => {
    let m: RideMap | null = null
    try {
      m = map.current = new RideMap(holder.current!, street.current!, { onTap: () => {}, onView: setView, onTrouble: () => {}, onRoad: () => {} })
    } catch {
      // no WebGL here: the text and the map link still work
    }
    let follower: GpsFollower | null = null
    let trail: LngLat[] = []
    let timer = 0
    let over = false
    const look = async () => {
      clearTimeout(timer)
      const a = isLiveId(id) ? await readLive(id) : { state: 'missing' as const }
      if (over) return
      if (a.state === 'live') {
        const r = a.ride
        const points = newPoints(trail.at(-1), r.path)
        if (!follower && m) {
          follower = new GpsFollower(r.path[0], r.heading, r.vehicle, m.streets, EVERY_S)
          m.showDestination(r.to?.at ?? null)
          m.startRide(r.vehicle, r.path[0], r.heading, follower)
          m.setView('ride')
        }
        for (const p of points) follower?.push(p, r.heading)
        trail = [...trail, ...points]
        m?.showTrail(trail)
        setRide(r)
        setSeen(Date.now() - a.age * 1000)
        document.title = tr('Live journey')
      }
      if (a.state === 'ended') {
        over = true
        trail = []
        // Nothing of the ride stays on this page either: back to a map of the whole city.
        m?.clear()
        m?.fit([[90.33, 23.69], [90.46, 23.88]])
        setRide(null)
      }
      if (a.state === 'missing') over = true
      setState(a.state)
      if (!over && document.visibilityState === 'visible') timer = window.setTimeout(look, EVERY_S * 1000)
    }
    const back = () => document.visibilityState === 'visible' && !over && void look()
    void look()
    document.addEventListener('visibilitychange', back)
    const clock = setInterval(() => setNow(Date.now()), 1000)
    const fit = () => {
      const [el, wide] = [sheet.current!, sideBySide()]
      m?.setPadding(wide ? { left: el.offsetWidth + 24, bottom: 0, top: 0, right: 0 } : { left: 0, right: 0, top: 40, bottom: el.offsetHeight })
    }
    const ro = new ResizeObserver(fit)
    ro.observe(sheet.current!)
    addEventListener('resize', fit)
    return () => {
      over = true
      clearTimeout(timer)
      clearInterval(clock)
      ro.disconnect()
      removeEventListener('resize', fit)
      document.removeEventListener('visibilitychange', back)
      m?.destroy()
      map.current = null
    }
  }, [id])

  const age = Math.max(0, Math.round((now - seen) / 1000))
  const name = ride?.to?.name && ride.to.name !== 'Pinned place' ? placeText(ride.to.name) : null
  const eta = ride?.left === undefined ? null : minutesFor(ride.left, ride.vehicle)
  const title = state === 'ended' ? 'Journey ended' : state === 'missing' ? 'This link does not work' : ride ? (name ? 'Going to {p}' : 'On the way') : 'Finding the journey…'
  return (
    <div className="app watch">
      <div ref={holder} className="map" aria-label={tr('Map')} />
      <div ref={street} className="street" hidden />
      {ride && state !== 'ended' && (
        <div className="views" role="group" aria-label={tr('Map view')}>
          {([['street', 'Street'], ['ride', '3D map'], ['top', 'From above']] as const).map(([v, t]) => <button key={v} aria-pressed={view === v} onClick={() => map.current?.setView(v)}>{tr(t)}</button>)}
        </div>
      )}
      {view === 'street' && ride && state !== 'ended' && <a className="credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap, OpenMapTiles, OpenFreeMap</a>}
      <main ref={sheet} className="sheet">
        <section>
          <header className="title">
            <h1>{tr(title, { p: name ?? '' })}</h1>
            <button type="button" className="lang" lang={lang === 'bn' ? 'en' : 'bn'} onClick={() => (setLang(lang === 'bn' ? 'en' : 'bn'), redraw((n) => n + 1))}>{lang === 'bn' ? 'English' : 'বাংলা'}</button>
          </header>
          {ride && state !== 'ended' && (
            <>
              {ride.demo && <p className="verdict over">{tr('This journey is driven on screen. It is not a real location.')}</p>}
              <p>
                {tr(ride.vehicle === 'tesla' ? 'Bangla Tesla' : 'Rickshaw')}
                {eta && <>, <strong>{tr('{d} left, about {t}', { d: formatDistance(ride.left!), t: tr('{n} min', { n: eta.low === eta.high ? eta.low : `${eta.low}–${eta.high}` }) })}</strong></>}
              </p>
              <p className="hint" role="status">
                {state === 'offline' ? tr('No connection. Trying again…') : age < 90 ? tr('Updated {n} seconds ago', { n: age }) : tr('No new position for {n} minutes. The rider may have locked the phone, opened another app or lost internet.', { n: Math.floor(age / 60) })}
              </p>
              {!ride.demo && <a className="open" href={mapLink(ride.path.at(-1)!)} target="_blank" rel="noreferrer">{tr('Open in Google Maps')}</a>}
            </>
          )}
          {state === 'ended' && <p>{tr('The rider ended this journey or stopped sharing. Their location is no longer shown.')}</p>}
          {state === 'missing' && <p>{tr('Ask the rider to send the link again.')}</p>}
          {state === 'offline' && !ride && <p>{tr('No connection. Trying again…')}</p>}
          <a className="open" href="./">{tr('Check the vara for your own ride')}</a>
        </section>
      </main>
    </div>
  )
}

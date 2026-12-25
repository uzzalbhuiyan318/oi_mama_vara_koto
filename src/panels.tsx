import { useEffect, useRef, useState, type FormEvent } from 'react'
import { distanceM, formatDistance, formatDuration, taka, type LngLat, type Place, type VehicleType } from './lib/geo'
import { DEMO_SPEEDUP } from './lib/location'
import { searchPlaces } from './lib/services'
import type { ActiveRide, Trip } from './lib/store'

export const VEHICLE_NAME: Record<VehicleType, string> = { rickshaw: 'Rickshaw', tesla: 'Bangla Tesla' }
type Pics = Record<VehicleType, string> | null

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function DestinationSearch({ near, onPick }: { near(): LngLat; onPick(p: Place): void }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Place[]>([])
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle')
  const nearRef = useRef(near)
  nearRef.current = near

  useEffect(() => {
    const text = q.trim()
    setFound([])
    if (text.length < 3) return setState('idle')
    setState('busy')
    const ctl = new AbortController()
    // Waits for a pause in typing, to be gentle on the free search server.
    const timer = setTimeout(() => {
      searchPlaces(text, nearRef.current(), ctl.signal).then(
        (r) => {
          setFound(r)
          setState('done')
        },
        () => ctl.signal.aborted || setState('failed'),
      )
    }, 450)
    return () => {
      clearTimeout(timer)
      ctl.abort()
    }
  }, [q])

  return (
    <div className="search">
      <input id="destination" type="search" placeholder="Search, or tap the map" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
      <div aria-live="polite">
        {state === 'busy' && <p className="hint">Searching…</p>}
        {state === 'failed' && <p className="hint">Search is not available right now. Tap the map to choose a place.</p>}
        {state === 'done' && !found.length && <p className="hint">No place found. Try another spelling, or tap the map.</p>}
      </div>
      {found.length > 0 && (
        <ul className="results">
          {found.map((p, i) => (
            <li key={i}>
              <button type="button" onClick={() => onPick(p)}>
                <strong>{p.name}</strong>
                <small>{p.detail}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function HomePanel(p: {
  pics: Pics; vehicle: VehicleType; onVehicle(v: VehicleType): void
  destination: Place | null; onDestination(d: Place | null): void; near(): LngLat
  agreed: string; onAgreed(s: string): void; busy: boolean
  onLocate(): void; onStart(): void; onDemo(): void; tripCount: number; onHistory(): void
}) {
  return (
    <form onSubmit={(e: FormEvent) => (e.preventDefault(), p.onStart())}>
      <header className="title">
        <h1 lang="bn">ওই মামা, ভাড়া কত?</h1>
        {p.tripCount > 0 && <button type="button" className="link" onClick={p.onHistory}>My trips ({p.tripCount})</button>}
      </header>
      <fieldset className="vehicles">
        <legend className="sr">Vehicle</legend>
        {(['rickshaw', 'tesla'] as const).map((v) => (
          <label key={v} className={v}>
            <input type="radio" name="vehicle" checked={p.vehicle === v} onChange={() => p.onVehicle(v)} />
            {p.pics && <img src={p.pics[v]} alt="" />}
            <span>{VEHICLE_NAME[v]}</span>
          </label>
        ))}
      </fieldset>
      <div className="field">
        <div className="row">
          <label htmlFor={p.destination ? undefined : 'destination'}>Where to?</label>
          <button type="button" className="link" onClick={p.onLocate}>Find me</button>
        </div>
        {p.destination ? (
          <p className="chosen">
            <strong>{p.destination.name}</strong>
            <button type="button" className="link" onClick={() => p.onDestination(null)}>Change</button>
          </p>
        ) : (
          <DestinationSearch near={p.near} onPick={(d) => p.onDestination(d)} />
        )}
      </div>
      <div className="field agreed">
        <label htmlFor="agreed">Agreed vara <small>optional</small></label>
        <span className="money">৳<input id="agreed" inputMode="numeric" maxLength={5} placeholder="0" value={p.agreed} onChange={(e) => p.onAgreed(e.target.value.replace(/\D/g, ''))} /></span>
      </div>
      <button className="main" disabled={p.busy}>{p.busy ? 'Getting ready…' : 'Start journey'}</button>
      <button type="button" className="quiet" disabled={p.busy} onClick={p.onDemo}>Try a demo ride</button>
    </form>
  )
}

export function RidePanel({ ride, routeLength, onEnd }: { ride: ActiveRide; routeLength: number | null; onEnd(): void }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const { track, destination } = ride
  const elapsed = (ride.demo ? (track.last?.t ?? ride.startedAt) : now) - ride.startedAt
  const straight = destination && track.last ? distanceM(track.last.at, destination.at) : null
  const progress = straight === null ? null : track.distance / (track.distance + straight || 1)
  return (
    <section>
      <header className="title">
        <h1>{destination ? `To ${destination.name}` : 'On the way'}</h1>
        <p className="tag">{ride.demo ? `Demo, ${DEMO_SPEEDUP}× speed` : VEHICLE_NAME[ride.vehicle]}</p>
      </header>
      {progress !== null && (
        <div className="progress" role="progressbar" aria-label="Journey" aria-valuenow={Math.round(progress * 100)}>
          <i style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      <dl className="facts">
        <Fact label="Travelled" value={formatDistance(track.distance)} />
        <Fact label="Time" value={formatDuration(elapsed)} />
        <Fact label="Speed" value={`${Math.round(track.speed * 3.6)} km/h`} />
      </dl>
      <p className="hint">
        {[
          routeLength && `Route is about ${formatDistance(routeLength)}`,
          ride.agreedFare && `Agreed vara ${taka(ride.agreedFare)}`,
          !ride.demo && 'Keep this screen open so tracking continues',
        ].filter(Boolean).join('. ')}
      </p>
      <button className="main" onClick={onEnd}>End journey</button>
    </section>
  )
}

const QUICK = [20, 30, 40, 50, 60, 80, 100, 150]

export function FarePanel({ ride, arrived, onSave, onBack, onDiscard }: {
  ride: ActiveRide; arrived: boolean; onSave(fare: number): Promise<void>; onBack: (() => void) | null; onDiscard(): void
}) {
  const [fare, setFare] = useState(ride.agreedFare ? String(ride.agreedFare) : '')
  const [saving, setSaving] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving || !Number(fare)) return
    setSaving(true)
    await onSave(Number(fare))
    setSaving(false)
  }
  return (
    <form onSubmit={submit}>
      <header className="title">
        <h1>{arrived ? 'You have arrived' : 'Journey ended'}</h1>
      </header>
      <p className="hint">{formatDistance(ride.track.distance)} in {formatDuration((ride.endedAt ?? 0) - ride.startedAt)}</p>
      <label htmlFor="fare" className="ask">How much vara did you pay?</label>
      <span className="money big">৳<input id="fare" inputMode="numeric" maxLength={5} placeholder="0" value={fare} onChange={(e) => setFare(e.target.value.replace(/\D/g, ''))} /></span>
      <div className="quick">
        {QUICK.map((n) => <button type="button" key={n} aria-pressed={fare === String(n)} onClick={() => setFare(String(n))}>{taka(n)}</button>)}
      </div>
      <button className="main" disabled={saving || !Number(fare)}>Save vara</button>
      <div className="row">
        {onBack && <button type="button" className="quiet" onClick={onBack}>Keep riding</button>}
        <button type="button" className="quiet" onClick={() => confirm('Delete this journey without saving it?') && onDiscard()}>Delete journey</button>
      </div>
    </form>
  )
}

const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

export function SummaryPanel({ trip, pic, onNew, onHistory, onDelete }: { trip: Trip; pic?: string; onNew(): void; onHistory(): void; onDelete(): void }) {
  // Under 100 m a per-kilometre price says nothing useful.
  const perKm = trip.distance >= 100 ? taka(trip.fare / (trip.distance / 1000)) : '–'
  return (
    <section>
      <div className={`receipt ${trip.vehicle}`}>
        <div>
          <p>{VEHICLE_NAME[trip.vehicle]}{trip.demo && ', demo'}</p>
          <h1>{taka(trip.fare)}</h1>
        </div>
        {pic && <img src={pic} alt="" />}
      </div>
      <ol className="ends">
        <li>{trip.from}</li>
        <li>{trip.to}</li>
      </ol>
      <dl className="facts">
        <Fact label="Distance" value={formatDistance(trip.distance)} />
        <Fact label="Time" value={formatDuration(trip.durationMs)} />
        <Fact label="Per km" value={perKm} />
      </dl>
      <p className="hint">{when(trip.startedAt)}</p>
      <button className="main" onClick={onNew}>New journey</button>
      <div className="row">
        <button className="quiet" onClick={onHistory}>My trips</button>
        <button className="quiet" onClick={() => confirm('Delete this trip?') && onDelete()}>Delete trip</button>
      </div>
    </section>
  )
}

export function HistoryPanel({ trips, pics, onOpen, onBack }: { trips: Trip[]; pics: Pics; onOpen(t: Trip): void; onBack(): void }) {
  const real = trips.filter((t) => !t.demo)
  return (
    <section>
      <header className="title">
        <h1>My trips</h1>
        <button className="link" onClick={onBack}>New journey</button>
      </header>
      {real.length > 0 && (
        <p className="hint">
          {real.length} {real.length === 1 ? 'trip' : 'trips'}, {formatDistance(real.reduce((s, t) => s + t.distance, 0))}, {taka(real.reduce((s, t) => s + t.fare, 0))} paid
          {real.length < trips.length && ' (demo rides not counted)'}
        </p>
      )}
      {!trips.length && <p className="hint">No trips yet. Finish a journey and it will appear here.</p>}
      <ul className="trips">
        {trips.map((t) => (
          <li key={t.id}>
            <button onClick={() => onOpen(t)}>
              {pics && <img src={pics[t.vehicle]} alt={VEHICLE_NAME[t.vehicle]} />}
              <span>
                <strong>{t.from} → {t.to}</strong>
                <small>{when(t.startedAt)}, {formatDistance(t.distance)}{t.demo && ', demo'}</small>
              </span>
              <b>{taka(t.fare)}</b>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

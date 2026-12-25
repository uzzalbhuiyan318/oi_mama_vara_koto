import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { distanceM, formatDistance, formatDuration, taka, type LngLat, type Place, type VehicleType } from './lib/geo'
import { PACES, type Controls } from './lib/driver'
import { searchPlaces, searchPlacesBackup } from './lib/services'
import type { Start } from './App'
import type { ActiveRide, Trip } from './lib/store'

export const VEHICLE_NAME: Record<VehicleType, string> = { rickshaw: 'Rickshaw', tesla: 'Bangla Tesla' }
const inText = (name: string) => name.replace(/^(Near|Your) /, (w) => w.toLowerCase())
type Pics = Record<VehicleType, string> | null

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function PlaceSearch({ id, near, onPick, onFocus }: { id: string; near(): LngLat; onPick(p: Place): void; onFocus(): void }) {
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

  const backup = useRef<AbortController | null>(null)
  useEffect(() => () => backup.current?.abort(), [q])
  const searchNow = () => {
    const text = q.trim()
    if (text.length < 2) return
    const ctl = (backup.current = new AbortController())
    setState('busy')
    searchPlacesBackup(text, near(), ctl.signal).then(
      (r) => {
        setFound(r)
        setState('done')
      },
      () => ctl.signal.aborted || setState('failed'),
    )
  }
  // Enter takes the first result, or searches again if there is none. It must not start the journey.
  const onEnter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (found[0]) onPick(found[0])
    else if (state !== 'busy') searchNow()
  }

  return (
    <div className="search">
      <input id={id} onFocus={onFocus} type="search" enterKeyHint="search" onKeyDown={onEnter} placeholder="Search, or tap the map" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
      <div aria-live="polite">
        {state === 'busy' && <p className="hint">Searching…</p>}
        {state === 'failed' && <p className="hint">Search did not answer. <button type="button" className="link" onClick={searchNow}>Search again</button> or tap the map.</p>}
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
  from: Start | null; onFrom(s: Start | null): void; locating: boolean; onPick(which: 'from' | 'to'): void
  destination: Place | null; onDestination(d: Place | null): void; near(): LngLat
  agreed: string; onAgreed(s: string): void; busy: boolean
  onLocate(): void; onStart(): void; onDemo(): void; tripCount: number; onHistory(): void
}) {
  const [typing, setTyping] = useState(false)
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
      <div className="field from">
        <label htmlFor={!p.from && typing ? 'from' : undefined}>Start point</label>
        {p.from ? (
          <p className="chosen">
            <span><strong>{p.from.name}</strong>{p.from.live && <small>{p.from.detail ?? 'Live location'}</small>}</span>
            <button type="button" className="link" onClick={() => (p.onFrom(null), p.onPick('from'), setTyping(true))}>Change</button>
          </p>
        ) : (
          <>
            <button type="button" className="live" disabled={p.locating} onClick={p.onLocate}>{p.locating ? 'Finding you…' : 'Use my live location'}</button>
            {typing
              ? <PlaceSearch id="from" near={p.near} onFocus={() => p.onPick('from')} onPick={(d) => p.onFrom({ ...d, live: false })} />
              : <button type="button" className="link" onClick={() => (p.onPick('from'), setTyping(true))}>Choose another start point</button>}
          </>
        )}
      </div>
      <div className="field to">
        <label htmlFor={p.destination ? undefined : 'destination'}>Destination</label>
        {p.destination ? (
          <p className="chosen">
            <strong>{p.destination.name}</strong>
            <button type="button" className="link" onClick={() => (p.onDestination(null), p.onPick('to'))}>Change</button>
          </p>
        ) : (
          <PlaceSearch id="destination" near={p.near} onFocus={() => p.onPick('to')} onPick={(d) => p.onDestination(d)} />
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

const PAD = [['left', 'Turn left', 'M15 5 8 12l7 7'], ['right', 'Turn right', 'm9 5 7 7-7 7'], ['down', 'Brake or reverse', 'm5 9 7 7 7-7'], ['up', 'Go forward', 'm5 15 7-7 7 7']] as const

/** Hold-to-drive buttons. */
export function DrivePad({ onPress }: { onPress(k: keyof Controls, on: boolean): void }) {
  return (
    <div className="pad" role="group" aria-label="Drive">
      {PAD.map(([k, name, d]) => (
        <button
          key={k} className={k} aria-label={name} onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), onPress(k, true))}
          onPointerUp={() => onPress(k, false)} onPointerCancel={() => onPress(k, false)}
        >
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
        </button>
      ))}
    </div>
  )
}

export function RidePanel({ ride, routeLength, auto, pace, onAuto, onPace, onScreen, onEnd }: {
  ride: ActiveRide; routeLength: number | null; auto: boolean; pace: number
  onAuto(): void; onPace(n: number): void; onScreen(): void; onEnd(): void
}) {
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
        <h1>{destination ? `To ${inText(destination.name)}` : 'On the way'}</h1>
        <p className="tag">{ride.demo ? 'On screen' : 'Live GPS'}</p>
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
          `From ${inText(ride.from)}`,
          routeLength && `route is about ${formatDistance(routeLength)}`,
          ride.agreedFare && `agreed vara ${taka(ride.agreedFare)}`,
        ].filter(Boolean).join(', ')}
      </p>
      {ride.demo ? (
        <div className="drive">
          {destination && <button aria-pressed={auto} onClick={onAuto}>{auto ? 'Auto drive on' : 'Auto drive'}</button>}
          <div role="group" aria-label="Speed">
            {PACES.map((n) => <button key={n} aria-pressed={pace === n} onClick={() => onPace(n)}>{n}×</button>)}
          </div>
          <p className="hint">Hold ▲ to go, ◀ ▶ to steer, ▼ to brake or reverse. Arrow keys work too.</p>
        </div>
      ) : (
        <p className="hint">The vehicle moves when you move. Keep this screen open. <button className="link" onClick={onScreen}>Drive on screen</button></p>
      )}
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
          <p>{VEHICLE_NAME[trip.vehicle]}{trip.demo && ', on screen'}</p>
          <h1>{taka(trip.fare)}</h1>
        </div>
        {pic && <img src={pic} alt="" />}
      </div>
      <ol className="ends">
        <li><small>Start</small>{trip.from}</li>
        <li><small>End</small>{trip.to}</li>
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
          {real.length < trips.length && ' (on-screen rides not counted)'}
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
                <small>{when(t.startedAt)}, {formatDistance(t.distance)}{t.demo && ', on screen'}</small>
              </span>
              <b>{taka(t.fare)}</b>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

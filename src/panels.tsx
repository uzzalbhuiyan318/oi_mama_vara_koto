import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { distanceM, formatDistance, formatDuration, pathLength, taka, takaRange, type LngLat, type Place, type VehicleType } from './lib/geo'
import { PACES, type Controls } from './lib/driver'
import { compareFare, fareRange, inDhaka, meter, ownRange, RATE_SOURCE, type Range } from './lib/fare'
import { bnDigits, lang, num, placeText, tr, type Lang } from './lib/i18n'
import { paidFor, type Community, type Paid } from './lib/community'
import { byMonth, minutesFor, recentOf, share as part, type Places } from './lib/extras'
import { install, installState, onInstallChange } from './lib/install'
import { MIN_TRIPS } from './lib/lanes'
import { LiveShare, type Sharing } from './LiveShare'
import { SocialShare } from './SocialShare'
import { reportOf, searchPlaces, searchPlacesBackup } from './lib/services'
import type { Quote, Start } from './App'
import type { ActiveRide, Trip } from './lib/store'

const VEHICLES: Record<VehicleType, string> = { rickshaw: 'Rickshaw', tesla: 'Bangla Tesla' }
const vehicleName = (v: VehicleType) => tr(VEHICLES[v])
const inline = (s: string) => tr(s).toLowerCase()
export const inText = (name: string) => name.replace(/^(Near|Your) /, (w) => w.toLowerCase())
const minutes = (metres: number, v: VehicleType) => {
  const m = minutesFor(metres, v)
  return tr('{n} min', { n: m.low === m.high ? m.low : `${m.low}–${m.high}` })
}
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
  const first = useRef<AbortController | null>(null)
  const asking = useRef(false)
  const nearRef = useRef(near)
  nearRef.current = near

  useEffect(() => {
    const text = q.trim()
    setFound([])
    if (text.length < 3) return setState('idle')
    setState('busy')
    const ctl = (first.current = new AbortController())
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
    if (text.length < 2 || asking.current) return
    asking.current = true
    first.current?.abort()
    const ctl = (backup.current = new AbortController())
    setState('busy')
    searchPlacesBackup(text, near(), ctl.signal).then(
      (r) => {
        setFound(r)
        setState('done')
      },
      () => ctl.signal.aborted || setState('failed'),
    ).finally(() => (asking.current = false))
  }
  // Enter takes the first result, or asks the second search server at once if there is none. It must not start the journey.
  const onEnter = (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (found[0]) onPick(found[0])
    else searchNow()
  }

  return (
    <div className="search">
      <input id={id} onFocus={onFocus} type="search" enterKeyHint="search" onKeyDown={onEnter} placeholder={tr('Name or Google Maps link')} autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
      <div aria-live="polite">
        {state === 'busy' && <p className="hint">{tr('Searching…')}</p>}
        {state === 'failed' && <p className="hint">{tr('Search is not responding.')} <button type="button" className="link" onClick={searchNow}>{tr('Search again')}</button> {tr('or tap the map.')}</p>}
        {state === 'done' && !found.length && (
          <p className="hint">
            {tr('Not in the list. You can start anyway, or')} <a className="link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q.trim())}`}>{tr('find it in Google Maps')}</a>{tr(', then paste its Share link here.')}
          </p>
        )}
      </div>
      {found.length > 0 && <p className="pick">{tr('Tap your place to choose it:')}</p>}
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

/** What to expect before getting in, so nobody has to guess. */
function VaraGuide({ quote, vehicle, trips, destination, community }: { community: Community | null; quote: Quote; vehicle: VehicleType; trips: Trip[]; destination: Place | null }) {
  const dialog = useRef<HTMLDialogElement>(null)
  if (quote.metres === null) return <p className="hint" role="status">{tr('Calculating the vara…')}</p>
  const official = quote.inDhaka ? fareRange(quote.metres) : null
  const others = community && paidFor(community, vehicle, quote.from, quote.to, quote.metres)
  const own = ownRange(trips, vehicle, quote.metres)
  const far = formatDistance(quote.metres)
  // For the driver, so always in Bangla.
  const ask = `ওই মামা, ${destination && !/^(Pinned|Near) /.test(destination.name) ? destination.name : 'এই জায়গায়'} যাবেন?`
  const money = official && `ভাড়া ৳${bnDigits(official.low === official.high ? official.low : `${official.low}–${official.high}`)}`
  const voice = globalThis.speechSynthesis?.getVoices().find((v) => v.lang.startsWith('bn'))
  const speak = () => {
    const u = new SpeechSynthesisUtterance(`${ask} ${official ? `ভাড়া ${official.low === official.high ? official.low : `${official.low} থেকে ${official.high}`} টাকা।` : 'ভাড়া কত?'}`)
    u.lang = 'bn-BD'
    u.voice = voice!
    speechSynthesis.cancel()
    speechSynthesis.speak(u)
  }
  return (
    <section className="guide" aria-label={tr('Vara koto?')}>
      <div className="row">
        <div>
          <h2>{tr('Vara koto?')}</h2>
          <small>{quote.rough ? tr('about {d}', { d: far }) : tr('{d} by road', { d: far })}, {tr('usually {t}', { t: minutes(quote.metres, vehicle) })}</small>
        </div>
      </div>
      <p className="hint">
        {official
          ? <><a href={RATE_SOURCE} target="_blank" rel="noreferrer">{tr('Government e-rickshaw rate for Dhaka')}</a>{lang === 'bn' ? '।' : '.'} {tr(vehicle === 'rickshaw' ? 'Pedal rickshaws have no fixed rate. Use this to compare.' : 'Announced 23 December 2026')}</>
          : tr('An estimate from the Dhaka government rate. Vara here may be different.')}
      </p>
      {quote.saved > 0 && <p className="others"><strong>{tr('Shortcut found by riders: {d} shorter', { d: formatDistance(quote.saved) })}</strong></p>}
      {others && (
        <p className="others">
          <strong>{tr(others.same === 'areas' ? 'People paid {t} between these areas' : 'People paid {t} for this distance', { t: takaRange(others.paid) })}</strong>
          <small>{tr('{n} trips shared', { n: others.paid.count })}</small>
        </p>
      )}
      {community && !others && <p className="hint">{tr('No shared varas here yet. Share yours after the ride.')}</p>}
      {own && <p>{tr('You paid {t} for similar trips', { t: takaRange(own) })}</p>}
      <button type="button" className="show" onClick={() => dialog.current?.showModal()}>{tr('Show to mama')}</button>
      <dialog ref={dialog} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div className="mama">
          <p lang="bn">{ask}</p>
          <strong lang="bn">{money ?? 'ভাড়া কত?'}</strong>
          {official && <p lang="bn" className="small">ঢাকার ই-রিকশার সরকারি ভাড়া অনুযায়ী</p>}
          <div className="row">
            {voice && <button type="button" onClick={speak}>{tr('Say it aloud')}</button>}
            <button type="button" onClick={() => dialog.current?.close()}>{tr('Close')}</button>
          </div>
        </div>
      </dialog>
    </section>
  )
}

/** How the paid fare compares with the government rate, or '' when that means nothing. */
function verdictOf(fare: number, metres: number, start: LngLat | undefined): { text: string; diff: number } | null {
  if (!fare || metres < 100 || !start || !inDhaka(start)) return null
  const diff = compareFare(fare, fareRange(metres))
  const text = !diff ? tr('Same as the government rate') : tr(diff > 0 ? '{t} more than the government rate' : '{t} less than the government rate', { t: taka(Math.abs(diff)) })
  return { text, diff }
}

/** One tap for the places people go to again and again. Kept on this phone only. */
function PlaceChips({ places, onPick, onClear }: { places: Places; onPick(p: Place): void; onClear(): void }) {
  const list = [...(['home', 'work'] as const).flatMap((k) => (places[k] ? [{ label: tr(k === 'home' ? 'Home' : 'Work'), place: places[k], own: true }] : [])), ...recentOf(places).map((place) => ({ label: placeText(place.name), place, own: false }))]
  if (!list.length) return null
  return (
    <div className="chips">
      {list.map((c, i) => <button type="button" key={i} className={c.own ? 'own' : ''} onClick={() => onPick(c.place)}>{c.label}</button>)}
      <button type="button" className="link" onClick={() => confirm(tr('Remove your saved and recent places from this phone?')) && onClear()}>{tr('Clear')}</button>
    </div>
  )
}

function InstallApp() {
  const [state, setState] = useState(installState)
  useEffect(() => onInstallChange(() => setState(installState())), [])
  if (state === 'button') return <button type="button" className="second" onClick={() => void install()}>{tr('Install as an app')}</button>
  return state && <p className="hint">{tr('To keep this as an app: tap Share, then Add to Home Screen.')}</p>
}

export function HomePanel(p: {
  places: Places; onPlaces(p: Places): void
  pics: Pics; vehicle: VehicleType; onVehicle(v: VehicleType): void
  from: Start | null; onFrom(s: Start | null): void; locating: boolean; onPick(which: 'from' | 'to'): void
  destination: Place | null; onDestination(d: Place | null): void; near(): LngLat
  suggestion: { fare: number; paid: Paid | null } | null; agreed: string | null; onAgreed(s: string): void; busy: boolean
  onLocate(): void; onStart(typed: { from: string; to: string }): void; onDemo(): void; trips: Trip[]; onHistory(): void; quote: Quote | null; community: Community | null; onLang(l: Lang): void
}) {
  const [typing, setTyping] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const typed = (id: string) => document.querySelector<HTMLInputElement>(id)?.value.trim() ?? ''
    p.onStart({ from: p.from ? '' : typed('#from'), to: p.destination ? '' : typed('#destination') })
  }
  return (
    // The sheet is taller while a place is typed. The box keeps its focus until a tap has landed, so no button moves away from the finger.
    <form
      onSubmit={submit}
      onMouseDown={(e) => (e.target as Element).closest('button, label') && e.preventDefault()}
      onClick={(e) => (e.target as Element).closest('button') && (document.activeElement as HTMLElement | null)?.blur()}
    >
      <header className="title">
        <h1 lang="bn">ওই মামা, ভাড়া কত?</h1>
        <button type="button" className="lang" lang={lang === 'bn' ? 'en' : 'bn'} onClick={() => p.onLang(lang === 'bn' ? 'en' : 'bn')}>{lang === 'bn' ? 'English' : 'বাংলা'}</button>
      </header>
      <fieldset className="vehicles">
        <legend className="sr">{tr('Vehicle')}</legend>
        {(['rickshaw', 'tesla'] as const).map((v) => (
          <label key={v} className={v}>
            <input type="radio" name="vehicle" checked={p.vehicle === v} onChange={() => p.onVehicle(v)} />
            {p.pics && <img src={p.pics[v]} alt="" />}
            <span>{vehicleName(v)}</span>
          </label>
        ))}
      </fieldset>
      <div className="field from">
        <label htmlFor={!p.from && typing ? 'from' : undefined}>{tr('Start point')}</label>
        {p.from ? (
          <p className="chosen">
            <span><strong>{placeText(p.from.name)}</strong>{p.from.live && <small>{p.from.detail ?? tr('Live location')}</small>}</span>
            <button type="button" className="link" onClick={() => (p.onFrom(null), p.onPick('from'), setTyping(true))}>{tr('Change')}</button>
          </p>
        ) : (
          <>
            <button type="button" className="live" disabled={p.locating} onClick={p.onLocate}>{tr(p.locating ? 'Finding your location…' : 'Use my live location')}</button>
            {typing
              ? <PlaceSearch id="from" near={p.near} onFocus={() => p.onPick('from')} onPick={(d) => p.onFrom({ ...d, live: false })} />
              : <button type="button" className="link" onClick={() => (p.onPick('from'), setTyping(true))}>{tr('Choose another start point')}</button>}
          </>
        )}
      </div>
      <div className="field to">
        <label htmlFor={p.destination ? undefined : 'destination'}>{tr('Destination')}</label>
        {p.destination ? (
          <p className="chosen">
            <strong>{placeText(p.destination.name)}</strong>
            <button type="button" className="link" onClick={() => (p.onDestination(null), p.onPick('to'))}>{tr('Change')}</button>
          </p>
        ) : (
          <>
            <PlaceSearch id="destination" near={p.near} onFocus={() => p.onPick('to')} onPick={(d) => p.onDestination(d)} />
            <PlaceChips places={p.places} onPick={(d) => p.onDestination(d)} onClear={() => p.onPlaces({ recent: [] })} />
          </>
        )}
      </div>
      <div className="field agreed">
        <label htmlFor="agreed">{tr(p.agreed ? 'Your vara' : 'Average vara')} {(!p.suggestion || p.agreed === null) && <small>{tr(p.suggestion ? 'estimate' : 'optional')}</small>}</label>
        <span className="money">৳<input id="agreed" inputMode="numeric" maxLength={5} placeholder="0" value={p.agreed ?? p.suggestion?.fare ?? ''} onChange={(e) => p.onAgreed(e.target.value.replace(/\D/g, ''))} /></span>
        {p.suggestion && p.quote?.metres != null && (
          <p className="hint" role="status">
            {tr(p.quote.inDhaka ? 'Government vara {t}.' : 'Estimate from the Dhaka government vara {t}.', { t: takaRange(fareRange(p.quote.metres)) })}{' '}
            {p.suggestion.paid ? tr('Earlier riders usually paid {t} ({n} trips).', { t: taka(p.suggestion.paid.mid), n: p.suggestion.paid.count }) : tr('No earlier riders have shared their vara here yet.')}{' '}
            {tr('If you settle on a different vara, type it here.')}
          </p>
        )}
      </div>
        {p.destination && (
          <div className="chips">
            {(['home', 'work'] as const).map((k) => {
              const d = p.destination!
              const saved = p.places[k]?.at.join() === d.at.join()
              return <button type="button" key={k} aria-pressed={saved} onClick={() => p.onPlaces({ ...p.places, [k]: saved ? undefined : { name: d.name, at: d.at } })}>{tr(saved ? (k === 'home' ? 'Saved as Home' : 'Saved as Work') : k === 'home' ? 'Save as Home' : 'Save as Work')}</button>
            })}
          </div>
        )}
      {p.quote && <VaraGuide quote={p.quote} vehicle={p.vehicle} community={p.community} trips={p.trips} destination={p.destination} />}
      <div className="go">
        <p className="range" role="status">
          {p.quote?.metres != null
            ? <><span>{tr('Vara range')}</span><strong className="price">{takaRange(fareRange(p.quote.metres))}</strong></>
            : <span className="hint">{tr(p.quote ? 'Calculating the vara…' : 'Choose your start point and destination to see the vara range.')}</span>}
        </p>
        <button className="main" disabled={p.busy}>{tr(p.busy ? 'Getting ready…' : 'Start journey')}</button>
      </div>
      <div className="row">
        <button type="button" className="quiet" disabled={p.busy} onClick={p.onDemo}>{tr('Try a demo ride')}</button>
        {p.trips.length > 0 && <button type="button" className="quiet" onClick={p.onHistory}>{tr('My trips')} ({num(p.trips.length)})</button>}
      </div>
      <InstallApp />
    </form>
  )
}

const PAD = [['left', 'Turn left', 'M15 5 8 12l7 7'], ['right', 'Turn right', 'm9 5 7 7-7 7'], ['down', 'Brake or reverse', 'm5 9 7 7 7-7'], ['up', 'Go forward', 'm5 15 7-7 7 7']] as const

export function BellButton({ vehicle, onRing }: { vehicle: VehicleType; onRing(): void }) {
  return (
    <button className="bell" aria-label={tr(vehicle === 'tesla' ? 'Sound the horn' : 'Ring the bell')} onClick={onRing}>
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7M10 20.5a2.2 2.2 0 0 0 4 0" /></svg>
    </button>
  )
}

/** Hold-to-drive buttons. */
export function DrivePad({ onPress, onBell }: { onPress(k: keyof Controls, on: boolean): void; onBell: ReactNode }) {
  return (
    <div className="pad" role="group" aria-label={tr('Drive')}>
      {onBell}
      {PAD.map(([k, name, d]) => (
        <button
          key={k} className={k} aria-label={tr(name)} onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), onPress(k, true))}
          onPointerUp={() => onPress(k, false)} onPointerCancel={() => onPress(k, false)}
        >
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
        </button>
      ))}
    </div>
  )
}

export function RidePanel({ left, sharing, onShare, onStopShare, ride, routeLength, auto, pace, onAuto, onPace, onScreen, onEnd }: {
  left: number | null; sharing: Sharing; onShare(): { text: string; url: string } | null; onStopShare(): void
  ride: ActiveRide; routeLength: number | null; auto: boolean; pace: number
  onAuto(): void; onPace(n: number): void; onScreen(): void; onEnd(): void
}) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const { track, destination } = ride
  // Without a known destination the vara simply grows with the distance.
  const metered = !!track.path[0] && (!destination || inDhaka(track.path[0]))
  const goal = destination?.name ?? ride.goal
  const elapsed = (ride.demo ? (track.last?.t ?? ride.startedAt) : now) - ride.startedAt
  const straight = destination && track.last ? distanceM(track.last.at, destination.at) : null
  const progress = straight === null ? null : track.distance / (track.distance + (left ?? straight) || 1)
  return (
    <section>
      <header className="title">
        <h1>{goal ? tr('To {p}', { p: inText(placeText(goal)) }) : tr('On the way')}</h1>
        <p className="tag">{tr(ride.demo ? 'On screen' : 'Live GPS')}</p>
      </header>
      {progress !== null && (
        <div className="progress" role="progressbar" aria-label={tr('Journey')} aria-valuenow={Math.round(progress * 100)}>
          <i style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      <dl className="facts">
        <Fact label={tr('Travelled')} value={formatDistance(track.distance)} />
        <Fact label={tr('Time')} value={formatDuration(elapsed)} />
        <Fact label={tr('Speed')} value={`${num(Math.round(track.speed * 3.6))} ${tr('km/h')}`} />
        {metered && <Fact label={tr('Meter')} value={taka(meter(track.distance))} />}
      </dl>
      {left !== null && <p><strong>{tr('{d} left, about {t}', { d: formatDistance(left), t: minutes(left, ride.vehicle) })}</strong></p>}
      <p className="hint way">
        {[
          tr('From {p}', { p: inText(placeText(ride.from)) }),
          routeLength && tr('route is about {d}', { d: formatDistance(routeLength) }),
          ride.agreedFare ? tr('your vara {t}', { t: taka(ride.agreedFare) }) : ride.suggestedFare && tr('average vara {t}', { t: taka(ride.suggestedFare) }),
        ].filter(Boolean).join(', ')}
      </p>
      {ride.demo ? (
        <div className="drive">
          {destination && <button aria-pressed={auto} onClick={onAuto}>{tr(auto ? 'Auto drive on' : 'Auto drive')}</button>}
          <div role="group" aria-label={tr('Speed')}>
            {PACES.map((n) => <button key={n} aria-pressed={pace === n} onClick={() => onPace(n)}>{num(n)}×</button>)}
          </div>
          <p className="hint">{tr('Hold ▲ to go, ◀ ▶ to steer, ▼ to brake or reverse. Arrow keys work too.')}</p>
        </div>
      ) : (
        <p className="hint">{tr('The vehicle moves when you move. Keep this screen open.')} <button className="link" onClick={onScreen}>{tr('Drive on screen')}</button></p>
      )}
      <LiveShare demo={ride.demo} sharing={sharing} onStart={onShare} onStop={onStopShare} />
      <button className="main" onClick={onEnd}>{tr('End journey')}</button>
    </section>
  )
}

/** Remembers a rider who does not want to share varas. */
const tellOff = {
  get: () => {
    try {
      return localStorage.getItem('vara-koto-tell') === 'no'
    } catch {
      return false
    }
  },
  set: (off: boolean) => {
    try {
      localStorage.setItem('vara-koto-tell', off ? 'no' : 'yes')
    } catch {
      // only for this ride
    }
  },
}
const QUICK = [20, 30, 40, 50, 60, 80, 100, 150, 200, 250, 300, 400, 500]
/** Eight amounts to tap, around what this ride should cost. */
const quickFor = ({ low, high }: Range) =>
  [...new Set([low, high, ...QUICK])].sort((a, b) => Math.abs(a - (low + high) / 2) - Math.abs(b - (low + high) / 2)).slice(0, 8).sort((a, b) => a - b)

export function FarePanel({ community, ride, arrived, onSave, onBack, onDiscard }: {
  community: Community | null; ride: ActiveRide; arrived: boolean; onSave(fare: number, share: boolean): Promise<void>; onBack: (() => void) | null; onDiscard(): void
}) {
  const [fare, setFare] = useState(ride.agreedFare ? String(ride.agreedFare) : '')
  const [saving, setSaving] = useState(false)
  const [share, setShare] = useState(() => !tellOff.get())
  const { path, distance } = ride.track
  const range = fareRange(distance)
  const others = community && path.length > 1 ? paidFor(community, ride.vehicle, path[0], path[path.length - 1], distance) : null
  const verdict = verdictOf(Number(fare), ride.track.distance, ride.track.path[0])
  const canShare = !ride.demo && path.length > 1 && distance >= 200
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving || !Number(fare)) return
    setSaving(true)
    await onSave(Number(fare), canShare && share)
    setSaving(false)
  }
  return (
    <form onSubmit={submit}>
      <header className="title">
        <h1>{tr(arrived ? 'You have arrived' : 'Journey ended')}</h1>
      </header>
      <p className="hint">{tr('{d} in {t}', { d: formatDistance(ride.track.distance), t: formatDuration((ride.endedAt ?? 0) - ride.startedAt) })}</p>
      <section className="guide">
        <div className="row">
          <h2>{tr('Vara range for this ride')}</h2>
          <strong className="price">{takaRange(range)}</strong>
        </div>
        <p className="hint">{tr(path[0] && inDhaka(path[0]) ? 'From the Dhaka government e-rickshaw rate.' : 'An estimate from the Dhaka government rate. Vara here may be different.')}</p>
        {others && <p><strong>{tr(others.same === 'areas' ? 'People paid {t} between these areas' : 'People paid {t} for this distance', { t: takaRange(others.paid) })}</strong></p>}
      </section>
      <label htmlFor="fare" className="ask">{tr('How much vara did you pay?')}</label>
      <span className="money big">৳<input id="fare" inputMode="numeric" maxLength={5} placeholder="0" value={fare} onChange={(e) => setFare(e.target.value.replace(/\D/g, ''))} /></span>
      <div className="quick">
        {quickFor(range).map((n) => <button type="button" key={n} aria-pressed={fare === String(n)} onClick={() => setFare(String(n))}>{taka(n)}</button>)}
      </div>
      {verdict && <p className={`verdict ${verdict.diff > 0 ? 'over' : ''}`} role="status">{verdict.text}</p>}
      {canShare && (
        <label className="tick">
          <input type="checkbox" checked={share} onChange={(e) => (setShare(e.target.checked), tellOff.set(!e.target.checked))} />
          <span>{tr('Add it to the average vara for other riders')}<small>{tr('Only the area, distance, vehicle and month are sent, never your name or exact place.')}</small></span>
        </label>
      )}
      <button className="main" disabled={saving || !Number(fare)}>{tr('Save vara')}</button>
      <div className="row">
        {onBack && <button type="button" className="quiet" onClick={onBack}>{tr('Keep riding')}</button>}
        <button type="button" className="quiet" onClick={() => confirm(tr('Delete this journey without saving it?')) && onDiscard()}>{tr('Delete journey')}</button>
      </div>
    </form>
  )
}

const PART = ['রাত', 'ভোর', 'সকাল', 'দুপুর', 'বিকেল', 'সন্ধ্যা', 'রাত']
const when = (t: number) => {
  const d = new Date(t)
  if (lang !== 'bn') return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
  // Bangla names the part of the day where English has am and pm.
  const h = d.getHours()
  return `${d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'long' })}, ${PART[[4, 6, 12, 15, 18, 20].filter((x) => h >= x).length]} ${bnDigits(`${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`)}`
}

/** For a vara that was not shared when it was saved. */
function TellOthers({ trip, onTell }: { trip: Trip; onTell(): Promise<boolean> }) {
  const [state, setState] = useState<'ask' | 'busy' | 'failed'>('ask')
  if (!reportOf(trip)) return null
  if (trip.shared) return <p className="verdict" role="status">{tr('Thank you! Your vara will help other riders.')}</p>
  const tell = async () => {
    setState('busy')
    if (!(await onTell())) setState('failed')
  }
  return (
    <section className="guide">
      <h2>{tr('Help the next rider')}</h2>
      <p className="hint">{tr('Tell others you paid {t}. Only the area, distance, vehicle and month are sent, never your name or exact place.', { t: taka(trip.fare) })}</p>
      <button className="show" disabled={state === 'busy'} onClick={tell}>{tr(state === 'busy' ? 'Sending…' : 'Tell others')}</button>
      {state === 'failed' && <p role="status">{tr('It was not sent. Check your internet and try again.')}</p>}
    </section>
  )
}

function NewLane({ trip, onAdd }: { trip: Trip; onAdd(): Promise<boolean> }) {
  const [state, setState] = useState<'ask' | 'busy' | 'failed'>('ask')
  if (!trip.lanes?.length) return null
  if (trip.lanesShared) return <p className="verdict" role="status">{tr('Thank you! Everyone will see this lane once {n} riders agree.', { n: MIN_TRIPS })}</p>
  const add = async () => {
    setState('busy')
    if (!(await onAdd())) setState('failed')
  }
  return (
    <section className="guide lane" role="status">
      <h2>{tr('You found a lane that is not on the map!')}</h2>
      <p className="hint">{tr('It is {d} long and is drawn as a green dashed line. Add it so other riders can use it. Only this lane is sent, not where you started or ended.', { d: formatDistance(trip.lanes.reduce((s, l) => s + pathLength(l), 0)) })}</p>
      <button className="show" disabled={state === 'busy'} onClick={add}>{tr(state === 'busy' ? 'Sending…' : 'Add to the map')}</button>
      {state === 'failed' && <p>{tr('It was not sent. Check your internet and try again.')}</p>}
    </section>
  )
}

function Split({ fare }: { fare: number }) {
  const [people, setPeople] = useState(1)
  return (
    <div className="split">
      <span id="split">{people > 1 ? <><strong>{tr('{t} each', { t: taka(part(fare, people)) })}</strong> {tr('for {n} people', { n: people })}</> : tr('Split with friends')}</span>
      <div role="group" aria-labelledby="split">
        {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-pressed={people === n} onClick={() => setPeople(n)}>{num(n)}</button>)}
      </div>
    </div>
  )
}

export function SummaryPanel({ trip, pic, onNew, onHistory, onDelete, onTell, onAddLanes }: { onAddLanes(): Promise<boolean>; onTell(): Promise<boolean>; trip: Trip; pic?: string; onNew(): void; onHistory(): void; onDelete(): void }) {
  const verdict = verdictOf(trip.fare, trip.distance, trip.path[0])
  // Under 100 m a per-kilometre price says nothing useful.
  const perKm = trip.distance >= 100 ? taka(trip.fare / (trip.distance / 1000)) : '–'
  return (
    <section>
      <div className={`receipt ${trip.vehicle}`}>
        <div>
          <p>{vehicleName(trip.vehicle)}{trip.demo && `, ${inline('On screen')}`}</p>
          <h1>{taka(trip.fare)}</h1>
        </div>
        {pic && <img src={pic} alt="" />}
      </div>
      <ol className="ends">
        <li><small>{tr('Start')}</small>{placeText(trip.from)}</li>
        <li><small>{tr('End')}</small>{placeText(trip.to)}</li>
      </ol>
      <dl className="facts">
        <Fact label={tr('Distance')} value={formatDistance(trip.distance)} />
        <Fact label={tr('Time')} value={formatDuration(trip.durationMs)} />
        <Fact label={tr('Per km')} value={perKm} />
      </dl>
      {verdict && <p className={`verdict ${verdict.diff > 0 ? 'over' : ''}`}>{verdict.text}</p>}
      <p className="hint">{when(trip.startedAt)}</p>
      <Split fare={trip.fare} />
      <NewLane trip={trip} onAdd={onAddLanes} />
      <TellOthers trip={trip} onTell={onTell} />
      <SocialShare trip={trip} pic={pic} verdict={verdict?.text ?? ''} />
      <button className="second" onClick={onNew}>{tr('New journey')}</button>
      <div className="row">
        <button className="quiet" onClick={onHistory}>{tr('My trips')}</button>
        <button className="quiet" onClick={() => confirm(tr('Delete this trip?')) && onDelete()}>{tr('Delete trip')}</button>
      </div>
    </section>
  )
}

export function HistoryPanel({ trips, pics, onOpen, onBack }: { trips: Trip[]; pics: Pics; onOpen(t: Trip): void; onBack(): void }) {
  const real = trips.filter((t) => !t.demo)
  return (
    <section>
      <header className="title">
        <h1>{tr('My trips')}</h1>
        <button className="link" onClick={onBack}>{tr('New journey')}</button>
      </header>
      {real.length > 0 && (
        <p className="hint">
          {real.length === 1 ? tr('1 trip') : tr('{n} trips', { n: real.length })}, {formatDistance(real.reduce((s, t) => s + t.distance, 0))}, {tr('{t} paid', { t: taka(real.reduce((s, t) => s + t.fare, 0)) })}
          {real.length < trips.length && ` ${tr('(on-screen rides not counted)')}`}
        </p>
      )}
      {real.length > 0 && (
        <table className="months">
          <thead><tr><th scope="col">{tr('Month')}</th><th scope="col">{tr('Trips')}</th><th scope="col">{tr('Distance')}</th><th scope="col">{tr('Vara')}</th></tr></thead>
          <tbody>
            {byMonth(trips).slice(0, 6).map((m) => (
              <tr key={m.key}><th scope="row">{new Date(m.start).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', { month: 'short', year: 'numeric' })}</th><td>{num(m.trips)}</td><td>{formatDistance(m.metres)}</td><td>{taka(m.fare)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {!trips.length && <p className="hint">{tr('No trips yet. Finish a journey and it will appear here.')}</p>}
      <ul className="trips">
        {trips.map((t) => (
          <li key={t.id}>
            <button onClick={() => onOpen(t)}>
              {pics && <img src={pics[t.vehicle]} alt={vehicleName(t.vehicle)} />}
              <span>
                <strong>{placeText(t.from)} → {placeText(t.to)}</strong>
                <small>{when(t.startedAt)}, {formatDistance(t.distance)}{t.demo && `, ${inline('On screen')}`}</small>
              </span>
              <b>{taka(t.fare)}</b>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

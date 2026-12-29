import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { lang, tr, type Lang } from './lib/i18n'
import { KINDS, MAX_TEXT, type Kind } from './lib/problem'
import { sideBySide } from './lib/location'
import { sendProblem } from './lib/services'

/* The first-time guide, the privacy page and the problem report. They open over whatever the rider is doing. */

export type Help = 'tour' | 'privacy' | 'report'

/** A dialog that is there only while it is open. Esc, the back arrow of the dialog and Close all end it. */
function Over({ name, label, onClose, children }: { name: string; label: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => ref.current?.showModal(), [])
  return <dialog ref={ref} className={name} aria-label={label} onClose={onClose}>{children}</dialog>
}

const LangButton = ({ onLang }: { onLang(l: Lang): void }) => (
  <button type="button" className="lang" lang={lang === 'bn' ? 'en' : 'bn'} onClick={() => onLang(lang === 'bn' ? 'en' : 'bn')}>{lang === 'bn' ? 'English' : 'বাংলা'}</button>
)

const SEEN = 'vara-koto-tour'
export const tourSeen = () => {
  try {
    return localStorage.getItem(SEEN) !== null
  } catch {
    return true // it could not be remembered, so it would come back every time
  }
}
const markSeen = () => {
  try {
    localStorage.setItem(SEEN, 'seen')
  } catch {
    // nothing to do
  }
}

/** Points at the real parts of the first screen, one after the other. */
export function Tour({ onClose, onDemo, onLang }: { onClose(): void; onDemo(): void; onLang(l: Lang): void }) {
  const [step, setStep] = useState(0)
  const [hole, setHole] = useState<{ top: number; left: number; width: number; height: number } | null>(null)
  const next = useRef<HTMLButtonElement>(null)
  const steps: { on?: string; title: string; text: string }[] = [
    { title: tr('Welcome!'), text: tr('Know the vara before you get in, and watch your ride on a 3D street. This guide takes half a minute.') },
    { on: '.vehicles', title: tr('1. Choose your ride'), text: tr('Tap Rickshaw or Bangla Tesla.') },
    { on: '.field.from', title: tr('2. Where are you?'), text: tr('Tap “Use my live location”. When your phone asks for permission, tap Allow. You can also choose another start point.') },
    { on: '.field.to', title: tr('3. Where are you going?'), text: tr('Type the name of the place, tap it on the map, or paste a Google Maps link.') },
    { on: '.go', title: tr('4. See the vara and start'), text: tr('The usual vara shows here before you ride. Agree with mama, then tap “Start journey”.') },
    { title: tr('5. During the ride'), text: tr('Keep this screen open so that GPS works. “Share” lets family follow you, and “Emergency 999” calls for help. At the end, type the vara you paid.') },
  ]
  const { on, title, text } = steps[step]
  const last = step === steps.length - 1

  useLayoutEffect(() => {
    const el = on ? document.querySelector<HTMLElement>(`.sheet ${on}`) : null
    if (!el) return setHole(null)
    const measure = () => {
      const [r, s] = [el.getBoundingClientRect(), el.closest('.sheet')!.getBoundingClientRect()]
      const [top, bottom] = [Math.max(r.top - 6, s.top), Math.min(r.bottom + 6, innerHeight)]
      setHole({ top, left: r.left - 8, width: r.width + 16, height: Math.max(0, bottom - top) })
    }
    el.scrollIntoView({ block: 'center' })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      removeEventListener('resize', measure)
    }
  }, [on])
  useEffect(() => next.current?.focus({ preventScroll: true }), [step])

  const close = () => {
    markSeen()
    onClose()
  }
  // The card goes where there is more room: above or below what it talks about.
  const above = hole && hole.top > innerHeight - hole.top - hole.height
  // On a phone held sideways there is only room beside it.
  const beside = hole && innerHeight <= 480 && sideBySide()
  const place = !hole ? undefined : beside ? { left: hole.left + hole.width + 12, top: 12 } : above ? { bottom: innerHeight - hole.top + 12 } : { top: hole.top + hole.height + 12 }
  return (
    <Over name="tour" label={tr('How it works')} onClose={close}>
      {hole ? <i className="hole" style={hole} /> : <i className="dim" />}
      <div className={`card ${hole ? '' : 'middle'}`} style={place}>
        <div className="title">
          <h2>{title}</h2>
          {step === 0 && <LangButton onLang={onLang} />}
        </div>
        <p aria-live="polite">{text}</p>
        <div className="dots" aria-hidden="true">{steps.map((_, i) => <i key={i} className={i === step ? 'now' : ''} />)}</div>
        {last && <button type="button" className="second" onClick={() => (close(), onDemo())}>{tr('Try a demo ride')}</button>}
        <div className="row">
          {step ? <button type="button" className="link" onClick={() => setStep(step - 1)}>{tr('Back')}</button> : <button type="button" className="link" onClick={close}>{tr('Skip')}</button>}
          {step > 0 && !last && <button type="button" className="link" onClick={close}>{tr('Skip')}</button>}
          <button type="button" ref={next} className="main" onClick={() => (last ? close() : setStep(step + 1))}>{tr(last ? 'Got it' : 'Next')}</button>
        </div>
      </div>
    </Over>
  )
}

const KIND_NAMES: Record<Kind, string> = { place: 'Place not found', vara: 'Wrong vara', road: 'Map or road is wrong', gps: 'GPS or location', app: 'App is slow or stuck', other: 'Something else' }

/** What goes along with a report, so that a fault can be found. */
const about = () => ({ app: import.meta.url.split('/').pop()!.split('?')[0], device: `${navigator.userAgent.slice(0, 180)} ${screen.width}×${screen.height}`, lang })

export function ReportProblem({ onClose, onPrivacy }: { onClose(): void; onPrivacy(): void }) {
  const [kind, setKind] = useState<Kind | null>(draftKind)
  const [text, setText] = useState(draft)
  const [state, setState] = useState<'write' | 'busy' | 'sent' | 'failed' | 'many'>('write')
  const write = (s: string) => {
    draft = s
    setText(s)
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!kind || text.trim().length < 3 || state === 'busy') return
    setState('busy')
    const done = await sendProblem({ kind, text, ...about() })
    if (done === 'sent') [draft, draftKind] = ['', null]
    setState(done)
  }
  if (state === 'sent') {
    return (
      <Over name="page" label={tr('Report a problem')} onClose={onClose}>
        <section>
          <h1>{tr('Thank you!')}</h1>
          <p role="status">{tr('Your report was sent. It helps us make the app better for every rider.')}</p>
          <button type="button" className="main" autoFocus onClick={onClose}>{tr('Close')}</button>
        </section>
      </Over>
    )
  }
  return (
    <Over name="page" label={tr('Report a problem')} onClose={onClose}>
      <form onSubmit={submit}>
        <header className="title">
          <h1>{tr('Report a problem')}</h1>
          <button type="button" className="link" onClick={onClose}>{tr('Close')}</button>
        </header>
        <fieldset className="kinds">
          <legend>{tr('What went wrong?')}</legend>
          {KINDS.map((k) => (
            <label key={k}><input type="radio" name="kind" required checked={kind === k} onChange={() => setKind((draftKind = k))} />{tr(KIND_NAMES[k])}</label>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor="problem">{tr('Tell us what happened')}</label>
          <textarea id="problem" rows={4} required minLength={3} maxLength={MAX_TEXT} value={text} onChange={(e) => write(e.target.value)} placeholder={tr('For example: I typed “Mirpur 11 bazar” and it was not found.')} />
        </div>
        <p className="hint">{tr('We also get the app version, your phone or browser type and your language. Your location and trips are not sent. Please do not write phone numbers or other private details.')} <button type="button" className="link" onClick={onPrivacy}>{tr('Privacy')}</button></p>
        {state === 'failed' && <p className="verdict over" role="alert">{tr('It was not sent. Check your internet and try again.')}</p>}
        {state === 'many' && <p className="verdict over" role="alert">{tr('Too many reports at the moment. Please try again later.')}</p>}
        <button className="main" disabled={state === 'busy'}>{tr(state === 'busy' ? 'Sending…' : 'Send')}</button>
      </form>
    </Over>
  )
}
/** Kept until it is sent, so closing the form or losing the connection does not lose the text. */
let draft = ''
let draftKind: Kind | null = null

export function Privacy({ onClose, onErase, onLang, onReport }: { onClose(): void; onErase(): void; onLang(l: Lang): void; onReport(): void }) {
  return (
    <Over name="page" label={tr('Privacy')} onClose={onClose}>
      <article>
        <header className="title">
          <h1>{tr('Privacy')}</h1>
          <span><LangButton onLang={onLang} /> <button type="button" className="link" onClick={onClose}>{tr('Close')}</button></span>
        </header>
        <p>{tr('No account, no ads and no tracking. Your trips stay on your phone unless you share them.')}</p>

        <h2>{tr('Kept only on your phone')}</h2>
        <ul>
          <li>{tr('Your trips: the way you went, the time and the vara.')}</li>
          <li>{tr('Your Home, Work and recent places, and your choices such as language.')}</li>
        </ul>

        <h2>{tr('Your location')}</h2>
        <p>{tr('The app uses GPS only after you allow it. It finds your start point and follows your ride while this screen is open. You can take the permission back in your browser settings.')}</p>

        <h2>{tr('What the map services see')}</h2>
        <ul>
          <li>{tr('Place search (Photon and OpenStreetMap Nominatim): the words you type and roughly where you are, and the exact point when the app looks up the name of a place.')}</li>
          <li>{tr('Route (FOSSGIS and OSRM): your start point and destination.')}</li>
          <li>{tr('Map (OpenFreeMap): the part of the map you look at.')}</li>
          <li>{tr('Google: only if you open Google Maps from the app. If you paste a short Google Maps link, our server opens it to read the place.')}</li>
        </ul>
        <p>{tr('Like every website, these services and Netlify, which hosts this app, can see your internet (IP) address. They follow their own privacy rules.')}</p>

        <h2>{tr('What you can share')}</h2>
        <ul>
          <li><strong>{tr('Your vara')}</strong>{tr(': the vehicle, distance, vara, month and the two areas of about 1 km. No name and no exact place. You can turn it off with the tick box before you save.')}</li>
          <li><strong>{tr('A new lane')}</strong>{tr(': only the path of that lane, and only if you tap “Add to the map”.')}</li>
          <li><strong>{tr('Live location')}</strong>{tr(': starts only when you tap Share and pick an app. Anyone with the link can see where you are and where you are going. It ends when you stop sharing or end the journey, or two hours after the last update.')}</li>
          <li><strong>{tr('A trip on social media')}</strong>{tr(': the link holds the vara and distance, and the place names if you choose to show them.')}</li>
          <li><strong>{tr('A problem report')}</strong>{tr(': what you write, the app version, your phone or browser type and your language. Reports older than about six months are erased.')}</li>
        </ul>
        <p>{tr('Shared varas, lanes and reports carry no name. Each gets a secret code made from your internet address, only so that one person cannot send many fake ones. The key to these codes changes every month and the old one is erased. So we cannot tell which ones are yours, and cannot remove just yours later.')}</p>

        <h2>{tr('Erase your data')}</h2>
        <p>{tr('This removes your trips, saved places and choices from this phone. It cannot be undone.')}</p>
        <button type="button" className="second" onClick={() => confirm(tr('Erase all your trips and saved places from this phone?')) && onErase()}>{tr('Erase everything on this phone')}</button>

        <p className="hint">{tr('Questions about privacy?')} <button type="button" className="link" onClick={onReport}>{tr('Write to us')}</button></p>
        <p className="hint">{tr('Last changed: 29 December 2026')}</p>
      </article>
    </Over>
  )
}

/** The small links at the end of a screen. */
export const HelpLinks = ({ onHelp, all }: { onHelp(h: Help): void; all?: boolean }) => (
  <nav className="help" aria-label={tr('Help')}>
    {all && <button type="button" className="link" onClick={() => onHelp('tour')}>{tr('How it works')}</button>}
    <button type="button" className="link" onClick={() => onHelp('report')}>{tr('Report a problem')}</button>
    {all && <button type="button" className="link" onClick={() => onHelp('privacy')}>{tr('Privacy')}</button>}
  </nav>
)

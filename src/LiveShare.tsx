import { useRef, useState } from 'react'
import { APPS, AppFace } from './SocialShare'
import { sendText } from './lib/extras'
import { tr } from './lib/i18n'
import { isPhone } from './lib/location'

export type Sharing = 'off' | 'on' | 'failed'
const SHOWN = ['WhatsApp', 'Messenger', 'Facebook', 'imo', 'Telegram', 'Instagram', 'X', 'Viber']
const LIST = SHOWN.map((n) => APPS.find((a) => a.name === n)!)
const SHARE_ICON = 'M18 16a3 3 0 0 0-2.4 1.2l-6.7-3.9a3 3 0 0 0 0-2.6l6.7-3.9A3 3 0 1 0 15 5l.1.7-6.9 4a3 3 0 1 0 0 4.6l6.9 4A3 3 0 1 0 18 16'
const COPY_ICON = 'M8 3h11a2 2 0 0 1 2 2v11h-2V5H8zM5 7h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2'

/** One button. Sharing starts when the rider picks an app, not before. */
export function LiveShare({ sharing, demo, onStart, onStop }: { demo: boolean; sharing: Sharing; onStart(): { text: string; url: string } | null; onStop(): void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [said, setSaid] = useState('')
  const phone = isPhone()

  const begin = () => {
    const s = onStart()
    setSaid(s ? '' : tr('Waiting for your GPS position. Try again in a moment.'))
    return s
  }
  const copy = async (url: string, done: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setSaid(done)
    } catch {
      setSaid(url) // to copy by hand
    }
  }
  const pick = (name: string, link?: (u: string, t: string) => string, phoneOnly?: boolean) => {
    const s = begin()
    if (!s) return
    if (link && (phone || !phoneOnly)) {
      if (phoneOnly) location.href = link(s.url, s.text)
      else open(link(s.url, s.text), '_blank', 'noopener,noreferrer')
      return
    }
    // This app takes no messages from websites: hand it over through the phone's menu, or by copying.
    if (phone && 'share' in navigator) {
      setSaid(tr('Choose {a} in the menu.', { a: name }))
      void sendText(`${s.text}\n${s.url}`)
    } else void copy(s.url, tr('The link was copied. Open {a} and paste it.', { a: name }))
  }

  return (
    <div className="safety">
      <button type="button" className="share" onClick={() => (setSaid(''), dialog.current?.showModal())}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d={SHARE_ICON} /></svg>
        {tr(sharing === 'off' ? 'Share' : 'Sharing live')}
      </button>
      <a href="tel:999" aria-label={tr('Call 999, emergency')}>{tr('Emergency 999')}</a>
      {sharing !== 'off' && (
        <p className="hint" role="status">
          {tr(sharing === 'failed' ? 'Your position is not going out. Check your internet.' : 'People with the link can follow this journey until it ends.')}{' '}
          <button type="button" className="link" onClick={onStop}>{tr('Stop sharing')}</button>
        </p>
      )}
      <dialog ref={dialog} className="apps" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div className="social">
          <h2>{tr(demo ? 'Share this journey live' : 'Share your live location')}</h2>
          <p className="hint">{tr(demo ? 'Anyone with the link can follow this on-screen journey until it ends.' : 'Anyone with the link can see where you are until the journey ends. Send it only to people you trust.')}</p>
          <ul>
            {LIST.filter((a) => phone || a.name !== 'Viber').map((a) => <li key={a.name}><button type="button" onClick={() => pick(a.name, a.link, a.phone)}><AppFace app={a} /></button></li>)}
            {'share' in navigator && <li><button type="button" onClick={() => { const s = begin(); if (s) void sendText(`${s.text}\n${s.url}`) }}><AppFace app={{ name: tr('More'), icon: SHARE_ICON, color: '#45595f' }} /></button></li>}
            <li><button type="button" onClick={() => { const s = begin(); if (s) void copy(s.url, tr('The link was copied.')) }}><AppFace app={{ name: tr('Copy link'), icon: COPY_ICON, color: '#0e7c7b' }} /></button></li>
          </ul>
          <p className="hint" role="status">{said}</p>
          <button type="button" className="second" onClick={() => dialog.current?.close()}>{tr('Close')}</button>
        </div>
      </dialog>
    </div>
  )
}

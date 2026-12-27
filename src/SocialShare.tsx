import { useEffect, useMemo, useState } from 'react'
import { siFacebook, siInstagram, siMessenger, siSnapchat, siTelegram, siThreads, siTiktok, siViber, siWhatsapp, siX } from 'simple-icons'
import { lang, placeText, tr } from './lib/i18n'
import { isPhone } from './lib/location'
import { savePicture, sharePicture, tripPicture } from './lib/shareCard'
import type { Trip } from './lib/store'
import { tripLine, tripLink } from './lib/tripLink'

export interface App { name: string; icon?: string; color: string; dark?: boolean; mark?: string; phone?: boolean; link?(url: string, text: string): string }
const e = encodeURIComponent
/* With `link` the post opens ready written. The others take no posts from websites, only a picture. */
export const APPS: App[] = [
  { name: 'Facebook', icon: siFacebook.path, color: '#0866ff', link: (u) => `https://www.facebook.com/sharer/sharer.php?u=${e(u)}` },
  { name: 'Messenger', icon: siMessenger.path, color: '#0866ff', phone: true, link: (u) => `fb-messenger://share/?link=${e(u)}` },
  { name: 'WhatsApp', icon: siWhatsapp.path, color: '#128c4b', link: (u, t) => `https://wa.me/?text=${e(`${t}\n${u}`)}` },
  { name: 'Instagram', icon: siInstagram.path, color: '#d6005a' },
  { name: 'X', icon: siX.path, color: '#000000', link: (u, t) => `https://twitter.com/intent/tweet?text=${e(t)}&url=${e(u)}` },
  { name: 'TikTok', icon: siTiktok.path, color: '#000000' },
  { name: 'imo', mark: 'imo', color: '#0b6fd6' },
  { name: 'Telegram', icon: siTelegram.path, color: '#1c84b8', link: (u, t) => `https://t.me/share/url?url=${e(u)}&text=${e(t)}` },
  { name: 'LinkedIn', mark: 'in', color: '#0a66c2', link: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${e(u)}` },
  { name: 'Threads', icon: siThreads.path, color: '#000000', link: (u, t) => `https://www.threads.net/intent/post?text=${e(`${t}\n${u}`)}` },
  { name: 'Viber', icon: siViber.path, color: '#7360f2', phone: true, link: (u, t) => `viber://forward?text=${e(`${t}\n${u}`)}` },
  { name: 'Snapchat', icon: siSnapchat.path, color: '#fffc00', dark: true },
]

export function AppFace({ app: a }: { app: App }) {
  return (
    <>
      <i style={{ background: a.color, color: a.dark ? '#14282d' : '#fff' }}>{a.icon ? <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d={a.icon} /></svg> : a.mark}</i>
      {a.name}
    </>
  )
}

export function SocialShare({ trip, pic, verdict }: { trip: Trip; pic?: string; verdict: string }) {
  const [names, setNames] = useState(true)
  const [file, setFile] = useState<File | null | 'failed'>(null)
  const [said, setSaid] = useState('')
  const card = useMemo(() => ({
    vehicle: trip.vehicle, fare: trip.fare, metres: Math.round(trip.distance), demo: trip.demo, bn: lang === 'bn',
    ...(names ? { from: placeText(trip.from), to: placeText(trip.to) } : {}),
  }), [trip.id, names, lang])
  const [url, text] = [tripLink(card), `${tripLine(card)}\n${tr('Oi mama, vara koto?')}`]

  // Made ahead of time: phones only open their share menu straight after a tap.
  useEffect(() => {
    let gone = false
    setFile(null)
    tripPicture(trip, pic, verdict, names).then((f) => gone || setFile(f), () => gone || setFile('failed'))
    return () => void (gone = true)
  }, [trip.id, pic, verdict, names, lang])

  const picture = async (app?: string) => {
    if (!file || file === 'failed') return setSaid(tr('The picture could not be made on this device.'))
    if (isPhone()) {
      if (app) setSaid(tr('Choose {a} in the menu.', { a: app }))
      if ((await sharePicture(file, `${text}\n${url}`)) !== 'unsupported') return setSaid('')
    }
    savePicture(file)
    setSaid(app ? tr('The picture was saved to your downloads. Open {a} and post it.', { a: app }) : tr('The picture was saved to your downloads.'))
  }

  return (
    <section className="social">
      <h2>{tr('Share your journey')}</h2>
      <button className="main" disabled={!file} onClick={() => picture()}>{tr(file ? 'Share picture' : 'Making the picture…')}</button>
      <ul>
        {APPS.filter((a) => !a.phone || isPhone()).map((a) => {
          const face = <AppFace app={a} />
          return (
            <li key={a.name}>
              {a.link
                ? <a href={a.link(url, text)} target={a.phone ? undefined : '_blank'} rel="noopener noreferrer">{face}</a>
                : <button disabled={!file} onClick={() => picture(a.name)}>{face}</button>}
            </li>
          )
        })}
      </ul>
      <p className="hint" role="status">{said}</p>
      <label className="check"><input type="checkbox" checked={names} onChange={(ev) => setNames(ev.target.checked)} /> {tr('Show where I started and ended')}</label>
    </section>
  )
}

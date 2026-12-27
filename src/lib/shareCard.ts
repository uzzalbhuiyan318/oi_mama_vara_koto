import { formatDistance, formatDuration, taka, type LngLat } from './geo'
import { placeText, tr } from './i18n'
import type { Trip } from './store'
import { SITE } from './tripLink'

const [W, H] = [1080, 1350]

function drawPath(c: CanvasRenderingContext2D, path: LngLat[], x: number, y: number, w: number, h: number) {
  const k = Math.cos((path[0][1] * Math.PI) / 180)
  const pts = path.map(([a, b]) => [a * k, -b])
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])]
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const [dx, dy] = [Math.max(...xs) - x0, Math.max(...ys) - y0]
  const s = Math.min(w / (dx || 1e-9), h / (dy || 1e-9))
  const at = pts.map((p) => [x + (w - dx * s) / 2 + (p[0] - x0) * s, y + (h - dy * s) / 2 + (p[1] - y0) * s])
  c.lineJoin = c.lineCap = 'round'
  for (const [color, width] of [['#ffffff', 26], ['#d31a54', 14]] as const) {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    at.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)))
    c.stroke()
  }
  for (const [p, color] of [[at[0], '#0b6e6e'], [at[at.length - 1], '#d31a54']] as const) {
    c.fillStyle = color
    c.strokeStyle = '#fff'
    c.lineWidth = 8
    c.beginPath()
    c.arc(p[0], p[1], 20, 0, 7)
    c.fill()
    c.stroke()
  }
}

/** A picture of the trip, ready for Facebook, WhatsApp or Messenger. */
async function shareCard(trip: Trip, pic: string | undefined, verdict: string, names: boolean): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const c = canvas.getContext('2d')!
  await document.fonts.ready
  const title = "'Baloo Da 2', sans-serif"
  const body = "'Hind Siliguri', sans-serif"
  const text = (s: string, x: number, y: number, font: string, color: string, max = W - 144) => {
    c.font = font
    c.fillStyle = color
    while (s.length > 4 && c.measureText(s).width > max) s = `${s.replace(/…$/, '').slice(0, -1).trimEnd()}…`
    c.fillText(s, x, y)
  }
  c.fillStyle = trip.vehicle === 'tesla' ? '#ffe9a8' : '#cdeae6'
  c.fillRect(0, 0, W, H)
  // the fringe of a rickshaw hood
  c.fillStyle = '#ffc928'
  for (let x = 30; x < W + 30; x += 60) {
    c.beginPath()
    c.arc(x, 24, 28, 0, Math.PI)
    c.fill()
  }
  c.fillStyle = '#d31a54'
  c.fillRect(0, 0, W, 26)
  text('ওই মামা, ভাড়া কত?', 72, 150, `700 74px ${title}`, '#14282d')
  text(taka(trip.fare), 72, 370, `700 210px ${title}`, '#d31a54', 520)
  text(tr(trip.vehicle === 'tesla' ? 'Bangla Tesla' : 'Rickshaw') + (trip.demo ? `, ${tr('On screen').toLowerCase()}` : ''), 78, 440, `600 40px ${body}`, '#14282d', 480)
  if (pic) {
    const img = new Image()
    img.src = pic
    await img.decode()
    c.drawImage(img, 570, 170, 460, 345)
  }
  if (trip.path.length > 1) drawPath(c, trip.path, 110, 540, W - 220, 300)
  c.fillStyle = '#fff'
  c.fillRect(0, 900, W, H - 900)
  if (names) for (const [y, color, s] of [[975, '#0b6e6e', placeText(trip.from)], [1045, '#d31a54', placeText(trip.to)]] as const) {
    c.fillStyle = color
    c.beginPath()
    c.arc(88, y - 14, 14, 0, 7)
    c.fill()
    text(s, 124, y, `600 44px ${body}`, '#14282d', W - 196)
  }
  text(`${formatDistance(trip.distance)}   ${formatDuration(trip.durationMs)}`, 72, names ? 1140 : 1040, `700 58px ${title}`, '#14282d')
  if (verdict) text(verdict, 72, names ? 1205 : 1110, `600 38px ${body}`, '#0b6e6e')
  text(SITE, 72, 1296, `600 36px ${body}`, '#506268')
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('no picture'))), 'image/png'))
}

export const tripPicture = async (trip: Trip, pic: string | undefined, verdict: string, names: boolean) =>
  new File([await shareCard(trip, pic, verdict, names)], 'oi-mama-vara-koto.png', { type: 'image/png' })

/** Opens the phone's share menu, where the rider picks the app. */
export async function sharePicture(file: File, text: string): Promise<'shared' | 'cancelled' | 'unsupported'> {
  const data = { files: [file], text }
  if (!navigator.canShare?.(data)) return 'unsupported'
  try {
    await navigator.share(data)
    return 'shared'
  } catch (e) {
    return (e as Error).name === 'AbortError' ? 'cancelled' : 'unsupported'
  }
}

export function savePicture(file: File) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

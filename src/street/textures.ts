import * as T from 'three'

/*
 * Ground, bark, plaster and the day sky come from photos (public/street, CC0). Windows, shop fronts and leaves are
 * painted here on top of them. Everything is painted once at the start and again when the photos have arrived.
 */

type Draw = (c: CanvasRenderingContext2D, rnd: () => number, photo: Record<string, HTMLImageElement>) => void
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

const photos: Record<string, HTMLImageElement> = {}
const loading: Record<string, Promise<HTMLImageElement>> = {}
const load = (name: string) =>
  (loading[name] ??= new Promise((ok, fail) => {
    const i = new Image()
    i.onload = () => ok((photos[name] = i))
    i.onerror = () => (delete loading[name], fail(new Error(name)))
    i.src = `./street/${name}.jpg`
  }))

function paint(w: number, h: number, draw: Draw, { repeat = true, needs = [] as string[], data = false } = {}): T.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const c = cv.getContext('2d')!
  const go = () => draw(c, random(7), photos)
  go()
  const t = new T.CanvasTexture(cv)
  if (!data) t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping
  if (needs.some((n) => !photos[n])) {
    Promise.all(needs.map(load)).then(() => {
      go()
      t.needsUpdate = true
    }, () => {}) // without them the plain painting stays
  }
  return t
}

/** A photo as it is. `plain` is shown until it arrives. */
const photo = (name: string, plain: string, size = 1024, data = false) =>
  paint(size, size, (c, _r, p) => {
    c.fillStyle = plain
    c.fillRect(0, 0, size, size)
    if (p[name]) c.drawImage(p[name], 0, 0, size, size)
  }, { needs: [name], data })

export const earth = () => photo('earth', '#a5907a')
export const earthBumps = () => photo('earth-n', '#8080ff', 512, true)
export const grass = () => photo('grass', '#66702f')
export const bark = () => photo('bark', '#6f665a', 512)
export const roadBumps = () => photo('asphalt-n', '#8080ff', 512, true)

export const asphalt = () =>
  paint(1024, 1024, (c, rnd, p) => {
    c.fillStyle = '#6b6a68'
    c.fillRect(0, 0, 1024, 1024)
    if (p.asphalt) c.drawImage(p.asphalt, 0, 0, 1024, 1024)
    // Repairs: slightly darker squares with a sealed edge.
    for (let i = 0; i < 4; i++) {
      const [x, y, w, h] = [rnd() * 800, rnd() * 800, 70 + rnd() * 130, 60 + rnd() * 110]
      c.fillStyle = `rgba(38,38,40,${0.13 + rnd() * 0.12})`
      c.fillRect(x, y, w, h)
      c.strokeStyle = 'rgba(28,28,30,0.3)'
      c.lineWidth = 2
      c.strokeRect(x, y, w, h)
    }
    for (let i = 0; i < 7; i++) {
      let [x, y] = [rnd() * 1024, rnd() * 1024]
      const lean = (rnd() - 0.5) * 10
      c.strokeStyle = `rgba(30,30,32,${0.3 + rnd() * 0.3})`
      c.lineWidth = 0.8 + rnd()
      c.beginPath()
      c.moveTo(x, y)
      for (let k = 0; k < 26; k++) c.lineTo((x += lean + (rnd() - 0.5) * 14), (y += 3 + rnd() * 9))
      c.stroke()
    }
    // Oil and dust.
    for (let i = 0; i < 22; i++) {
      const [x, y, r] = [rnd() * 1024, rnd() * 1024, 20 + rnd() * 90]
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      const tone = rnd() < 0.4 ? '35,34,34' : '160,146,124'
      g.addColorStop(0, `rgba(${tone},0.17)`)
      g.addColorStop(1, `rgba(${tone},0)`)
      c.fillStyle = g
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
  }, { needs: ['asphalt'] })

/** Dust gathers along the edges of every Dhaka road: thick on one side, fading out towards the middle. */
export const dust = () =>
  paint(512, 128, (c, rnd) => {
    c.clearRect(0, 0, 512, 128)
    for (let i = 0; i < 1500; i++) {
      const y = 128 * (1 - Math.pow(rnd(), 1.9))
      const r = 3 + rnd() * 13
      const a = 0.1 * (y / 128)
      for (const x of [rnd() * 512]) for (const wrap of [-512, 0, 512]) {
        c.fillStyle = `rgba(${150 + rnd() * 20},${134 + rnd() * 18},${110 + rnd() * 16},${a})`
        c.beginPath()
        c.ellipse(x + wrap, y, r * 1.6, r * 0.6, 0, 0, 7)
        c.fill()
      }
    }
  })

/** Concrete paving slabs. */
export const slabs = () =>
  paint(512, 512, (c, rnd, p) => {
    c.fillStyle = '#9c968c'
    c.fillRect(0, 0, 512, 512)
    for (let y = 0; y < 8; y++) {
      for (let x = -1; x < 8; x++) {
        const v = 146 + rnd() * 26
        c.fillStyle = `rgb(${v},${v * 0.965},${v * 0.905})`
        c.fillRect(x * 64 + (y % 2) * 32 + 1.5, y * 64 + 1.5, 61, 61)
      }
    }
    wash(c, p.plaster, 0.75)
    stains(c, rnd, 26, 0.13)
  }, { needs: ['plaster'] })

export const kerb = () =>
  paint(256, 32, (c, rnd) => {
    for (let k = 0; k < 4; k++) {
      const v = 138 + rnd() * 22
      c.fillStyle = `rgb(${v},${v * 0.97},${v * 0.92})`
      c.fillRect(k * 64, 0, 64, 32)
      c.fillStyle = 'rgba(40,38,36,0.6)'
      c.fillRect(k * 64, 0, 1.5, 32)
    }
    stains(c, rnd, 8, 0.2)
  })

/** Puts the grain of real plaster over whatever is painted. */
function wash(c: CanvasRenderingContext2D, plaster: HTMLImageElement | undefined, strength: number) {
  if (!plaster) return
  c.save()
  c.globalCompositeOperation = 'multiply'
  c.globalAlpha = strength
  c.drawImage(plaster, 0, 0, c.canvas.width, c.canvas.height)
  c.restore()
}

function stains(c: CanvasRenderingContext2D, rnd: () => number, n: number, a: number) {
  const { width: w, height: h } = c.canvas
  for (let i = 0; i < n; i++) {
    const [x, y, r] = [rnd() * w, rnd() * h, 14 + rnd() * w * 0.09]
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(70,60,48,${a * rnd()})`)
    g.addColorStop(1, 'rgba(70,60,48,0)')
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
}

const S = 1024
const B = S / 4 // one bay or one floor: 3.3 m wide, 3.2 m high
/** What each window looks like, the same for the colour, the relief and the night lights. */
function windows(kind: Facade) {
  const rnd = random(kind === 'brick' ? 91 : kind === 'glass' ? 53 : 17)
  return Array.from({ length: 16 }, (_, i) => {
    const wide = rnd() < 0.35
    const w = wide ? 150 : 104
    return { x: (i % 4) * B + (B - w) / 2, y: Math.floor(i / 4) * B + 62, w, h: 118, open: rnd(), cloth: rnd(), ac: rnd() < 0.3, lit: rnd() < 0.42, tone: rnd() }
  })
}
export type Facade = 'plaster' | 'brick' | 'glass'

function brickwork(c: CanvasRenderingContext2D, rnd: () => number, line: string, tone: (v: number) => string) {
  c.fillStyle = line
  c.fillRect(0, 0, S, S)
  for (let y = 0, r = 0; y < S; y += 8, r++) {
    for (let x = r % 2 ? -10 : 0; x < S; x += 20.48) {
      c.fillStyle = tone(rnd())
      c.fillRect(x + 0.7, y + 0.8, 19, 6.4)
    }
  }
}

/** Four bays by four floors. Light parts take the building's own colour. */
export const facade = (kind: Facade) =>
  paint(S, S, (c, rnd, p) => {
    if (kind === 'brick') brickwork(c, rnd, '#b9aea2', (v) => `rgb(${176 + v * 46},${100 + v * 36},${78 + v * 28})`)
    else {
      c.fillStyle = kind === 'glass' ? '#e2e4e4' : '#f3f1ec'
      c.fillRect(0, 0, S, S)
    }
    wash(c, p.plaster, kind === 'glass' ? 0.4 : 1)
    // Soot and rain marks run down from every floor line and window sill.
    const streak = (x: number, y: number, w: number, h: number, a: number) => {
      const g = c.createLinearGradient(0, y, 0, y + h)
      g.addColorStop(0, `rgba(58,52,44,${a})`)
      g.addColorStop(1, 'rgba(58,52,44,0)')
      c.fillStyle = g
      c.fillRect(x, y, w, h)
    }
    if (kind !== 'glass') {
      for (let f = 0; f < 4; f++) for (let i = 0; i < 46; i++) streak(rnd() * S, f * B + 14, 1 + rnd() * 9, 30 + rnd() * 190, 0.03 + rnd() * 0.12)
      for (let f = 0; f < 4; f++) {
        c.fillStyle = kind === 'brick' ? '#a7a196' : '#dcd8cf'
        c.fillRect(0, f * B, S, 14) // the edge of the floor slab
        c.fillStyle = 'rgba(30,27,24,0.4)'
        c.fillRect(0, f * B + 14, S, 4)
      }
    }
    for (const q of windows(kind)) {
      if (kind === 'glass') {
        const [x, y] = [Math.round(q.x / B - 0.2) * B, q.y - 62]
        const g = c.createLinearGradient(x, y, x + B * 0.6, y + B)
        g.addColorStop(0, `hsl(203 ${20 + q.tone * 12}% ${62 + q.tone * 14}%)`)
        g.addColorStop(0.55, `hsl(205 24% ${40 + q.tone * 12}%)`)
        g.addColorStop(1, `hsl(207 26% ${29 + q.tone * 8}%)`)
        c.fillStyle = g
        c.fillRect(x + 5, y + 34, B - 10, B - 40)
        c.fillStyle = '#bfc4c5'
        c.fillRect(x + B / 2 - 2, y + 34, 4, B - 40)
        continue
      }
      // Sunshade above the window with its shadow, then a deep frame.
      c.fillStyle = 'rgba(25,22,20,0.42)'
      c.fillRect(q.x - 14, q.y - 9, q.w + 28, 24)
      c.fillStyle = kind === 'brick' ? '#aca69b' : '#e6e2d9'
      c.fillRect(q.x - 16, q.y - 20, q.w + 32, 12)
      c.fillStyle = '#55504a'
      c.fillRect(q.x - 4, q.y - 4, q.w + 8, q.h + 8)
      const g = c.createLinearGradient(q.x, q.y, q.x + q.w * 0.5, q.y + q.h)
      g.addColorStop(0, `hsl(205 14% ${30 + q.tone * 22}%)`)
      g.addColorStop(0.5, `hsl(205 14% ${17 + q.tone * 10}%)`)
      g.addColorStop(1, '#14181b')
      c.fillStyle = g
      c.fillRect(q.x, q.y, q.w, q.h)
      if (q.cloth < 0.55) {
        c.fillStyle = ['#8c5c55', '#6d7f74', '#a58f63', '#66728c', '#94866f'][Math.floor(q.cloth * 9)]
        const w = q.w * (0.2 + q.open * 0.35)
        c.fillRect(q.x, q.y, w, q.h)
        for (let k = 0; k < w; k += 7) {
          c.fillStyle = `rgba(0,0,0,${0.12 + (k % 2) * 0.1})`
          c.fillRect(q.x + k, q.y, 3, q.h)
        }
      }
      c.fillStyle = 'rgba(0,0,0,0.38)'
      c.fillRect(q.x, q.y, q.w, 13) // shadow of the sunshade on the glass
      // Iron grille, as on nearly every window in Dhaka.
      c.fillStyle = q.tone > 0.5 ? '#d9d6ce' : '#3c3a37'
      for (let x = q.x + 7; x < q.x + q.w; x += 13) c.fillRect(x, q.y, 1.8, q.h)
      for (const y of [0.25, 0.5, 0.75]) c.fillRect(q.x, q.y + q.h * y, q.w, 2)
      c.fillStyle = '#cfcac0'
      c.fillRect(q.x + q.w / 2 - 2.5, q.y, 5, q.h)
      c.fillRect(q.x - 8, q.y + q.h + 2, q.w + 16, 7)
      for (let i = 0; i < 5; i++) streak(q.x - 6 + rnd() * q.w, q.y + q.h + 9, 2 + rnd() * 6, 14 + rnd() * 36, 0.28)
      if (q.ac) {
        const [x, y] = [q.x + q.w + 14 > (Math.floor(q.x / B) + 1) * B - 48 ? q.x + q.w - 40 : q.x + q.w + 10, q.y + 82]
        c.fillStyle = 'rgba(0,0,0,0.35)'
        c.fillRect(x + 3, y + 4, 46, 34)
        c.fillStyle = '#d3d2cc'
        c.fillRect(x, y, 46, 32)
        c.strokeStyle = '#77787a'
        c.lineWidth = 1.4
        for (let r = 3; r < 14; r += 3) {
          c.beginPath()
          c.arc(x + 17, y + 16, r, 0, 7)
          c.stroke()
        }
        streak(x + 8, y + 32, 6, 60, 0.35)
      }
    }
    if (kind !== 'glass') {
      // One rainwater pipe.
      c.fillStyle = '#8b8780'
      c.fillRect(9, 0, 7, S)
      c.fillStyle = 'rgba(0,0,0,0.3)'
      c.fillRect(16, 0, 3, S)
    }
  }, { needs: ['plaster'] })

/** Relief of the same wall: light is out, dark is in. */
export const facadeRelief = (kind: Facade) =>
  paint(S / 2, S / 2, (c, rnd) => {
    c.save()
    c.scale(0.5, 0.5)
    if (kind === 'brick') brickwork(c, rnd, '#777777', (v) => `rgb(${138 + v * 14},${138 + v * 14},${138 + v * 14})`)
    else {
      c.fillStyle = '#909090'
      c.fillRect(0, 0, S, S)
    }
    c.fillStyle = '#d8d8d8'
    if (kind !== 'glass') for (let f = 0; f < 4; f++) c.fillRect(0, f * B, S, 14)
    if (kind !== 'glass') {
      for (const q of windows(kind)) {
        c.fillStyle = '#ffffff'
        c.fillRect(q.x - 16, q.y - 20, q.w + 32, 12)
        c.fillStyle = '#303030'
        c.fillRect(q.x, q.y, q.w, q.h)
      }
    }
    c.restore()
  }, { data: true })

/** Windows with the light on, black elsewhere. Lines up with `facade`. */
export const litWindows = (kind: Facade) =>
  paint(256, 256, (c) => {
    c.fillStyle = '#000000'
    c.fillRect(0, 0, 256, 256)
    for (const q of windows(kind)) {
      if (!q.lit) continue
      c.fillStyle = ['#e8b468', '#ffd9a0', '#f0bd74', '#cfdcf0'][Math.floor(q.tone * 4)]
      if (kind === 'glass') c.fillRect(Math.round(q.x / B - 0.2) * 64 + 2, (q.y - 62) / 4 + 9, 60, 54)
      else c.fillRect(q.x / 4, q.y / 4, q.w / 4, q.h / 4)
    }
  })

const BAY = 256
/** Ground floor with shops: shutters, dark interiors and awnings. Boards carry no names, so nobody mistakes one for a real shop. */
export const shops = () =>
  paint(BAY * 8, BAY, (c, rnd, p) => {
    const boards = ['#7d2b32', '#1f5f63', '#a6812f', '#2d4a78', '#8a4a2a', '#2f6244', '#53406f', '#6e6a61']
    for (let i = 0; i < 8; i++) {
      const x = i * BAY
      c.fillStyle = '#cfc8ba'
      c.fillRect(x, 0, BAY, BAY)
      if (i % 3 === 1) shutter(c, x + 14, 70, BAY - 28, BAY - 78, i % 2 ? [112, 118, 120] : [84, 104, 112])
      else {
        const g = c.createLinearGradient(0, 70, 0, BAY)
        g.addColorStop(0, '#15130f')
        g.addColorStop(0.5, '#3a3024')
        g.addColorStop(1, '#211b14')
        c.fillStyle = g
        c.fillRect(x + 12, 70, BAY - 24, BAY - 74)
        for (let r = 0; r < 5; r++) {
          const y = 92 + r * 27
          for (let k = x + 18; k < x + BAY - 24;) {
            const [w, h] = [5 + rnd() * 13, 9 + rnd() * 13]
            c.fillStyle = `hsl(${rnd() * 360} ${18 + rnd() * 34}% ${24 + rnd() * 30}%)`
            c.fillRect(k, y + 22 - h, w, h)
            k += w + 1 + rnd() * 4
          }
          c.fillStyle = '#5b4a35'
          c.fillRect(x + 14, y + 22, BAY - 28, 3)
        }
        c.fillStyle = '#75624a'
        c.fillRect(x + 12, 218, BAY - 24, 38)
        c.fillStyle = 'rgba(0,0,0,0.5)'
        c.fillRect(x + 12, 70, BAY - 24, 26)
      }
      // Signboard: a printed panel with a picture side and blurred lettering.
      const g = c.createLinearGradient(0, 8, 0, 54)
      g.addColorStop(0, boards[i])
      g.addColorStop(1, '#2a2622')
      c.fillStyle = boards[i]
      c.fillRect(x + 6, 6, BAY - 12, 50)
      c.globalAlpha = 0.35
      c.fillStyle = g
      c.fillRect(x + 6, 6, BAY - 12, 50)
      c.globalAlpha = 1
      c.save()
      c.filter = 'blur(1.6px)'
      c.fillStyle = 'rgba(245,238,220,0.85)'
      for (let k = x + 62; k < x + BAY - 40;) {
        const w = 8 + rnd() * 26
        c.fillRect(k, 18, w, 4)
        for (let q = 0; q < w; q += 7) c.fillRect(k + q, 20, 3, 9 + rnd() * 8)
        k += w + 7
      }
      c.fillStyle = 'rgba(255,255,255,0.55)'
      c.fillRect(x + 66, 43, BAY - 120, 3)
      c.fillStyle = `hsl(${rnd() * 360} 35% 55%)`
      c.fillRect(x + 14, 13, 34, 36)
      c.restore()
      // Tin awning and its shadow.
      c.fillStyle = 'rgba(0,0,0,0.45)'
      c.fillRect(x + 6, 72, BAY - 12, 9)
      c.fillStyle = '#8d8a83'
      c.fillRect(x + 3, 58, BAY - 6, 13)
      for (let k = 0; k < BAY - 8; k += 6) {
        c.fillStyle = 'rgba(0,0,0,0.2)'
        c.fillRect(x + 4 + k, 58, 2, 13)
      }
    }
    wash(c, p.plaster, 0.55)
    stains(c, rnd, 60, 0.26)
  }, { needs: ['plaster'] })

function shutter(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, [r, g, b]: number[]) {
  c.fillStyle = `rgb(${r},${g},${b})`
  c.fillRect(x, y, w, h)
  for (let k = 0; k < h; k += 7) {
    c.fillStyle = 'rgba(255,255,255,0.13)'
    c.fillRect(x, y + k, w, 2)
    c.fillStyle = 'rgba(0,0,0,0.25)'
    c.fillRect(x, y + k + 4.5, w, 2)
  }
}

/** Ground floor of a house: boundary wall, car gate, small windows. */
export const homes = () =>
  paint(BAY * 8, BAY, (c, rnd, p) => {
    for (let i = 0; i < 8; i++) {
      const x = i * BAY
      const v = 206 + rnd() * 22
      c.fillStyle = `rgb(${v},${v * 0.975},${v * 0.93})`
      c.fillRect(x, 0, BAY, BAY)
      if (i % 4 === 1) {
        // Steel gate.
        const tone = ['#3d4a45', '#5a3a30'][(i >> 2) % 2]
        c.fillStyle = 'rgba(0,0,0,0.5)'
        c.fillRect(x + 18, 40, BAY - 36, BAY - 40)
        c.fillStyle = tone
        c.fillRect(x + 22, 62, BAY - 44, BAY - 66)
        for (let k = x + 28; k < x + BAY - 26; k += 13) {
          c.fillStyle = 'rgba(255,255,255,0.12)'
          c.fillRect(k, 62, 3, BAY - 66)
          c.fillStyle = 'rgba(0,0,0,0.28)'
          c.fillRect(k + 3, 62, 3, BAY - 66)
        }
        c.fillStyle = 'rgba(0,0,0,0.5)'
        c.fillRect(x + BAY / 2 - 1, 62, 3, BAY - 66)
        c.fillRect(x + 22, 150, BAY - 44, 4)
      } else if (i % 4 === 3) {
        c.fillStyle = '#4c4640'
        c.fillRect(x + 66, 70, 124, 92)
        c.fillStyle = '#1b2023'
        c.fillRect(x + 71, 75, 114, 82)
        c.fillStyle = '#b9b5ab'
        for (let k = 0; k < 114; k += 12) c.fillRect(x + 73 + k, 75, 2, 82)
        c.fillStyle = 'rgba(0,0,0,0.4)'
        c.fillRect(x + 60, 58, 136, 14)
      } else if (i % 4 === 2) {
        c.fillStyle = 'rgba(0,0,0,0.1)'
        c.fillRect(x + 20, 90, BAY - 40, 3)
      }
    }
    // Damp rises from the ground.
    const g = c.createLinearGradient(0, BAY - 80, 0, BAY)
    g.addColorStop(0, 'rgba(82,76,60,0)')
    g.addColorStop(1, 'rgba(82,76,60,0.55)')
    c.fillStyle = g
    c.fillRect(0, BAY - 80, BAY * 8, 80)
    wash(c, p.plaster, 1)
    stains(c, rnd, 90, 0.24)
  }, { needs: ['plaster'] })

/** Flat concrete: roofs, balconies, pillars. */
export const concrete = () =>
  paint(512, 512, (c, rnd, p) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, 512, 512)
    wash(c, p.plaster, 1)
    stains(c, rnd, 40, 0.3)
  }, { needs: ['plaster'] })

/** A spray of leaves with a clear background. */
export const leaves = () =>
  paint(512, 512, (c, rnd) => {
    c.clearRect(0, 0, 512, 512)
    c.strokeStyle = '#4a4030'
    for (let i = 0; i < 9; i++) {
      const a = rnd() * 7
      c.lineWidth = 2 + rnd() * 2
      c.beginPath()
      c.moveTo(256, 256)
      c.quadraticCurveTo(256 + Math.cos(a) * 100, 256 + Math.sin(a) * 70, 256 + Math.cos(a) * 200, 256 + Math.sin(a) * 200)
      c.stroke()
    }
    for (let i = 0; i < 950; i++) {
      const [a, r] = [rnd() * Math.PI * 2, Math.sqrt(rnd()) * 226 * (0.78 + 0.22 * Math.sin(i))]
      c.save()
      c.translate(256 + Math.cos(a) * r, 256 + Math.sin(a) * r)
      c.rotate(rnd() * 7)
      const [l, light] = [11 + rnd() * 10, (i / 950) * 17 + rnd() * 9]
      c.fillStyle = `hsl(${82 + rnd() * 26} ${30 + rnd() * 18}% ${17 + light}%)`
      c.beginPath()
      c.ellipse(0, 0, l, l * 0.4, 0, 0, 7)
      c.fill()
      c.strokeStyle = 'rgba(220,230,170,0.16)'
      c.lineWidth = 1
      c.beginPath()
      c.moveTo(-l, 0)
      c.lineTo(l, 0)
      c.stroke()
      c.restore()
    }
  }, { repeat: false })

/** A soft round glow for street lamps. */
export const glow = () =>
  paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#ffcf85')
    g.addColorStop(0.35, '#80602f')
    g.addColorStop(1, '#000000')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  }, { repeat: false })

/* Skies cover the upper half of the globe: the bottom row is the horizon. */
export const nightSky = () =>
  paint(2048, 512, (c, rnd) => {
    const g = c.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, '#070b18')
    g.addColorStop(0.6, '#141c30')
    g.addColorStop(1, '#2a2f3f') // the glow of the city
    c.fillStyle = g
    c.fillRect(0, 0, 2048, 512)
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(255,255,255,${0.12 + rnd() * 0.5})`
      c.beginPath()
      c.arc(rnd() * 2048, rnd() * 380, 0.6 + rnd() * 0.6, 0, 7)
      c.fill()
    }
    c.fillStyle = '#f4efd9'
    c.beginPath()
    c.arc(1229, 250, 13, 0, 7)
    c.fill()
  }, { repeat: false })

/** A flat layer of cloud seen from below, so it crowds together towards the horizon. Thick parts are dark. */
const cloudSky = (thick: number[], thin: number[], haze: number[], cover: number) =>
  paint(1024, 256, (c) => {
    const at = (x: number, y: number) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
      return s - Math.floor(s)
    }
    const noise = (x: number, y: number) => {
      const [i, j] = [Math.floor(x), Math.floor(y)]
      const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t))
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
    }
    const [w, h] = [512, 128]
    const small = document.createElement('canvas')
    small.width = w
    small.height = h
    const d = small.getContext('2d')!
    const img = d.createImageData(w, h)
    for (let y = 0; y < h; y++) {
      const up = ((h - y) / h) * (Math.PI / 2)
      const far = Math.cos(up) / (Math.sin(up) + 0.14)
      const fade = Math.min(1, Math.max(0, up * 3.2 - 0.12))
      for (let x = 0; x < w; x++) {
        const turn = (x / w) * Math.PI * 2
        const [px, py] = [Math.cos(turn) * far * 1.7 + 40, Math.sin(turn) * far * 1.7 + 40]
        let [n, size, amp] = [0, 1, 0.5]
        for (let o = 0; o < 5; o++, size *= 2.1, amp *= 0.5) n += noise(px * size, py * size) * amp
        const k = Math.min(1, Math.max(0, (n - 0.5) * 2.6 + cover))
        for (let q = 0; q < 3; q++) img.data[(y * w + x) * 4 + q] = haze[q] + (thin[q] + (thick[q] - thin[q]) * k - haze[q]) * fade
        img.data[(y * w + x) * 4 + 3] = 255
      }
    }
    d.putImageData(img, 0, 0)
    c.imageSmoothingQuality = 'high'
    c.drawImage(small, 0, 0, 1024, 256)
  }, { repeat: false })

export const cloudySky = () => cloudSky([134, 143, 151], [226, 230, 232], [188, 195, 198], 0.42)
export const rainSky = () => cloudSky([84, 93, 101], [158, 167, 172], [163, 171, 173], 0.6)

/** An uneven patch of standing water. */
export const puddle = () =>
  paint(128, 128, (c, rnd) => {
    c.clearRect(0, 0, 128, 128)
    c.filter = 'blur(3px)'
    c.fillStyle = '#ffffff'
    for (let i = 0; i < 16; i++) {
      const [a, r] = [rnd() * 7, rnd() * 34]
      c.beginPath()
      c.ellipse(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 9 + rnd() * 15, 7 + rnd() * 11, rnd() * 3, 0, 7)
      c.fill()
    }
  }, { repeat: false })

export const sky = (ready: () => void) => {
  const t = paint(3072, 768, (c, _r, p) => {
    const g = c.createLinearGradient(0, 0, 0, 768)
    g.addColorStop(0, '#6c92af')
    g.addColorStop(0.8, HAZE)
    c.fillStyle = g
    c.fillRect(0, 0, 3072, 768)
    if (p.sky) c.drawImage(p.sky, 0, 0)
  }, { repeat: false, needs: ['sky'] })
  void load('sky').then(ready, () => {})
  return t
}

export const HAZE = '#d6dbdc'

/** Green roadside board carrying a real place name from the map. */
export function board(name: string): { texture: T.CanvasTexture; ratio: number } {
  const text = name.length > 28 ? `${name.slice(0, 27)}…` : name
  const font = "600 44px 'Hind Siliguri', sans-serif"
  const m = document.createElement('canvas').getContext('2d')!
  m.font = font
  const w = Math.ceil(m.measureText(text).width) + 56
  const texture = paint(w, 84, (c) => {
    c.fillStyle = '#ffffff'
    c.beginPath()
    c.roundRect(0, 0, w, 84, 14)
    c.fill()
    c.fillStyle = '#0b6e4f'
    c.beginPath()
    c.roundRect(5, 5, w - 10, 74, 10)
    c.fill()
    c.fillStyle = '#ffffff'
    c.font = font
    c.textBaseline = 'middle'
    c.fillText(text, 28, 45)
  }, { repeat: false })
  return { texture, ratio: w / 84 }
}

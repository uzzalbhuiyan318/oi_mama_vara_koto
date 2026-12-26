import * as T from 'three'

/* Every texture is painted here in code, so there are no image files to download or license. */

function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true): T.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  draw(cv.getContext('2d')!)
  const t = new T.CanvasTexture(cv)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}

let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

function speckle(c: CanvasRenderingContext2D, n: number, colors: string[], size: number) {
  const { width: w, height: h } = c.canvas
  for (let i = 0; i < n; i++) {
    c.fillStyle = colors[Math.floor(rnd() * colors.length)]
    c.fillRect(rnd() * w, rnd() * h, size * (0.5 + rnd()), size * (0.5 + rnd()))
  }
}

export const asphalt = () =>
  paint(512, 512, (c) => {
    c.fillStyle = '#70757b'
    c.fillRect(0, 0, 512, 512)
    speckle(c, 5000, ['#7b8086', '#666b71', '#767b80', '#6c7177'], 4)
    for (let i = 0; i < 5; i++) {
      c.fillStyle = 'rgba(62,66,72,0.35)'
      c.fillRect(rnd() * 440, rnd() * 440, 40 + rnd() * 60, 30 + rnd() * 50)
    }
    c.strokeStyle = 'rgba(45,48,53,0.75)'
    c.lineWidth = 1.6
    for (let i = 0; i < 9; i++) {
      let [x, y] = [rnd() * 512, rnd() * 512]
      c.beginPath()
      c.moveTo(x, y)
      for (let k = 0; k < 5; k++) c.lineTo((x += (rnd() - 0.5) * 50), (y += rnd() * 26))
      c.stroke()
    }
  })

export const bricks = () =>
  paint(256, 256, (c) => {
    c.fillStyle = '#8d6a5c'
    c.fillRect(0, 0, 256, 256)
    const tones = ['#b8674d', '#a95a44', '#c17a5e', '#9c5341', '#b5705a']
    for (let r = 0; r < 8; r++) {
      for (let k = -1; k < 4; k++) {
        c.fillStyle = tones[Math.floor(rnd() * tones.length)]
        c.fillRect(k * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28)
      }
    }
  })

export const kerb = () =>
  paint(64, 8, (c) => {
    c.fillStyle = '#20242a'
    c.fillRect(0, 0, 64, 8)
    c.fillStyle = '#f7c52b'
    c.fillRect(0, 0, 32, 8)
  })

/** Four bays by four floors of windows. White areas take the building's own colour. */
export function facade(kind: 'plaster' | 'brick' | 'glass') {
  return paint(512, 512, (c) => {
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, 512, 512)
    if (kind === 'brick') {
      for (let y = 0; y < 512; y += 8) {
        for (let x = -16; x < 512; x += 24) {
          c.fillStyle = `rgba(90,30,20,${0.05 + rnd() * 0.16})`
          c.fillRect(x + ((y / 8) % 2) * 12, y, 23, 7)
        }
      }
    }
    for (let f = 0; f < 4; f++) {
      for (let b = 0; b < 4; b++) {
        const [x, y] = [b * 128, f * 128]
        if (kind === 'glass') {
          c.fillStyle = ['#6fa9bd', '#83bccd', '#5f98ae', '#93c8d4'][Math.floor(rnd() * 4)]
          c.fillRect(x + 4, y + 8, 120, 100)
          c.fillStyle = 'rgba(255,255,255,0.28)'
          c.beginPath()
          c.moveTo(x + 20, y + 108); c.lineTo(x + 70, y + 8); c.lineTo(x + 96, y + 8); c.lineTo(x + 46, y + 108)
          c.fill()
          continue
        }
        c.fillStyle = 'rgba(0,0,0,0.16)'
        c.fillRect(x, y + 120, 128, 8)
        c.fillStyle = '#e9e4da'
        c.fillRect(x + 28, y + 26, 72, 72)
        c.fillStyle = ['#2f4550', '#3b5662', '#28383f', '#4b6470'][Math.floor(rnd() * 4)]
        c.fillRect(x + 33, y + 31, 62, 62)
        if (rnd() < 0.4) {
          c.fillStyle = ['#d98a9b', '#8fb7a3', '#e2c069', '#9aa7cf'][Math.floor(rnd() * 4)]
          c.fillRect(x + 33, y + 31, 22, 62)
        }
        c.fillStyle = '#e9e4da'
        for (let k = 1; k < 5; k++) c.fillRect(x + 33 + k * 12.4, y + 31, 2, 62) // window grille
        c.fillRect(x + 33, y + 60, 62, 3)
        c.fillStyle = 'rgba(0,0,0,0.28)'
        c.fillRect(x + 24, y + 98, 80, 5)
        if (rnd() < 0.22) {
          c.fillStyle = '#dfe3e4'
          c.fillRect(x + 66, y + 100, 32, 20)
          c.fillStyle = '#8b9498'
          c.fillRect(x + 71, y + 104, 14, 12)
        }
      }
    }
  })
}

/** Ground floor: shutters and awnings. No readable names, so nobody mistakes one for a real shop. */
export const shops = () =>
  paint(1024, 128, (c) => {
    const signs = ['#d31a54', '#0f8f8c', '#ffc928', '#2f62b5', '#e06a2c', '#2f8f5b', '#7a4fb0', '#c4322b']
    for (let i = 0; i < 8; i++) {
      const x = i * 128
      c.fillStyle = '#d8d0c2'
      c.fillRect(x, 0, 128, 128)
      if (i % 3 === 1) {
        c.fillStyle = '#93a0a4'
        c.fillRect(x + 8, 40, 112, 88)
        c.fillStyle = 'rgba(0,0,0,0.16)'
        for (let y = 44; y < 128; y += 7) c.fillRect(x + 8, y, 112, 2)
      } else {
        c.fillStyle = '#33291f'
        c.fillRect(x + 8, 40, 112, 88)
        for (let r = 0; r < 3; r++) {
          for (let k = 0; k < 9; k++) {
            c.fillStyle = signs[Math.floor(rnd() * 8)]
            c.fillRect(x + 13 + k * 12, 56 + r * 22, 9, 13)
          }
        }
        c.fillStyle = '#8a6a48'
        c.fillRect(x + 8, 112, 112, 16)
      }
      c.fillStyle = signs[i]
      c.fillRect(x + 4, 8, 120, 26)
      for (let k = 0; k < 12; k++) {
        c.fillStyle = k % 2 ? '#ffffff' : signs[(i + 3) % 8]
        c.fillRect(x + 4 + k * 10, 34, 10, 9)
      }
    }
  })

/** Windows with the light on, black elsewhere. Lines up with `facade`. */
export const litWindows = (kind: 'plaster' | 'brick' | 'glass') =>
  paint(256, 256, (c) => {
    c.fillStyle = '#000000'
    c.fillRect(0, 0, 256, 256)
    for (let f = 0; f < 4; f++) {
      for (let b = 0; b < 4; b++) {
        if (rnd() > 0.45) continue
        c.fillStyle = ['#ffd58a', '#ffe6b0', '#ffc46b', '#dfeaff'][Math.floor(rnd() * 4)]
        if (kind === 'glass') c.fillRect(b * 64 + 2, f * 64 + 4, 60, 50)
        else c.fillRect(b * 64 + 17, f * 64 + 16, 30, 30)
      }
    }
  })

/** A soft round glow for street lamps. */
export const glow = () =>
  paint(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#ffcf85')
    g.addColorStop(0.35, '#80602f')
    g.addColorStop(1, '#000000')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  }, false)

export const nightSky = () =>
  paint(1024, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#060b1c')
    g.addColorStop(0.6, '#101a33')
    g.addColorStop(1, '#18233a')
    c.fillStyle = g
    c.fillRect(0, 0, 1024, 256)
    c.fillStyle = '#18233a'
    c.fillRect(0, 256, 1024, 256)
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`
      c.beginPath()
      c.arc(rnd() * 1024, rnd() * 215, 0.35 + rnd() * 0.3, 0, Math.PI * 2)
      c.fill()
    }
    c.fillStyle = '#f4efd9'
    c.beginPath()
    c.arc(560, 120, 11, 0, Math.PI * 2)
    c.fill()
  }, false)

export const rainSky = () =>
  paint(16, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128)
    g.addColorStop(0, '#5f6d75')
    g.addColorStop(1, '#98a5aa')
    c.fillStyle = g
    c.fillRect(0, 0, 16, 256)
    c.fillStyle = '#98a5aa'
    c.fillRect(0, 128, 16, 128)
  }, false)

export const sky = () =>
  paint(1024, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, '#3f8fd0')
    g.addColorStop(0.65, '#8cc4e6')
    g.addColorStop(1, HAZE)
    c.fillStyle = g
    c.fillRect(0, 0, 1024, 256)
    c.fillStyle = HAZE
    c.fillRect(0, 256, 1024, 256)
    for (let i = 0; i < 34; i++) {
      const [x, y, s] = [rnd() * 1024, 90 + rnd() * 125, 9 + rnd() * 17]
      for (let k = 0; k < 9; k++) {
        const [px, py, r] = [x + (rnd() - 0.5) * s * 5, y + (rnd() - 0.6) * s, s * (0.5 + rnd() * 0.7)]
        for (const wrap of [-1024, 0, 1024]) {
          const f = c.createRadialGradient(px + wrap, py, 0, px + wrap, py, r)
          f.addColorStop(0, 'rgba(255,255,255,0.75)')
          f.addColorStop(1, 'rgba(255,255,255,0)')
          c.fillStyle = f
          c.fillRect(px + wrap - r, py - r, r * 2, r * 2)
        }
      }
    }
  }, false)

export const HAZE = '#d3e4e6'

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
  }, false)
  return { texture, ratio: w / 84 }
}

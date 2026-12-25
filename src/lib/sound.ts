import type { VehicleType } from './geo'

let ctx: AudioContext | null = null

/** A rickshaw's "kring kring", or the Tesla's horn, made on the spot so there is nothing to download. */
export function ring(kind: VehicleType) {
  try {
    ctx ??= new AudioContext()
    void ctx.resume()
  } catch {
    return
  }
  const t0 = ctx.currentTime + 0.01
  const tone = (hz: number, at: number, len: number, gain: number, type: OscillatorType) => {
    const [o, g] = [ctx!.createOscillator(), ctx!.createGain()]
    o.type = type
    o.frequency.value = hz
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(gain, at + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0005, at + len)
    o.connect(g).connect(ctx!.destination)
    o.start(at)
    o.stop(at + len)
  }
  if (kind === 'tesla') {
    for (const at of [0, 0.24]) for (const hz of [415, 523]) tone(hz, t0 + at, 0.2, 0.09, 'sawtooth')
    return
  }
  // The clapper strikes many times in a turn of the lever.
  for (const turn of [0, 0.42]) for (let i = 0; i < 6; i++) for (const [hz, g] of [[2350, 0.1], [3720, 0.06], [5480, 0.03]]) tone(hz, t0 + turn + i * 0.048, 0.38, g, 'sine')
}

/* How anyone on the road gets past somebody slower: look for room, check who is coming, go round, and come back to the lane. */

/** Another vehicle as seen from mine. `ahead` and `side` are metres from my middle and from the middle of my lane (right is +); `v` is along my way, negative when oncoming. */
export interface Near { ahead: number; side: number; v: number; half: number; wide: number }
export interface Me {
  v: number
  want: number // speed on a free road
  push: number // speed while passing
  now: number // where I am now, measured like `side`
  left: number // room to the left of my lane
  right: number
  half: number
  wide: number
}

const CLEAR = 0.4

/** The fastest that is safe when driving at `side`, or −1 when that spot must not be taken. */
function speedAt(side: number, me: Me, others: Near[]): number {
  const moving = Math.abs(side - me.now) > 0.35
  let speed = Math.abs(side) < 0.05 ? me.want : me.push
  for (const o of others) {
    const gap = Math.abs(o.ahead) - me.half - o.half
    const between = (o.side - me.now) * (o.side - side) < 0
    const coming = o.ahead <= 0 && o.v > me.v + 0.5 && gap < (o.v - me.v) * 2.5
    if (moving && between && (gap < 0.8 || coming)) return -1 // somebody is right beside me on that side, or about to be
    if (Math.abs(o.side - side) >= (me.wide + o.wide + CLEAR) * 0.98) continue
    if (o.ahead <= 0) {
      if (moving && (gap < 1 || coming)) return -1 // do not cut in
      continue
    }
    if (o.v < -0.3) {
      if (moving && Math.abs(side) > 0.05 && gap / (Math.max(me.v, 1.5) - o.v) < 5) return -1
      speed = Math.min(speed, Math.max(0, (gap - 2) * 0.4))
    } else {
      if (moving && gap < 0) return -1
      speed = Math.min(speed, Math.max(0, Math.max(0, o.v) * Math.min(1, Math.max(0, gap)) + (gap - 1.4) * 0.4))
    }
  }
  return speed
}

/** Where to drive across the road, and how fast. 0 is my own lane. */
export function plan(me: Me, others: Near[]): { side: number; speed: number } {
  const spots = [0]
  const home = speedAt(0, me, others)
  if (home >= me.want - 0.2) return { side: 0, speed: home }
  for (const o of others) {
    if (o.ahead > 45 || o.ahead < -12) continue
    const room = me.wide + o.wide + CLEAR
    for (const s of [o.side - room, o.side + room]) if (s >= -me.left && s <= me.right) spots.push(s)
  }
  let best = { side: me.now, speed: Math.max(0, speedAt(me.now, me, others)), score: -Infinity }
  for (const side of spots) {
    const speed = speedAt(side, me, others)
    if (speed < 0) continue
    // Going round costs a little, so nobody weaves about for nothing.
    const score = speed - Math.abs(side) * 0.22 - Math.abs(side - me.now) * 0.1
    if (score > best.score) best = { side, speed, score }
  }
  return { side: best.side, speed: Math.min(best.speed, Math.max(0, speedAt(me.now, { ...me, want: me.push }, others) + 0.6)) }
}

/** The speed that keeps me off whoever is in front, without changing lane. */
export const behind = (me: Me, others: Near[]) => Math.max(0, speedAt(me.now, { ...me, want: me.push }, others))

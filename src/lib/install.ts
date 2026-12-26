interface InstallEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let waiting: InstallEvent | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((f) => f())

// The browser offers this once, often before the page is drawn, so listen from the very start.
globalThis.addEventListener?.('beforeinstallprompt', (e) => {
  e.preventDefault()
  waiting = e as InstallEvent
  tell()
})
globalThis.addEventListener?.('appinstalled', () => {
  waiting = null
  tell()
})

const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
/** iPhones have no install button for websites; the rider has to use the share menu. */
const iphone = () => /iPhone|iPad/.test(navigator.userAgent)

export const installState = (): 'button' | 'iphone' | null => (installed() ? null : waiting ? 'button' : iphone() ? 'iphone' : null)
export const onInstallChange = (f: () => void) => {
  listeners.add(f)
  return () => void listeners.delete(f)
}
export async function install() {
  const e = waiting
  waiting = null // it can be used only once
  await e?.prompt()
  tell()
}

import { createRoot } from 'react-dom/client'
import '@fontsource/baloo-da-2/600.css'
import '@fontsource/baloo-da-2/700.css'
import '@fontsource/hind-siliguri/400.css'
import '@fontsource/hind-siliguri/600.css'
import './styles.css'
import { lang } from './lib/i18n'
import './lib/install'
import { App } from './App'

document.documentElement.lang = lang
createRoot(document.getElementById('root')!).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {})

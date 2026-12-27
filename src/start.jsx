import { createRoot } from 'react-dom/client'
import Root from './Root.jsx'
import { SettingsProvider } from './hooks/useSettings.jsx'
import { PlayerProvider } from './hooks/usePlayer.jsx'
import { AuthProvider } from './hooks/useAuth.jsx'
import { FeaturesProvider } from './hooks/useFeatures.jsx'
import { CALLBACK_PATH, completeSpotifyLogin } from './services/spotify.js'
import { isNative } from './native.js'
import { isFestive } from './festive.js'
import './styles/global.css'
import './styles/forecast.css'
import './styles/weathermap.css'
import './styles/animations.css'
import './styles/account.css'
import './styles/feedback.css'
import './styles/festive.css'
import './styles/skyhaze.css'
import './styles/cards.css'
import './styles/music.css'
import './styles/water.css'

/** Called by main.jsx when this version was chosen. */
export function start() {
  // Christmas icon on the browser tab (website only; the normal icon is back after 6 Jan).
  if (isFestive()) {
    const icon = document.querySelector('link[rel="icon"]')
    if (icon) { icon.href = '/xmas/tab-icon.png?v=2' }
  }

  // Android app: back button, outside links, Spotify login return (never loaded on the website).
  if (isNative) import('./nativeSetup.js').then((m) => m.setupNative())

  // Back from Spotify's login page: finish the login first, then open on the Music page.
  const fromSpotify = window.location.pathname === CALLBACK_PATH
  const boot = fromSpotify
    ? completeSpotifyLogin().then((r) => { if (r?.error) sessionStorage.setItem('spotifyLoginError', r.error) }).catch(() => {})
    : Promise.resolve()

  boot.then(() => createRoot(document.getElementById('root')).render(
    <SettingsProvider>
      <AuthProvider>
        <FeaturesProvider>
          <PlayerProvider>
            <Root initialView={fromSpotify ? 'music' : 'home'} />
          </PlayerProvider>
        </FeaturesProvider>
      </AuthProvider>
    </SettingsProvider>,
  ))

  // Installable app: register the service worker in production builds only (dev keeps hot reload clean).
  // Not in the Android app: its files are already on the phone.
  if (import.meta.env.PROD && !isNative && 'serviceWorker' in navigator) {
    const register = () => { navigator.serviceWorker.register('/sw.js').catch(() => {}) }
    if (document.readyState === 'complete') register(); else window.addEventListener('load', register)
  }
}

// Android app only (loaded from main.jsx when isNative): things a browser does for free that the app must
// do itself. Never loaded on the website.
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { APP_SPOTIFY_CALLBACK } from './native.js'
import { completeSpotifyLogin } from './services/spotify.js'
import { navigate } from './utils/route.jsx'

export function setupNative() {
  // CSS hook: the top bar clears the status bar (styles/global.css, html.native).
  document.documentElement.classList.add('native')

  // Spotify login finished in the browser tab → Spotify opens eutopia://spotify-callback?code=…
  const onLink = (url) => {
    if (!url?.startsWith(APP_SPOTIFY_CALLBACK)) return
    Browser.close().catch(() => {})
    completeSpotifyLogin(url)
      .then((r) => { if (r?.error) window.dispatchEvent(new CustomEvent('eutopia:spotify-login-error', { detail: r.error })) })
      .catch(() => {})
  }
  App.addListener('appUrlOpen', ({ url }) => onLink(url))
  App.getLaunchUrl().then((r) => onLink(r?.url)).catch(() => {}) // app was closed while the tab was open

  // Back button: the open page handles it first (App.jsx: back to Home), then page history, then the
  // app goes to the background like other Android apps.
  App.addListener('backButton', () => {
    const e = new CustomEvent('eutopia:back', { cancelable: true })
    if (!window.dispatchEvent(e)) return
    if (window.location.pathname !== '/') window.history.back()
    else App.minimizeApp()
  })

  // Links: other websites open in the phone's browser; our own pages (Terms, Privacy) open inside the app.
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]')
    if (!a || e.defaultPrevented) return
    const url = new URL(a.href, window.location.href)
    if (!/^https?:$/.test(url.protocol)) return
    e.preventDefault()
    if (url.origin === window.location.origin) navigate(url.pathname + url.hash)
    else Browser.open({ url: url.href }).catch(() => {})
  }, true)
}

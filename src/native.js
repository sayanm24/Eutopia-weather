// Android app (Capacitor) vs. website. The app ships the same build; everything app-specific is guarded by
// `isNative`, so the website behaves exactly as before.
//
// In the app the page is served from https://localhost inside the phone, which has no /api server, so
// /api/* calls go to the live website (keys stay on its server; it answers the app with CORS headers).
import { Capacitor, registerPlugin } from '@capacitor/core'

export const isNative = Capacitor.isNativePlatform()
export const SITE_URL = (import.meta.env.VITE_SITE_URL || 'https://eutopia-weather.vercel.app').replace(/\/+$/, '')

/** `/api/...` on the website; the live site's `/api/...` in the app. */
export const apiUrl = (path) => (isNative ? SITE_URL + path : path)

/** Spotify sends the app back here after login (registered in AndroidManifest.xml and the Spotify dashboard). */
export const APP_SPOTIFY_CALLBACK = 'eutopia://spotify-callback'

/** Android app only: wakes the Spotify app silently (android/app/.../SpotifyRemotePlugin.java). */
export const SpotifyRemote = isNative ? registerPlugin('SpotifyRemote') : null

/** Android app only: weather alerts (SkyAlertsPlugin.java): state, ask, token, forget, show, settings. */
export const SkyAlerts = isNative ? registerPlugin('SkyAlerts') : null

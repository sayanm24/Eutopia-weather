// Spotify for listeners with Premium: their own login (OAuth Authorization Code + PKCE — no client secret,
// tokens stay on this device), catalogue search, and playback either in this browser (Web Playback SDK,
// desktop) or on the listener's Spotify app (Spotify Connect, phones — keeps playing with the screen off).
//
// Spotify Development Mode (2026): GET /me no longer says whether an account is Premium, so Premium is
// detected when playback is refused (SDK account_error / 403 PREMIUM_REQUIRED). Search returns ≤ 10
// results per request, so a mix pages through a few requests.

import { APP_SPOTIFY_CALLBACK, isNative } from '../native.js'

const AUTH = 'https://accounts.spotify.com'
const API = 'https://api.spotify.com/v1'
const SCOPES = 'streaming user-read-private user-read-email user-read-playback-state user-modify-playback-state user-library-modify user-top-read'
const TOKEN_KEY = 'eutopia.spotify'
const PENDING_KEY = 'eutopia.spotify.pending'
export const CALLBACK_PATH = '/spotify/callback'

export class SpotifyError extends Error {
  constructor(message, { status = 0, reason = '' } = {}) { super(message); this.status = status; this.reason = reason }
}

// The app gets the login back through its own link (eutopia://spotify-callback), the website through a page.
const redirectUri = () => (isNative ? APP_SPOTIFY_CALLBACK : `${window.location.origin}${CALLBACK_PATH}`)
// In the app the login happens in a browser tab while the app waits, so the pending login is kept in
// localStorage (survives Android restarting the app in the background); the website keeps it per tab.
const pendingStore = () => (isNative ? localStorage : sessionStorage)
const read = (k, store = localStorage) => { try { return JSON.parse(store.getItem(k)) } catch { return null } }
const write = (k, v, store = localStorage) => { try { v == null ? store.removeItem(k) : store.setItem(k, JSON.stringify(v)) } catch { /* storage blocked */ } }

let session = read(TOKEN_KEY) // { clientId, access, refresh, expiresAt, name }
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn(session))
export const onSpotifySession = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
export const spotifySession = () => session
export const isSpotifyConnected = () => Boolean(session?.refresh)

// ── Login ──
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const randomString = (n) => b64url(crypto.getRandomValues(new Uint8Array(n))).slice(0, n)

/** Sends the browser to Spotify's consent page. `returnTo` is restored after the callback. */
export async function connectSpotify(clientId, returnTo = 'music') {
  if (!isNative && !window.isSecureContext) throw new SpotifyError('Spotify login needs HTTPS (or http://127.0.0.1 during development).')
  // Spotify rejects "localhost" redirect URIs; only the loopback IP is allowed for development.
  if (!isNative && window.location.hostname === 'localhost') {
    throw new SpotifyError(`Spotify doesn’t accept “localhost”. Open ${window.location.href.replace('//localhost', '//127.0.0.1')} and connect from there.`)
  }
  const verifier = randomString(64)
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  const state = randomString(16)
  write(PENDING_KEY, { verifier, state, clientId, returnTo }, pendingStore())
  const q = new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: redirectUri(), scope: SCOPES,
    code_challenge_method: 'S256', code_challenge: challenge, state,
  })
  const url = `${AUTH}/authorize?${q}`
  if (isNative) {
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url }) // comes back via eutopia://spotify-callback (native/setup.js)
  } else {
    window.location.assign(url)
  }
}

async function tokenRequest(body) {
  const res = await fetch(`${AUTH}/api/token`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body),
  }).catch(() => null)
  if (!res) throw new SpotifyError('Could not reach Spotify.')
  const d = await res.json().catch(() => ({}))
  if (!res.ok) throw new SpotifyError(d.error_description || 'Spotify login failed.', { status: res.status, reason: d.error })
  return d
}

/**
 * Website: call once at startup. On /spotify/callback it swaps the code for tokens, cleans the URL and
 * returns { returnTo } (or { error }); elsewhere it returns null.
 * App: called with the eutopia://spotify-callback?... link Spotify opened the app with (native/setup.js).
 */
export async function completeSpotifyLogin(appLink = null) {
  if (!appLink && window.location.pathname !== CALLBACK_PATH) return null
  const params = new URL(appLink || window.location.href).searchParams
  const pending = read(PENDING_KEY, pendingStore())
  write(PENDING_KEY, null, pendingStore())
  if (!appLink) window.history.replaceState(null, '', '/')
  if (params.get('error')) return { error: params.get('error') === 'access_denied' ? 'Spotify login was cancelled.' : 'Spotify login failed.', returnTo: pending?.returnTo }
  if (!pending || params.get('state') !== pending.state || !params.get('code')) return { error: 'Spotify login expired. Please try again.', returnTo: pending?.returnTo }
  try {
    const d = await tokenRequest({
      grant_type: 'authorization_code', code: params.get('code'), redirect_uri: redirectUri(),
      client_id: pending.clientId, code_verifier: pending.verifier,
    })
    session = { clientId: pending.clientId, access: d.access_token, refresh: d.refresh_token, expiresAt: Date.now() + d.expires_in * 1000 }
    write(TOKEN_KEY, session)
    const me = await spotifyApi('/me').catch(() => null)
    if (me) { session = { ...session, name: me.display_name || me.id }; write(TOKEN_KEY, session) }
    emit()
    return { returnTo: pending.returnTo }
  } catch (err) {
    return { error: err.message, returnTo: pending.returnTo }
  }
}

export function disconnectSpotify() {
  session = null
  write(TOKEN_KEY, null)
  write(TOP_KEY, null)
  emit()
}

let refreshing = null
export async function spotifyToken() {
  if (!session?.refresh) throw new SpotifyError('Not connected to Spotify.', { status: 401 })
  if (session.access && Date.now() < session.expiresAt - 60e3) return session.access
  refreshing ||= tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refresh, client_id: session.clientId })
    .then((d) => {
      session = { ...session, access: d.access_token, refresh: d.refresh_token || session.refresh, expiresAt: Date.now() + d.expires_in * 1000 }
      write(TOKEN_KEY, session)
      return session.access
    })
    .catch((err) => { if (err.status === 400) disconnectSpotify(); throw err })
    .finally(() => { refreshing = null })
  return refreshing
}

// ── Web API ──
export async function spotifyApi(path, { method = 'GET', body, signal, retry = true } = {}) {
  const token = await spotifyToken()
  const res = await fetch(`${API}${path}`, {
    method, signal,
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }).catch((err) => { if (err.name === 'AbortError') throw err; return null })
  if (!res) throw new SpotifyError('Could not reach Spotify.')
  if (res.status === 401 && retry) { session = { ...session, expiresAt: 0 }; return spotifyApi(path, { method, body, signal, retry: false }) }
  if (res.status === 204 || res.status === 202) return null
  const d = await res.json().catch(() => null)
  if (!res.ok) {
    // 403 "Restriction violated" = the command doesn't fit the player's state (resume while already playing,
    // pause while paused). Not an account problem.
    const reason = d?.error?.reason || (res.status === 403 && /restriction/i.test(d?.error?.message || '') ? 'RESTRICTED' : '')
    const message = reason === 'PREMIUM_REQUIRED' ? 'Spotify playback needs a Premium account.'
      : reason === 'NO_ACTIVE_DEVICE' ? 'Open the Spotify app on this device, then tap play again.'
        : res.status === 404 && /device/i.test(d?.error?.message || '') ? 'Your Spotify app went to sleep. Open Spotify on this phone, then tap play again.'
        : res.status === 429 ? 'Spotify is busy. Try again in a moment.'
          : reason === 'RESTRICTED' ? 'Spotify was already in that state.'
          : res.status === 403 ? 'Spotify refused this request. Your account may not be added to this app yet.'
            : d?.error?.message || `Spotify responded ${res.status}`
    throw new SpotifyError(message, { status: res.status, reason })
  }
  return d
}

const toTrack = (t) => ({
  id: `sp:${t.id}`, source: 'spotify', uri: t.uri,
  title: t.name, artist: (t.artists || []).map((a) => a.name).join(', ') || 'Unknown artist', album: t.album?.name || '',
  artwork: t.album?.images?.[0]?.url || '', artworkSmall: (t.album?.images || []).at(-2)?.url || t.album?.images?.[0]?.url || '',
  duration: Math.round((t.duration_ms || 0) / 1000), tags: [], lang: null,
  pageUrl: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
})

const searchCache = new Map()
/** Track search, `pages` × 10 results (Spotify's 2026 per-request maximum). Cached for the session. */
export async function searchSpotify(q, { pages = 2, offset = 0, signal } = {}) {
  const key = `${q}|${pages}|${offset}`
  if (searchCache.has(key)) return searchCache.get(key)
  const results = await Promise.all(Array.from({ length: pages }, (_, i) => spotifyApi(
    `/search?${new URLSearchParams({ q, type: 'track', limit: '10', offset: String(offset + i * 10), market: 'from_token' })}`, { signal },
  ).catch((err) => { if (i === 0) throw err; return null })))
  const seen = new Set()
  const tracks = results.flatMap((d) => d?.tracks?.items || []).filter((t) => t?.id && t.is_playable !== false && !seen.has(t.id) && seen.add(t.id)).map(toTrack)
  searchCache.set(key, tracks)
  return tracks
}

const TOP_KEY = 'eutopia.spotify.top'
/**
 * The listener's top artists of the last ~4 weeks (names only), cached 6 h on this device. null when not
 * connected or the login predates the `user-top-read` permission (they reconnect once to grant it).
 */
export async function spotifyTopArtists() {
  if (!isSpotifyConnected()) return null
  const cached = read(TOP_KEY)
  if (cached?.at > Date.now() - 6 * 3600e3) return cached.names
  try {
    const d = await spotifyApi('/me/top/artists?time_range=short_term&limit=10')
    let names = (d?.items || []).map((a) => a.name)
    if (!names.length) {
      const m = await spotifyApi('/me/top/artists?time_range=medium_term&limit=10')
      names = (m?.items || []).map((a) => a.name)
    }
    write(TOP_KEY, { at: Date.now(), names })
    return names
  } catch {
    return null
  }
}

export const saveToSpotifyLibrary =(uri) => spotifyApi('/me/library', { method: 'PUT', body: { uris: [uri] } })

// ── Playback ──
/** The Web Playback SDK runs on desktop browsers only; phones hand playback to the Spotify app. */
export const browserPlaybackSupported = () => !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && Boolean(window.isSecureContext)

let sdkPromise = null
export function loadSpotifySdk() {
  if (window.Spotify?.Player) return Promise.resolve(window.Spotify)
  sdkPromise ||= new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve(window.Spotify)
    const s = document.createElement('script')
    s.src = 'https://sdk.scdn.co/spotify-player.js'
    s.async = true
    s.onerror = () => { sdkPromise = null; reject(new SpotifyError('The Spotify player failed to load.')) }
    document.head.appendChild(s)
  })
  return sdkPromise
}

/** A device to play on when the browser can't: the active one, else this phone's app, else any. */
export async function pickConnectDevice() {
  const d = await spotifyApi('/me/player/devices')
  const devices = (d?.devices || []).filter((x) => !x.is_restricted)
  const device = devices.find((x) => x.is_active) || devices.find((x) => x.type === 'Smartphone') || devices[0]
  if (!device) throw new SpotifyError('Open the Spotify app on this phone, then tap play again.', { reason: 'NO_ACTIVE_DEVICE' })
  return device
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** Moves playback to a device without starting it: wakes a Spotify app that is listed but idle in the background. */
export const spotifyTransfer = (deviceId) => spotifyApi('/me/player', { method: 'PUT', body: { device_ids: [deviceId], play: false } })

/**
 * Plays `uris` on the listener's Spotify app (phones). A backgrounded app is often listed but asleep, and
 * Spotify answers play with 404 "Device not found": transfer playback to wake it, re-read the list (Android
 * may have restarted the app under a new id) and try once more. Resolves to the device used.
 */
export async function connectPlay(uris, position = 0) {
  let device = await pickConnectDevice()
  try {
    await spotifyPlay(device.id, uris, position)
  } catch (err) {
    if (err.status !== 404) throw err
    await spotifyTransfer(device.id).catch(() => {})
    await wait(900)
    device = await pickConnectDevice()
    await spotifyPlay(device.id, uris, position)
  }
  return device
}

/** Volume 0–1 on a Spotify Connect device. Many phones refuse remote volume (device.supports_volume false). */
export const spotifyVolume = (deviceId, v) =>
  spotifyApi(`/me/player/volume?volume_percent=${Math.round(v * 100)}&device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })

/** Plays `uris` from `position` on a device; Spotify then advances through the list by itself. */
export const spotifyPlay = (deviceId, uris, position = 0) =>
  spotifyApi(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT', body: { uris: uris.slice(0, 100), offset: { position } } })
export const spotifyPause = (deviceId) => spotifyApi(`/me/player/pause?device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })
export const spotifyResume = (deviceId) => spotifyApi(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })
export const spotifySeek = (deviceId, ms) => spotifyApi(`/me/player/seek?position_ms=${Math.round(ms)}&device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })
export const spotifyState = () => spotifyApi('/me/player')

// Spotify for listeners with Premium: their own login (OAuth Authorization Code + PKCE — no client secret,
// tokens stay on this device), catalogue search, and playback either in this browser (Web Playback SDK,
// desktop) or on the listener's Spotify app (Spotify Connect, phones — keeps playing with the screen off).
//
// Spotify Development Mode (2026): GET /me no longer says whether an account is Premium, so Premium is
// detected when playback is refused (SDK account_error / 403 PREMIUM_REQUIRED). Search returns ≤ 10
// results per request, so a mix pages through a few requests.

import { APP_SPOTIFY_CALLBACK, isNative, SpotifyRemote } from '../native.js'

const AUTH = 'https://accounts.spotify.com'
const API = 'https://api.spotify.com/v1'
// Playlist + library read (added 2026-12-04): listeners who connected earlier reconnect once to see their playlists.
const PLAYLIST_SCOPES = ['playlist-read-private', 'playlist-read-collaborative', 'user-library-read']
const SCOPES = `streaming user-read-private user-read-email user-read-playback-state user-modify-playback-state user-library-modify user-top-read ${PLAYLIST_SCOPES.join(' ')}`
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
    session = {
      clientId: pending.clientId, access: d.access_token, refresh: d.refresh_token, expiresAt: Date.now() + d.expires_in * 1000,
      scope: d.scope || '',
    }
    write(TOKEN_KEY, session)
    playlistCache.clear()
    const me = await spotifyApi('/me').catch(() => null)
    if (me) { session = { ...session, name: me.display_name || me.id, userId: me.id }; write(TOKEN_KEY, session) }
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
  playlistCache.clear()
  write(PL_KEY, null)
  searchCache.clear()
  mixSearches.clear()
  matchSearches.clear()
  emit()
}

let refreshing = null
export async function spotifyToken() {
  if (!session?.refresh) throw new SpotifyError('Not connected to Spotify.', { status: 401 })
  if (session.access && Date.now() < session.expiresAt - 60e3) return session.access
  refreshing ||= tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refresh, client_id: session.clientId })
    .then((d) => {
      session = {
        ...session, access: d.access_token, refresh: d.refresh_token || session.refresh, expiresAt: Date.now() + d.expires_in * 1000,
        scope: d.scope ?? session.scope,
      }
      write(TOKEN_KEY, session)
      emit() // the granted permissions may be known now (older logins didn't record them)
      return session.access
    })
    .catch((err) => { if (err.status === 400) disconnectSpotify(); throw err })
    .finally(() => { refreshing = null })
  return refreshing
}

// ── Rate limit and quota (bugs #41, #48) ──
// Two different 429s. A burst over Spotify's rolling 30 s limit clears in seconds. A Development Mode app also
// has a request quota for the whole developer account (Spotify, July 2026): once it is used up every search is
// refused ("reason": "QUOTA_EXCEEDED") until Spotify resets it, and knocking again only spends what comes back.
// Reads (search, playlists) go at most MAX_PARALLEL at a time, one at a time after a 429 (a single request
// tests whether Spotify allows again); player commands never wait behind them. The hold is kept on the device,
// so a reload, the Home card or another tab doesn't ask again while Spotify is refusing.
const MAX_PARALLEL = 4
const HOLD_KEY = 'eutopia.spotify.hold'
let running = 0
const waiting = []
const held = read(HOLD_KEY)
let coolUntil = held?.until > Date.now() ? held.until : 0
let quotaHit = coolUntil ? Boolean(held.quota) : false
let strikes = held?.strikes || 0 // 429s in a row (kept until Spotify answers again): Retry-After is hidden from browsers, so back off ourselves
const cap = () => (strikes ? 1 : MAX_PARALLEL)
const pump = () => { while (running < cap() && waiting.length) { running++; waiting.shift()() } }
const takeSlot = () => new Promise((r) => { waiting.push(r); pump() })
const freeSlot = () => { running--; pump() }
function setHold(until, quota) {
  coolUntil = Math.max(coolUntil, until)
  quotaHit = quota
  write(HOLD_KEY, { until: coolUntil, quota, strikes })
}
// Another tab (or the app's other window) learnt of a hold, or that it is over.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== HOLD_KEY) return
    const h = read(HOLD_KEY)
    coolUntil = h?.until || 0
    quotaHit = Boolean(h?.quota)
    strikes = h?.strikes || 0
  })
}
/**
 * While Spotify is refusing reads: { until (ms), quota: true when the developer account's quota is used up };
 * otherwise null. Callers say so and try again at `until`.
 */
export const spotifyHold = () => (Date.now() < coolUntil ? { until: coolUntil, quota: quotaHit } : null)
const aborted = () => new DOMException('Aborted', 'AbortError')
const pause = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) { reject(aborted()); return }
  const t = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(aborted()) }, { once: true })
})
/** p, unless this caller's signal aborts first (p itself carries on for anyone else waiting on it). */
export const untilAbort = (p, signal) => (!signal ? p : Promise.race([p, new Promise((_, reject) => {
  if (signal.aborted) reject(aborted())
  else signal.addEventListener('abort', () => reject(aborted()), { once: true })
})]))
const MAX_WAIT = 20e3 // longer than this: say so rather than leave a spinner going
const busyError = () => {
  const min = Math.ceil((coolUntil - Date.now()) / 60e3)
  if (quotaHit) {
    return new SpotifyError('Spotify has paused song searches for SkyHaze for a while (its limit for apps in Development Mode). They come back by themselves.', { status: 429, reason: 'QUOTA_EXCEEDED' })
  }
  return new SpotifyError(min > 1 ? `Spotify asked SkyHaze to slow down. Try again in about ${min} minutes.` : 'Spotify is busy. Try again in a moment.', { status: 429 })
}

// ── Web API ──
export async function spotifyApi(path, { method = 'GET', body, signal, retry = true, again = true, maxWait = MAX_WAIT } = {}) {
  const queued = method === 'GET' && !path.startsWith('/me/player')
  const token = await spotifyToken()
  if (queued) {
    const turn = takeSlot()
    await untilAbort(turn, signal).catch((err) => { turn.then(freeSlot); throw err }) // cancelled while queued: hand on the slot when it comes
  }
  let res
  let freed = !queued
  const release = () => { if (!freed) { freed = true; freeSlot() } }
  try {
    // While Spotify is refusing, reads hold off (or give up past maxWait); play/pause/skip still go out.
    // Checked once this read's turn has come: a 429 may have arrived while it waited.
    if (queued && Date.now() < coolUntil) {
      if (coolUntil - Date.now() > maxWait) throw busyError()
      await pause(coolUntil - Date.now(), signal)
    }
    res = await fetch(`${API}${path}`, {
      method, signal,
      headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }).catch((err) => { if (err.name === 'AbortError') throw err; return null })
  } catch (err) { release(); throw err }
  if (res?.status !== 429) release()
  if (!res) throw new SpotifyError('Could not reach Spotify.')
  if (res.status === 401 && retry) { session = { ...session, expiresAt: 0 }; return spotifyApi(path, { method, body, signal, retry: false, again, maxWait }) }
  if (res.status === 429) {
    // The slot is handed on only after the hold is set (bug #49): otherwise the next queued read (e.g. page 2
    // of the same search) goes out while this reply's body is still being read.
    const d = await res.json().catch(() => null)
    const quota = d?.error?.reason === 'QUOTA_EXCEEDED'
    const told = Number(res.headers.get('retry-after')) // readable only if Spotify ever exposes it
    // Quota used up: hold off 15 min, then 30, 60, 120 (Spotify sent Retry-After ≈ 2.3 h on 2026-12-04; one request tests it each time). A burst: 5 s … 2 min.
    // Only the first refusal sets the hold; the others of the same burst (sent before it) don't stretch it.
    if (Date.now() >= coolUntil || (quota && !quotaHit)) {
      const wait = told > 0 ? Math.min(told, 24 * 3600) * 1000
        : quota ? Math.min(15 * 2 ** strikes, 120) * 60e3 : Math.min(5 * 2 ** strikes, 120) * 1000
      strikes++
      setHold(Date.now() + wait, quota)
    }
    release()
    if (quota || !again || coolUntil - Date.now() > maxWait || !queued) throw busyError()
    return spotifyApi(path, { method, body, signal, retry, again: false, maxWait }) // waits out the cool-down first
  }
  // A read went through: Spotify answers again. (A play/pause going through says nothing: the player has its own limit.)
  if (queued && (strikes || coolUntil)) { strikes = 0; coolUntil = 0; quotaHit = false; write(HOLD_KEY, null) }
  if (res.status === 204 || res.status === 202) return null
  const d = await res.json().catch(() => null)
  if (!res.ok) {
    // 403 "Restriction violated" = the command doesn't fit the player's state (resume while already playing,
    // pause while paused). Not an account problem.
    const reason = d?.error?.reason || (res.status === 403 && /restriction/i.test(d?.error?.message || '') ? 'RESTRICTED' : '')
    const message = reason === 'PREMIUM_REQUIRED' ? 'Spotify playback needs a Premium account.'
      : reason === 'NO_ACTIVE_DEVICE' ? 'Open the Spotify app on this device, then tap play again.'
        : res.status === 404 && /device/i.test(d?.error?.message || '') ? 'Your Spotify app went to sleep. Open Spotify on this phone, then tap play again.'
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

// Searches (bugs #41/#43/#48): kept on this device, so a reload, the Home card or a card opened again costs no
// requests (every request counts against the developer account's Spotify quota). A mix search is fresh for
// 24 h; a song's Spotify match (one request per YouTube pick) for 30 days, as it doesn't change. Older copies
// stand in while Spotify refuses; a search already on its way is shared, not sent twice.
function searchStore(key, { fresh, keep, max }) {
  let all = null
  let timer = 0
  const load = () => {
    if (!all) {
      all = read(key) || {}
      for (const k of Object.keys(all)) if (!(all[k]?.at > Date.now() - keep)) delete all[k]
    }
    return all
  }
  return {
    fresh,
    get: (k) => load()[k],
    all: () => Object.values(load()),
    set: (k, tracks) => {
      const a = load()
      a[k] = { at: Date.now(), tracks }
      clearTimeout(timer) // written once a burst of searches is back, not once per search
      timer = setTimeout(() => {
        const keys = Object.keys(a).sort((x, y) => a[x].at - a[y].at)
        keys.slice(0, Math.max(0, keys.length - max)).forEach((x) => delete a[x])
        write(key, a)
      }, 400)
    },
    clear: () => { clearTimeout(timer); all = {}; write(key, null) },
  }
}
const mixSearches = searchStore('eutopia.spotify.search', { fresh: 24 * 3600e3, keep: 3 * 24 * 3600e3, max: 120 })
const matchSearches = searchStore('eutopia.spotify.match', { fresh: 30 * 24 * 3600e3, keep: 30 * 24 * 3600e3, max: 800 })
const searchCache = new Map()

/** Spotify songs found by earlier searches on this device, newest first (stand-ins while Spotify refuses). */
export function savedSpotifySongs() {
  return [...mixSearches.all(), ...matchSearches.all()].sort((a, b) => b.at - a.at).flatMap((e) => e.tracks || [])
}

const SEARCH_WAIT = 2500 // a search never sits out a longer Spotify cool-down: the mix moves on without it
/**
 * Track search, `pages` × 10 results (Spotify's 2026 per-request maximum); `take` keeps only the first few
 * (song matching needs one, so less is stored).
 */
// lang: the card's language; stored with each song so a stand-in list later keeps to that language (bug #52).
export function searchSpotify(q, { pages = 2, offset = 0, take = 0, signal, lang = null } = {}) {
  const key = `${q}|${pages}|${offset}|${take}`
  if (searchCache.has(key)) return untilAbort(searchCache.get(key), signal)
  const store = take ? matchSearches : mixSearches
  const saved = store.get(key)
  if (saved?.at > Date.now() - store.fresh) { const p = Promise.resolve(saved.tracks); searchCache.set(key, p); return p }
  // Sent without the caller's signal: another screen may be waiting on the same search.
  const p = Promise.all(Array.from({ length: pages }, (_, i) => spotifyApi(
    `/search?${new URLSearchParams({ q, type: 'track', limit: '10', offset: String(offset + i * 10), market: 'from_token' })}`,
    { maxWait: SEARCH_WAIT },
  ).catch((err) => { if (i === 0) throw err; return null }))).then((results) => {
    const seen = new Set()
    let tracks = results.flatMap((d) => d?.tracks?.items || []).filter((t) => t?.id && t.is_playable !== false && !seen.has(t.id) && seen.add(t.id)).map(toTrack)
    if (take) tracks = tracks.slice(0, take)
    if (lang) tracks = tracks.map((t) => ({ ...t, lang }))
    store.set(key, tracks)
    return tracks
  }, (err) => {
    if (saved) return saved.tracks // older than 6 h, but better than nothing while Spotify is busy
    throw err
  })
  searchCache.set(key, p)
  p.catch(() => searchCache.delete(key)) // failed: the next ask tries again
  return untilAbort(p, signal)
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

// 2026 API: PUT /me/library takes the URIs in the query string (comma-separated, ≤ 40), not in a JSON body.
export const saveToSpotifyLibrary = (uri) => spotifyApi(`/me/library?${new URLSearchParams({ uris: uri })}`, { method: 'PUT' })

// ── Playlists and the listener's Spotify Liked Songs ──
// 2026 Development Mode: GET /me/playlists lists every playlist the listener has (own and followed), but
// GET /playlists/{id}/items only works for playlists they own or collaborate on (403 for the rest), so other
// people's playlists are played as a whole (context playback) and their songs appear as Spotify reaches them.

/** True when this login allowed reading playlists and the library (logins from before 2026-12-04 did not). */
export function spotifyCanReadPlaylists() {
  const granted = (session?.scope || '').split(' ')
  return PLAYLIST_SCOPES.every((s) => granted.includes(s))
}

const playlistCache = new Map() // key → { at, value } (10 min)
const CACHE_MS = 10 * 60e3
const PL_KEY = 'eutopia.spotify.pl'
const PL_KEEP = 7 * 24 * 3600e3
async function cached(key, fresh, load) {
  const hit = playlistCache.get(key)
  if (hit && !fresh && Date.now() - hit.at < CACHE_MS) return hit.value
  const saved = (read(PL_KEY) || {})[key]
  let value
  try { value = await load() } catch (err) {
    // Spotify busy or unreachable: the last copy on this device (bug #45), then the one in memory.
    const old = saved?.at > Date.now() - PL_KEEP ? saved.value : hit?.value
    if (old && err.name !== 'AbortError') return old
    throw err
  }
  playlistCache.set(key, { at: Date.now(), value })
  const all = read(PL_KEY) || {}
  for (const k of Object.keys(all)) if (!(all[k]?.at > Date.now() - PL_KEEP)) delete all[k]
  all[key] = { at: Date.now(), value }
  const keys = Object.keys(all).sort((a, b) => all[a].at - all[b].at)
  keys.slice(0, Math.max(0, keys.length - 25)).forEach((k) => delete all[k])
  write(PL_KEY, all)
  return value
}

async function myId() {
  if (session?.userId) return session.userId
  const me = await spotifyApi('/me').catch(() => null)
  if (me?.id) { session = { ...session, userId: me.id }; write(TOKEN_KEY, session) }
  return me?.id || null
}

const cover = (images) => (images || []).at(-2)?.url || images?.[0]?.url || ''

/**
 * The listener's playlists (up to 200), as Spotify orders them: { id, uri, name, image, owner, own, count }.
 * `own` = they made it or collaborate on it, so its songs can be listed. `fresh` skips the 10-minute cache.
 */
export function spotifyPlaylists({ fresh = false, signal } = {}) {
  return cached('playlists', fresh, async () => {
    const me = await myId()
    const out = []
    for (let offset = 0; offset < 200; offset += 50) {
      const d = await spotifyApi(`/me/playlists?limit=50&offset=${offset}`, { signal })
      for (const p of d?.items || []) {
        if (!p?.id) continue
        const own = me ? p.owner?.id === me || p.collaborative === true : true
        out.push({
          id: p.id, uri: p.uri || `spotify:playlist:${p.id}`, name: p.name || 'Untitled playlist', image: cover(p.images),
          owner: p.owner?.display_name || p.owner?.id || '', own,
          count: p.items?.total ?? p.tracks?.total ?? null, // the 2026 API renamed `tracks` → `items`
        })
      }
      if (!d?.next) break
    }
    return out
  })
}

const playableTrack = (t, local) => t && !local && !t.is_local && t.id && (t.type || 'track') === 'track' && t.is_playable !== false

/** Pages through a list endpoint (50 per request, ≤ `max` items, 4 requests at a time after the first). */
async function pages(path, pick, { max, signal }) {
  const sep = path.includes('?') ? '&' : '?'
  const first = await spotifyApi(`${path}${sep}limit=50&offset=0`, { signal })
  const total = Math.min(first?.total ?? 0, max)
  const rest = []
  for (let offset = 50; offset < total; offset += 200) {
    const batch = await Promise.all([0, 50, 100, 150].map((d) => offset + d).filter((o) => o < total)
      .map((o) => spotifyApi(`${path}${sep}limit=50&offset=${o}`, { signal }).catch(() => null)))
    rest.push(...batch)
  }
  const seen = new Set()
  return [first, ...rest].flatMap((d) => d?.items || []).map(pick)
    .filter(([t, local]) => playableTrack(t, local) && !seen.has(t.id) && seen.add(t.id)).map(([t]) => toTrack(t))
}

/**
 * Songs of a playlist the listener owns or collaborates on (≤ 500), in playlist order. A playlist made by
 * someone else answers 403: the caller then plays it as a whole instead (see spotifyCanReadPlaylists).
 */
export function spotifyPlaylistTracks(id, { fresh = false, signal } = {}) {
  return cached(`pl:${id}`, fresh, () => pages(
    `/playlists/${encodeURIComponent(id)}/items?market=from_token&additional_types=track`,
    (e) => [e?.item || e?.track, e?.is_local], // the 2026 API renamed each entry's `track` → `item`
    { max: 500, signal },
  ))
}

/** The listener's Spotify Liked Songs (≤ 500), newest first. */
export function spotifySavedTracks({ fresh = false, signal } = {}) {
  return cached('saved', fresh, () => pages('/me/tracks?market=from_token', (e) => [e?.track, false], { max: 500, signal }))
}

/** A song as the Web Playback SDK reports it (player_state_changed → track_window.current_track). */
export function sdkTrack(t) {
  if (!t?.uri || (t.type && t.type !== 'track')) return null
  const id = t.id || t.uri.split(':').pop()
  const images = [...(t.album?.images || [])].sort((a, b) => (b.width || 0) - (a.width || 0))
  return {
    id: `sp:${id}`, source: 'spotify', uri: t.uri, title: t.name || 'Unknown song',
    artist: (t.artists || []).map((a) => a.name).join(', ') || 'Unknown artist', album: t.album?.name || '',
    artwork: images[0]?.url || '', artworkSmall: images.at(-2)?.url || images[0]?.url || '',
    duration: Math.round((t.duration_ms || 0) / 1000), tags: [], lang: null, pageUrl: `https://open.spotify.com/track/${id}`,
  }
}
/** A song from the Web API's player state (GET /me/player → item). */
export const apiTrack = (t) => (t?.id && (t.type || 'track') === 'track' ? toTrack(t) : null)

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
const SLOW = 12000 // Spotify sometimes leaves a player request unanswered
export async function pickConnectDevice() {
  const d = await spotifyApi('/me/player/devices', { signal: AbortSignal.timeout(SLOW) })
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
export async function connectPlay(what, { hint = null, current = () => true, at = null } = {}) {
  // A device we already know (connected early, or playing the last song): one request, no device lookup.
  if (hint) {
    try { await spotifyStart(hint.id, what); return hint } catch (err) { if (err.status !== 404) throw err }
    if (!current()) return null
  }
  let device = await pickConnectDevice()
  if (!current()) return null
  try {
    await spotifyStart(device.id, what, at?.())
  } catch (err) {
    if (err.status !== 404) throw err
    await spotifyTransfer(device.id).catch(() => {})
    await wait(900)
    device = await pickConnectDevice()
    if (!current()) return null // a newer tap took over
    await spotifyStart(device.id, what, at?.())
  }
  return device
}

/**
 * Phones: launches the Spotify app (on this song) when it isn't running, so it registers as a device.
 * The Android app hands `spotify:` links to Android; mobile browsers open the app too.
 */
export const openSpotifyApp = (uri) => { window.location.href = uri || 'spotify:' }

/**
 * Android app: starts the Spotify app hidden in the background and plays `uri` on it (Spotify's App Remote,
 * android/app/.../SpotifyRemotePlugin.java), so the listener stays in EUTOPIA. Rejects on the website, or when
 * Spotify refuses (not installed, or the app isn't registered in the dashboard): callers then open Spotify.
 */
let waking = null // one connection attempt at a time
export async function wakeSpotifyApp(uri, { silent = false } = {}) {
  if (!SpotifyRemote || !session?.clientId) throw new SpotifyError('Spotify remote unavailable.', { reason: 'NO_REMOTE' })
  if (waking) await Promise.race([waking, wait(5000)])
  const call = SpotifyRemote.wake({ clientId: session.clientId, uri: uri || undefined, silent })
  // Spotify sometimes never answers; longer after a tap, as the listener may be on its "allow" screen.
  const answer = Promise.race([call, wait(silent ? 10000 : 30000).then(() => { throw new SpotifyError('Spotify did not answer.', { reason: 'TIMEOUT' }) })])
  const mine = answer.catch(() => {}).then(() => { if (waking === mine) waking = null })
  waking = mine
  return answer
}

/** Android app: Spotify's own word on what it plays, the moment it changes. Returns the way to stop listening. */
export function onSpotifyApp(cb) {
  if (!SpotifyRemote) return () => {}
  const sub = SpotifyRemote.addListener('state', cb)
  return () => { Promise.resolve(sub).then((s) => s.remove()).catch(() => {}) }
}
export const spotifyAppControl = (action) => (SpotifyRemote ? SpotifyRemote.control({ action }) : Promise.reject(new SpotifyError('Spotify remote unavailable.', { reason: 'NO_REMOTE' })))

/** Android app: connects before any tap, without playing or showing a screen. Resolves to the device, or null. */
export async function warmSpotifyApp() {
  if (!SpotifyRemote || !session?.clientId) return null
  try {
    await wakeSpotifyApp('', { silent: true })
    return await waitForSpotifyDevice({ timeout: 6000 })
  } catch { return null } // not allowed yet, not installed…: the first tap does the full start
}

/**
 * Resolves with the listener's Spotify app once it shows up in their device list (checked every 1.5 s, and
 * at once when the listener comes back to EUTOPIA, in case Android paused our timers meanwhile).
 */
export function waitForSpotifyDevice({ timeout = 45000 } = {}) {
  return new Promise((resolve, reject) => {
    let done = false
    let busy = false
    const finish = (fn, v) => {
      if (done) return
      done = true
      clearInterval(timer)
      clearTimeout(limit)
      document.removeEventListener('visibilitychange', check)
      fn(v)
    }
    function check() {
      if (busy || done) return
      busy = true
      pickConnectDevice().then((d) => finish(resolve, d)).catch(() => {}).finally(() => { busy = false })
    }
    const timer = setInterval(check, 1500)
    const limit = setTimeout(() => finish(reject, new SpotifyError(
      "Spotify didn't start. Open the Spotify app, then tap play again.", { reason: 'NO_ACTIVE_DEVICE' },
    )), timeout)
    document.addEventListener('visibilitychange', check)
    check()
  })
}

/** Volume 0–1 on a Spotify Connect device. Many phones refuse remote volume (device.supports_volume false). */
export const spotifyVolume = (deviceId, v) =>
  spotifyApi(`/me/player/volume?volume_percent=${Math.round(v * 100)}&device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })

/**
 * Starts playback on a device; Spotify then advances by itself. `what` is an array of track URIs (≤ 100 are
 * sent), or { context, offsetUri } to play a whole playlist (any length, someone else's too) from a song.
 */
export function spotifyStart(deviceId, what, positionMs = 0) {
  const body = Array.isArray(what) ? { uris: what.slice(0, 100), offset: { position: 0 } }
    : { context_uri: what.context, ...(what.offsetUri ? { offset: { uri: what.offsetUri } } : {}) }
  if (positionMs > 0) body.position_ms = Math.round(positionMs)
  return spotifyApi(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT', body, signal: AbortSignal.timeout(SLOW) })
}
export const spotifyPlay = (deviceId, uris) => spotifyStart(deviceId, uris)
export const spotifyNext = (deviceId) => spotifyApi(`/me/player/next?device_id=${encodeURIComponent(deviceId)}`, { method: 'POST' })
export const spotifyPrevious = (deviceId) => spotifyApi(`/me/player/previous?device_id=${encodeURIComponent(deviceId)}`, { method: 'POST' })
export const spotifyPause = (deviceId) => spotifyApi(`/me/player/pause?device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })
export const spotifyResume = (deviceId) => spotifyApi(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })
export const spotifySeek = (deviceId, ms) => spotifyApi(`/me/player/seek?position_ms=${Math.round(ms)}&device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })
export const spotifyState = () => spotifyApi('/me/player')

/**
 * Does what Spotify reports (`s`) mean the tapped song has started? `want` = { uri, title, before, since }: the song,
 * the one heard before, and the ms since the tap. Spotify may play another copy of a song under another name, so
 * a new song that has played no longer than the tap is old counts too.
 */
export const hasStarted = (s, { uri, title, before, since }) => !s.paused && Boolean(
  (uri && s.uri === uri) || (title && s.title === title) || (s.uri !== before && s.position <= since + 500))
// Shuffle / repeat on the playing device. repeat: 'off' | 'context' (whole list) | 'track'.
export const spotifyShuffle = (deviceId, on) =>
  spotifyApi(`/me/player/shuffle?state=${on ? 'true' : 'false'}&device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })
export const spotifyRepeat = (deviceId, state) =>
  spotifyApi(`/me/player/repeat?state=${state}&device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' })

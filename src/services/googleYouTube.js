// The listener's own YouTube playlists, read with their permission. Read-only, asked for only when they tap Connect.
// The access token lives in this variable and nowhere else: closing or reloading the page forgets it.
import { parsePlaylist, playlistTracks } from '../utils/ytList.js'

const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly'
const API = 'https://www.googleapis.com/youtube/v3/'
let token = null // { value, until }
let lists = null
const songs = new Map()
const subs = new Set()
const tell = () => subs.forEach((f) => f())

export const googleConnected = () => Boolean(token && token.until > Date.now())
export function onGoogleSession(fn) { subs.add(fn); return () => subs.delete(fn) }

let script = null
const loadGis = () => (window.google?.accounts?.oauth2 ? Promise.resolve() : (script ||= new Promise((ok, no) => {
  const s = document.createElement('script')
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true
  s.onload = ok; s.onerror = () => { script = null; no(new Error('Google’s sign-in didn’t load. Check your connection and try again.')) }
  document.head.appendChild(s)
})))

export async function connectGoogle(clientId) {
  await loadGis()
  return new Promise((ok, no) => {
    window.google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: SCOPE, include_granted_scopes: false,
      callback: (r) => {
        if (r.error || !window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) { no(new Error('YouTube access wasn’t allowed, so nothing changed.')); return }
        token = { value: r.access_token, until: Date.now() + (Number(r.expires_in) - 60) * 1000 }
        tell(); ok()
      },
      error_callback: (e) => no(new Error(e?.type === 'popup_failed_to_open' ? 'Your browser blocked Google’s window. Allow pop-ups for this site and try again.' : 'Google’s window was closed before finishing.')),
    }).requestAccessToken()
  })
}

/** Withdraws the permission at Google and forgets everything read with it. */
export function disconnectGoogle() {
  const t = token?.value
  token = null; lists = null; songs.clear(); tell()
  if (t) try { window.google?.accounts?.oauth2?.revoke(t, () => {}) } catch { /* it expires within the hour anyway */ }
}

async function read(path, signal) {
  if (!googleConnected()) { token = null; tell(); throw new Error('Your Google permission has expired. Connect again to continue.') }
  const res = await fetch(API + path, { signal, headers: { authorization: `Bearer ${token.value}` } }).catch((e) => { throw e.name === 'AbortError' ? e : new Error('Could not reach YouTube. Check your connection.') })
  if (res.status === 401) { token = null; tell(); throw new Error('Your Google permission has expired. Connect again to continue.') }
  const body = await res.json().catch(() => ({}))
  if (res.ok) return body
  const reason = body?.error?.errors?.[0]?.reason || ''
  if (/quota/i.test(reason)) throw new Error('YouTube’s daily limit for this site is used up. It resets around midnight, Pacific time.')
  if (reason === 'channelNotFound') return { items: [] } // a Google account without a YouTube channel
  throw new Error(res.status === 404 ? 'YouTube can’t open this list. Automatic mixes aren’t shared with other apps.' : 'YouTube didn’t answer properly. Try again in a moment.')
}

export async function myPlaylists({ signal, fresh = false } = {}) {
  if (lists && !fresh) return lists
  const out = [{ id: 'LL', title: 'Liked videos', owner: 'You', image: '', count: null, google: true }]
  let page = ''
  for (let i = 0; i < 4; i++) {
    const d = await read(`playlists?part=snippet,contentDetails&mine=true&maxResults=50${page ? `&pageToken=${page}` : ''}`, signal)
    for (const p of d.items || []) out.push({ id: p.id, title: p.snippet?.title || 'Playlist', owner: 'You', image: p.snippet?.thumbnails?.medium?.url || '', count: p.contentDetails?.itemCount ?? null, google: true })
    page = d.nextPageToken
    if (!page) break
  }
  lists = out
  return out
}

export async function myPlaylistTracks(id, { signal, region = 'IN' } = {}) {
  if (songs.has(id)) return songs.get(id)
  if (id !== 'LL' && parsePlaylist(id).error) throw new Error(parsePlaylist(id).error)
  const items = []
  let page = ''
  for (let i = 0; i < 6; i++) {
    const d = await read(`playlistItems?part=snippet,contentDetails,status&maxResults=50&playlistId=${id}${page ? `&pageToken=${page}` : ''}`, signal)
    items.push(...(d.items || [])); page = d.nextPageToken
    if (!page) break
  }
  const ids = [...new Set(items.map((i) => i.contentDetails?.videoId).filter(Boolean))]
  const videos = []
  for (let i = 0; i < ids.length; i += 50) videos.push(...((await read(`videos?part=snippet,contentDetails,status&id=${ids.slice(i, i + 50).join(',')}`, signal)).items || []))
  const r = { ...playlistTracks(items, videos, region), more: Boolean(page) }
  songs.set(id, r)
  return r
}

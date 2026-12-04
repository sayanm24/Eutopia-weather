import { useEffect, useState } from 'react'
import { Heart, ListMusic, Loader2, RefreshCw } from 'lucide-react'
import {
  connectSpotify, onSpotifySession, spotifyCanReadPlaylists, spotifyPlaylists, spotifyPlaylistTracks, spotifySavedTracks,
} from '../../services/spotify.js'
import { addExternalArtists, mainArtist } from '../../utils/musicTaste.js'

// "Your Spotify playlists" on the Music tab (Spotify listeners): their Spotify Liked Songs, then their
// playlists. Everything plays in EUTOPIA's own player (usePlayer.playPlaylist), never handed off to Spotify.

/** The card for the listener's Spotify Liked Songs (their library; separate from EUTOPIA's own Liked songs). */
export const SPOTIFY_LIKED = { id: '__spotify_liked', uri: null, name: 'Spotify Liked Songs', image: '', own: true, savedTracks: true }

/** Whether this login can read playlists (older logins reconnect once); follows token refreshes. */
export function usePlaylistAccess() {
  const [ok, setOk] = useState(spotifyCanReadPlaylists)
  useEffect(() => onSpotifySession(() => setOk(spotifyCanReadPlaylists())), [])
  return ok
}

/** The listener's playlists: { status: 'loading' | 'ready' | 'error', items, error, reload }. */
export function useSpotifyPlaylists(enabled) {
  const [state, setState] = useState({ status: 'loading', items: [], error: '' })
  const [reloads, setReloads] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const ctrl = new AbortController()
    setState((s) => ({ ...s, status: 'loading', error: '' }))
    spotifyPlaylists({ fresh: reloads > 0, signal: ctrl.signal })
      .then((items) => setState({ status: 'ready', items, error: '' }))
      .catch((err) => {
        if (err.name === 'AbortError') return
        setState({ status: 'error', items: [], error: err.message || 'Could not load your playlists.' })
      })
    return () => ctrl.abort()
  }, [enabled, reloads])
  return { ...state, reload: () => setReloads((n) => n + 1) }
}

/**
 * Songs of the chosen playlist: { status, tracks, readable, error, retry }. readable = false for a playlist
 * someone else made (Spotify won't list its songs to apps); it still plays as a whole.
 */
export function usePlaylistTracks(playlist) {
  const [state, setState] = useState({ status: 'idle', tracks: [], readable: true, error: '' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!playlist) { setState({ status: 'idle', tracks: [], readable: true, error: '' }); return }
    if (!playlist.own) { setState({ status: 'ready', tracks: [], readable: false, error: '' }); return }
    const ctrl = new AbortController()
    setState({ status: 'loading', tracks: [], readable: true, error: '' })
    const job = playlist.savedTracks
      ? spotifySavedTracks({ fresh: attempt > 0, signal: ctrl.signal })
      : spotifyPlaylistTracks(playlist.id, { fresh: attempt > 0, signal: ctrl.signal })
    job
      .then((tracks) => {
        setState({ status: 'ready', tracks, readable: true, error: '' })
        // Artists the listener keeps in their playlists: a gentle boost in the weather picks (like top artists).
        const counts = new Map()
        for (const t of tracks) { const a = mainArtist(t.artist); counts.set(a, (counts.get(a) || 0) + 1) }
        addExternalArtists([...counts].filter(([, n]) => n >= 2).map(([a]) => a))
      })
      .catch((err) => {
        if (err.name === 'AbortError') return
        // 403: Spotify treats it as someone else's playlist (e.g. a followed collaborative one) → play as a whole.
        if (err.status === 403 && !playlist.savedTracks) setState({ status: 'ready', tracks: [], readable: false, error: '' })
        else setState({ status: 'error', tracks: [], readable: true, error: err.message || 'Could not load this playlist.' })
      })
    return () => ctrl.abort()
  }, [playlist, attempt])
  return { ...state, retry: () => setAttempt((n) => n + 1) }
}

const songs = (n) => `${n} song${n === 1 ? '' : 's'}`

/** The row of playlist cards. `selected` = the open playlist's id; `playingId` = the one playing. */
export function SpotifyPlaylistRow({ clientId, selected, playingId, onOpen }) {
  const access = usePlaylistAccess()
  const { status, items, error, reload } = useSpotifyPlaylists(access)
  const [msg, setMsg] = useState('')

  if (!access) {
    return (
      <section className="panel glass pl-reconnect" aria-label="Your Spotify playlists">
        <h2 className="section-title">Your Spotify playlists</h2>
        <p className="muted">Play your own Spotify playlists and Liked Songs right here. Reconnect Spotify once to let EUTOPIA see them.</p>
        <div>
          <button type="button" className="btn btn-accent" onClick={() => connectSpotify(clientId).catch((err) => setMsg(err.message))}>
            Reconnect Spotify
          </button>
        </div>
        {msg && <p className="np-error" role="alert">{msg}</p>}
      </section>
    )
  }

  const cards = [SPOTIFY_LIKED, ...items]
  return (
    <section className="pl-section" aria-label="Your Spotify playlists">
      <div className="pl-head">
        <h2 className="section-title">Your Spotify playlists</h2>
        <button type="button" className="icon-btn" onClick={reload} disabled={status === 'loading'} aria-label="Reload your Spotify playlists" title="Reload">
          {status === 'loading' ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
        </button>
      </div>
      {status === 'error' && <p className="np-error" role="alert">{error}</p>}
      <ul className="pl-row">
        {cards.map((p) => (
          <li key={p.id}>
            <button
              type="button" className={`pl-card${selected === p.id ? ' active' : ''}${playingId === p.id ? ' playing' : ''}`}
              onClick={() => onOpen(p)} aria-pressed={selected === p.id}
            >
              <span className={`pl-cover${p.savedTracks ? ' liked' : ''}`}>
                {p.savedTracks ? <Heart size={30} fill="currentColor" aria-hidden="true" />
                  : p.image ? <img src={p.image} alt="" loading="lazy" /> : <ListMusic size={28} aria-hidden="true" />}
              </span>
              <strong>{p.name}</strong>
              <small>
                {playingId === p.id ? 'Playing'
                  : p.savedTracks ? 'Your Spotify library'
                    : p.own ? (p.count != null ? songs(p.count) : 'Your playlist')
                      : `by ${p.owner || 'someone else'}`}
              </small>
            </button>
          </li>
        ))}
        {status === 'ready' && !items.length && (
          <li className="pl-none muted">No playlists in your Spotify yet.</li>
        )}
      </ul>
    </section>
  )
}

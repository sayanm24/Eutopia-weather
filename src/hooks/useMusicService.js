import { useEffect, useState } from 'react'
import { musicStatus } from '../services/musicApi.js'
import { onSpotifySession, spotifySession } from '../services/spotify.js'
import { load, onSaved, save } from '../utils/storage.js'

/**
 * Which music service plays: the listener's choice ("spotify" for Premium, else "youtube"), limited to
 * what the server has set up. `service` is null while checking or when no music server is available.
 * `spotifyConnected` is false until the listener has logged in to Spotify on this device.
 */
export function useMusicService() {
  const [status, setStatus] = useState(undefined) // undefined = checking, null = no music server
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let alive = true
    musicStatus().then((s) => { if (alive) setStatus(s) })
    return () => { alive = false }
  }, [attempt])
  // Not reachable (server restarting, network blip): keep retrying — sooner when the tab regains focus.
  useEffect(() => {
    if (status !== null) return
    const retry = () => setAttempt((a) => a + 1)
    const id = setTimeout(retry, Math.min(30e3, 2e3 * 2 ** Math.min(attempt, 4)))
    window.addEventListener('focus', retry)
    window.addEventListener('online', retry)
    return () => { clearTimeout(id); window.removeEventListener('focus', retry); window.removeEventListener('online', retry) }
  }, [status, attempt])
  const [session, setSession] = useState(spotifySession)
  useEffect(() => onSpotifySession(setSession), [])
  const [choice, setChoiceState] = useState(() => load('musicService', 'youtube'))
  const setChoice = (c) => { setChoiceState(c); save('musicService', c) }
  useEffect(() => onSaved((key, value, from) => { if (key === 'musicService' && from === 'cloud') setChoiceState(value) }), [])

  const hasSpotify = Boolean(status?.spotify)
  const service = !status ? null : choice === 'spotify' && hasSpotify ? 'spotify' : status.youtube ? 'youtube' : hasSpotify ? 'spotify' : null
  return { status, choice, setChoice, service, hasSpotify, spotifyConnected: Boolean(session?.refresh), spotifyName: session?.name || '' }
}

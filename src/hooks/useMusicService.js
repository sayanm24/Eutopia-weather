import { useEffect, useState } from 'react'
import { musicStatus } from '../services/musicApi.js'
import { onSpotifySession, spotifySession } from '../services/spotify.js'
import { load, save } from '../utils/storage.js'

/**
 * Which music service plays: the listener's choice ("spotify" for Premium, else "youtube"), limited to
 * what the server has set up. `service` is null while checking or when no music server is available.
 * `spotifyConnected` is false until the listener has logged in to Spotify on this device.
 */
export function useMusicService() {
  const [status, setStatus] = useState(undefined) // undefined = checking, null = no music server
  useEffect(() => { musicStatus().then(setStatus) }, [])
  const [session, setSession] = useState(spotifySession)
  useEffect(() => onSpotifySession(setSession), [])
  const [choice, setChoiceState] = useState(() => load('musicService', 'youtube'))
  const setChoice = (c) => { setChoiceState(c); save('musicService', c) }

  const hasSpotify = Boolean(status?.spotify)
  const service = !status ? null : choice === 'spotify' && hasSpotify ? 'spotify' : status.youtube ? 'youtube' : hasSpotify ? 'spotify' : null
  return { status, choice, setChoice, service, hasSpotify, spotifyConnected: Boolean(session?.refresh), spotifyName: session?.name || '' }
}

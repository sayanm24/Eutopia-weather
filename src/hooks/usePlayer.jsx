import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { load, save } from '../utils/storage.js'
import { markPlayed, recordComplete, recordSkip } from '../utils/musicTaste.js'
import { recordPlay, setMusicPlaying } from '../services/tracking.js'
import {
  browserPlaybackSupported, connectPlay, loadSpotifySdk, pickConnectDevice, spotifyPause, spotifyPlay, spotifyResume,
  spotifySeek, spotifyState, spotifyToken, spotifyVolume,
} from '../services/spotify.js'

// App-wide player so music keeps playing across views. Two engines behind one queue:
//   • Spotify (Premium listeners) → in this browser via the Web Playback SDK on desktop, or handed to the
//     listener's Spotify app (Spotify Connect) on phones, where it keeps playing with the screen locked.
//     Spotify is given the rest of the queue, so it advances by itself; we follow its state.
//   • YouTube songs → YouTube's official IFrame player, which must stay visible while it plays (YouTube's
//     terms), so it lives in a small floating dock that persists across views.
const PlayerContext = createContext(null)

let ytApi = null
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  ytApi ||= new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT) }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.async = true
    s.onerror = () => { ytApi = null; reject(new Error('YouTube player failed to load')) }
    document.head.appendChild(s)
  })
  return ytApi
}

const YT_ERRORS = { 2: 'bad video id', 5: 'HTML5 error', 100: 'video removed', 101: 'embedding disabled', 150: 'embedding disabled' }

export function PlayerProvider({ children }) {
  const ytHostRef = useRef(null)
  const ytRef = useRef(null) // YT.Player once ready
  const ytReadyRef = useRef(null) // Promise<YT.Player>
  const spRef = useRef({ player: null, ready: null, deviceId: null, mode: null }) // Spotify engine
  const [queue, setQueue] = useState([])
  const [index, setIndex] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState({ time: 0, duration: 0 })
  const [volume, setVolumeState] = useState(() => load('volume', 0.8))
  const [error, setError] = useState(null)
  const [spotifyBlocked, setSpotifyBlocked] = useState(false) // account can't play (not Premium / not allowed)
  const [connectVolume, setConnectVolume] = useState(true) // the phone's Spotify app accepts remote volume
  const volumeTimerRef = useRef(null)
  const queueRef = useRef(queue)
  queueRef.current = queue
  const indexRef = useRef(index)
  indexRef.current = index
  const playingRef = useRef(playing)
  playingRef.current = playing
  const bucketRef = useRef('*')
  const listenRef = useRef(null) // { track, max, duration, done }
  const volumeRef = useRef(volume)
  volumeRef.current = volume

  const track = queue[index] || null
  const engine = track?.source === 'spotify' ? 'spotify' : track ? 'youtube' : null
  const engineRef = useRef(null)
  engineRef.current = engine
  const isYouTube = engine === 'youtube'

  // Learning: when the listener moves on, decide whether that was a skip or a full listen.
  const settleListen = useCallback(() => {
    const L = listenRef.current
    listenRef.current = null
    if (!L || L.done || L.failed) return
    const skipped = L.max < 30 && (!L.duration || L.max < L.duration * 0.5)
    recordPlay(L.track, L.max, skipped)
    if (skipped) recordSkip(bucketRef.current, L.track)
    else if (L.duration && L.max >= L.duration * 0.7) recordComplete(bucketRef.current, L.track)
  }, [])
  // A song that played to its end.
  const finishListen = (L) => {
    L.done = true
    recordComplete(bucketRef.current, L.track)
    recordPlay(L.track, Math.max(L.max, L.duration || 0), false)
  }
  const beginListen = (t) => {
    listenRef.current = { track: t, max: 0, duration: t.duration || 0, done: false, failed: false }
    markPlayed(t.id)
  }
  const noteTime = (time, duration) => {
    const L = listenRef.current
    if (L) { L.max = Math.max(L.max, time || 0); if (duration) L.duration = duration }
    setProgress({ time: time || 0, duration: duration || 0 })
  }

  // ── YouTube ──
  const ensureYouTube = useCallback(() => {
    ytReadyRef.current ||= loadYouTubeApi().then((YT) => new Promise((resolve) => {
      // eslint-disable-next-line no-new
      new YT.Player(ytHostRef.current, {
        width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1, origin: window.location.origin },
        events: {
          onReady: (e) => { ytRef.current = e.target; e.target.setVolume(volumeRef.current * 100); resolve(e.target) },
          onStateChange: (e) => {
            if (engineRef.current !== 'youtube') return
            if (e.data === 1) setPlaying(true)
            else if (e.data === 2) setPlaying(false)
            else if (e.data === 0) onEndedRef.current()
          },
          onError: (e) => {
            if (engineRef.current !== 'youtube') return
            if (listenRef.current) listenRef.current.failed = true
            setPlaying(false)
            setError(`This song can't play outside YouTube (${YT_ERRORS[e.data] || 'error'}). Skipping…`)
            setTimeout(() => nextRef.current(), 1800)
          },
        },
      })
    })).catch((err) => { ytReadyRef.current = null; throw err })
    return ytReadyRef.current
  }, [])

  // ── Spotify ──
  const spotifyFailed = useCallback((err) => {
    // Out of step with the Spotify app (e.g. paused from its notification): no error; the state poll resyncs.
    if (err?.reason === 'RESTRICTED') return
    setPlaying(false)
    setError(err.message || 'Spotify could not play this.')
    if (err.reason === 'PREMIUM_REQUIRED' || err.status === 403) setSpotifyBlocked(true)
  }, [])

  // Follow Spotify's own state: progress, play/pause, and its advance to the next queued song.
  const onSpotifyState = useCallback((s) => {
    if (engineRef.current !== 'spotify' || !s) return
    const q = queueRef.current
    const at = q.findIndex((t) => t.uri === s.uri)
    if (at >= 0 && at !== indexRef.current) {
      const L = listenRef.current
      if (L && !L.done && at === indexRef.current + 1) finishListen(L)
      else settleListen()
      setIndex(at)
      beginListen(q[at])
    }
    setPlaying(!s.paused)
    noteTime(s.position / 1000, s.duration / 1000)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settleListen])

  /** Resolves to a device id: this browser (desktop) or the listener's Spotify app (phones). */
  const ensureSpotify = useCallback(async () => {
    const sp = spRef.current
    if (!browserPlaybackSupported()) { sp.mode = 'connect'; sp.deviceId = (await pickConnectDevice()).id; return sp.deviceId }
    sp.mode = 'sdk'
    sp.ready ||= loadSpotifySdk().then((Spotify) => new Promise((resolve, reject) => {
      const player = new Spotify.Player({
        name: 'EUTOPIA', volume: volumeRef.current,
        getOAuthToken: (cb) => { spotifyToken().then(cb).catch(() => {}) },
      })
      const timer = setTimeout(() => reject(new Error('The Spotify player did not start.')), 12000)
      player.addListener('ready', ({ device_id: id }) => { clearTimeout(timer); sp.deviceId = id; resolve(id) })
      player.addListener('not_ready', () => { sp.deviceId = null })
      player.addListener('player_state_changed', (st) => st && onSpotifyStateRef.current({
        uri: st.track_window?.current_track?.uri, paused: st.paused, position: st.position, duration: st.duration,
      }))
      const fail = (reason) => ({ message }) => { clearTimeout(timer); sp.ready = null; spotifyFailedRef.current({ message, reason }); reject(new Error(message)) }
      player.addListener('account_error', fail('PREMIUM_REQUIRED'))
      player.addListener('authentication_error', fail('AUTH'))
      player.addListener('initialization_error', fail('INIT'))
      player.addListener('playback_error', ({ message }) => spotifyFailedRef.current({ message }))
      player.connect()
      sp.player = player
    })).catch((err) => { sp.player?.disconnect?.(); sp.player = null; sp.ready = null; throw err })
    return sp.ready
  }, [])

  const startAt = useCallback((i, list = queueRef.current) => {
    const t = list[i]
    if (!t) return
    settleListen()
    setError(null)
    setIndex(i)
    setProgress({ time: 0, duration: 0 })
    beginListen(t)
    if (t.source === 'spotify') {
      ytRef.current?.pauseVideo?.()
      engineRef.current = 'spotify'
      spRef.current.player?.activateElement?.() // inside the tap, so the browser allows sound
      const uris = list.slice(i).filter((x) => x.source === 'spotify').map((x) => x.uri)
      const sp = spRef.current
      if (browserPlaybackSupported()) ensureSpotify().then((id) => spotifyPlay(id, uris)).catch(spotifyFailed)
      else {
        // Phones: the Spotify app plays. connectPlay wakes it if it's asleep in the background.
        sp.mode = 'connect'
        connectPlay(uris).then((d) => {
          sp.deviceId = d.id
          setConnectVolume(d.supports_volume !== false)
        }).catch((err) => { if (err?.status === 404) sp.deviceId = null; spotifyFailed(err) })
      }
    } else {
      const sp = spRef.current
      if (engineRef.current === 'spotify' && sp.deviceId) (sp.mode === 'sdk' ? sp.player?.pause() : spotifyPause(sp.deviceId))?.catch?.(() => {})
      engineRef.current = 'youtube'
      // Called inside the tap handler when the player already exists, so mobile browsers allow sound.
      if (ytRef.current) ytRef.current.loadVideoById(t.videoId)
      else ensureYouTube().then((p) => p.loadVideoById(t.videoId)).catch(() => setError('The YouTube player could not load.'))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ensureYouTube, ensureSpotify, settleListen, spotifyFailed])

  const playTrack = useCallback((t, list, { bucket } = {}) => {
    const q = list || [t]
    if (bucket) bucketRef.current = bucket
    setQueue(q)
    startAt(Math.max(0, q.findIndex((x) => x.id === t.id)), q)
  }, [startAt])

  const toggle = useCallback(() => {
    if (engineRef.current === 'spotify') {
      const sp = spRef.current
      if (!sp.deviceId) return
      if (sp.mode === 'sdk') { sp.player?.togglePlay(); return }
      const was = playingRef.current
      setPlaying(!was)
      ;(was ? spotifyPause(sp.deviceId) : spotifyResume(sp.deviceId)).catch((err) => {
        // 404 = the remembered Spotify app device is gone (Android slept or restarted the app, which gives it
        // a new id). Pausing a gone device needs nothing; resuming re-finds the app and replays this song.
        if (sp.mode === 'connect' && err?.status === 404) {
          sp.deviceId = null
          if (!was) startAt(indexRef.current)
          return
        }
        spotifyFailed(err)
      })
      return
    }
    const p = ytRef.current
    if (!p) return
    if (p.getPlayerState?.() === 1) p.pauseVideo()
    else p.playVideo()
  }, [spotifyFailed, startAt])

  const next = useCallback(() => {
    const q = queueRef.current
    if (q.length) startAt((indexRef.current + 1) % q.length)
  }, [startAt])
  const nextRef = useRef(next)
  nextRef.current = next

  const seek = useCallback((fraction) => {
    if (engineRef.current === 'spotify') {
      const sp = spRef.current
      const ms = fraction * (listenRef.current?.duration || 0) * 1000
      if (!sp.deviceId || !ms) return
      if (sp.mode === 'sdk') sp.player?.seek(ms)
      else spotifySeek(sp.deviceId, ms).catch(() => {})
      return
    }
    const p = ytRef.current
    const d = p?.getDuration?.()
    if (d) p.seekTo(fraction * d, true)
  }, [])

  const prev = useCallback(() => {
    const q = queueRef.current
    if (!q.length) return
    const now = engineRef.current === 'spotify' ? progressRef.current.time : ytRef.current?.getCurrentTime?.() || 0
    if (now > 3) { seek(0.0001); return }
    startAt((indexRef.current - 1 + q.length) % q.length)
  }, [startAt, seek])

  const stop = useCallback(() => {
    settleListen()
    const sp = spRef.current
    if (engineRef.current === 'spotify' && sp.deviceId) (sp.mode === 'sdk' ? sp.player?.pause() : spotifyPause(sp.deviceId))?.catch?.(() => {})
    ytRef.current?.stopVideo?.()
    setQueue([]); setIndex(-1); setPlaying(false); setError(null)
  }, [settleListen])

  const onEnded = useCallback(() => {
    const L = listenRef.current
    if (L && !L.done) finishListen(L)
    const q = queueRef.current
    if (q.length > 1) startAt((indexRef.current + 1) % q.length)
    else setPlaying(false)
  }, [startAt])
  const onEndedRef = useRef(onEnded)
  onEndedRef.current = onEnded
  const onSpotifyStateRef = useRef(onSpotifyState)
  onSpotifyStateRef.current = onSpotifyState
  const spotifyFailedRef = useRef(spotifyFailed)
  spotifyFailedRef.current = spotifyFailed
  const progressRef = useRef(progress)
  progressRef.current = progress

  // Signed-in listening time (services/tracking.js).
  useEffect(() => { setMusicPlaying(playing) }, [playing])

  const setVolume = useCallback((v) => {
    setVolumeState(v)
    save('volume', v)
    // Phones: the sound comes from the Spotify app, so send it there (debounced while dragging).
    const sp = spRef.current
    if (engineRef.current !== 'spotify' || sp.mode !== 'connect' || !sp.deviceId) return
    clearTimeout(volumeTimerRef.current)
    volumeTimerRef.current = setTimeout(() => {
      spotifyVolume(sp.deviceId, v).catch((err) => { if (err?.status === 403) setConnectVolume(false) })
    }, 250)
  }, [])
  useEffect(() => {
    ytRef.current?.setVolume?.(volume * 100)
    spRef.current.player?.setVolume?.(volume)
  }, [volume])

  // Progress: YouTube has no time events, and Spotify's SDK only reports changes — poll while playing.
  // Spotify Connect (phones) is polled through the Web API, less often, and only while the page is visible.
  useEffect(() => {
    if (!engine || (!playing && engine === 'youtube')) return
    const sp = spRef.current
    const connect = engine === 'spotify' && sp.mode === 'connect'
    const tick = () => {
      if (engine === 'youtube') {
        const p = ytRef.current
        if (p?.getCurrentTime) noteTime(p.getCurrentTime(), p.getDuration())
      } else if (!connect) {
        sp.player?.getCurrentState().then((st) => st && onSpotifyStateRef.current({
          uri: st.track_window?.current_track?.uri, paused: st.paused, position: st.position, duration: st.duration,
        }))
      } else if (document.visibilityState === 'visible') {
        spotifyState().then((st) => {
          // Follow the app's current id (Android restarts it under a new one) and what it allows.
          if (st?.device?.id) { sp.deviceId = st.device.id; setConnectVolume(st.device.supports_volume !== false) }
          return st
        }).then((st) => st?.item && onSpotifyStateRef.current({
          uri: st.item.uri, paused: !st.is_playing, position: st.progress_ms || 0, duration: st.item.duration_ms || 0,
        })).catch(() => {})
      }
    }
    const id = setInterval(tick, connect ? 3000 : engine === 'spotify' ? 1000 : 500)
    return () => clearInterval(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, playing])

  // Lock-screen / headset controls and artwork. (On phones Spotify's own app owns the lock screen.)
  useEffect(() => {
    const ms = navigator.mediaSession
    if (!ms || !track) return
    try {
      ms.metadata = new window.MediaMetadata({
        title: track.title, artist: track.artist, album: track.album || 'EUTOPIA',
        artwork: track.artwork ? [{ src: track.artwork, sizes: '480x480' }] : [],
      })
      ms.setActionHandler('play', toggle)
      ms.setActionHandler('pause', toggle)
      ms.setActionHandler('nexttrack', next)
      ms.setActionHandler('previoustrack', prev)
    } catch { /* unsupported action */ }
  }, [track, toggle, next, prev])

  // Leaving the page: stop the in-browser Spotify device so it doesn't linger in the listener's device list.
  useEffect(() => () => { spRef.current.player?.disconnect?.() }, [])

  const value = useMemo(() => ({
    track, queue, index, playing, progress, volume, error, bucket: bucketRef.current, spotifyBlocked,
    // false while the phone's Spotify app plays and won't take remote volume (its hardware buttons do)
    volumeControl: engine !== 'spotify' || spRef.current.mode !== 'connect' || connectVolume,
    playTrack, toggle, next, prev, seek, setVolume, stop, prepareYouTube: ensureYouTube,
    clearSpotifyBlock: () => setSpotifyBlocked(false),
  }), [track, queue, index, playing, progress, volume, error, spotifyBlocked, connectVolume, engine, playTrack, toggle, next, prev, seek, setVolume, stop, ensureYouTube])

  return (
    <PlayerContext.Provider value={value}>
      {children}
      {/* Persistent YouTube dock: visible whenever a YouTube song is loaded, on every view. */}
      <div className={`yt-dock glass-strong${isYouTube ? ' show' : ''}`} aria-hidden={!isYouTube} role="region" aria-label="YouTube player">
        <div className="yt-dock-head">
          <span>{isYouTube ? track.title : ''}</span>
          <button type="button" className="icon-btn" onClick={stop} aria-label="Close YouTube player" tabIndex={isYouTube ? 0 : -1}><X size={15} /></button>
        </div>
        <div className="yt-frame"><div ref={ytHostRef} /></div>
      </div>
    </PlayerContext.Provider>
  )
}

export const usePlayer = () => useContext(PlayerContext)

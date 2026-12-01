import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { load, save } from '../utils/storage.js'
import { recordComplete, recordSkip } from '../utils/musicTaste.js'

// App-wide player so music keeps playing across views. Two engines behind one queue:
//   • full tracks (Jamendo / Audius) → an <audio> element: plays with the screen locked, lock-screen controls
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
  const audioRef = useRef(null)
  if (!audioRef.current) {
    audioRef.current = new Audio()
    audioRef.current.preload = 'none'
  }
  const ytHostRef = useRef(null)
  const ytRef = useRef(null) // YT.Player once ready
  const ytReadyRef = useRef(null) // Promise<YT.Player>
  const [queue, setQueue] = useState([])
  const [index, setIndex] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState({ time: 0, duration: 0 })
  const [volume, setVolumeState] = useState(() => load('volume', 0.8))
  const [error, setError] = useState(null)
  const queueRef = useRef(queue)
  queueRef.current = queue
  const indexRef = useRef(index)
  indexRef.current = index
  const bucketRef = useRef('*')
  const listenRef = useRef(null) // { track, max, duration, done }
  const volumeRef = useRef(volume)
  volumeRef.current = volume

  const track = queue[index] || null
  const isYouTube = track?.source === 'youtube'
  const isYouTubeRef = useRef(false)
  isYouTubeRef.current = isYouTube

  // Learning: when the listener moves on, decide whether that was a skip or a full listen.
  const settleListen = useCallback(() => {
    const L = listenRef.current
    listenRef.current = null
    if (!L || L.done || L.failed) return
    if (L.max < 30 && (!L.duration || L.max < L.duration * 0.5)) recordSkip(bucketRef.current, L.track)
    else if (L.duration && L.max >= L.duration * 0.7) recordComplete(bucketRef.current, L.track)
  }, [])
  const noteTime = (time, duration) => {
    const L = listenRef.current
    if (L) { L.max = Math.max(L.max, time || 0); if (duration) L.duration = duration }
    setProgress({ time: time || 0, duration: duration || 0 })
  }

  const ensureYouTube = useCallback(() => {
    ytReadyRef.current ||= loadYouTubeApi().then((YT) => new Promise((resolve) => {
      // eslint-disable-next-line no-new
      new YT.Player(ytHostRef.current, {
        width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1, origin: window.location.origin },
        events: {
          onReady: (e) => { ytRef.current = e.target; e.target.setVolume(volumeRef.current * 100); resolve(e.target) },
          onStateChange: (e) => {
            if (!isYouTubeRef.current) return
            if (e.data === 1) setPlaying(true)
            else if (e.data === 2) setPlaying(false)
            else if (e.data === 0) onEndedRef.current()
          },
          onError: (e) => {
            if (!isYouTubeRef.current) return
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

  const startAt = useCallback((i, list = queueRef.current) => {
    const t = list[i]
    if (!t) return
    settleListen()
    const audio = audioRef.current
    setError(null)
    setIndex(i)
    setProgress({ time: 0, duration: 0 })
    listenRef.current = { track: t, max: 0, duration: t.duration || 0, done: false, failed: false }
    if (t.source === 'youtube') {
      audio.pause()
      isYouTubeRef.current = true
      // Called inside the tap handler when the player already exists, so mobile browsers allow sound.
      if (ytRef.current) ytRef.current.loadVideoById(t.videoId)
      else ensureYouTube().then((p) => p.loadVideoById(t.videoId)).catch(() => setError('The YouTube player could not load.'))
    } else {
      isYouTubeRef.current = false
      ytRef.current?.pauseVideo?.()
      audio.src = t.streamUrl
      audio.play().catch(() => { setPlaying(false); setError('Playback was blocked. Tap play to start.') })
    }
  }, [ensureYouTube, settleListen])

  const playTrack = useCallback((t, list, { bucket } = {}) => {
    const q = list || [t]
    if (bucket) bucketRef.current = bucket
    setQueue(q)
    startAt(Math.max(0, q.findIndex((x) => x.id === t.id)), q)
  }, [startAt])

  const toggle = useCallback(() => {
    if (isYouTubeRef.current) {
      const p = ytRef.current
      if (!p) return
      if (p.getPlayerState?.() === 1) p.pauseVideo()
      else p.playVideo()
      return
    }
    const audio = audioRef.current
    if (!audio.src) return
    if (audio.paused) audio.play().catch(() => setError('Playback was blocked by the browser.'))
    else audio.pause()
  }, [])

  const next = useCallback(() => {
    const q = queueRef.current
    if (q.length) startAt((indexRef.current + 1) % q.length)
  }, [startAt])
  const nextRef = useRef(next)
  nextRef.current = next

  const prev = useCallback(() => {
    const q = queueRef.current
    if (!q.length) return
    const now = isYouTubeRef.current ? ytRef.current?.getCurrentTime?.() || 0 : audioRef.current.currentTime
    if (now > 3) { if (isYouTubeRef.current) ytRef.current?.seekTo(0, true); else audioRef.current.currentTime = 0; return }
    startAt((indexRef.current - 1 + q.length) % q.length)
  }, [startAt])

  const seek = useCallback((fraction) => {
    if (isYouTubeRef.current) {
      const p = ytRef.current
      const d = p?.getDuration?.()
      if (d) p.seekTo(fraction * d, true)
      return
    }
    const audio = audioRef.current
    if (audio.duration) audio.currentTime = fraction * audio.duration
  }, [])

  const stop = useCallback(() => {
    settleListen()
    audioRef.current.pause()
    ytRef.current?.stopVideo?.()
    setQueue([]); setIndex(-1); setPlaying(false); setError(null)
  }, [settleListen])

  const onEnded = useCallback(() => {
    const L = listenRef.current
    if (L && !L.done) { L.done = true; recordComplete(bucketRef.current, L.track) }
    const q = queueRef.current
    if (q.length > 1) startAt((indexRef.current + 1) % q.length)
    else setPlaying(false)
  }, [startAt])
  const onEndedRef = useRef(onEnded)
  onEndedRef.current = onEnded

  const setVolume = useCallback((v) => { setVolumeState(v); save('volume', v) }, [])
  useEffect(() => {
    audioRef.current.volume = volume
    ytRef.current?.setVolume?.(volume * 100)
  }, [volume])

  // <audio> events
  useEffect(() => {
    const audio = audioRef.current
    const live = () => !isYouTubeRef.current
    const onPlay = () => live() && setPlaying(true)
    const onPause = () => live() && setPlaying(false)
    const onTime = () => live() && noteTime(audio.currentTime, audio.duration || 0)
    const onEnd = () => live() && onEndedRef.current()
    const onError = () => {
      if (!live() || !audio.src) return
      if (listenRef.current) listenRef.current.failed = true
      setPlaying(false)
      setError('This track could not be loaded. Skipping…')
      setTimeout(() => nextRef.current(), 1800)
    }
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('loadedmetadata', onTime)
    audio.addEventListener('ended', onEnd)
    audio.addEventListener('error', onError)
    return () => {
      audio.pause()
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('loadedmetadata', onTime)
      audio.removeEventListener('ended', onEnd)
      audio.removeEventListener('error', onError)
    }
  }, [])

  // YouTube has no time events: poll while it plays.
  useEffect(() => {
    if (!isYouTube || !playing) return
    const id = setInterval(() => {
      const p = ytRef.current
      if (p?.getCurrentTime) noteTime(p.getCurrentTime(), p.getDuration())
    }, 500)
    return () => clearInterval(id)
  }, [isYouTube, playing])

  // Lock-screen / headset controls and artwork (Android, iOS, desktop media keys).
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

  const value = useMemo(() => ({
    track, queue, index, playing, progress, volume, error, bucket: bucketRef.current,
    playTrack, toggle, next, prev, seek, setVolume, stop, prepareYouTube: ensureYouTube,
  }), [track, queue, index, playing, progress, volume, error, playTrack, toggle, next, prev, seek, setVolume, stop, ensureYouTube])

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

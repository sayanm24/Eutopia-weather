import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { GripVertical, Maximize2, Minimize2, Play, X } from 'lucide-react'
import { load, save } from '../utils/storage.js'
import SeekBar from '../components/MusicPlayer/SeekBar.jsx'
import { markBlocked } from '../utils/ytBlocked.js'
import { markPlayed, recordComplete, recordSkip } from '../utils/musicTaste.js'
import { beatFor, clock, wakeBeats } from '../music/beatClock.js'
import { loadTune, onTune, tuneOf } from '../music/songTune.js'
import { autoBeat, lookUp, onAutoBeat } from '../music/autoBeat.js'
import { MODES } from '../music/modes.js'
import { desiTempo } from '../music/taal.js'
import { learnMode, onSongMode, songMode } from '../music/songMode.js'
import { recordPlay, setMusicPlaying } from '../services/tracking.js'
import {
  apiTrack, hasStarted, onSpotifyApp, spotifyAppControl, browserPlaybackSupported, connectPlay, loadSpotifySdk, openSpotifyApp, pickConnectDevice, sdkTrack, spotifyNext, spotifyPause,
  spotifyHold, spotifyPrevious, spotifyRepeat, spotifyResume, spotifySeek, spotifyShuffle, spotifyStart, spotifyState, spotifyToken, spotifyVolume, waitForSpotifyDevice, wakeSpotifyApp, warmSpotifyApp,
} from '../services/spotify.js'

// App-wide player so music keeps playing across views. Two engines behind one queue:
//   • Spotify (Premium listeners) → in this browser via the Web Playback SDK on desktop, or handed to the
//     listener's Spotify app (Spotify Connect) on phones, where it keeps playing with the screen locked.
//     Spotify is given the rest of the queue, so it advances by itself; we follow its state.
//   • YouTube songs → YouTube's official IFrame player, which must stay visible while it plays (YouTube's
//     terms), so it lives in a small floating dock that persists across views.
const PlayerContext = createContext(null)
// The song's position ticks twice a second, so it has its own context: only the bars that show it re-draw.
const ProgressContext = createContext({ time: 0, duration: 0 })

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

/** The Web Playback SDK's state, in the shape onSpotifyState reads. */
const fromSdk = (st) => ({
  uri: st.track_window?.current_track?.uri, paused: st.paused, position: st.position, duration: st.duration,
  track: sdkTrack(st.track_window?.current_track), context: st.context?.uri || null,
})

const YT_ERRORS ={ 2: 'bad video id', 5: 'HTML5 error', 100: 'video removed', 101: 'embedding disabled', 150: 'embedding disabled' }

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
  const [notice, setNotice] = useState(null) // neutral status, e.g. "Opening Spotify…"
  const playRunRef = useRef(0)
  const startingRef = useRef(null) // the song Spotify (phones) is starting: more taps on it do nothing
  const [starting, setStartingState] = useState(false)
  const setStarting = useCallback((key) => { startingRef.current = key; spRef.current.busy = Boolean(key); setStartingState(Boolean(key)) }, [])
  const [spotifyBlocked, setSpotifyBlocked] = useState(false) // account can't play (not Premium / not allowed)
  const [connectVolume, setConnectVolume] = useState(true) // the phone's Spotify app accepts remote volume
  const volumeTimerRef = useRef(null)
  // Shuffle + repeat ('off' | 'all' | 'one'), remembered across visits. YouTube: we pick the next song.
  // Spotify plays its queue itself, so the same modes are set on the Spotify device too.
  const [shuffle, setShuffleState] = useState(() => load('playerShuffle', false) === true)
  const [repeat, setRepeatState] = useState(() => (['all', 'one'].includes(load('playerRepeat', 'off')) ? load('playerRepeat', 'off') : 'off'))
  const shuffleRef = useRef(shuffle)
  shuffleRef.current = shuffle
  const repeatRef = useRef(repeat)
  repeatRef.current = repeat
  const orderRef = useRef({ q: null, order: [] }) // shuffled play order for the current queue
  const queueRef = useRef(queue)
  queueRef.current = queue
  const indexRef = useRef(index)
  indexRef.current = index
  const playingRef = useRef(playing)
  playingRef.current = playing
  const bucketRef = useRef('*')
  const fromRef = useRef(null) // where the list was started: 'mix' | 'search' | 'playlist' | 'liked'
  const listenRef = useRef(null) // { track, max, duration, done }
  const volumeRef = useRef(volume)
  volumeRef.current = volume
  // YouTube dock size. Minimized while a video plays = a small tile at YouTube's minimum player size (the
  // video must stay visible while it plays); minimized while paused or ended = a slim bar.
  const [ytMin, setYtMinState] = useState(() => load('ytDockMin', false))
  const setYtMin = useCallback((v) => { setYtMinState(v); save('ytDockMin', v) }, [])
  // Switching to another app on a PC hides the page, and the YouTube player can pause itself then (bug #61).
  // A pause the listener didn't ask for, within 3 s of the page hiding, is undone. If it stays paused (up to 10 s
  // after hiding; later ones are taken as media keys), the song goes on when the listener comes back.
  const userPauseRef = useRef(false)
  const hiddenAtRef = useRef(0)
  const lostRef = useRef(false)
  useEffect(() => {
    const vis = () => {
      hiddenAtRef.current = document.visibilityState === 'hidden' ? Date.now() : 0
      if (document.visibilityState !== 'visible' || !lostRef.current) return
      lostRef.current = false
      if (engineRef.current === 'youtube') ytRef.current?.playVideo?.()
    }
    document.addEventListener('visibilitychange', vis)
    return () => document.removeEventListener('visibilitychange', vis)
  }, [])
  // The dock can be dragged by its title bar anywhere on screen (bug #59); where it was left is remembered.
  // Only CSS moves it (translate), so the iframe is never reloaded.
  const dockRef = useRef(null)
  const [dockAt, setDockAt] = useState(() => load('ytDockPos', { x: 0, y: 0 }))
  const dragRef = useRef(null)
  const atRef = useRef(dockAt)
  atRef.current = dockAt
  const clampDock = useCallback((p) => {
    const el = dockRef.current
    if (!el || !el.classList.contains('show') || el.classList.contains('in-slot')) return p
    const r = el.getBoundingClientRect()
    const baseL = r.left - atRef.current.x // where it sits with no offset
    const baseT = r.top - atRef.current.y
    const pad = 6
    // Stay between the top bar and the phone's bottom bar (a full-screen player covers both).
    let top = pad
    let bottom = window.innerHeight - pad
    if (!document.querySelector('.np-full')) {
      const head = document.querySelector('.topbar')?.getBoundingClientRect()
      const nav = document.querySelector('.nav-mobile')?.getBoundingClientRect()
      if (head?.height) top = Math.max(top, head.bottom + pad)
      if (nav?.height) bottom = Math.min(bottom, nav.top - pad)
    }
    return {
      x: Math.round(Math.min(window.innerWidth - r.width - pad - baseL, Math.max(pad - baseL, p.x))),
      y: Math.round(Math.min(bottom - r.height - baseT, Math.max(top - baseT, p.y))),
    }
  }, [])
  const dockDown = (e) => {
    if (e.target.closest('button, .seekbar, .yt-frame') || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    dragRef.current = { sx: e.clientX, sy: e.clientY, from: dockAt, moved: false }
  }
  const dockMove = (e) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    d.moved = true
    setDockAt(clampDock({ x: d.from.x + dx, y: d.from.y + dy }))
  }
  const dockUp = () => {
    if (dragRef.current?.moved) setDockAt((p) => { save('ytDockPos', p); return p })
    dragRef.current = null
  }
  // YouTube's inner page sometimes keeps its old size after the frame changes (a small picture in a black box).
  // A 1 px nudge of the iframe, once the size has settled, makes it lay out again. The frame is watched, not the iframe.
  const frameRef = useRef(null)
  useEffect(() => {
    const el = frameRef.current
    if (!el || !window.ResizeObserver) return undefined
    let waits = []
    let back = 0
    const nudge = () => {
      const f = el.querySelector('iframe')
      if (!f || !el.clientWidth || !el.clientHeight) return
      f.style.width = 'calc(100% + 1px)'
      clearTimeout(back)
      back = setTimeout(() => { f.style.width = '' }, 60)
    }
    const ro = new ResizeObserver(() => { waits.forEach(clearTimeout); waits = [setTimeout(nudge, 250), setTimeout(nudge, 1200)] })
    ro.observe(el)
    return () => { ro.disconnect(); waits.forEach(clearTimeout); clearTimeout(back) }
  }, [])
  const [ytIdle, setYtIdle] = useState(false) // YouTube video paused or ended (not loading, not playing)
  // A Spotify playlist playing in EUTOPIA: { id, uri, name, image, mode }. mode 'context' = Spotify plays the
  // whole playlist and we follow it (next/previous go through Spotify; songs we hadn't listed are added as they
  // come); mode 'list' = our own list of its songs (shuffle, Liked Songs), played like any mix.
  const ctxRef = useRef(null)
  const [context, setContext] = useState(null)
  const setCtx = (c) => { ctxRef.current = c; setContext(c) }

  // On the Music tab the video sits inside the player instead of floating: { x, y, w, h, fixed } of the space kept
  // for it (page coordinates, so it scrolls with the page), null = float. Only CSS moves it; the iframe stays put.
  const [slotAt, setVideoSlot] = useState(null)
  const slot = slotAt?.away ? null : slotAt // 'away': the player is scrolled off, so the video follows as a small tile

  const track = queue[index] || null
  const engine = track?.source === 'spotify' ? 'spotify' : track ? 'youtube' : null
  const engineRef = useRef(null)
  engineRef.current = engine
  const isYouTube = engine === 'youtube'
  // The floating dock appeared, moved out of the player or changed size, or the screen did: keep it in bounds.
  const docked = isYouTube && !!slot
  const slimBar = ytMin && ytIdle && !playing
  useEffect(() => {
    const fit = () => setDockAt((p) => { const n = clampDock(p); return n.x === p.x && n.y === p.y ? p : n })
    const raf = requestAnimationFrame(fit)
    const t = setTimeout(fit, 250)
    window.addEventListener('resize', fit)
    return () => { cancelAnimationFrame(raf); clearTimeout(t); window.removeEventListener('resize', fit) }
  }, [ytMin, slimBar, isYouTube, docked, slotAt?.away, clampDock])

  // Learning: when the listener moves on, decide whether that was a skip or a full listen.
  const settleListen = useCallback(() => {
    const L = listenRef.current
    listenRef.current = null
    if (!L || L.done || L.failed) return
    const skipped = L.max < 30 && (!L.duration || L.max < L.duration * 0.5)
    recordPlay(L.track, L.max, skipped, { bucket: bucketRef.current, duration: L.duration, from: fromRef.current })
    if (skipped) recordSkip(bucketRef.current, L.track, L.max)
    else if (L.duration && L.max >= L.duration * 0.7) recordComplete(bucketRef.current, L.track)
  }, [])
  // A song that played to its end.
  const finishListen = (L) => {
    L.done = true
    recordComplete(bucketRef.current, L.track)
    recordPlay(L.track, Math.max(L.max, L.duration || 0), false, { bucket: bucketRef.current, duration: L.duration, from: fromRef.current })
  }
  const beginListen = (t) => {
    listenRef.current = { track: t, max: 0, duration: t.duration || 0, done: false, failed: false }
    markPlayed(t.id)
  }
  const noteTime = (time, duration) => {
    const L = listenRef.current
    if (L) { L.max = Math.max(L.max, time || 0); if (duration) L.duration = duration }
    clock.sync(time || 0)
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
            if (e.data === 2 && !userPauseRef.current && hiddenAtRef.current && Date.now() - hiddenAtRef.current < 3000) {
              e.target.playVideo() // paused by the page hiding, not by the listener
              return
            }
            if (e.data === 1) lostRef.current = false
            else if (e.data === 2 && !userPauseRef.current && document.visibilityState === 'hidden' && Date.now() - hiddenAtRef.current < 10000) lostRef.current = true
            setYtIdle(e.data === 2 || e.data === 0)
            // Buffering (3) holds the beat exactly like a pause does.
            clock.sync(e.target.getCurrentTime?.() || 0)
            clock.setRunning(e.data === 1)
            wakeBeats()
            if (e.data === 1) { userPauseRef.current = false; setPlaying(true) }
            else if (e.data === 2) setPlaying(false)
            else if (e.data === 0) onEndedRef.current()
          },
          onPlaybackRateChange: (e) => clock.setRate(e.data),
          onError: (e) => {
            if (engineRef.current !== 'youtube') return
            if (listenRef.current) listenRef.current.failed = true
            markBlocked(e.target.getVideoData?.()?.video_id) // never offer it again (bug #60)
            setPlaying(false)
            setYtIdle(false) // keep the error visible in the tile until the next song starts
            setError(`This song can't play outside YouTube (${YT_ERRORS[e.data] || 'error'}). Skipping…`)
            setTimeout(() => nextRef.current(), 1200)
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
    // Starting a whole playlist: until Spotify reports it, its state still describes what played before.
    if (ctxRef.current?.mode === 'context' && s.context && s.context !== ctxRef.current.uri) return
    let q = queueRef.current
    let at = q.findIndex((t) => t.uri === s.uri)
    // Spotify may play a market-specific copy of a song (another id): match it by title and artist.
    if (at < 0 && s.track) at = q.findIndex((t) => t.title === s.track.title && t.artist === s.track.artist)
    // Playing a whole playlist: a song we hadn't listed (someone else's playlist, or past what we loaded).
    // Only once Spotify reports this playlist as what it plays, so the song from before can't slip in.
    const ctx = ctxRef.current
    if (at < 0 && ctx?.mode === 'context' && s.track && s.context === ctx.uri) {
      const i = indexRef.current
      if (q[i]?.placeholder) {
        q = q.map((t, k) => (k === i ? s.track : t))
        at = i
        listenRef.current = null
        beginListen(s.track)
      } else {
        q = [...q, s.track]
        at = q.length - 1
      }
      queueRef.current = q
      setQueue(q)
    }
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
        name: 'SkyHaze', volume: volumeRef.current,
        getOAuthToken: (cb) => { spotifyToken().then(cb).catch(() => {}) },
      })
      const timer = setTimeout(() => reject(new Error('The Spotify player did not start.')), 12000)
      player.addListener('ready', ({ device_id: id }) => { clearTimeout(timer); sp.deviceId = id; resolve(id) })
      player.addListener('not_ready', () => { sp.deviceId = null })
      player.addListener('player_state_changed', (st) => st && onSpotifyStateRef.current(fromSdk(st)))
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

  /** Android app, Music screen open: connect to Spotify now, so a tap only has to send "play". */
  const warmSpotify = useCallback(() => {
    const sp = spRef.current
    if (browserPlaybackSupported() || startingRef.current || sp.warming) return
    sp.warming = true
    warmSpotifyApp().then((d) => { sp.warm = d }).finally(() => { sp.warming = false })
  }, [])

  /** Starts Spotify on `what` (track URIs, or { context, offsetUri } for a whole playlist). Call inside the tap. */
  const startSpotify = useCallback((what, appUri, key) => {
    ytRef.current?.pauseVideo?.()
    engineRef.current = 'spotify'
    spRef.current.player?.activateElement?.() // inside the tap, so the browser allows sound
    const sp = spRef.current
    if (browserPlaybackSupported()) { ensureSpotify().then((id) => spotifyStart(id, what)).catch(spotifyFailed); return }
    // Phones: the Spotify app plays. connectPlay wakes it if it's asleep in the background; if it isn't
    // running at all (not in the device list), start it on this song/playlist and play once it comes online.
    sp.mode = 'connect'
    const run = ++playRunRef.current // a newer tap wins over this one
    const current = () => run === playRunRef.current
    setStarting(key)
    // The song is heard: show it as playing now, whatever else is still being arranged.
    let begun = false
    sp.want = Array.isArray(what) ? what[0] : what.offsetUri
    sp.before = sp.now
    sp.tapAt = Date.now()
    sp.began = () => {
      if (begun || !current()) return
      begun = true
      setNotice(null)
      setStarting(null)
      sp.quiet = Date.now() + 1500 // the Web API still describes the song before for a moment
      setPlaying(true)
    }
    const hint = sp.deviceId ? { id: sp.deviceId } : sp.warm
    connectPlay(what, { hint, current })
      .catch((err) => {
        if (begun || err?.reason !== 'NO_ACTIVE_DEVICE' || !current()) throw err
        // Android app: start Spotify hidden in the background, no screen switch. Website, or if Spotify
        // refuses: open the Spotify app as before.
        return wakeSpotifyApp(appUri)
          .then((r) => {
            if (r?.played) sp.began()
            return waitForSpotifyDevice({ timeout: 15000 })
          })
          .catch((e) => {
            if (begun || !current()) throw e
            startingRef.current = null // the listener may come back and tap again
            sp.deviceId = null
            setNotice('Opening Spotify…')
            openSpotifyApp(appUri)
            return waitForSpotifyDevice()
          })
          .then((d) => {
            if (!current()) return null
            // Already playing just this song: hand over the rest of the list from where it is now.
            if (begun && ((Array.isArray(what) && what.length === 1) || !playingRef.current)) return d
            return connectPlay(what, { current, at: () => (begun ? progressRef.current.time * 1000 : 0) })
          })
      })
      .then((d) => {
        if (!d || !current()) return
        sp.began()
        sp.deviceId = d.id
        if (d.supports_volume !== undefined) setConnectVolume(d.supports_volume)
      })
      .catch((err) => {
        if (!current()) return
        sp.warm = null
        if (begun) { sp.deviceId = null; return } // it plays; the state poll finds the device
        setNotice(null)
        setStarting(null)
        if (err?.status === 404 || err?.reason === 'NO_ACTIVE_DEVICE') sp.deviceId = null
        spotifyFailed(err)
      })
  }, [ensureSpotify, spotifyFailed, setStarting])

  const startAt = useCallback((i, list = queueRef.current) => {
    const t = list[i]
    if (!t) return
    const key = `${ctxRef.current?.uri || ''}|${t.id}|${list.length}`
    if (startingRef.current === key) { setIndex(i); return } // already starting this song
    setStarting(null)
    settleListen()
    setError(null)
    setNotice(null)
    lostRef.current = false
    playRunRef.current++ // cancels a Spotify launch still waiting for an earlier song
    setIndex(i)
    setProgress({ time: 0, duration: 0 })
    if (!t.placeholder) beginListen(t)
    if (t.source === 'spotify') {
      const ctx = ctxRef.current
      if (ctx?.mode === 'context') startSpotify({ context: ctx.uri, offsetUri: t.placeholder ? null : t.uri }, t.placeholder ? ctx.uri : t.uri, key)
      else {
        // Shuffle / repeat-all: hand Spotify the whole list (from this song, wrapping round), not just the rest.
        const whole = shuffleRef.current || repeatRef.current === 'all'
        const uris = (whole ? [...list.slice(i), ...list.slice(0, i)] : list.slice(i))
          .filter((x) => x.source === 'spotify' && x.uri).map((x) => x.uri)
        startSpotify(uris, uris[0], key)
      }
      const run = playRunRef.current
      setTimeout(() => { if (run === playRunRef.current) syncSpotifyModesRef.current() }, 2500) // once the device plays
    } else {
      const sp = spRef.current
      if (engineRef.current === 'spotify' && sp.deviceId) (sp.mode === 'sdk' ? sp.player?.pause() : spotifyPause(sp.deviceId))?.catch?.(() => {})
      engineRef.current = 'youtube'
      setYtIdle(false) // a song is loading: show the player, never start one inside the folded bar
      // Called inside the tap handler when the player already exists, so mobile browsers allow sound.
      if (ytRef.current) ytRef.current.loadVideoById(t.videoId)
      else ensureYouTube().then((p) => p.loadVideoById(t.videoId)).catch(() => setError('The YouTube player could not load.'))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ensureYouTube, startSpotify, settleListen])

  const playTrack = useCallback((t, list, { bucket, from } = {}) => {
    const q = list || [t]
    fromRef.current = from || null
    if (bucket) bucketRef.current = bucket
    setCtx(null)
    setQueue(q)
    startAt(Math.max(0, q.findIndex((x) => x.id === t.id)), q)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt])

  /**
   * Plays a Spotify playlist in EUTOPIA's player. `tracks` = its songs when we could list them (empty for
   * someone else's playlist: Spotify then plays it and each song appears as it starts); `start` = the song to
   * begin with; mode 'context' plays the whole playlist through Spotify, 'list' plays our list (shuffle).
   */
  const playPlaylist = useCallback(({ playlist, tracks = [], start = null, mode = 'context', bucket }) => {
    fromRef.current = 'playlist'
    if (bucket) bucketRef.current = bucket
    setCtx({ id: playlist.id, uri: playlist.uri, name: playlist.name, image: playlist.image || '', mode })
    const q = tracks.length ? tracks : [{
      id: `ctx:${playlist.id}`, placeholder: true, source: 'spotify', uri: null, title: playlist.name,
      artist: 'Starting the playlist…', album: '', artwork: playlist.image || '', artworkSmall: playlist.image || '', duration: 0, tags: [],
    }]
    setQueue(q)
    queueRef.current = q
    startAt(Math.max(0, start ? q.findIndex((x) => x.id === start.id) : 0), q)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt])

  const toggle = useCallback(() => {
    if (startingRef.current) return // it plays as soon as Spotify is ready
    if (engineRef.current === 'spotify') {
      const sp = spRef.current
      if (!sp.deviceId && sp.mode === 'connect' && playingRef.current) { // the app plays, its device id isn't known yet
        setPlaying(false)
        spotifyAppControl('pause').catch(() => setPlaying(true))
        return
      }
      if (!sp.deviceId) {
        // Phones: the last start failed (no Spotify app found), so play means "try this song again",
        // which launches Spotify if needed.
        if (sp.mode === 'connect' && !playingRef.current) startAt(indexRef.current)
        return
      }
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
    if (p.getPlayerState?.() === 1) { userPauseRef.current = true; lostRef.current = false; p.pauseVideo() } else { setYtIdle(false); p.playVideo() } // unfold the bar first: the video is visible whenever it plays
  }, [spotifyFailed, startAt])

  // A whole playlist playing through Spotify: Spotify knows what comes next (and its own shuffle/repeat), so
  // next/previous go to Spotify and the state poll moves our player along.
  const spotifySkip = useCallback((dir) => {
    if (startingRef.current) return
    const sp = spRef.current
    if (!sp.deviceId) { if (sp.mode === 'connect' && !playingRef.current) startAt(indexRef.current); return }
    if (sp.mode === 'sdk') { (dir === 'next' ? sp.player?.nextTrack() : sp.player?.previousTrack())?.catch?.(() => {}); return }
    ;(dir === 'next' ? spotifyNext(sp.deviceId) : spotifyPrevious(sp.deviceId)).then(() => setTimeout(() => {
      spotifyState().then((st) => st?.item && onSpotifyStateRef.current({
        uri: st.item.uri, paused: !st.is_playing, position: st.progress_ms || 0, duration: st.item.duration_ms || 0,
        track: apiTrack(st.item), context: st.context?.uri || null,
      })).catch(() => {})
    }, 700)).catch((err) => {
      if (err?.status === 404) { sp.deviceId = null; return }
      spotifyFailed(err)
    })
  }, [startAt, spotifyFailed])
  const inContext = () => engineRef.current === 'spotify' && ctxRef.current?.mode === 'context'

  // Shuffled order for the current queue, starting with the song playing. Rebuilt when the queue changes.
  const shuffleOrder = (fresh = false) => {
    const q = queueRef.current
    const i = Math.max(0, indexRef.current)
    const o = orderRef.current
    if (!fresh && o.q === q && o.order.length === q.length) return o.order
    const rest = q.map((_, k) => k).filter((k) => k !== i)
    for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]] }
    orderRef.current = { q, order: [i, ...rest] }
    return orderRef.current.order
  }
  /** Index to play after this one; -1 = stop. auto = the song ended by itself (repeat-one applies). */
  const pickNext = (auto) => {
    const q = queueRef.current
    const i = indexRef.current
    const n = q.length
    if (!n) return -1
    if (auto && repeatRef.current === 'one') return i
    const wrap = repeatRef.current === 'all' || !auto // a tap on Next always goes on
    if (shuffleRef.current && n > 1) {
      const order = shuffleOrder()
      const pos = order.indexOf(i)
      if (pos >= 0 && pos < n - 1) return order[pos + 1]
      return wrap ? shuffleOrder(true)[1] : -1 // end of the shuffled round: a new shuffle
    }
    if (i + 1 < n) return i + 1
    return wrap && n > 1 ? 0 : -1
  }

  const next = useCallback(() => {
    if (inContext()) { spotifySkip('next'); return }
    const j = pickNext(false)
    if (j >= 0) startAt(j)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt, spotifySkip])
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
    if (inContext()) { spotifySkip('previous'); return }
    if (shuffleRef.current && q.length > 1) {
      const order = shuffleOrder()
      const pos = order.indexOf(indexRef.current)
      if (pos > 0) { startAt(order[pos - 1]); return }
    }
    startAt((indexRef.current - 1 + q.length) % q.length)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt, seek, spotifySkip])

  const stop = useCallback(() => {
    settleListen()
    const sp = spRef.current
    if (engineRef.current === 'spotify' && sp.deviceId) (sp.mode === 'sdk' ? sp.player?.pause() : spotifyPause(sp.deviceId))?.catch?.(() => {})
    lostRef.current = false
    ytRef.current?.stopVideo?.()
    playRunRef.current++
    setStarting(null)
    setCtx(null)
    setQueue([]); setIndex(-1); setPlaying(false); setError(null); setNotice(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settleListen])

  const onEnded = useCallback(() => {
    const L = listenRef.current
    if (L && !L.done) finishListen(L)
    const j = pickNext(true)
    if (j >= 0) startAt(j)
    else setPlaying(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt])

  // Spotify plays its queue on its own device: set the same shuffle / repeat there.
  const syncSpotifyModes = useCallback(() => {
    const sp = spRef.current
    if (engineRef.current !== 'spotify' || !sp.deviceId) return
    const r = repeatRef.current
    spotifyShuffle(sp.deviceId, shuffleRef.current).catch(() => {})
    spotifyRepeat(sp.deviceId, r === 'one' ? 'track' : r === 'all' ? 'context' : 'off').catch(() => {})
  }, [])
  const syncSpotifyModesRef = useRef(syncSpotifyModes)
  syncSpotifyModesRef.current = syncSpotifyModes

  const toggleShuffle = useCallback(() => {
    const on = !shuffleRef.current
    shuffleRef.current = on
    setShuffleState(on)
    save('playerShuffle', on)
    if (on) shuffleOrder(true)
    syncSpotifyModes()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncSpotifyModes])
  const cycleRepeat = useCallback(() => {
    const r = { off: 'all', all: 'one', one: 'off' }[repeatRef.current] || 'off'
    repeatRef.current = r
    setRepeatState(r)
    save('playerRepeat', r)
    syncSpotifyModes()
  }, [syncSpotifyModes])
  const onEndedRef = useRef(onEnded)
  onEndedRef.current = onEnded
  const onSpotifyStateRef = useRef(onSpotifyState)
  onSpotifyStateRef.current = onSpotifyState
  // Android app: Spotify tells us the moment a song starts, pauses or changes.
  useEffect(() => onSpotifyApp((s) => {
    const sp = spRef.current
    const prev = sp.now
    sp.now = s.uri
    if (engineRef.current !== 'spotify' || sp.mode !== 'connect') return
    const t = queueRef.current[indexRef.current]
    if (sp.busy) {
      if (!hasStarted(s, { uri: sp.want, title: t?.title, before: sp.before, since: Date.now() - sp.tapAt })) return // still the song before
      sp.began?.()
    } else if (s.uri !== sp.want && s.title !== t?.title && s.uri !== prev && Date.now() < (sp.quiet || 0)) return
    onSpotifyStateRef.current({ uri: s.uri, paused: s.paused, position: s.position || 0, duration: s.duration || 0, track: null, context: null })
  }), [])
  const spotifyFailedRef = useRef(spotifyFailed)
  spotifyFailedRef.current = spotifyFailed
  const progressRef = useRef(progress)
  progressRef.current = progress

  // Signed-in listening time (services/tracking.js).
  useEffect(() => { setMusicPlaying(playing) }, [playing])
  // The beat clock follows the song and its state (YouTube also reports buffering and speed above).
  const refreshBeat = useCallback(() => {
    const t = queueRef.current[indexRef.current]
    if (t) clock.song(beatFor(t, desiTempo(t, songMode(t).id) || MODES[songMode(t).id].bpm, autoBeat(t), tuneOf(t))); else clock.song({ bpm: 0 })
  }, [])
  useEffect(() => { clock.sync(0); clock.setRate(1); refreshBeat() }, [track?.id, refreshBeat])
  useEffect(() => { clock.setRunning(playing); wakeBeats() }, [playing])
  useEffect(() => onTune(refreshBeat), [refreshBeat])
  useEffect(() => { if (playing) loadTune(track) }, [playing, track?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // The real beat is looked up once the length is known; it takes over as soon as it arrives.
  const beatDur = Math.round(progress.duration || 0)
  useEffect(() => { if (playing && track && beatDur) lookUp(track, beatDur) }, [playing, track?.id, beatDur]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (playing && track) learnMode(track) }, [playing, track?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const a = onAutoBeat(refreshBeat); const b = onSongMode(refreshBeat); return () => { a(); b() } }, [refreshBeat])

  // Changing what comes next. The song playing stays where it is.
  const editQueue = useCallback((fn) => {
    const q = queueRef.current
    const cur = q[indexRef.current]
    const n = fn(q)
    if (n === q) return
    const at = n.indexOf(cur)
    queueRef.current = n
    indexRef.current = at
    setQueue(n)
    setIndex(at)
  }, [])
  const moveInQueue = useCallback((from, to) => editQueue((q) => {
    if (from === to || !q[from] || to < 0 || to >= q.length) return q
    const n = [...q]
    const [t] = n.splice(from, 1)
    n.splice(to, 0, t)
    return n
  }), [editQueue])
  const removeFromQueue = useCallback((i) => editQueue((q) => (i === indexRef.current ? q : q.filter((_, k) => k !== i))), [editQueue])
  const playNext = useCallback((t) => editQueue((q) => { const i = indexRef.current; const rest = q.filter((x, k) => k === i || x.id !== t.id); const at = rest.indexOf(q[i]) + 1; return [...rest.slice(0, at), t, ...rest.slice(at)] }), [editQueue])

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
    let asked = 0
    const tick = () => {
      if (engine === 'youtube') {
        const p = ytRef.current
        if (p?.getCurrentTime) noteTime(p.getCurrentTime(), p.getDuration())
      } else if (!connect) {
        sp.player?.getCurrentState().then((st) => st && onSpotifyStateRef.current(fromSdk(st)))
      } else if (document.visibilityState === 'visible') {
        // Starting a song: Spotify's answer to "play" can be late or lost, so its state decides when the song is heard.
        const settling = () => sp.busy || Date.now() < (sp.quiet || 0)
        if (sp.busy) {
          const since = Date.now() - sp.tapAt
          if (since > 50000) {
            playRunRef.current++
            setStarting(null); setNotice(null); setPlaying(false)
            setError("Spotify didn't start. Open the Spotify app, then tap play again.")
            return
          }
          if (Date.now() - asked < (since < 12000 ? 1400 : 4000)) return
          asked = Date.now()
          const run = playRunRef.current
          spotifyState().then((st) => {
            if (!st?.item || !sp.busy || run !== playRunRef.current) return
            const s = { uri: st.item.uri, title: st.item.name, paused: !st.is_playing, position: st.progress_ms || 0, duration: st.item.duration_ms || 0, track: apiTrack(st.item), context: st.context?.uri || null }
            if (!hasStarted(s, { uri: sp.want, title: queueRef.current[indexRef.current]?.title, before: sp.before, since: Date.now() - sp.tapAt })) return
            sp.now = s.uri
            sp.began?.()
            if (st.device?.id) { sp.deviceId = st.device.id; setConnectVolume(st.device.supports_volume !== false) }
            onSpotifyStateRef.current(s)
          }).catch(() => {})
          return
        }
        if (settling()) return
        // Every request counts against the Spotify quota (bug #48): ask every 5 s while playing, 15 s while
        // paused (30 s while Spotify is refusing reads); in between the bar moves on by itself.
        const every = spotifyHold() ? 30e3 : playing ? 5000 : 15000
        if (Date.now() - asked < every) {
          if (playing) setProgress((p) => (p.duration ? { ...p, time: Math.min(p.time + 1, p.duration) } : p))
          return
        }
        asked = Date.now()
        spotifyState().then((st) => {
          // Follow the app's current id (Android restarts it under a new one) and what it allows.
          if (st?.device?.id) { sp.deviceId = st.device.id; setConnectVolume(st.device.supports_volume !== false) }
          if (st?.item && !sp.busy) sp.now = st.item.uri
          return st
        }).then((st) => st?.item && !settling() && onSpotifyStateRef.current({
          uri: st.item.uri, paused: !st.is_playing, position: st.progress_ms || 0, duration: st.item.duration_ms || 0,
          track: apiTrack(st.item), context: st.context?.uri || null,
        })).catch(() => {})
      }
    }
    const id = setInterval(tick, connect ? 1000 : engine === 'spotify' ? 1000 : 500)
    return () => clearInterval(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine, playing])

  // Lock-screen / headset controls and artwork. (On phones Spotify's own app owns the lock screen.)
  useEffect(() => {
    const ms = navigator.mediaSession
    if (!ms || !track) return
    try {
      ms.metadata = new window.MediaMetadata({
        title: track.title, artist: track.artist, album: track.album || 'SkyHaze',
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
    track, queue, index, playing, starting, warmSpotify, duration: beatDur, volume, error, notice, bucket: bucketRef.current, spotifyBlocked,
    context, // the Spotify playlist playing, if any: { id, uri, name, image, mode }
    // false while the phone's Spotify app plays and won't take remote volume (its hardware buttons do)
    volumeControl: engine !== 'spotify' || spRef.current.mode !== 'connect' || connectVolume,
    playTrack, playPlaylist, toggle, next, prev, seek, setVolume, stop, prepareYouTube: ensureYouTube,
    shuffle, repeat, toggleShuffle, cycleRepeat, moveInQueue, removeFromQueue, playNext, refreshBeat, startAt, setVideoSlot,
    clearSpotifyBlock: () => setSpotifyBlocked(false),
  }), [track, queue, index, playing, starting, warmSpotify, beatDur, volume, error, notice, spotifyBlocked, context, connectVolume, engine, playTrack, playPlaylist, toggle, next, prev, seek, setVolume, stop, ensureYouTube, shuffle, repeat, toggleShuffle, cycleRepeat, moveInQueue, removeFromQueue, playNext, refreshBeat, startAt])

  return (
    <PlayerContext.Provider value={value}>
      <ProgressContext.Provider value={progress}>{children}</ProgressContext.Provider>
      {/* Persistent YouTube dock: visible whenever a YouTube song is loaded, on every view. Full size, a small
          tile (minimized while playing) or a slim bar (minimized while paused). The iframe is never removed or
          moved, which would reload it and stop the song. */}
      <div
        ref={dockRef}
        style={slot && isYouTube ? { left: slot.x, top: slot.y, width: slot.w, height: slot.h, position: slot.fixed ? 'fixed' : 'absolute' } : { '--dx': `${dockAt.x}px`, '--dy': `${dockAt.y}px` }}
        className={`yt-dock glass-strong${isYouTube ? ' show' : ''}${slot && isYouTube ? ' in-slot' : ''}${slot && isYouTube ? '' : ytMin || slotAt?.away ? ' min' : ''}${!(slot && isYouTube) && ytMin && ytIdle && !playing ? ' bar' : ''}`}
        aria-hidden={!isYouTube} role="region" aria-label="YouTube player"
        onPointerDown={dockDown} onPointerMove={dockMove} onPointerUp={dockUp} onPointerCancel={dockUp}
      >
        <div className="yt-dock-head" title="Drag to move">
          <GripVertical size={14} className="yt-grip" aria-hidden="true" />
          {ytMin && ytIdle && !playing && (
            <button type="button" className="icon-btn yt-bar-play" onClick={toggle} aria-label={`Play ${isYouTube ? track.title : ''}`} tabIndex={isYouTube ? 0 : -1}>
              <Play size={15} />
            </button>
          )}
          <span title={isYouTube ? `${track.title} · ${track.artist}` : ''}>{isYouTube ? track.title : ''}</span>
          <button
            type="button" className="icon-btn" onClick={() => setYtMin(!ytMin)} tabIndex={isYouTube ? 0 : -1}
            aria-label={ytMin ? 'Expand YouTube player' : 'Minimize YouTube player'} title={ytMin ? 'Expand' : 'Minimize'}
          >
            {ytMin ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
          </button>
          <button type="button" className="icon-btn" onClick={stop} aria-label="Close YouTube player" title="Close" tabIndex={isYouTube ? 0 : -1}><X size={15} /></button>
        </div>
        <div ref={frameRef} className="yt-frame"><div ref={ytHostRef} /></div>
        {isYouTube && !(ytMin && ytIdle && !playing) && <SeekBar time={progress.time} duration={progress.duration} onSeek={seek} compact />}
      </div>
    </PlayerContext.Provider>
  )
}

export const usePlayer = () => useContext(PlayerContext)
/** { time, duration } in seconds, renewed on every tick. */
export const useProgress = () => useContext(ProgressContext)

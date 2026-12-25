import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import SpotifyAccessRequest from './SpotifyAccessRequest.jsx'
import {
  Play, Pause, SkipBack, SkipForward, Volume2, ExternalLink, ListMusic, Loader2, RotateCw, RefreshCw, X, Heart, Shuffle, Repeat, Repeat1, SlidersHorizontal,
} from 'lucide-react'
import { fetchMix, forYouMix, pickCards, searchMusic, SOURCE_LABEL } from '../../services/musicApi.js'
import { browserPlaybackSupported, connectSpotify, disconnectSpotify, saveToSpotifyLibrary, spotifyHold, spotifyTopArtists } from '../../services/spotify.js'
import { mixScore, recordMixUse, setExternalArtists, setTasteFestival } from '../../utils/musicTaste.js'
import { useMusicService } from '../../hooks/useMusicService.js'
import { buildMusicProfile, cleanLangs, LANGUAGES } from '../../engines/musicMood.js'
import { isLiked, likedTracks, onLikesChanged, toggleLike, tuned } from '../../utils/musicTaste.js'
import { load, onSaved, save } from '../../utils/storage.js'
import { usePlayer } from '../../hooks/usePlayer.jsx'
import { Meteo } from '../WeatherCards/meteoIcons.jsx'
import { mixIcon } from './mixIcon.js'
import { ListHeart, MusicNotes } from './phosphor.jsx'
import { SpotifyPlaylistRow, usePlaylistTracks } from './SpotifyPlaylists.jsx'
import NowPlaying from './NowPlaying.jsx'
import YouTubePlaylists, { useYouTubePlaylist } from './YouTubePlaylists.jsx'
import { onBeat } from '../../music/beatClock.js'
import { useSettings } from '../../hooks/useSettings.jsx'
import SearchSuggest from './SearchSuggest.jsx'
import { Dropped, TuneRow, useTuning, Why } from './Tune.jsx'
import { countMiss } from '../../services/searchMisses.js'
import { missText } from '../../recs/clean.js'

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
/** " in about N minutes" until Spotify's hold ends ("" when under a minute). */
const holdIn = (hold) => { const min = Math.ceil((hold.until - Date.now()) / 60e3); return min > 1 ? ` in about ${min} minutes` : '' }

export function PlayerControls({ compact = false }) {
  const { track, playing, toggle, next, prev, queue, context, shuffle, repeat, toggleShuffle, cycleRepeat } = usePlayer()
  // A whole Spotify playlist knows its own next song even when we only list the one playing.
  const canNext = queue.length > 1 || context?.mode === 'context'
  return (
    <div className={`controls${compact ? ' compact' : ''}`}>
      <button
        className={`icon-btn mode-btn${shuffle ? ' on' : ''}`} onClick={toggleShuffle} aria-pressed={shuffle}
        aria-label={shuffle ? 'Shuffle on' : 'Shuffle off'} title={shuffle ? 'Shuffle: on' : 'Shuffle: off'}
      ><Shuffle size={compact ? 15 : 18} /></button>
      <button className="icon-btn" onClick={prev} disabled={!track} aria-label="Previous track"><SkipBack size={compact ? 18 : 22} /></button>
      <button className="play-btn" onClick={toggle} disabled={!track} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? <Pause size={compact ? 18 : 24} /> : <Play size={compact ? 18 : 24} />}
      </button>
      <button className="icon-btn" onClick={next} disabled={!track || !canNext} aria-label="Next track"><SkipForward size={compact ? 18 : 22} /></button>
      <button
        className={`icon-btn mode-btn${repeat !== 'off' ? ' on' : ''}`} onClick={cycleRepeat} aria-pressed={repeat !== 'off'}
        aria-label={`Repeat ${repeat === 'one' ? 'this song' : repeat === 'all' ? 'all' : 'off'}`}
        title={repeat === 'one' ? 'Repeat: this song' : repeat === 'all' ? 'Repeat: all' : 'Repeat: off'}
      >{repeat === 'one' ? <Repeat1 size={compact ? 15 : 18} /> : <Repeat size={compact ? 15 : 18} />}</button>
    </div>
  )
}

// Brand marks: Spotify (green disc, three arcs) and YouTube (red rounded rectangle, white play).
const SpotifyLogo = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#1ed760" />
    <path d="M6.2 9.4c3.9-1.1 8.2-.8 11.6 1.2M6.8 12.6c3.2-.9 6.6-.6 9.5 1M7.4 15.6c2.5-.7 5.1-.5 7.3.8" fill="none" stroke="#000" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
)
const YouTubeLogo = () => (
  <svg viewBox="0 0 24 17" width="20" height="14" aria-hidden="true">
    <rect width="24" height="17" rx="4.5" fill="#ff0000" />
    <path d="M9.6 4.8v7.4l6.3-3.7z" fill="#fff" />
  </svg>
)

export const SourceBadge = ({ source }) => (
  <span className={`src-badge src-logo src-${source}`} title={SOURCE_LABEL[source] || source}>
    {source === 'youtube' ? <YouTubeLogo /> : <SpotifyLogo />}
    <span className="src-name">{SOURCE_LABEL[source] || source}</span>
  </span>
)

/** Re-renders the caller whenever a song is liked or unliked (here, on another view, or from the account). */
function useLikesVersion() {
  const [v, setV] = useState(0)
  useEffect(() => onLikesChanged(() => setV((n) => n + 1)), [])
  return v
}

/** Like / unlike; a Spotify like is also saved to the listener's Spotify library. */
function likeOrUnlike(bucket, track) {
  const nowLiked = toggleLike(bucket, track)
  if (nowLiked && track.source === 'spotify' && track.uri) saveToSpotifyLibrary(track.uri).catch(() => {})
  return nowLiked
}

export function LikeButton({ track, bucket, size = 18, className = '' }) {
  useLikesVersion()
  const liked = track ? isLiked(track.id) : false
  return (
    <button
      type="button" className={`icon-btn like-btn${liked ? ' on' : ''}${className ? ` ${className}` : ''}`} disabled={!track} aria-pressed={liked}
      aria-label={track ? `${liked ? 'Remove' : 'Add'} ${track.title} ${liked ? 'from' : 'to'} Liked songs` : 'Like this song'}
      title={liked ? 'Remove from Liked songs' : 'Add to Liked songs (also tunes future picks)'}
      onClick={() => likeOrUnlike(bucket, track)}
    >
      <Heart size={size} fill={liked ? 'currentColor' : 'none'} />
    </button>
  )
}

/** `tune`: the list is picks, so each song says why it's here and can be tuned (not for playlists or liked songs). */
export function TrackList({ tracks, onPlay, bucket, tune = false }) {
  const { track: current, playing, bucket: playerBucket } = usePlayer()
  const [open, setOpen] = useState(null)
  useTuning()
  const moment = bucket || playerBucket
  return (
    <ol className={`tracks${tune ? ' picks' : ''}`}>
      {tracks.map((t) => {
        const isCurrent = current?.id === t.id
        if (tune && !isCurrent && tuned(t) === 'no') return <li key={t.id}><Dropped track={t} bucket={moment} /></li>
        return (
          <li key={t.id} className={`${isCurrent ? 'current' : ''}${open === t.id ? ' tuning' : ''}`}>
            <button className="track" onClick={() => onPlay(t, tracks)} aria-label={`${isCurrent && playing ? 'Pause' : 'Play'} ${t.title} by ${t.artist}`}>
              <span className={`track-art${t.source === 'youtube' ? ' wide' : ''}`}>
                {t.artworkSmall ? <img src={t.artworkSmall} alt="" loading="lazy" /> : <ListMusic size={18} aria-hidden="true" />}
                <span className="track-state">{isCurrent && playing ? <Pause size={16} /> : <Play size={16} />}</span>
              </span>
              <span className="track-text">
                <strong>{t.title}</strong>
                <small>{t.artist}</small>
                {tune && <Why track={t} bucket={moment} />}
              </span>
              {t.discovery && <span className="src-badge discovery" title="Something new that fits this weather">New</span>}
              <SourceBadge source={t.source} />
            </button>
            <LikeButton track={t} bucket={moment} size={16} className="row-like" />
            {tune && (
              <button type="button" className="icon-btn tune-btn" aria-expanded={open === t.id} aria-controls={`tune-${t.id}`} aria-label={`Tune picks with ${t.title}`} title="More or less like this" onClick={() => setOpen(open === t.id ? null : t.id)}>
                <SlidersHorizontal size={16} aria-hidden="true" />
              </button>
            )}
            {tune && open === t.id && (tuned(t) === 'no' ? <Dropped track={t} bucket={moment} /> : <TuneRow track={t} bucket={moment} id={`tune-${t.id}`} />)}
          </li>
        )
      })}
    </ol>
  )
}

/** After a search that found nothing: may we count it, without who searched? Asked once, off until agreed. */
function MissNote({ term, languages, service }) {
  const { settings, keep } = useSettings()
  if (!missText(term)) return null
  if (settings.countMisses) return <p className="miss-note">Counted anonymously, so we know what’s missing.</p>
  return (
    <div className="miss-note">
      <span>May we count searches that find nothing? Only the words are kept, never who searched.</span>
      <button type="button" className="btn btn-ghost" onClick={() => { keep({ countMisses: true }); countMiss(term, languages, service) }}>Yes, count them</button>
    </div>
  )
}

/** A shuffled copy (Fisher–Yates). */
function shuffle(list) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const defaultLanguages = (loc) =>
  (loc?.country === 'IN' || /india/i.test(loc?.country || '') ? ['hi', 'en'] : ['en'])

export default function MusicView({ resolved, simulated, override = null, data = null }) {
  // `override` carries a forecast day's mood when opened from the Forecast page.
  const mood = override?.music || resolved.music
  const envId = override?.envId || resolved.id
  const {
    track: current, playing, playTrack, playPlaylist, context, queue, toggle, prepareYouTube, spotifyBlocked, clearSpotifyBlock,
  } = usePlayer()
  const { status, choice, setChoice, service, hasSpotify, spotifyConnected, spotifyName } = useMusicService()
  const [spotifyMsg, setSpotifyMsg] = useState(() => sessionStorage.getItem('spotifyLoginError') || '')
  useEffect(() => {
    sessionStorage.removeItem('spotifyLoginError')
    // Android app: the Spotify login comes back while this page is open (native/setup.js).
    const onAppLoginError = (e) => setSpotifyMsg(e.detail)
    window.addEventListener('eutopia:spotify-login-error', onAppLoginError)
    return () => window.removeEventListener('eutopia:spotify-login-error', onAppLoginError)
  }, [])
  // Spotify refused playback (not Premium, or not on the app's listener list): fall back to YouTube.
  useEffect(() => {
    if (!spotifyBlocked) return
    setSpotifyMsg('Spotify playback needs Premium (and, while the app is in Spotify’s Development Mode, your account added by the app owner). Switched to YouTube.')
    if (status?.youtube) setChoice('youtube')
    clearSpotifyBlock()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotifyBlocked])
  const connect = () => connectSpotify(status.spotify).catch((err) => setSpotifyMsg(err.message))
  // Song languages: asked once (pre-filled from the location), then changeable from a compact row.
  const [languages, setLanguagesState] = useState(() => cleanLangs(load('musicLangs', null)) || defaultLanguages(data?.location))
  // Saved choice made only of removed languages (Tamil, …) → ask again.
  const [langsAsked, setLangsAsked] = useState(() => Boolean(cleanLangs(load('musicLangs', null))))
  const [editLangs, setEditLangs] = useState(false)
  const setLanguages = (l) => { setLanguagesState(l); save('musicLangs', l) }
  useEffect(() => onSaved((key, value, from) => {
    if (key === 'musicLangs' && from === 'cloud' && cleanLangs(value)) { setLanguagesState(cleanLangs(value)); setLangsAsked(true) }
  }), [])
  const confirmLangs = () => { setLanguages(languages); setLangsAsked(true); setEditLangs(false) }
  useEffect(() => { if (service === 'youtube') prepareYouTube().catch(() => {}) }, [service, prepareYouTube])
  const ready = service === 'youtube' || (service === 'spotify' && spotifyConnected)

  const fetchedAt = data?.fetchedAt
  const profile = useMemo(() => buildMusicProfile({
    env: envId,
    current: override ? null : data?.current,
    sun: override ? override.sun : data?.current,
    tzOffset: data?.tzOffset ?? 0,
    at: override?.at ?? Date.now() / 1000,
    location: data?.location,
    languages,
    hourly: override ? null : data?.hourly,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [envId, override, fetchedAt, languages.join()])

  // The 2-hour window the mix cards rotate on (checked every minute while the page is open).
  const slotOf = () => Math.floor((Date.now() + (data?.tzOffset ?? 0) * 1000) / (2 * 3600e3))
  const [slot, setSlot] = useState(slotOf)
  useEffect(() => {
    const id = setInterval(() => setSlot(slotOf()), 60e3)
    return () => clearInterval(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.tzOffset])

  // Spotify listeners: load their top artists (For you + ranking boost).
  const [tasteTick, setTasteTick] = useState(0)
  useEffect(() => {
    if (service !== 'spotify' || !spotifyConnected) return
    let live = true
    spotifyTopArtists().then((names) => { if (live && names) { setExternalArtists(names); setTasteTick((n) => n + 1) } })
    return () => { live = false }
  }, [service, spotifyConnected])

  const mixes = useMemo(() => {
    const base = service === 'spotify' ? profile.spotifyMixes : service === 'youtube' ? profile.ytMixes : []
    // The listener's habits reorder the weather's mixes (stable: unused mixes keep the weather's order).
    const weather = base.map((m, i) => ({ m, i, s: mixScore(profile.bucket, m.name) }))
      .sort((a, b) => (b.s - a.s) || (a.i - b.i)).map((x) => x.m)
    const mine = service && !override ? forYouMix(profile, service) : null
    const all = mine ? [mine, ...weather] : weather
    // 7 cards; the unpinned ones rotate every 2 hours.
    return pickCards(all, {
      count: 7, scoreOf: (m) => mixScore(profile.bucket, m.name), tzOffset: data?.tzOffset ?? 0,
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, profile, tasteTick, slot])
  // Liked songs: the listener's own playlist for the chosen service, kept on this device and in their account.
  const likesVersion = useLikesVersion()
  const liked = useMemo(() => (service ? likedTracks(service) : []), [service, likesVersion])
  const likedElsewhere = useMemo(() => {
    const other = service === 'spotify' ? 'youtube' : service === 'youtube' ? 'spotify' : null
    return other && (other === 'youtube' || hasSpotify) ? { service: other, count: likedTracks(other).length } : null
  }, [service, hasSpotify, likesVersion])
  const likedCard = service ? { id: `liked:${service}`, liked: true, name: 'Liked songs' } : null
  // Shown right after For you (or first), outside the 2-hour rotation.
  const cards = !likedCard ? mixes : mixes[0]?.forYou ? [mixes[0], likedCard, ...mixes.slice(1)] : [likedCard, ...mixes]

  const [mixId, setMixId] = useState(null)
  // Opening the tab starts on the weather's picks, not on Liked songs.
  const mix = cards.find((m) => m.id === mixId) || mixes[0] || likedCard
  const showLiked = Boolean(mix?.liked)

  useEffect(() => { setTasteFestival(profile.festival); return () => setTasteFestival(null) }, [profile.festival])

  // A Spotify playlist opened from "Your Spotify playlists" (shown in the track panel instead of a mix).
  const [plSel, setPlSel] = useState(null)
  const openPl = service === 'spotify' && spotifyConnected ? plSel : null
  const plSp = usePlaylistTracks(openPl)
  // A YouTube playlist opened by link or from the listener's Google account.
  const [ytSel, setYtSel] = useState(null)
  const openYt = service === 'youtube' ? ytSel : null
  const region = data?.location?.country?.length === 2 ? data.location.country.toUpperCase() : 'IN'
  const ytl = useYouTubePlaylist(openYt, region)
  const [ytPlaying, setYtPlaying] = useState(null)
  const pl = plSp

  const [input, setInput] = useState('')
  const [term, setTerm] = useState('') // submitted search; empty = follow the mix
  const [state, setState] = useState({ status: 'loading', tracks: [], error: '' })
  const [attempt, setAttempt] = useState(0)

  // Songs inside a card reshuffle (by the same ranking rules) every 30 min, and on Refresh (bug #32).
  const shuffleSlotOf = () => Math.floor(Date.now() / 1800e3)
  const [shuffleSlot, setShuffleSlot] = useState(shuffleSlotOf)
  useEffect(() => {
    const id = setInterval(() => setShuffleSlot(shuffleSlotOf()), 60e3)
    return () => clearInterval(id)
  }, [])
  const [refreshes, setRefreshes] = useState(0)
  const mixKey = mix ? `${service}|${mix.id}|${mix.q || mix.queries?.join('|')}|${shuffleSlot}|${refreshes}` : ''
  useEffect(() => {
    if (!ready || (!term && !mix) || (!term && (showLiked || openPl || openYt))) return
    const ctrl = new AbortController()
    setState((s) => ({ ...s, status: 'loading', error: '' }))
    const job = term ? searchMusic(term, profile, { signal: ctrl.signal, languages, service })
      : fetchMix(mix, profile, { signal: ctrl.signal, shuffle: refreshes })
    job
      .then((tracks) => { setState({ status: 'ready', tracks, error: '' }); if (term && !tracks.length) countMiss(term, languages, service) })
      .catch((err) => {
        if (err.kind === 'aborted' || err.name === 'AbortError') return
        setState({ status: 'error', tracks: [], error: err.message || 'Music search failed.' })
      })
    return () => ctrl.abort()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, term, mixKey, attempt, openYt])

  // A list that had to be filled, or couldn't load, because Spotify refused (bugs #47/#48) tries again by itself:
  // when Spotify's hold ends (no request is spent before that), or a minute later.
  const hold = service === 'spotify' && state.status !== 'loading' ? spotifyHold() : null
  useEffect(() => {
    if (term || !(state.status === 'ready' ? state.tracks.standIn : state.status === 'error' && service === 'spotify')) return
    const at = spotifyHold()?.until || 0
    const id = setTimeout(() => setAttempt((n) => n + 1), Math.max(60e3, at - Date.now() + 1500))
    return () => clearTimeout(id)
  }, [state, term, service])

  const search = (text) => { setPlSel(null); setYtSel(null); setTerm(text.trim()) }
  const clearSearch = () => { setInput(''); setTerm('') }
  const onPlay = useCallback((t, list) => {
    if (current?.id === t.id) toggle()
    else {
      if (!term && mix && !mix.forYou && !mix.liked) recordMixUse(profile.bucket, mix.name)
      playTrack(t, list, { bucket: profile.bucket, from: term ? 'search' : mix?.liked ? 'liked' : 'mix' })
    }
  }, [current, toggle, playTrack, profile.bucket, term, mix])
  const playLiked = (shuffled) => {
    if (!liked.length) return
    const list = shuffled ? shuffle(liked) : liked
    playTrack(list[0], list, { bucket: profile.bucket, from: 'liked' })
  }
  const listLiked = !term && !openPl && !openYt && showLiked

  // Spotify playlists play in EUTOPIA's player: in order as the whole playlist (Spotify follows it past what
  // we listed), shuffled as our own list; Spotify Liked Songs as a list (it has no playlist address).
  const playlistMode = (p) => (p.savedTracks ? 'list' : 'context')
  const heard = openPl && context?.id === openPl.id ? queue.filter((t) => !t.placeholder) : [] // someone else's playlist
  const onPlayPl = useCallback((t, list) => {
    if (current?.id === t.id) { toggle(); return }
    playPlaylist({ playlist: openPl, tracks: list, start: t, mode: playlistMode(openPl), bucket: profile.bucket })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, toggle, playPlaylist, openPl, profile.bucket])
  const playPlAll = (shuffled) => {
    if (!openPl) return
    if (!pl.readable) { playPlaylist({ playlist: openPl, mode: 'context', bucket: profile.bucket }); return }
    if (!pl.tracks.length) return
    const list = shuffled ? shuffle(pl.tracks) : pl.tracks
    playPlaylist({ playlist: openPl, tracks: list, start: list[0], mode: shuffled ? 'list' : playlistMode(openPl), bucket: profile.bucket })
  }
  const playYt = (list, start = list[0]) => { setYtPlaying({ id: openYt.id, queue: list }); playTrack(start, list, { bucket: profile.bucket, from: 'playlist' }) }
  const openPlaylist = (p) => { clearSearch(); setPlSel(p) }

  const toggleLang = (id) => {
    const nextLangs = languages.includes(id) ? languages.filter((l) => l !== id) : [...languages, id]
    if (nextLangs.length) setLanguages(nextLangs)
  }

  const label = override ? `Music for ${override.label}` : `${simulated ? 'Music for the simulated scene' : 'Music for this weather'} · ${resolved.label}`

  return (
    <div className="view music">
      <header className="view-head">
        <p className="eyebrow">{label}</p>
        <h1>{profile.title || mood.title}</h1>
        <p>{profile.blurb || mood.blurb}</p>
        <ul className="chips" aria-label="Why these picks">{profile.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      </header>

      <NowPlaying
        bucket={profile.bucket} target={profile.targets} env={envId} current={override ? null : data?.current} isNight={Boolean(resolved.scene?.night)}
        idleTitle="Nothing playing yet" idleText="Pick a mix below, paste a playlist, or start with what fits the sky right now."
        onStart={ready && state.status === 'ready' && state.tracks.length ? () => onPlay(state.tracks[0], state.tracks) : null}
      />

      {status === undefined && <p className="empty"><Loader2 size={16} className="spin" aria-hidden="true" /> Checking music services…</p>}
      {status === null && (
        <p className="panel glass empty">Can’t reach the EUTOPIA music server right now. Retrying…</p>
      )}
      {status && !service && (
        <p className="panel glass empty">
          Music isn’t set up on this server yet: add <code>YOUTUBE_API_KEY</code> and/or <code>SPOTIFY_CLIENT_ID</code> to the
          server’s environment variables (on Vercel: Project → Settings → Environment Variables), then redeploy.
        </p>
      )}

      {hasSpotify && status?.youtube && (
        <section className="music-service" aria-label="Play with">
          <h2 className="section-title">Play with</h2>
          <div className="lang-chips" role="group" aria-label="Music service">
            <button type="button" className={`chip-btn${service === 'spotify' ? ' on' : ''}`} aria-pressed={service === 'spotify'} onClick={() => { setChoice('spotify'); setSpotifyMsg('') }}>
              Spotify (Premium)
            </button>
            <button type="button" className={`chip-btn${service === 'youtube' ? ' on' : ''}`} aria-pressed={service === 'youtube'} onClick={() => setChoice('youtube')}>
              YouTube (free)
            </button>
          </div>
        </section>
      )}
      {spotifyMsg && <p className="np-error" role="status">{spotifyMsg}</p>}

      {service === 'spotify' && !spotifyConnected && (
        <section className="panel glass spotify-connect" aria-label="Connect Spotify">
          <h2 className="section-title">Connect your Spotify Premium account</h2>
          <p className="muted">
            {browserPlaybackSupported()
              ? 'Songs will play right here in your browser.'
              : 'Songs will play through your Spotify app, so they keep going with the screen off. Keep the Spotify app open in the background.'}
            {' '}You’ll log in on Spotify’s own page; EUTOPIA never sees your password.
          </p>
          <div><button type="button" className="btn btn-accent" onClick={connect}>Connect Spotify</button></div>
          <SpotifyAccessRequest />
        </section>
      )}
      {service === 'spotify' && spotifyConnected && (
        <p className="lang-line">
          Spotify{spotifyName ? `: ${spotifyName}` : ''} · {browserPlaybackSupported() ? 'plays in this browser' : 'plays on your Spotify app'}
          <button type="button" className="link-btn" onClick={() => { disconnectSpotify(); setChoice('youtube') }}>Disconnect</button>
        </p>
      )}

      {service && (!langsAsked || editLangs) && (
        <section aria-label="Song languages" className={`music-langs${langsAsked ? '' : ' panel glass ask'}`}>
          <h2 className="section-title">{langsAsked ? 'Song languages' : 'Which languages do you listen to?'}</h2>
          {!langsAsked && <p className="muted">Your weather picks follow these. You can change them any time.</p>}
          <div className="lang-chips" role="group" aria-label="Song languages">
            {LANGUAGES.map((l) => (
              <button key={l.id} type="button" className={`chip-btn${languages.includes(l.id) ? ' on' : ''}`} aria-pressed={languages.includes(l.id)} onClick={() => toggleLang(l.id)}>
                {l.label}
              </button>
            ))}
          </div>
          <div><button type="button" className="btn btn-accent" onClick={confirmLangs}>{langsAsked ? 'Done' : 'Save languages'}</button></div>
        </section>
      )}
      {service && langsAsked && !editLangs && (
        <p className="lang-line">
          Songs in {LANGUAGES.filter((l) => languages.includes(l.id)).map((l) => l.label).join(', ')}
          <button type="button" className="link-btn" onClick={() => setEditLangs(true)}>Change</button>
        </p>
      )}

      {ready && (
        <section aria-label="Recommended mixes">
          <h2 className="section-title">Picked for right now</h2>
          <div className="mixes">
            {cards.map((m) => {
              const active = !term && !openPl && !openYt && mix?.id === m.id
              return (
                <div key={m.id} className={`mix glass${active ? ' active' : ''}`}>
                  <button className={`mix-main${m.forYou ? ' for-you' : ''}${m.liked ? ' liked-mix' : ''}`} onClick={() => { clearSearch(); setPlSel(null); setYtSel(null); setMixId(m.id) }} aria-pressed={active}>
                    {m.liked ? <Heart size={22} fill="currentColor" aria-hidden="true" />
                      : m.forYou ? <ListHeart size={22} aria-hidden="true" /> : mixIcon(m) ? <Meteo name={mixIcon(m)} size={22} aria-hidden="true" /> : <MusicNotes size={22} aria-hidden="true" />}
                    <span>{m.name}</span>
                    <small>{m.liked
                      ? (liked.length ? `${liked.length} song${liked.length === 1 ? '' : 's'} on ${SOURCE_LABEL[service]}` : 'Tap ♥ on any song to keep it here')
                      : m.forYou
                        ? (m.artists.length ? `${m.artists.join(' & ')} for this weather` : 'Songs you loved, for this weather')
                        : m.kind === 'youtube' ? 'Songs on YouTube' : 'Songs on Spotify'}</small>
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {ready && service === 'spotify' && !override && (
        <SpotifyPlaylistRow clientId={status?.spotify} selected={openPl?.id} playingId={context?.id} onOpen={openPlaylist} />
      )}

      {ready && service === 'youtube' && !override && (
        <YouTubePlaylists clientId={status?.googleYouTube} region={region} selected={openYt?.id} playingId={current && queue.includes(current) && ytPlaying?.queue?.includes(current) ? ytPlaying.id : null} onOpen={(p) => { clearSearch(); setYtSel(p) }} />
      )}

      {ready && (
        <section className="panel glass" aria-label="Tracks">
          <SearchSuggest
            input={input}
            setInput={setInput}
            term={term}
            onSearch={search}
            onClear={clearSearch}
            country={profile.india ? 'IN' : (navigator.language || 'en-US').split('-')[1]?.toUpperCase() || 'US'}
          />
          <div className="track-head-row">
            <p className="track-head">
              {term ? `Results for “${term}” on ${SOURCE_LABEL[service]}` : openYt ? openYt.title : openPl ? openPl.name : listLiked ? `Liked songs · ${SOURCE_LABEL[service]}` : mix?.name}
            </p>
            {openYt && ytl.tracks.length > 0 && (
              <div className="track-head-actions">
                <button type="button" className="btn btn-ghost track-refresh" onClick={() => playYt(ytl.tracks)} aria-label={`Play ${openYt.title}`}><Play size={14} aria-hidden="true" /> Play all</button>
                <button type="button" className="btn btn-ghost track-refresh" onClick={() => playYt(shuffle(ytl.tracks))} aria-label={`Shuffle ${openYt.title}`}><Shuffle size={14} aria-hidden="true" /> Shuffle</button>
              </div>
            )}
            {openPl && pl.status === 'ready' && (pl.tracks.length > 0 || !pl.readable) && (
              <div className="track-head-actions">
                <button type="button" className="btn btn-ghost track-refresh" onClick={() => playPlAll(false)} aria-label={`Play ${openPl.name}`}>
                  <Play size={14} aria-hidden="true" /> {pl.readable ? 'Play all' : 'Play'}
                </button>
                {pl.readable && pl.tracks.length > 1 && (
                  <button type="button" className="btn btn-ghost track-refresh" onClick={() => playPlAll(true)} aria-label={`Shuffle ${openPl.name}`}>
                    <Shuffle size={14} aria-hidden="true" /> Shuffle
                  </button>
                )}
              </div>
            )}
            {listLiked && liked.length > 0 && (
              <div className="track-head-actions">
                <button type="button" className="btn btn-ghost track-refresh" onClick={() => playLiked(false)} aria-label="Play all liked songs">
                  <Play size={14} aria-hidden="true" /> Play all
                </button>
                {liked.length > 1 && (
                  <button type="button" className="btn btn-ghost track-refresh" onClick={() => playLiked(true)} aria-label="Shuffle liked songs">
                    <Shuffle size={14} aria-hidden="true" /> Shuffle
                  </button>
                )}
              </div>
            )}
            {!term && !openPl && !openYt && !listLiked && service === 'spotify' && mix && (
              <button type="button" className="btn btn-ghost track-refresh" onClick={() => setRefreshes((n) => n + 1)}
                disabled={state.status === 'loading'} aria-label={`Reshuffle ${mix.name}`}>
                <RefreshCw size={14} aria-hidden="true" /> Refresh
              </button>
            )}
          </div>
          {!term && !openPl && !openYt && !listLiked && state.status === 'ready' && state.tracks.standIn && (
            <p className="standin-note" role="status">{service !== 'spotify' ? 'Some of these are from your liked songs and earlier picks.'
              : hold?.quota ? `Spotify has paused song searches for EUTOPIA for a while (its limit for apps in Development Mode), so some of these come from your own Spotify songs. New picks load by themselves${holdIn(hold)}.`
                : 'Spotify is busy right now, so some of these come from your own Spotify songs. New picks load by themselves in a minute.'}</p>
          )}

          {listLiked && (liked.length ? <TrackList tracks={liked} onPlay={onPlay} bucket={profile.bucket} /> : (
            <div className="empty liked-empty">
              <Heart size={26} aria-hidden="true" />
              <p>No liked songs on {SOURCE_LABEL[service]} yet. Tap the ♥ next to any song, or on the player, to keep it here.</p>
              {likedElsewhere?.count > 0 && (
                <p className="muted">
                  You have {likedElsewhere.count} liked song{likedElsewhere.count === 1 ? '' : 's'} on {SOURCE_LABEL[likedElsewhere.service]}.{' '}
                  {likedElsewhere.service === 'youtube' && status?.youtube && (
                    <button type="button" className="link-btn" onClick={() => setChoice('youtube')}>Switch to YouTube</button>
                  )}
                  {likedElsewhere.service === 'spotify' && (
                    <button type="button" className="link-btn" onClick={() => { setChoice('spotify'); setSpotifyMsg('') }}>Switch to Spotify</button>
                  )}
                </p>
              )}
            </div>
          ))}
          {openYt && ytl.status === 'loading' && <p className="empty"><Loader2 size={16} className="spin" aria-hidden="true" /> Loading {openYt.title}…</p>}
          {openYt && ytl.status === 'error' && <div className="empty"><p>{ytl.error}</p><button className="btn btn-ghost" onClick={ytl.retry}><RotateCw size={14} aria-hidden="true" /> Try again</button></div>}
          {openYt && ytl.note && <p className="standin-note" role="status">{ytl.note}</p>}
          {openYt && ytl.status === 'ready' && (ytl.tracks.length ? <TrackList tracks={ytl.tracks} onPlay={(t) => (current?.id === t.id ? toggle() : playYt(ytl.tracks, t))} bucket={profile.bucket} /> : <p className="empty">Nothing in this playlist can play here.</p>)}
          {openPl && pl.status === 'loading' && <p className="empty"><Loader2 size={16} className="spin" aria-hidden="true" /> Loading {openPl.name}…</p>}
          {openPl && pl.status === 'error' && (
            <div className="empty">
              <p>{pl.error}</p>
              <button className="btn btn-ghost" onClick={pl.retry}><RotateCw size={14} aria-hidden="true" /> Retry</button>
            </div>
          )}
          {openPl && pl.status === 'ready' && pl.readable && (
            pl.tracks.length ? <TrackList tracks={pl.tracks} onPlay={onPlayPl} bucket={profile.bucket} />
              : <p className="empty">{openPl.savedTracks ? 'No liked songs in your Spotify yet.' : 'This playlist has no songs that can play here.'}</p>
          )}
          {openPl && pl.status === 'ready' && !pl.readable && (
            <div className="pl-whole">
              <div className="pl-whole-info">
                {openPl.image ? <img src={openPl.image} alt="" /> : <ListMusic size={36} aria-hidden="true" />}
                <p className="muted">
                  {openPl.owner ? `Made by ${openPl.owner}. ` : ''}Spotify doesn’t let apps list the songs in playlists made by
                  other people, but EUTOPIA can still play the whole playlist here. Each song shows up below as it plays.
                </p>
              </div>
              {heard.length > 0 && <TrackList tracks={heard} onPlay={onPlayPl} bucket={profile.bucket} />}
            </div>
          )}
          {!listLiked && !openPl && !openYt && state.status === 'loading' && <p className="empty"><Loader2 size={16} className="spin" aria-hidden="true" /> Loading tracks…</p>}
          {!listLiked && !openPl && !openYt && state.status === 'error' && (
            <div className="empty">
              <p>{state.error}</p>
              <button className="btn btn-ghost" onClick={() => setAttempt((a) => a + 1)}><RotateCw size={14} aria-hidden="true" /> Retry</button>
            </div>
          )}
          {!listLiked && !openPl && !openYt && state.status === 'ready' && (
            state.tracks.length ? <TrackList tracks={state.tracks} onPlay={onPlay} bucket={profile.bucket} tune={!term} />
              : <div className="empty"><p>{term ? 'Nothing found. Try another spelling.' : 'No playable songs for this mix right now. Try another mix or a search.'}</p>{term && <MissNote term={term} languages={languages} service={service} />}</div>
          )}
        </section>
      )}

      <p className="fineprint">
        {service === 'spotify'
          ? 'Spotify songs play with your own Premium account, in this browser on a computer or through your Spotify app on a phone (which keeps playing with the screen off). Liking a song also saves it to your Spotify library. Your own Spotify playlists and Liked Songs play right here too.'
          : 'YouTube songs play in YouTube’s own player, which stays visible while it plays and pauses when the screen locks. With Spotify Premium you can switch to Spotify above.'}
        {' '}Liked songs and languages follow you to every device.
      </p>
    </div>
  )
}

/** Persistent mini player shown on other views while something is loaded. */
export function MiniPlayer({ onOpen }) {
  const { track, progress, playing } = usePlayer()
  const { settings, level, reducedMotion } = useSettings()
  const art = useRef(null)
  useEffect(() => {
    if (!settings.pulse || reducedMotion || level === 'lite' || !track) return undefined
    return onBeat(({ sharp }) => art.current?.animate?.([{ boxShadow: '0 0 0 0 rgba(255,255,255,0)' }, { boxShadow: '0 0 14px 1px rgba(255,255,255,0.4)', offset: 0.25 }, { boxShadow: '0 0 0 0 rgba(255,255,255,0)' }], { duration: sharp ? 520 : 2400, easing: 'ease-in-out' }))
  }, [settings.pulse, reducedMotion, level, track])
  if (!track) return null
  const pct = progress.duration ? (progress.time / progress.duration) * 100 : 0
  return (
    <div className={`mini-player glass-strong${playing && settings.pulse && !reducedMotion ? ' is-moving' : ''}`} role="region" aria-label="Mini player">
      <button className="mini-info" onClick={onOpen} aria-label="Open music">
        {track.artworkSmall ? <img ref={art} src={track.artworkSmall} alt="" /> : <ListMusic size={18} aria-hidden="true" />}
        <span><strong>{track.title}</strong><small>{track.artist}</small></span>
      </button>
      <PlayerControls compact />
      <span className="mini-bar" style={{ width: `${pct}%` }} />
    </div>
  )
}

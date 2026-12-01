import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Search, Play, Pause, SkipBack, SkipForward, Volume2, ExternalLink, ListMusic, Loader2, RotateCw, X, Heart, Youtube, Music2,
} from 'lucide-react'
import { fetchMix, musicStatus, searchMusic, SOURCE_LABEL } from '../../services/musicApi.js'
import { buildMusicProfile, LANGUAGES, rainSoon } from '../../engines/musicMood.js'
import { isLiked, toggleLike } from '../../utils/musicTaste.js'
import { load, save } from '../../utils/storage.js'
import { usePlayer } from '../../hooks/usePlayer.jsx'

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function PlayerControls({ compact = false }) {
  const { track, playing, toggle, next, prev, queue } = usePlayer()
  return (
    <div className={`controls${compact ? ' compact' : ''}`}>
      <button className="icon-btn" onClick={prev} disabled={!track} aria-label="Previous track"><SkipBack size={compact ? 18 : 22} /></button>
      <button className="play-btn" onClick={toggle} disabled={!track} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? <Pause size={compact ? 18 : 24} /> : <Play size={compact ? 18 : 24} />}
      </button>
      <button className="icon-btn" onClick={next} disabled={!track || queue.length < 2} aria-label="Next track"><SkipForward size={compact ? 18 : 22} /></button>
    </div>
  )
}

const SourceBadge = ({ source }) => (
  <span className={`src-badge src-${source}`}>
    {source === 'youtube' ? <Youtube size={11} aria-hidden="true" /> : <Music2 size={11} aria-hidden="true" />}
    {source === 'youtube' ? 'YouTube' : 'Full track'}
  </span>
)

function NowPlaying({ bucket }) {
  const { track, progress, seek, volume, setVolume, error } = usePlayer()
  const [, bump] = useState(0)
  const pct = progress.duration ? (progress.time / progress.duration) * 100 : 0
  const yt = track?.source === 'youtube'
  const liked = track ? isLiked(track.id) : false
  return (
    <section className="panel glass now-playing" aria-label="Now playing">
      <div className="np-art">
        {track?.artwork ? <img src={track.artwork} alt="" /> : <ListMusic size={44} strokeWidth={1.2} aria-hidden="true" />}
      </div>
      <div className="np-body">
        <p className="eyebrow">
          {!track ? 'Nothing playing yet' : yt ? 'Now playing · YouTube (video in the floating player)' : `Now playing · full track · ${SOURCE_LABEL[track.source]}`}
        </p>
        <h2>{track ? track.title : 'Pick a mix or search any song'}</h2>
        <p className="np-artist">{track ? `${track.artist}${track.album ? ` — ${track.album}` : ''}` : 'Picks follow the weather, the time of day and what you like.'}</p>

        <div className="np-progress">
          <span>{clock(progress.time)}</span>
          <input
            type="range" min="0" max="100" step="0.1" value={pct} disabled={!track}
            onChange={(e) => seek(Number(e.target.value) / 100)} aria-label="Seek"
            style={{ '--fill': `${pct}%` }}
          />
          <span>{clock(progress.duration)}</span>
        </div>

        <div className="np-row">
          <PlayerControls />
          <button
            className={`icon-btn like-btn${liked ? ' on' : ''}`} disabled={!track} aria-pressed={liked}
            aria-label={liked ? 'Unlike this song' : 'Like this song'} title="Like — tunes future picks"
            onClick={() => { toggleLike(bucket, track); bump((n) => n + 1) }}
          >
            <Heart size={18} fill={liked ? 'currentColor' : 'none'} />
          </button>
          <label className="volume">
            <Volume2 size={16} aria-hidden="true" />
            <input type="range" min="0" max="1" step="0.01" value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" style={{ '--fill': `${volume * 100}%` }} />
          </label>
        </div>
        {error && <p className="np-error" role="alert">{error}</p>}
        {track?.pageUrl && (
          <p className="np-links">
            <a href={track.pageUrl} target="_blank" rel="noreferrer">Open on {SOURCE_LABEL[track.source]} <ExternalLink size={12} aria-hidden="true" /></a>
            {track.license && <a href={track.license} target="_blank" rel="noreferrer">Licence <ExternalLink size={12} aria-hidden="true" /></a>}
          </p>
        )}
      </div>
    </section>
  )
}

function TrackList({ tracks, onPlay }) {
  const { track: current, playing } = usePlayer()
  return (
    <ol className="tracks">
      {tracks.map((t) => {
        const isCurrent = current?.id === t.id
        return (
          <li key={t.id} className={isCurrent ? 'current' : ''}>
            <button className="track" onClick={() => onPlay(t, tracks)} aria-label={`${isCurrent && playing ? 'Pause' : 'Play'} ${t.title} by ${t.artist}`}>
              <span className={`track-art${t.source === 'youtube' ? ' wide' : ''}`}>
                {t.artworkSmall ? <img src={t.artworkSmall} alt="" loading="lazy" /> : <ListMusic size={18} aria-hidden="true" />}
                <span className="track-state">{isCurrent && playing ? <Pause size={16} /> : <Play size={16} />}</span>
              </span>
              <span className="track-text">
                <strong>{t.title}</strong>
                <small>{t.artist}</small>
              </span>
              <SourceBadge source={t.source} />
            </button>
          </li>
        )
      })}
    </ol>
  )
}

const defaultLanguages = (loc) =>
  (loc?.country === 'IN' || /india/i.test(loc?.country || '') ? ['hi', 'en'] : ['en'])

export default function MusicView({ resolved, simulated, override = null, data = null }) {
  // `override` carries a forecast day's mood when opened from the Forecast page.
  const mood = override?.music || resolved.music
  const envId = override?.envId || resolved.id
  const { track: current, playing, playTrack, toggle, prepareYouTube } = usePlayer()
  const [languages, setLanguagesState] = useState(() => load('musicLangs', null) || defaultLanguages(data?.location))
  const setLanguages = (l) => { setLanguagesState(l); save('musicLangs', l) }
  const [status, setStatus] = useState(undefined) // undefined = checking, null = no music server
  useEffect(() => { musicStatus().then(setStatus) }, [])
  useEffect(() => { if (status?.youtube) prepareYouTube().catch(() => {}) }, [status, prepareYouTube])

  const fetchedAt = data?.fetchedAt
  const profile = useMemo(() => buildMusicProfile({
    env: envId,
    current: override ? null : data?.current,
    tzOffset: data?.tzOffset ?? 0,
    at: override?.at ?? Date.now() / 1000,
    location: data?.location,
    languages,
    upcoming: override ? null : { rainSoon: rainSoon(data?.hourly) },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [envId, override, fetchedAt, languages.join()])

  const mixes = useMemo(
    () => [...(status?.youtube ? profile.ytMixes : []), ...profile.mixes],
    [status, profile],
  )
  const [mixId, setMixId] = useState(null)
  const mix = mixes.find((m) => m.id === mixId) || mixes[0]

  const [input, setInput] = useState('')
  const [term, setTerm] = useState('') // submitted search; empty = follow the mix
  const [state, setState] = useState({ status: 'loading', tracks: [], search: null, error: '' })
  const [attempt, setAttempt] = useState(0)

  const mixKey = mix ? `${mix.id}|${mix.q}|${(mix.tags || []).join()}|${profile.speed.join()}` : ''
  useEffect(() => {
    if (!status || (!term && !mix)) return
    const ctrl = new AbortController()
    setState((s) => ({ ...s, status: 'loading', error: '' }))
    const job = term
      ? searchMusic(term, profile, { signal: ctrl.signal, languages }).then((search) => ({ tracks: [], search }))
      : fetchMix(mix, profile, { signal: ctrl.signal }).then((tracks) => ({ tracks, search: null }))
    job
      .then((r) => setState({ status: 'ready', ...r, error: '' }))
      .catch((err) => {
        if (err.kind === 'aborted') return
        setState({ status: 'error', tracks: [], search: null, error: err.message || 'Music search failed.' })
      })
    return () => ctrl.abort()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, term, mixKey, attempt])

  const submit = (e) => { e.preventDefault(); setTerm(input.trim()) }
  const clearSearch = () => { setInput(''); setTerm('') }
  const onPlay = useCallback((t, list) => {
    if (current?.id === t.id) toggle()
    else playTrack(t, list, { bucket: profile.bucket })
  }, [current, toggle, playTrack, profile.bucket])

  const toggleLang = (id) => {
    const nextLangs = languages.includes(id) ? languages.filter((l) => l !== id) : [...languages, id]
    if (nextLangs.length) setLanguages(nextLangs)
  }

  const label = override ? `Music for ${override.label}` : `${simulated ? 'Music for the simulated scene' : 'Music for this weather'} · ${resolved.label}`

  return (
    <div className="view music">
      <header className="view-head">
        <p className="eyebrow">{label}</p>
        <h1>{mood.title}</h1>
        <p>{mood.blurb}</p>
        <ul className="chips" aria-label="Why these picks">{profile.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      </header>

      <NowPlaying bucket={profile.bucket} />

      {status === null && (
        <p className="panel glass empty">Music needs the EUTOPIA server (<code>npm start</code> or <code>npm run dev</code>); it isn’t available on static hosting.</p>
      )}

      {status?.youtube && (
        <section aria-label="Song languages" className="music-langs">
          <h2 className="section-title">Song languages</h2>
          <div className="lang-chips" role="group" aria-label="Languages for YouTube songs">
            {LANGUAGES.map((l) => (
              <button key={l.id} type="button" className={`chip-btn${languages.includes(l.id) ? ' on' : ''}`} aria-pressed={languages.includes(l.id)} onClick={() => toggleLang(l.id)}>
                {l.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {status && (
        <section aria-label="Recommended mixes">
          <h2 className="section-title">Picked for right now</h2>
          <div className="mixes">
            {mixes.map((m) => {
              const active = !term && mix?.id === m.id
              return (
                <div key={m.id} className={`mix glass${active ? ' active' : ''}`}>
                  <button className="mix-main" onClick={() => { clearSearch(); setMixId(m.id) }} aria-pressed={active}>
                    {m.kind === 'youtube' ? <Youtube size={18} aria-hidden="true" /> : <ListMusic size={18} aria-hidden="true" />}
                    <span>{m.name}</span>
                    <small>{m.kind === 'youtube' ? 'Songs on YouTube' : 'Full tracks · plays in background'}</small>
                  </button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {status && (
        <section className="panel glass" aria-label="Tracks">
          <form className="music-search" onSubmit={submit}>
            <Search size={16} aria-hidden="true" />
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Search any song, artist or film" aria-label="Search music" />
            {term && <button type="button" className="icon-btn" onClick={clearSearch} aria-label="Clear search"><X size={16} /></button>}
            <button className="btn btn-accent" type="submit" disabled={!input.trim()}>Search</button>
          </form>
          <p className="track-head">{term ? `Results for “${term}”` : mix?.name}</p>

          {state.status === 'loading' && <p className="empty"><Loader2 size={16} className="spin" aria-hidden="true" /> Loading tracks…</p>}
          {state.status === 'error' && (
            <div className="empty">
              <p>{state.error}</p>
              <button className="btn btn-ghost" onClick={() => setAttempt((a) => a + 1)}><RotateCw size={14} aria-hidden="true" /> Retry</button>
            </div>
          )}
          {state.status === 'ready' && !state.search && (
            state.tracks.length ? <TrackList tracks={state.tracks} onPlay={onPlay} /> : <p className="empty">No playable tracks for this mix right now. Try another mix or a search.</p>
          )}
          {state.status === 'ready' && state.search && (
            <>
              {state.search.youtube.length > 0 && <TrackList tracks={state.search.youtube} onPlay={onPlay} />}
              {state.search.youtubeError && <p className="empty">YouTube: {state.search.youtubeError}</p>}
              {state.search.library.length > 0 && (
                <>
                  <p className="track-head">Full tracks you can play in the background</p>
                  <TrackList tracks={state.search.library} onPlay={onPlay} />
                </>
              )}
              {!state.search.youtube.length && !state.search.library.length && !state.search.youtubeError && <p className="empty">Nothing found. Try another spelling.</p>}
            </>
          )}
        </section>
      )}

      <p className="fineprint">
        Full tracks stream from {status?.library === 'jamendo' ? 'Jamendo (Creative Commons)' : 'Audius (independent artists)'} and keep playing with the screen off.
        YouTube songs play in YouTube’s own player, which stays visible while it plays and pauses when the screen locks.
        Likes and skips are remembered on this device only, to tune your picks.
      </p>
    </div>
  )
}

/** Persistent mini player shown on other views while something is loaded. */
export function MiniPlayer({ onOpen }) {
  const { track, progress } = usePlayer()
  if (!track) return null
  const pct = progress.duration ? (progress.time / progress.duration) * 100 : 0
  return (
    <div className="mini-player glass-strong" role="region" aria-label="Mini player">
      <button className="mini-info" onClick={onOpen} aria-label="Open music">
        {track.artworkSmall ? <img src={track.artworkSmall} alt="" /> : <ListMusic size={18} aria-hidden="true" />}
        <span><strong>{track.title}</strong><small>{track.artist}</small></span>
      </button>
      <PlayerControls compact />
      <span className="mini-bar" style={{ width: `${pct}%` }} />
    </div>
  )
}

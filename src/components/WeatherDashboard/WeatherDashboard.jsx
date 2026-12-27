import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { MapPin, Navigation2, RefreshCw, ArrowRight, FlaskConical, Star, Headphones, Loader2 } from 'lucide-react'
import { buildMusicProfile } from '../../engines/musicMood.js'
import { personalLine } from '../../engines/musicLine.js'
import { fetchMix, forYouMix } from '../../services/musicApi.js'
import { spotifyTopArtists } from '../../services/spotify.js'
import { setExternalArtists } from '../../utils/musicTaste.js'
import { load } from '../../utils/storage.js'
import { useMusicService } from '../../hooks/useMusicService.js'
import { usePlayer } from '../../hooks/usePlayer.jsx'
import { TrackList } from '../MusicPlayer/parts.jsx'
import HourlyForecast from '../HourlyForecast/HourlyForecast.jsx'
import WeeklyForecast from '../WeeklyForecast/WeeklyForecast.jsx'
import WeatherGlyph from '../WeatherCards/WeatherGlyph.jsx'
import Notices from './Notices.jsx'
import AlertNudge from './AlertNudge.jsx'
import { notices, usefulLine } from '../../engines/dailyLife.js'
import { classifyForecast } from '../../engines/weatherClassifier.js'
import * as fmt from '../../utils/format.js'

const CardBoard = lazy(() => import('../Cards/CardBoard.jsx'))
const MomentWall = lazy(() => import('../Wallpapers/MomentWall.jsx'))

function LocalClock({ tzOffset, h12 }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const sec = Math.floor(now / 1000)
  return (
    <p className="hero-time">
      <time>{fmt.time(sec, tzOffset, h12, true)}</time>
      <span>{fmt.dateLong(sec, tzOffset)}</span>
    </p>
  )
}

/** Panes in the shape of the cards that are coming; only the slim row when none have been added. */
const BoardSkeleton = () => {
  const saved = load('homeCards', null)
  if (!(saved?.v === 2 && saved.order?.length > saved.hidden?.length)) return <div className="wc-bar is-none" aria-hidden="true" />
  return <div className="wc-board wc-wait" aria-hidden="true">{['w', 's', 's', 'w', 's', 's', 's', 's'].map((s, i) => <div key={i} className={`wc size-${s}`}><div className="wc-pane" /></div>)}</div>
}

export function DashboardSkeleton() {
  return (
    <div className="view home" aria-busy="true" aria-label="Loading weather">
      <div className="hero">
        <div className="skeleton sk-line" style={{ width: 220 }} />
        <div className="skeleton sk-temp" />
        <div className="skeleton sk-line" style={{ width: 280 }} />
      </div>
      <BoardSkeleton />
    </div>
  )
}

/**
 * Music suggestion for the live moment: the same profile as the Music page (sky, rain strength, feels-like,
 * time of day / golden hour, season, festivals, rain due soon). Re-evaluated every minute so time of day moves on.
 */
function SkySound({ data, resolved, simulated, onOpenMusic }) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60e3)
    // Back on screen (phone unlocked, app reopened): catch up now instead of showing an hours-old pick.
    const onShow = () => { if (document.visibilityState === 'visible') setTick((t) => t + 1) }
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('pageshow', onShow)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('pageshow', onShow) }
  }, [])
  const hour = Math.floor(Date.now() / 3600e3) // songs are picked per hour (same on every device)
  const profile = useMemo(() => buildMusicProfile({
    env: resolved.id,
    current: data.current,
    tzOffset: data.tzOffset ?? 0,
    location: data.location,
    languages: load('musicLangs', null) || undefined,
    hourly: simulated ? null : data.hourly,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [resolved.id, simulated, data.fetchedAt, tick])
  const { status, service: chosen, setChoice, hasSpotify, spotifyConnected } = useMusicService()
  // Home suggests Spotify songs only once the listener has connected Spotify (Premium); until then YouTube.
  const service = chosen === 'spotify' && !spotifyConnected ? (status?.youtube ? 'youtube' : null) : chosen
  const bothServices = hasSpotify && Boolean(status?.youtube)
  // Spotify not connected yet: choose it and go to the Music tab, where the listener connects their Premium account.
  const pickSpotify = () => { setChoice('spotify'); if (!spotifyConnected) onOpenMusic() }
  const { track: current, toggle, playTrack } = usePlayer()
  const feels = data.current?.feelsLike ?? data.current?.temp ?? null

  // Spotify listeners: their top artists feed the line and gently boost matching songs.
  const [spArtists, setSpArtists] = useState(null)
  useEffect(() => {
    if (service !== 'spotify') { setSpArtists(null); setExternalArtists([]); return }
    let live = true
    spotifyTopArtists().then((names) => { if (!live) return; setSpArtists(names); setExternalArtists(names || []) })
    return () => { live = false }
  }, [service])

  // Three songs from the first mix for this moment (cached an hour, so it doesn't spend searches).
  // Known listener → their For you mix; otherwise the weather's first mix.
  const mix = useMemo(
    () => (service && forYouMix(profile, service)) || (service === 'spotify' ? profile.spotifyMixes : profile.ytMixes)[0],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [service, profile, spArtists],
  )
  const [songs, setSongs] = useState({ key: null, tracks: [], status: 'idle' })
  useEffect(() => {
    if (!mix) return
    const key = `${mix.id}|${mix.q || mix.queries?.[0]}|${hour}`
    const hit = homeCache.get(key)
    if (hit) { setSongs({ key, tracks: hit, status: 'ready' }); return }
    const ctl = new AbortController()
    setSongs((s) => ({ ...s, status: 'loading' }))
    fetchMix(mix, profile, { signal: ctl.signal })
      .then((list) => { const top = list.slice(0, 3); if (!list.standIn) homeCache.set(key, top); setSongs({ key, tracks: top, status: 'ready' }) }) // YouTube stand-ins (Spotify busy) aren't kept for the hour
      .catch((err) => { if (err.kind !== 'aborted' && err.name !== 'AbortError') setSongs({ key, tracks: [], status: 'error' }) })
    return () => ctl.abort()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mix?.id, mix?.q, mix?.queries?.[0], spArtists, hour])

  const festivalName = profile.festival ? (profile.title || '').replace(/ week$/, '') : null
  const { line, because } = personalLine({ profile, feels, festivalName, spotifyArtists: spArtists })
  const onPlay = (t, list) => (current?.id === t.id ? toggle() : playTrack(t, list, { bucket: profile.bucket, from: 'mix' }))

  return (
    <section className="panel glass mood" aria-label="Music for this weather">
      <header className="panel-head">
        <h2>Sound of the sky</h2>
        {bothServices && (
          <div className="segmented mood-svc" role="group" aria-label="Suggest songs from">
            <button type="button" className={service === 'youtube' ? 'active' : ''} aria-pressed={service === 'youtube'} onClick={() => setChoice('youtube')}>
              YouTube
            </button>
            <button
              type="button" className={service === 'spotify' ? 'active' : ''} aria-pressed={service === 'spotify'} onClick={pickSpotify}
              title={spotifyConnected ? 'Suggest songs from Spotify' : 'Connect Spotify Premium on the Music tab'}
            >
              Spotify
            </button>
          </div>
        )}
      </header>
      <h3>{profile.title || resolved.music.title}</h3>
      <p className="mood-line">{line}</p>
      {because && <p className="mood-because"><Headphones size={12} aria-hidden="true" /> {because}</p>}
      <ul className="chips" aria-label="Why these picks">{profile.reasons.map((r) => <li key={r}>{r}</li>)}</ul>

      <div className="mood-songs" aria-live="polite">
        {songs.status === 'ready' && songs.tracks.length > 0 && <TrackList tracks={songs.tracks} onPlay={onPlay} />}
        {songs.status === 'loading' && <p className="mood-note"><Loader2 size={14} className="spin" aria-hidden="true" /> Finding songs for this sky…</p>}
        {(songs.status === 'error' || (songs.status === 'ready' && !songs.tracks.length)) && <p className="mood-note">Couldn’t load songs right now. The full mix is one tap away.</p>}
      </div>

      <button className="btn btn-accent" onClick={onOpenMusic}>
        Open full mix <ArrowRight size={15} aria-hidden="true" />
      </button>
    </section>
  )
}
const homeCache = new Map()

export default function WeatherDashboard({ data, live, resolved, simulated, units, h12, refreshing, onRefresh, onOpenMusic, onOpenForecast, isFavourite, onToggleFavourite, locationStatus, aq, sky, onOpenWalls, onOpenAlerts }) {
  const { current, location, tzOffset, hourly, daily } = data
  const today = daily.find((d) => fmt.sameLocalDay(d.dt, Date.now() / 1000, tzOffset))
  const tempValue = fmt.temp(current.temp, units)
  const { line, list } = useMemo(() => {
    const now = Math.floor(Date.now() / 1000)
    const d = { current: { ...current, env: live.baseEnv }, hourly: hourly.map((h) => ({ ...h, env: classifyForecast(h).env })) }
    const aqi = aq?.now?.usAqi ?? null
    return { line: usefulLine(d, now, { aqi, t: (s) => fmt.time(s, tzOffset, h12), sunset: today?.sunset, isNight: live.isNight }), list: notices(d, now, { aqi }) }
  }, [current, hourly, live, aq, tzOffset, h12, today])

  return (
    <div className="view home">
      <section className="hero" aria-label="Current weather">
        <p className="hero-place">
          {location.isGeo ? <Navigation2 size={15} aria-hidden="true" /> : <MapPin size={15} aria-hidden="true" />}
          <span>{fmt.placeName(location)}</span>
          <button
            className={`fav-toggle${isFavourite ? ' on' : ''}`} onClick={onToggleFavourite} aria-pressed={isFavourite}
            aria-label={isFavourite ? 'Remove from favourites' : 'Add to favourites'} title={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
          >
            <Star size={17} fill={isFavourite ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        </p>
        {locationStatus}
        <LocalClock tzOffset={tzOffset} h12={h12} />

        <div className="hero-temp" aria-label={`${tempValue} degrees ${units === 'imperial' ? 'Fahrenheit' : 'Celsius'}`}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={tempValue}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -18 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
            >
              {tempValue}
            </motion.span>
          </AnimatePresence>
          <sup>°{units === 'imperial' ? 'F' : 'C'}</sup>
        </div>

        <p className="hero-cond">
          <WeatherGlyph env={live.env} isNight={live.isNight} size={30} animated />
          <span>{live.label}</span>
        </p>
        <p className="hero-sub">
          Feels like {fmt.tempText(current.feelsLike, units)}
          {today && <> <i>·</i> High {fmt.tempText(today.max, units)} <i>·</i> Low {fmt.tempText(today.min, units)}</>}
        </p>
        <p className="hero-line">{line}</p>
        {simulated && (
          <p className="sim-chip">
            <FlaskConical size={13} aria-hidden="true" />
            Simulated scenery: {resolved.label}. Readings above are live.
          </p>
        )}
      </section>

      <Notices list={list} time={(s) => fmt.time(s, tzOffset, h12)} />
      <AlertNudge onOpen={onOpenAlerts} />
      <Suspense fallback={<div className="moment is-wait" />}><MomentWall data={data} env={live.baseEnv} aqi={aq?.now?.usAqi} onOpen={onOpenWalls} /></Suspense>
      <Suspense fallback={<BoardSkeleton />}>
        <CardBoard data={data} aq={aq} isNight={live.isNight} units={units} h12={h12} sky={sky} onForecast={onOpenForecast} />
      </Suspense>
      <HourlyForecast hourly={hourly} nowTemp={current?.temp} tzOffset={tzOffset} units={units} h12={h12} onOpen={onOpenForecast} />

      <div className="split">
        <WeeklyForecast daily={daily} tzOffset={tzOffset} units={units} h12={h12} onOpen={onOpenForecast} />
        <SkySound data={data} resolved={resolved} simulated={simulated} onOpenMusic={onOpenMusic} />
      </div>

      <footer className="source">
        <span>
          Current conditions: {data.sources.current}
          {data.sources.forecast && <> · Forecast &amp; UV: {data.sources.forecast}</>}
          {' '}· Updated {fmt.time(Math.floor(data.fetchedAt / 1000), tzOffset, h12)}
        </span>
        <button className="btn btn-ghost" onClick={onRefresh} disabled={refreshing}>
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} aria-hidden="true" />
          {refreshing ? 'Refreshing' : 'Refresh'}
        </button>
      </footer>
    </div>
  )
}

// Pieces of the player used outside the Music tab too (Home, the mini player), so the tab itself can load later.
import { lazy, Suspense, useEffect, useState } from 'react'
import { LoaderCircle, Play, Pause, SkipBack, SkipForward, ListMusic, Heart, Shuffle, Repeat, Repeat1, SlidersHorizontal } from 'lucide-react'
import { SOURCE_LABEL } from '../../services/musicApi.js'
import { saveToSpotifyLibrary } from '../../services/spotify.js'
import { isLiked, onLikesChanged, toggleLike, tuned } from '../../utils/musicTaste.js'
import { usePlayer, useProgress } from '../../hooks/usePlayer.jsx'
import SeekBar from './SeekBar.jsx'
import { useSettings } from '../../hooks/useSettings.jsx'
import { useFeatures } from '../../hooks/useFeatures.jsx'
import { songMode } from '../../music/songMode.js'
import { seedOf } from './seed.js'
import { Dropped, TuneRow, useTuning, Why } from './Tune.jsx'

const MiniWater = lazy(() => import('../../water/MiniWater.jsx'))
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** The seek bar on its own, so a tick re-draws only this and not the whole player. */
export function PlayerSeek() {
  const { seek } = usePlayer()
  const { time, duration } = useProgress()
  return <SeekBar time={time} duration={duration} onSeek={seek} />
}

function MiniBar() {
  const { time, duration } = useProgress()
  return <span className="mini-bar" style={{ width: `${duration ? (time / duration) * 100 : 0}%` }} />
}

export function PlayerControls({ compact = false }) {
  const { track, playing, starting, toggle, next, prev, queue, context, shuffle, repeat, toggleShuffle, cycleRepeat } = usePlayer()
  // A whole Spotify playlist knows its own next song even when we only list the one playing.
  const canNext = queue.length > 1 || context?.mode === 'context'
  return (
    <div className={`controls${compact ? ' compact' : ''}`}>
      <button
        className={`icon-btn mode-btn${shuffle ? ' on' : ''}`} onClick={toggleShuffle} aria-pressed={shuffle}
        aria-label={shuffle ? 'Shuffle on' : 'Shuffle off'} title={shuffle ? 'Shuffle: on' : 'Shuffle: off'}
      ><Shuffle size={compact ? 15 : 18} /></button>
      <button className="icon-btn" onClick={prev} disabled={!track} aria-label="Previous track"><SkipBack size={compact ? 18 : 22} /></button>
      <button className="play-btn" onClick={toggle} disabled={!track} aria-busy={starting} aria-label={starting ? 'Starting' : playing ? 'Pause' : 'Play'}>
        {starting ? <LoaderCircle className="spin" size={compact ? 18 : 24} /> : playing ? <Pause size={compact ? 18 : 24} /> : <Play size={compact ? 18 : 24} />}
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
export function useLikesVersion() {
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
  const { track: current, playing, starting, bucket: playerBucket } = usePlayer()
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
                <span className="track-state">{isCurrent && starting ? <LoaderCircle className="spin" size={16} /> : isCurrent && playing ? <Pause size={16} /> : <Play size={16} />}</span>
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

/** Persistent mini player shown on other views while something is loaded. */
export function MiniPlayer({ onOpen }) {
  const { track, playing, error, notice } = usePlayer()
  const { settings, reducedMotion } = useSettings()
  const water = useFeatures().can('waterShow') && settings.pulse && !reducedMotion
  if (!track) return null
  return (
    <div className={`mini-player glass-strong${playing && settings.pulse && !reducedMotion && !water ? ' is-moving' : ''}`} role="region" aria-label="Mini player">
      {water && <Suspense fallback={null}><MiniWater mode={songMode(track).id} seed={seedOf(track)} playing={playing} /></Suspense>}
      <button className="mini-info" onClick={onOpen} aria-label="Open music">
        {track.artworkSmall ? <img src={track.artworkSmall} alt="" /> : <ListMusic size={18} aria-hidden="true" />}
        <span><strong>{track.title}</strong><small role="status">{(!error && notice) || track.artist}</small></span>
      </button>
      <PlayerControls compact />
      <MiniBar />
    </div>
  )
}

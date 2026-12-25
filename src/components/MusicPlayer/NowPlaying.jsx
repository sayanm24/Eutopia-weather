// The player, set in light that follows the song. Full screen turns the whole page into it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Activity, ExternalLink, ListMusic, ListOrdered, Maximize2, Minimize2, Square, Volume2 } from 'lucide-react'
import { usePlayer } from '../../hooks/usePlayer.jsx'
import { useSettings } from '../../hooks/useSettings.jsx'
import { useDialog } from '../../hooks/useDialog.js'
import { browserPlaybackSupported } from '../../services/spotify.js'
import { SOURCE_LABEL } from '../../services/musicApi.js'
import { weatherOf } from '../../sky/state.js'
import { songMood } from '../../wallpapers/suggest.js'
import { clock, onBeat } from '../../music/beatClock.js'
import MusicScene, { seedOf } from './MusicScene.jsx'
import QueuePanel from './QueuePanel.jsx'
import SeekBar from './SeekBar.jsx'
import TapSync from './TapSync.jsx'
import { LikeButton, PlayerControls } from './MusicView.jsx'

/** Keeps YouTube's video over `ref` while at least half of it can be seen; otherwise the video floats again. */
function useVideoSlot(ref, active, fixed) {
  const { setVideoSlot } = usePlayer()
  useLayoutEffect(() => {
    const el = ref.current
    if (!active || !el) { setVideoSlot(null); return undefined }
    let seen = true
    let key = ''
    const place = () => {
      const r = el.getBoundingClientRect()
      const s = seen && r.width ? { x: Math.round(r.left + (fixed ? 0 : window.scrollX)), y: Math.round(r.top + (fixed ? 0 : window.scrollY)), w: Math.round(r.width), h: Math.round(r.height), fixed } : { away: true }
      const k = JSON.stringify(s)
      if (k !== key) { key = k; setVideoSlot(s) }
    }
    const io = new IntersectionObserver(([e]) => { seen = e.intersectionRatio >= 0.5; place() }, { threshold: [0, 0.5, 1], rootMargin: fixed ? '0px' : '-60px 0px -64px 0px' })
    io.observe(el)
    const ro = new ResizeObserver(place)
    ro.observe(el); ro.observe(document.body)
    const box = fixed ? el.closest('.np-full') : null
    window.addEventListener('resize', place); box?.addEventListener('scroll', place)
    place()
    return () => { io.disconnect(); ro.disconnect(); window.removeEventListener('resize', place); box?.removeEventListener('scroll', place); setVideoSlot(null) }
  }, [ref, active, fixed, setVideoSlot])
}

function Full({ children, onClose }) {
  const ref = useDialog(onClose)
  return createPortal(<div className="np-full" role="dialog" aria-modal="true" aria-label="Player" ref={ref} tabIndex={-1}>{children}</div>, document.body)
}

export default function NowPlaying({ bucket, target, env, current, isNight, idleTitle, idleText, onStart }) {
  const { track, playing, progress, seek, volume, setVolume, volumeControl, error, notice, context, refreshBeat, setBeatTarget, queue, stop } = usePlayer()
  const { settings, level, reducedMotion } = useSettings()
  const [panel, setPanel] = useState(null) // 'queue' | 'tap'
  const [full, setFull] = useState(false)
  const [, bump] = useState(0)
  const art = useRef(null)
  const yt = track?.source === 'youtube'
  useVideoSlot(art, yt, full)
  const mood = useMemo(() => songMood(track, target), [track, target])
  useEffect(() => { setBeatTarget(target); refreshBeat() }, [target, setBeatTarget, refreshBeat])
  const weather = useMemo(() => ({ ...weatherOf(env, current), night: isNight }), [env, current, isNight])
  const quiet = reducedMotion || !settings.pulse
  // The cover answers the beat: a firm small push on a known beat, a slow swell on an estimate.
  useEffect(() => {
    if (quiet || level === 'lite' || yt) return undefined // a video is never moved about
    return onBeat(({ sharp }) => art.current?.animate?.([{ transform: 'scale(1)' }, { transform: `scale(${sharp ? 1.022 : 1.012})`, offset: sharp ? 0.16 : 0.5 }, { transform: 'scale(1)' }], { duration: sharp ? 420 : 2200, easing: 'ease-in-out' }))
  }, [quiet, level, yt])
  const show = (p) => { setPanel(panel === p ? null : p); if (panel !== p) setTimeout(() => document.querySelector(window.innerWidth <= 760 ? '.np-scene' : '.np-scene > .queue, .np-scene > .tap-sync')?.scrollIntoView({ block: window.innerWidth <= 760 ? 'start' : 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' }), 60) }
  const real = track && !track.placeholder ? track : null
  const body = (
    <section className={`np-scene${full ? ' is-full' : ''}${track ? '' : ' is-idle'}${panel ? ' has-panel' : ''}${yt ? ' is-yt' : ''}`} aria-label="Now playing">
      <MusicScene mood={mood} seed={seedOf(track)} weather={weather} level={level} still={reducedMotion} active={playing && !quiet} art={full ? [0.5, 0.68] : [0.2, 0.56]} />
      <div className="np-main">
        {track && (
          <div className={`np-cover${yt ? ' is-video' : ''}`} ref={art} key={yt ? 'v' : 'a'}>
            {yt ? null : track.artwork ? <img src={track.artwork} alt="" /> : <ListMusic size={52} strokeWidth={1.1} aria-hidden="true" />}
          </div>
        )}
        <div className="np-info">
          <p className="np-from">{!track ? '' : yt ? 'YouTube' : `Spotify${context ? `, from ${context.name}` : ''}${browserPlaybackSupported() ? '' : ', on your Spotify app'}`}</p>
          <h2>{track ? track.title : idleTitle}</h2>
          <p className="np-by">{track ? `${track.artist}${track.album ? `, ${track.album}` : ''}` : idleText}</p>
          {!track && onStart && <button className="btn btn-accent np-start" onClick={onStart}>Play this mix</button>}
          {track && <SeekBar time={progress.time} duration={progress.duration} onSeek={seek} />}
          {track && (
            <div className="np-keys">
              <PlayerControls />
              <LikeButton track={real} bucket={bucket} size={20} />
            </div>
          )}
          {error && <p className="np-error" role="alert">{error}</p>}
          {!error && notice && <p className="np-notice" role="status">{notice}</p>}
          {track && (
            <div className="np-tools">
              <button onClick={() => show('queue')} aria-expanded={panel === 'queue'}><ListOrdered size={18} aria-hidden="true" /> Queue{queue.length > 1 ? ` (${queue.length})` : ''}</button>
              {real && !quiet && <button onClick={() => show('tap')} aria-expanded={panel === 'tap'}><Activity size={18} aria-hidden="true" /> Tap to sync</button>}
              {volumeControl ? (
                <label className="volume"><Volume2 size={17} aria-hidden="true" /><input type="range" min="0" max="1" step="0.01" value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" style={{ '--fill': `${volume * 100}%` }} /></label>
              ) : <span className="volume-hint">Use your phone’s volume buttons</span>}
              <button className="np-stop" onClick={stop}><Square size={15} aria-hidden="true" /> Stop</button>
              {track.pageUrl && <a href={track.pageUrl} target="_blank" rel="noreferrer">Open on {SOURCE_LABEL[track.source]} <ExternalLink size={13} aria-hidden="true" /></a>}
            </div>
          )}
        </div>
      </div>
      {panel === 'tap' && real && <TapSync track={real} playing={playing} onDone={() => { setPanel(null); bump((n) => n + 1) }} onSaved={refreshBeat} />}
      {panel === 'queue' && <QueuePanel />}
      {real && !quiet && playing && !clock.sharp && panel !== 'tap' && !full && <p className="np-est">This song’s beat is a guess, so the light flows instead of hitting. Tap to sync makes it exact.</p>}
      {track && <button className="np-expand" onClick={() => setFull(!full)} aria-label={full ? 'Leave full screen' : 'Full screen player'}>{full ? <Minimize2 size={20} aria-hidden="true" /> : <Maximize2 size={19} aria-hidden="true" />}</button>}
    </section>
  )
  return full ? <><div className="np-hold" /><Full onClose={() => setFull(false)}>{body}</Full></> : body
}

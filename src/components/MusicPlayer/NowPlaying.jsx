// The player, set in light that follows the song. Full screen turns the whole page into it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isNative } from '../../native.js'
import { createPortal, flushSync } from 'react-dom'
import { ExternalLink, ListMusic, ListOrdered, Maximize2, Minimize2, Sparkles, Square, Volume2 } from 'lucide-react'
import { usePlayer } from '../../hooks/usePlayer.jsx'
import { useSettings } from '../../hooks/useSettings.jsx'
import { useDialog } from '../../hooks/useDialog.js'
import { browserPlaybackSupported } from '../../services/spotify.js'
import { SOURCE_LABEL } from '../../services/musicApi.js'
import { MODES } from '../../music/modes.js'
import { chooseMode, onSongMode, songMode } from '../../music/songMode.js'
import MusicScene from './MusicScene.jsx'
import { seedOf } from './seed.js'
import QueuePanel from './QueuePanel.jsx'
import { LikeButton, PlayerControls, PlayerSeek } from './parts.jsx'

/** Keeps YouTube's video over `ref` while at least half of it can be seen; otherwise the video floats again. */
export function useVideoSlot(ref, active, fixed) {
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
    const mo = new MutationObserver(() => flushSync(place)); mo.observe(el, { attributes: true, attributeFilter: ['style'] }) // a dragged video is followed before the next picture
    const stage = el.closest('.ws'); if (stage) mo.observe(stage, { childList: true }) // a panel opening moves the video without resizing it
    const box = fixed ? el.closest('.np-full') : null
    window.addEventListener('resize', place); box?.addEventListener('scroll', place)
    place()
    return () => { io.disconnect(); ro.disconnect(); mo.disconnect(); window.removeEventListener('resize', place); box?.removeEventListener('scroll', place); setVideoSlot(null) }
  }, [ref, active, fixed, setVideoSlot])
}

export function Full({ children, onClose }) {
  const ref = useDialog(onClose)
  // Website: the browser's back button leaves full screen, not the page (the app has its own, in useDialog).
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (isNative) return undefined
    let on = true
    if (!window.history.state?.full) window.history.pushState({ full: true }, '')
    const pop = () => { if (on && !window.history.state?.full) close.current() }
    window.addEventListener('popstate', pop)
    return () => {
      on = false
      window.removeEventListener('popstate', pop)
      setTimeout(() => { if (window.history.state?.full && !document.querySelector('.np-full')) window.history.back() }, 0)
    }
  }, [])
  return createPortal(<div className="np-full" role="dialog" aria-modal="true" aria-label="Player" ref={ref} tabIndex={-1}>{children}</div>, document.body)
}

export default function NowPlaying({ bucket, target, env, current, isNight, idleTitle, idleText, onStart }) {
  const { track, playing, volume, setVolume, volumeControl, error, notice, context, queue, stop } = usePlayer()
  const { settings, level, reducedMotion } = useSettings()
  const [panel, setPanel] = useState(null) // 'queue'
  const [full, setFull] = useState(false)
  const [mode, setMode] = useState(() => songMode(track)) // decided by the song; the listener may correct it
  useEffect(() => { const read = () => setMode(songMode(track)); read(); return onSongMode(read) }, [track])
  const art = useRef(null)
  const yt = track?.source === 'youtube'
  useVideoSlot(art, yt, full)
  const quiet = reducedMotion || !settings.pulse
  const show = (p) => { setPanel(panel === p ? null : p); if (panel !== p) setTimeout(() => document.querySelector(window.innerWidth <= 760 ? '.np-scene' : '.np-scene > .queue')?.scrollIntoView({ block: window.innerWidth <= 760 ? 'start' : 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' }), 60) }
  const real = track && !track.placeholder ? track : null
  const body = (
    <section className={`np-scene${full ? ' is-full' : ''}${track ? '' : ' is-idle'}${panel ? ' has-panel' : ''}${yt ? ' is-yt' : ''}`} aria-label="Now playing">
      <MusicScene mode={mode.id} seed={seedOf(track)} level={level} still={reducedMotion} active={playing && !quiet} />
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
          {track && <PlayerSeek />}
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
              {real && !quiet && <label className="np-mode"><Sparkles size={17} aria-hidden="true" /><select value={mode.id} onChange={(e) => chooseMode(real, e.target.value)} aria-label="Light mode for this song">{Object.entries(MODES).map(([id, m]) => <option key={id} value={id}>{m.label}</option>)}</select></label>}
              {volumeControl ? (
                <label className="volume"><Volume2 size={17} aria-hidden="true" /><input type="range" min="0" max="1" step="0.01" value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" style={{ '--fill': `${volume * 100}%` }} /></label>
              ) : <span className="volume-hint">Use your phone’s volume buttons</span>}
              <button className="np-stop" onClick={stop}><Square size={15} aria-hidden="true" /> Stop</button>
              {track.pageUrl && <a href={track.pageUrl} target="_blank" rel="noreferrer">Open on {SOURCE_LABEL[track.source]} <ExternalLink size={13} aria-hidden="true" /></a>}
            </div>
          )}
        </div>
      </div>
      {panel === 'queue' && <QueuePanel />}
      {track && <button className="np-expand" onClick={() => setFull(!full)} aria-label={full ? 'Leave full screen' : 'Full screen player'}>{full ? <Minimize2 size={20} aria-hidden="true" /> : <Maximize2 size={19} aria-hidden="true" />}</button>}
    </section>
  )
  return full ? <><div className="np-hold" /><Full onClose={() => setFull(false)}>{body}</Full></> : body
}

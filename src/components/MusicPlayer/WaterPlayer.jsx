// The player as a show: water fills the stage, the song and its controls wait in a calm band below and step back while
// you watch. YouTube's own video always stays in full view beside the water, as its terms ask.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Droplets, ExternalLink, ListMusic, ListOrdered, Maximize2, Minimize2, SlidersHorizontal, Square, Volume2 } from 'lucide-react'
import { usePlayer } from '../../hooks/usePlayer.jsx'
import { useSettings } from '../../hooks/useSettings.jsx'
import { browserPlaybackSupported } from '../../services/spotify.js'
import { SOURCE_LABEL } from '../../services/musicApi.js'
import { load, save } from '../../utils/storage.js'
import { clock } from '../../music/beatClock.js'
import { MODES } from '../../music/modes.js'
import { chooseMode, onSongMode, songMode } from '../../music/songMode.js'
import { onTune, tuneOf } from '../../music/songTune.js'
import { taalOf } from '../../music/taal.js'
import { isNative } from '../../native.js'
import { shareSky } from '../../sky/share.js'
import WaterShow, { waterInfo } from '../../water/WaterShow.jsx'
import { autoScene, SCENE_INFO } from '../../water/song.js'
import { seedOf } from './seed.js'
import { Full, useVideoSlot } from './NowPlaying.jsx'
import QueuePanel from './QueuePanel.jsx'
import TapSync from './TapSync.jsx'
import { LikeButton, PlayerControls, PlayerSeek } from './parts.jsx'

const ORDER = ['auto', ...Object.keys(SCENE_INFO)]
const CONTROLS = 'button, a, input, select, label, .queue, .ws-more, .tap-sync, .seekbar, .ws-cover.is-video' // a press here is never a show / hide tap

/** What this device really shows, so a picture of this panel tells what went wrong. */
function WaterNote({ calm }) {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1500); return () => clearInterval(id) }, [])
  const { level, fps, why } = waterInfo
  return <p className="ws-beat">Water: {level === 'lite' ? (isNative ? 'still' : 'filmed') : `live, ${level}`}{fps && level !== 'lite' ? `, ${Math.round(fps)} pictures a second` : ''}{why ? ` (${why.slice(0, 90)})` : ''}{calm ? '. It stays calm and doesn’t follow the song, because reduced motion is on or the beat effect is off' : ''}.</p>
}

function BeatNote() {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1500); return () => clearInterval(id) }, [])
  if (!clock.bpm) return null
  return <p className="ws-beat">{clock.sharp ? `Following ${Math.round(clock.bpm)} beats a minute.` : 'The exact beat isn’t known, so the water flows with the song’s mood. Tap to sync makes it hit the beat.'}</p>
}

export default function WaterPlayer({ bucket, env, sky, idleTitle, idleText, onStart }) {
  const { track, playing, duration, volume, setVolume, volumeControl, error, notice, context, queue, stop, refreshBeat } = usePlayer()
  const { settings, level: skyLevel, films, reducedMotion } = useSettings()
  // A chip that failed the sky shows sky films, but the water is tried on its own: a chosen level stays chosen (#89).
  const level = films && settings.quality !== 'auto' ? settings.quality : skyLevel
  const calm = reducedMotion || !settings.pulse
  const [panel, setPanel] = useState(null) // queue | more | tap
  const [full, setFull] = useState(false)
  const [mode, setMode] = useState(() => songMode(track))
  const [tune, setTune] = useState(() => tuneOf(track))
  const [pick, setPick] = useState(() => { const s = load('waterScene', 'auto'); return ORDER.includes(s) ? s : 'auto' })
  const [said, setSaid] = useState('')
  const [away, setAway] = useState(false) // controls step back while watching
  useEffect(() => { const read = () => setMode(songMode(track)); read(); return onSongMode(read) }, [track])
  useEffect(() => { const read = () => setTune(tuneOf(track)); read(); return onTune(read) }, [track])
  useEffect(() => { setPanel((p) => (p === 'tap' ? null : p)) }, [track?.id])
  const art = useRef(null)
  const yt = track?.source === 'youtube'
  useVideoSlot(art, yt, full)
  const real = track && !track.placeholder ? track : null
  const taal = useMemo(() => taalOf(real, mode.id), [real, mode.id]) // Indian songs move in their own rhythm cycle
  const scene = pick !== 'auto' ? pick : track ? autoScene(mode.id, env) : 'grand'

  const step = useCallback((d) => setPick((p) => {
    const n = ORDER[(ORDER.indexOf(p) + d + ORDER.length) % ORDER.length]
    save('waterScene', n); setSaid(n === 'auto' ? 'Auto: the song decides' : SCENE_INFO[n]); return n
  }), [])
  useEffect(() => { if (!said) return undefined; const id = setTimeout(() => setSaid(''), 1900); return () => clearTimeout(id) }, [said, pick])

  // Any touch, key or movement brings the controls back; four quiet seconds of music send them away.
  const timer = useRef(0)
  const stay = useCallback(() => { setAway(false); clearTimeout(timer.current); if (playing && !panel) timer.current = setTimeout(() => setAway(true), 4200) }, [playing, panel])
  useEffect(() => { stay(); return () => clearTimeout(timer.current) }, [stay])
  // As on YouTube: in the card and in full screen a tap on the picture shows or hides the controls (an open panel closes
  // first). It acts on the click, so the tap that shows them can never also press the button that appears under the finger.
  // Flicks and drags never count.
  const press = useRef(null)
  const awayRef = useRef(away)
  awayRef.current = away
  const far = (p, ev) => Math.hypot(ev.clientX - p.x, ev.clientY - p.y) >= 12
  const down = (ev) => {
    if (!ev.isPrimary) { if (press.current) press.current.off = true; return }
    const control = !!ev.target.closest(CONTROLS)
    press.current = { x: ev.clientX, y: ev.clientY, t: ev.timeStamp, control, away: awayRef.current, off: false }
    if (control) stay()
  }
  const move = (ev) => {
    const p = press.current
    if (p && ev.isPrimary && far(p, ev)) p.off = true
    if (ev.pointerType === 'mouse' || p?.control) stay()
  }
  const up = (ev) => { const p = press.current; if (!p || !ev.isPrimary) return; if (ev.timeStamp - p.t >= 400 || far(p, ev)) p.off = true; if (p.control) stay() }
  const tap = () => {
    const p = press.current
    press.current = null
    if (!p || p.control || p.off) return
    if (panel) { setPanel(null); stay() }
    else if (p.away) stay()
    else { clearTimeout(timer.current); setAway(true) }
  }
  const close = () => { setFull(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }
  const open = () => { setFull(true); document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}) } // iPhones have no such call: the page itself fills the screen
  useEffect(() => { if (!full) return undefined; const on = () => { if (!document.fullscreenElement) setFull(false) }; const id = setTimeout(() => document.addEventListener('fullscreenchange', on), 600); return () => { clearTimeout(id); document.removeEventListener('fullscreenchange', on) } }, [full])
  useEffect(() => { shareSky({ show: true, tight: true, full }) }, [full]) // the sky already rests here, so a slow phone goes straight to a lighter picture
  useEffect(() => () => shareSky({ show: false, full: false }), [])
  const show = (p) => setPanel(panel === p ? null : p)

  const body = (
    <section className={`ws${full ? ' is-full' : ''}${track ? '' : ' is-idle'}${away ? ' is-away' : ''}${yt ? ' is-yt' : ''}`} aria-label="Now playing" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null }} onClick={tap} onKeyDown={stay} onFocus={(ev) => { if (ev.target.matches(':focus-visible')) stay() }}>
      <WaterShow scene={scene} mode={mode.id} seed={seedOf(track)} level={level} auto={settings.quality === 'auto'} calm={calm} playing={playing} duration={duration} tune={tune} taal={taal} sky={sky} onScene={step} />
      <div className="ws-top">
        <div className="ws-scene">
          <button className="icon-btn" onClick={() => step(-1)} aria-label="Previous water scene"><ChevronLeft size={20} aria-hidden="true" /></button>
          <span><Droplets size={15} aria-hidden="true" /> {pick === 'auto' ? `Auto: ${SCENE_INFO[scene]}` : SCENE_INFO[scene]}</span>
          <button className="icon-btn" onClick={() => step(1)} aria-label="Next water scene"><ChevronRight size={20} aria-hidden="true" /></button>
        </div>
        <button className="icon-btn ws-expand" onClick={full ? close : open} aria-label={full ? 'Leave full screen' : 'Full screen'}>{full ? <Minimize2 size={20} aria-hidden="true" /> : <Maximize2 size={19} aria-hidden="true" />}</button>
      </div>
      <p className={`ws-said${said ? ' on' : ''}`} role="status">{said}</p>
      <div className="ws-band">
        {yt && <div className="ws-cover is-video" ref={art} />}
        <div className="ws-info">
          {track && !yt ? (
            <div className="ws-song">
              <div className="ws-cover">{track.artwork ? <img src={track.artwork} alt="" /> : <ListMusic size={22} strokeWidth={1.3} aria-hidden="true" />}</div>
              <div><h2>{track.title}</h2><p className="ws-by">{track.artist}</p></div>
            </div>
          ) : (
            <>
              <h2>{track ? track.title : idleTitle}</h2>
              <p className="ws-by">{track ? track.artist : idleText}</p>
            </>
          )}
          {!track && onStart && <button className="btn btn-accent ws-start" onClick={onStart}>Play this mix</button>}
          {track && <PlayerSeek />}
          {track && (
            <div className="ws-keys">
              <PlayerControls />
              <span>
                <LikeButton track={real} bucket={bucket} size={20} />
                <button className="ws-word" onClick={() => show('queue')} aria-expanded={panel === 'queue'}><ListOrdered size={18} aria-hidden="true" /> Queue</button>
                <button className="ws-word" onClick={() => show('more')} aria-expanded={panel === 'more' || panel === 'tap'}><SlidersHorizontal size={18} aria-hidden="true" /> More</button>
              </span>
            </div>
          )}
          {error && <p className="np-error" role="alert">{error}</p>}
          {!error && notice && <p className="np-notice" role="status">{notice}</p>}
        </div>
      </div>
      {panel === 'queue' && <QueuePanel />}
      {panel === 'more' && track && (
        <div className="ws-more">
          {volumeControl ? <label className="volume"><Volume2 size={17} aria-hidden="true" /><input type="range" min="0" max="1" step="0.01" value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" style={{ '--fill': `${volume * 100}%` }} /></label> : <span>Use your phone’s volume buttons</span>}
          {real && <button className="btn btn-ghost" onClick={() => setPanel('tap')}>Tap to sync</button>}
          {real && <label className="np-mode">Mood <select value={mode.id} onChange={(e) => chooseMode(real, e.target.value)}>{Object.entries(MODES).map(([id, m]) => <option key={id} value={id}>{m.label}</option>)}</select></label>}
          <button className="btn btn-ghost" onClick={stop}><Square size={14} aria-hidden="true" /> Stop</button>
          {track.pageUrl && <a className="btn btn-ghost" href={track.pageUrl} target="_blank" rel="noreferrer">Open on {SOURCE_LABEL[track.source]} <ExternalLink size={13} aria-hidden="true" /></a>}
          <p className="ws-beat">Playing from {yt ? 'YouTube' : `Spotify${context ? `, ${context.name}` : ''}${browserPlaybackSupported() ? '' : ', on your Spotify app'}`}{queue.length > 1 ? `, ${queue.length} songs in the queue` : ''}.</p>
          <BeatNote />
          <WaterNote calm={calm} />
        </div>
      )}
      {panel === 'tap' && real && <TapSync track={real} playing={playing} onSaved={refreshBeat} onDone={() => setPanel('more')} />}
    </section>
  )
  return full ? <><div className="np-hold" /><Full onClose={close}>{body}</Full></> : body
}

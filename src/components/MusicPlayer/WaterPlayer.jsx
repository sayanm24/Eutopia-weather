// The player as a show: water fills the stage, the song and its controls wait in a calm band below and step back while
// you watch. YouTube's own video always stays in full view beside the water, as its terms ask.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Droplets, Ellipsis, ExternalLink, ListMusic, ListOrdered, Maximize2, Minimize2, Square, Volume2 } from 'lucide-react'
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
import { shareSky } from '../../sky/share.js'
import WaterShow from '../../water/WaterShow.jsx'
import { autoScene, SCENE_INFO } from '../../water/song.js'
import { seedOf } from './seed.js'
import { Full, useVideoSlot } from './NowPlaying.jsx'
import QueuePanel from './QueuePanel.jsx'
import SeekBar from './SeekBar.jsx'
import TapSync from './TapSync.jsx'
import { LikeButton, PlayerControls } from './parts.jsx'

const ORDER = ['auto', ...Object.keys(SCENE_INFO)]

function BeatNote() {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1500); return () => clearInterval(id) }, [])
  if (!clock.bpm) return null
  return <p className="ws-beat">{clock.sharp ? `Following ${Math.round(clock.bpm)} beats a minute.` : 'The exact beat isn’t known, so the water flows with the song’s mood. Tap to sync makes it hit the beat.'}</p>
}

export default function WaterPlayer({ bucket, env, sky, idleTitle, idleText, onStart }) {
  const { track, playing, progress, seek, volume, setVolume, volumeControl, error, notice, context, queue, stop, refreshBeat } = usePlayer()
  const { settings, level, reducedMotion } = useSettings()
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
  const close = () => { setFull(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }
  const open = () => { setFull(true); document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}) } // iPhones have no such call: the page itself fills the screen
  useEffect(() => { if (!full) return undefined; const on = () => { if (!document.fullscreenElement) setFull(false) }; const id = setTimeout(() => document.addEventListener('fullscreenchange', on), 600); return () => { clearTimeout(id); document.removeEventListener('fullscreenchange', on) } }, [full])
  useEffect(() => { shareSky({ show: true, full }) }, [full])
  useEffect(() => () => shareSky({ show: false, full: false }), [])
  const show = (p) => setPanel(panel === p ? null : p)

  const body = (
    <section className={`ws${full ? ' is-full' : ''}${track ? '' : ' is-idle'}${away ? ' is-away' : ''}${yt ? ' is-yt' : ''}`} aria-label="Now playing" onPointerMove={stay} onPointerDown={stay} onKeyDown={stay} onFocus={stay}>
      <WaterShow scene={scene} mode={mode.id} seed={seedOf(track)} level={level} auto={settings.quality === 'auto'} calm={reducedMotion || !settings.pulse} playing={playing} duration={progress.duration} tune={tune} taal={taal} sky={sky} onScene={step} />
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
        {track && <div className={`ws-cover${yt ? ' is-video' : ''}`} ref={art} key={yt ? 'v' : 'a'}>{yt ? null : track.artwork ? <img src={track.artwork} alt="" /> : <ListMusic size={40} strokeWidth={1.1} aria-hidden="true" />}</div>}
        <div className="ws-info">
          <h2>{track ? track.title : idleTitle}</h2>
          <p className="ws-by">{track ? track.artist : idleText}</p>
          {!track && onStart && <button className="btn btn-accent ws-start" onClick={onStart}>Play this mix</button>}
          {track && <SeekBar time={progress.time} duration={progress.duration} onSeek={seek} />}
          {track && (
            <div className="ws-keys">
              <PlayerControls />
              <span>
                <LikeButton track={real} bucket={bucket} size={20} />
                <button className="ws-word" onClick={() => show('queue')} aria-expanded={panel === 'queue'}><ListOrdered size={18} aria-hidden="true" /> Queue</button>
                <button className="ws-word" onClick={() => show('more')} aria-expanded={panel === 'more' || panel === 'tap'}><Ellipsis size={18} aria-hidden="true" /> More</button>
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
        </div>
      )}
      {panel === 'tap' && real && <TapSync track={real} playing={playing} onSaved={refreshBeat} onDone={() => setPanel('more')} />}
    </section>
  )
  return full ? <><div className="np-hold" /><Full onClose={close}>{body}</Full></> : body
}

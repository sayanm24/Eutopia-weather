// Admin panel → Song Tuner: play a song, mark its tempo, first beat, build-ups and drops, watch the show, save for everyone.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, Pause, Play, Search, Trash2, X } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { usePlayer, useProgress } from '../../hooks/usePlayer.jsx'
import { useSettings } from '../../hooks/useSettings.jsx'
import { clock, fromTaps } from '../../music/beatClock.js'
import { songMode } from '../../music/songMode.js'
import { allTunes, draftTune, loadTune, removeTune, saveTune, tuneId, tuneOf } from '../../music/songTune.js'
import { songKey } from '../../recs/clean.js'
import { searchMusic } from '../../services/musicApi.js'
import { seedOf } from '../MusicPlayer/seed.js'
import { TrackList } from '../MusicPlayer/parts.jsx'
import SeekBar from '../MusicPlayer/SeekBar.jsx'
import WaterShow from '../../water/WaterShow.jsx'
import { songs } from './adminData.js'

const time = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
const plainProfile = { bucket: 'admin:tuner', targets: {}, reasons: [], ytMixes: [], spotifyMixes: [] }

function Marks({ label, list, onAdd, onDrop, onJump }) {
  return (
    <div className="tn-marks">
      <button className="btn btn-ghost" onClick={onAdd}>{label} here</button>
      {list.map((t) => <span key={t}><button onClick={() => onJump(Math.max(0, t - 4))} aria-label={`Play from just before ${time(t)}`}>{time(t)}</button><button onClick={() => onDrop(t)} aria-label={`Remove ${time(t)}`}><X size={14} aria-hidden="true" /></button></span>)}
    </div>
  )
}

export default function SongTuner({ firebase, days }) {
  const { user } = useAuth()
  const { track, playing, toggle, seek, playTrack, refreshBeat } = usePlayer()
  const progress = useProgress()
  const { level } = useSettings()
  const [tunes, setTunes] = useState(null)
  const [q, setQ] = useState('')
  const [found, setFound] = useState(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [t, setT] = useState(null)
  const taps = useRef([])
  const why = (e) => setMsg(e?.code === 'permission-denied' ? 'Firestore refused this. Publish the latest firestore.rules first.' : e?.message || 'That didn’t work. Try again.')
  const read = useCallback(() => firebase().then(allTunes).then(setTunes).catch((e) => { setTunes([]); why(e) }), [firebase])
  useEffect(() => { read() }, [read])

  const id = tuneId(track)
  // The song's present values are the starting point; nothing is saved until Save is pressed.
  useEffect(() => {
    taps.current = []; setMsg('')
    if (!id) { setT(null); return }
    let on = true
    loadTune(track, true).then(() => { if (!on) return; const k = tuneOf(track); setT(k ? { bpm: k.bpm, first: k.first, builds: k.builds, drops: k.drops } : { bpm: Math.round(clock.bpm * 10) / 10 || 100, first: Math.max(0, Math.round((clock.offset % (60 / (clock.bpm || 100))) * 1000) / 1000), builds: [], drops: [] }) })
    return () => { on = false }
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch) => setT((x) => { const n = { ...x, ...patch }; queueMicrotask(() => { draftTune(track, n); refreshBeat() }); return n })
  const here = () => Math.round(clock.position() * 100) / 100
  const snap = (s) => { const b = 60 / t.bpm; return Math.max(0, Math.round((t.first + Math.round((s - t.first) / b) * b) * 1000) / 1000) }
  const mark = (k) => set({ [k]: [...new Set([...t[k], snap(here())])].sort((a, b) => a - b).slice(0, 24) })
  const tap = () => {
    if (!playing) { setMsg('Play the song first.'); return }
    const p = clock.position(); const l = taps.current
    if (l.length && (p - l[l.length - 1] > 2.5 || p < l[l.length - 1])) l.length = 0
    l.push(p); if (l.length > 32) l.shift()
    const r = fromTaps(l); setMsg(r ? '' : `Keep tapping with the drum (${l.length}).`)
    if (r) set({ bpm: r.bpm, first: r.offset })
  }
  const save = async () => { setBusy('save'); setMsg(''); try { await saveTune(await firebase(), user.uid, track, t); setMsg('Saved for everyone.'); read() } catch (e) { why(e) } finally { setBusy('') } }
  const wipe = async () => { setBusy('save'); try { await removeTune(await firebase(), track); setMsg('Removed. The automatic beat is back.'); refreshBeat(); read() } catch (e) { why(e) } finally { setBusy('') } }
  const search = async (words) => { setQ(words); setBusy('find'); setMsg(''); try { setFound(await searchMusic(words, plainProfile, {})) } catch (e) { why(e) } finally { setBusy('') } }

  const todo = useMemo(() => { if (!tunes) return []; const done = new Set(tunes.map((x) => songKey(x))); return songs(days).top.filter((s) => !done.has(songKey(s))).slice(0, 25) }, [tunes, days])
  const mode = songMode(track).id
  return (
    <div className="adm-grid">
      <section className="panel glass adm-panel wide">
        <header className="panel-head"><h2>Tune a song</h2><span className="panel-note">Play it, tap the beat, mark the big moments, save.</span></header>
        <form className="tn-find" onSubmit={(e) => { e.preventDefault(); if (q.trim()) search(q.trim()) }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Song and artist" aria-label="Find a song" />
          <button className="btn btn-accent" disabled={busy === 'find'}>{busy === 'find' ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Search size={15} aria-hidden="true" />} Find</button>
        </form>
        {found && <TrackList tracks={found.slice(0, 5)} onPlay={(x) => (track?.id === x.id ? toggle() : playTrack(x, [x], {}))} />}
        {msg && <p className="tn-msg" role="status">{msg}</p>}
        {id && t && (
          <div className="tn-desk">
            <div className="tn-show"><WaterShow scene="grand" mode={mode} seed={seedOf(track)} level={level === 'lite' ? 'medium' : level} auto={false} playing={playing} duration={progress.duration} tune={t} /></div>
            <h3>{track.title}</h3>
            <div className="tn-row"><button className="btn btn-ghost" onClick={toggle}>{playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />} {playing ? 'Pause' : 'Play'}</button><SeekBar time={progress.time} duration={progress.duration} onSeek={seek} /></div>
            <div className="tn-row">
              <button className="btn btn-accent tn-tap" onPointerDown={(e) => { e.preventDefault(); tap() }} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); tap() } }}>Tap the beat</button>
              <label>Beats a minute <input type="number" min="40" max="220" step="0.1" value={t.bpm} onChange={(e) => { const v = Number(e.target.value); if (v >= 40 && v <= 220) set({ bpm: v }) }} /></label>
              <button className="btn btn-ghost" onClick={() => t.bpm >= 80 && set({ bpm: t.bpm / 2 })}>Half</button><button className="btn btn-ghost" onClick={() => t.bpm <= 110 && set({ bpm: t.bpm * 2 })}>Double</button>
            </div>
            <div className="tn-row">
              <label>First beat, seconds <input type="number" min="0" max="120" step="0.01" value={t.first} onChange={(e) => { const v = Number(e.target.value); if (v >= 0 && v <= 120) set({ first: v }) }} /></label>
              <button className="btn btn-ghost" onClick={() => set({ first: Math.min(120, here()) })}>First beat is now</button>
              <button className="btn btn-ghost" onClick={() => set({ first: Math.max(0, Math.round((t.first - 0.02) * 1000) / 1000) })}>Earlier</button><button className="btn btn-ghost" onClick={() => set({ first: Math.round((t.first + 0.02) * 1000) / 1000 })}>Later</button>
            </div>
            <Marks label="Build-up starts" list={t.builds} onAdd={() => mark('builds')} onDrop={(x) => set({ builds: t.builds.filter((y) => y !== x) })} onJump={seek} />
            <Marks label="Drop" list={t.drops} onAdd={() => mark('drops')} onDrop={(x) => set({ drops: t.drops.filter((y) => y !== x) })} onJump={seek} />
            <div className="tn-row"><button className="btn btn-accent" onClick={save} disabled={Boolean(busy)}>{busy === 'save' && <Loader2 size={14} className="spin" aria-hidden="true" />} Save for everyone</button>
              {tunes?.some((x) => x.id === id) && <button className="btn btn-ghost" onClick={wipe} disabled={Boolean(busy)}><Trash2 size={14} aria-hidden="true" /> Remove tuning</button>}</div>
          </div>
        )}
      </section>
      <section className="panel glass adm-panel"><header className="panel-head"><h2>Most played, not tuned</h2></header>
        {!tunes ? <p className="adm-empty">Loading…</p> : !todo.length ? <p className="adm-empty">Every played song is tuned.</p> : <ol className="tn-list">{todo.map((s) => <li key={`${s.title}${s.artist}`}><button onClick={() => search(`${s.title} ${s.artist}`)}><strong>{s.title}</strong><small>{s.artist}, {s.plays} play{s.plays === 1 ? '' : 's'}</small></button></li>)}</ol>}</section>
      <section className="panel glass adm-panel"><header className="panel-head"><h2>Tuned</h2></header>
        {!tunes?.length ? <p className="adm-empty">None yet.</p> : <ol className="tn-list">{tunes.map((s) => <li key={s.id}><button onClick={() => search(`${s.title} ${s.artist}`)}><strong>{s.title}</strong><small>{s.artist}, {s.bpm} beats a minute, {s.drops.length} drops</small></button></li>)}</ol>}</section>
    </div>
  )
}

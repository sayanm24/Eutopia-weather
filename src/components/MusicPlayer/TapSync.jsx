// Tap along with the song to teach the clock its beat. Saved for that song on this device.
import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { clock, fromTaps, savedBeat, saveBeat } from '../../music/beatClock.js'

export default function TapSync({ track, playing, onDone, onSaved }) {
  const taps = useRef([])
  const [n, setN] = useState(0)
  const [found, setFound] = useState(null)
  const [hint, setHint] = useState('')
  const pad = useRef(null)
  const saved = savedBeat(track.id)
  useEffect(() => { taps.current = []; setN(0); setFound(null); pad.current?.focus({ preventScroll: true }) }, [track.id])
  const tap = () => {
    if (!playing) { setHint('Play the song first, then tap with it.'); return }
    const t = clock.position(); const list = taps.current
    // A long pause starts again.
    if (list.length && (t - list[list.length - 1] > 2.5 || t < list[list.length - 1])) list.length = 0
    list.push(t); if (list.length > 24) list.shift()
    const r = fromTaps(list)
    setN(list.length); setFound(r); setHint(list.length >= 6 && !r ? 'Those taps don’t agree yet. Keep going with the drum.' : '')
    if (r) clock.song({ ...r, source: 'tapped' }) // the light follows straight away
    pad.current?.animate?.([{ transform: 'scale(0.96)' }, { transform: 'scale(1)' }], { duration: 160 })
  }
  return (
    <div className="tap-sync" role="group" aria-label="Tap to sync the beat">
      <button ref={pad} className="tap-pad" onPointerDown={(e) => { e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); tap() }} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); tap() } }}>
        <strong>{found ? `${Math.round(found.bpm)} beats a minute` : n ? `${Math.max(1, 4 - n)} more` : 'Tap here on the beat'}</strong>
        <span>{found ? 'Keep tapping to sharpen it, or save.' : 'Tap four times or more with the drum.'}</span>
      </button>
      <p role="status">{hint}</p>
      <div>
        <button className="btn btn-accent" disabled={!found} onClick={() => { saveBeat(track.id, found); onSaved(); onDone() }}><Check size={15} aria-hidden="true" /> Save for this song</button>
        {saved && <button className="btn btn-ghost" onClick={() => { saveBeat(track.id, null); onSaved(); onDone() }}>Forget saved beat</button>}
        <button className="btn btn-ghost" onClick={() => { onSaved(); onDone() }}><X size={15} aria-hidden="true" /> Cancel</button>
      </div>
    </div>
  )
}

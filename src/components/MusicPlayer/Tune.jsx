import { useEffect, useState } from 'react'
import { Ban, Sparkles, Undo2 } from 'lucide-react'
import { onTuned, tune, tuned, why } from '../../utils/musicTaste.js'
import { loadPatterns } from '../../recs/patterns.js'

/** Re-renders when a song is tuned here or on another screen, and once the grouped patterns are in. */
export function useTuning() {
  const [v, set] = useState(0)
  useEffect(() => {
    let on = true
    loadPatterns().then((p) => { if (on && p.listeners) set((n) => n + 1) })
    const off = onTuned(() => set((n) => n + 1))
    return () => { on = false; off() }
  }, [])
  return v
}

export function Why({ track, bucket }) {
  const text = why(bucket, track)
  return text ? <small className="track-why">{text}</small> : null
}

/** "More like this" and "Not for me", under a song. */
export function TuneRow({ track, bucket, id }) {
  const now = tuned(track)
  return (
    <div className="tune-row" id={id} role="group" aria-label={`Tune picks with ${track.title}`}>
      <button type="button" className={`btn btn-ghost${now === 'more' ? ' on' : ''}`} aria-pressed={now === 'more'} onClick={() => tune(bucket, track, 'more')}><Sparkles size={15} aria-hidden="true" /> More like this</button>
      <button type="button" className="btn btn-ghost" onClick={() => tune(bucket, track, 'no')}><Ban size={15} aria-hidden="true" /> Not for me</button>
      {now === 'more' && <span role="status">Noted. More like it will turn up in your mixes.</span>}
    </div>
  )
}

export function Dropped({ track, bucket }) {
  return (
    <div className="tune-dropped" role="status">
      <span>“{track.title}” won’t come up in your mixes.</span>
      <button type="button" className="btn btn-ghost" onClick={() => tune(bucket, track, null)}><Undo2 size={15} aria-hidden="true" /> Undo</button>
    </div>
  )
}

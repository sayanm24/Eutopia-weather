import { useRef, useState } from 'react'

const clock = (s) => {
  if (!Number.isFinite(s) || s < 0) return '0:00'
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

/**
 * Song timeline (bug #59): tap anywhere to jump there, or drag; the touch area is much taller than the line,
 * so a tap on a phone lands. Arrow keys move 5 s. `onSeek(fraction)` is called once, on release.
 */
export default function SeekBar({ time = 0, duration = 0, onSeek, disabled = false, compact = false }) {
  const ref = useRef(null)
  const [drag, setDrag] = useState(null) // fraction while the finger is down
  const off = disabled || !duration
  const at = (e) => {
    const r = ref.current.getBoundingClientRect()
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
  }
  const down = (e) => {
    if (off || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setDrag(at(e))
  }
  const move = (e) => { if (drag != null) setDrag(at(e)) }
  const up = (e) => {
    if (drag == null) return
    const f = at(e)
    setDrag(null)
    onSeek?.(f)
  }
  const key = (e) => {
    if (off) return
    const step = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]
    if (step == null) return
    e.preventDefault()
    onSeek?.(Math.min(1, Math.max(0, (time + step) / duration)))
  }
  const frac = drag ?? (duration ? Math.min(1, time / duration) : 0)
  return (
    <div className={`seekbar${compact ? ' compact' : ''}${off ? ' off' : ''}`}>
      <span>{clock(drag != null ? drag * duration : time)}</span>
      <div
        ref={ref} className={`seek-hit${drag != null ? ' active' : ''}`}
        role="slider" tabIndex={off ? -1 : 0} aria-label="Seek" aria-disabled={off}
        aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(frac * duration)} aria-valuetext={clock(frac * duration)}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)} onKeyDown={key}
      >
        <div className="seek-line"><div className="seek-fill" style={{ width: `${frac * 100}%` }} /></div>
        <div className="seek-thumb" style={{ left: `${frac * 100}%` }} />
      </div>
      <span>{clock(duration)}</span>
    </div>
  )
}

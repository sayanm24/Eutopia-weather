// What plays next: drag a song by its handle (or use the arrow keys) to move it.
import { useEffect, useRef, useState } from 'react'
import { GripVertical, X } from 'lucide-react'
import { usePlayer } from '../../hooks/usePlayer.jsx'

export default function QueuePanel() {
  const { queue, index, track, shuffle, context, moveInQueue, removeFromQueue, startAt } = usePlayer()
  const list = useRef(null)
  const [drag, setDrag] = useState(null)
  const [said, setSaid] = useState('')
  const [all, setAll] = useState(false)
  useEffect(() => { list.current?.querySelector('.is-now')?.scrollIntoView({ block: 'nearest' }) }, [index])
  // Spotify keeps its own copy of the queue once it starts, so changing the order here would only pretend.
  const fixed = track?.source === 'spotify' || Boolean(context)
  const from = Math.max(0, index - 1)
  const rows = queue.map((t, i) => ({ t, i })).slice(from, all ? undefined : from + 40)
  const down = (e, i) => {
    if (e.button) return
    e.preventDefault(); e.currentTarget.focus()
    let at = i; setDrag(i)
    const move = (ev) => {
      ev.preventDefault()
      const box = list.current.getBoundingClientRect()
      if (ev.clientY < box.top + 40) list.current.scrollBy(0, -9); else if (ev.clientY > box.bottom - 40) list.current.scrollBy(0, 9)
      const row = [...list.current.querySelectorAll('[data-i]')].find((r) => { const b = r.getBoundingClientRect(); return ev.clientY >= b.top && ev.clientY < b.bottom })
      const to = row ? +row.dataset.i : null
      if (to != null && to !== at) { moveInQueue(at, to); at = to; setDrag(to) }
    }
    const up = () => { setDrag(null); setSaid(`Moved to place ${at + 1} of ${queue.length}`); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  const key = (e, i) => {
    const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (!d || i + d < 0 || i + d >= queue.length) return
    e.preventDefault(); moveInQueue(i, i + d); setSaid(`Moved to place ${i + d + 1} of ${queue.length}`)
    requestAnimationFrame(() => list.current?.querySelector(`[data-i="${i + d}"] .q-grip`)?.focus())
  }
  if (!queue.length) return <p className="q-note">Play a song and what comes next shows up here.</p>
  return (
    <div className="queue">
      {(shuffle || fixed) && <p className="q-note">{fixed ? 'Spotify keeps this order itself, so songs can’t be moved here.' : 'Shuffle is on, so songs won’t follow this order.'}</p>}
      <ol ref={list}>
        {rows.map(({ t, i }) => (
          <li key={`${t.id}-${queue.indexOf(t) === i ? '' : i}`} data-i={i} className={`${i === index ? 'is-now' : ''}${drag === i ? ' is-drag' : ''}`}>
            {!fixed && <button className="q-grip" onPointerDown={(e) => down(e, i)} onKeyDown={(e) => key(e, i)} aria-label={`Move ${t.title}. Drag, or use the up and down arrow keys`}><GripVertical size={18} aria-hidden="true" /></button>}
            <button className="q-song" onClick={() => i !== index && startAt(i)} aria-label={i === index ? `Now playing: ${t.title}` : `Play ${t.title} by ${t.artist}`}>
              {t.artworkSmall ? <img src={t.artworkSmall} alt="" loading="lazy" /> : <span className="q-blank" />}
              <span><strong>{t.title}</strong><small>{i === index ? 'Playing now' : t.artist}</small></span>
            </button>
            {!fixed && i !== index && <button className="q-x" onClick={() => { removeFromQueue(i); setSaid(`${t.title} removed`) }} aria-label={`Remove ${t.title} from the queue`}><X size={17} aria-hidden="true" /></button>}
          </li>
        ))}
      </ol>
      {!all && queue.length > from + 40 && <button className="btn btn-ghost" onClick={() => setAll(true)}>Show all {queue.length} songs</button>}
      <p className="sr-only" role="status">{said}</p>
    </div>
  )
}

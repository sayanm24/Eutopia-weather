// The board of glass instruments on Home. Twenty cards; the listener chooses which, how large and in what order.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, ChevronLeft, ChevronRight, EyeOff, GripVertical, LayoutGrid, Maximize2, Plus, RotateCcw } from 'lucide-react'
import { useSettings } from '../../hooks/useSettings.jsx'
import { classifyForecast } from '../../engines/weatherClassifier.js'
import { upcomingFestivals } from '../../engines/festivals.js'
import { dayTimes, localMidnight, sunAt } from '../../sky/astro.js'
import { load, onSaved, save } from '../../utils/storage.js'
import * as fmt from '../../utils/format.js'
import { FaceDefs } from './faces.jsx'
import { CARDS, build, cardInfo } from './cards.jsx'
import CardSheet from './CardSheet.jsx'

const SIZES = ['s', 'w', 'l']
const SIZE_NAME = { s: 'small', w: 'wide', l: 'large' }
const ALL = CARDS.map((c) => c.id)
const USUAL = CARDS.filter((c) => c.on).map((c) => c.id)
// Six cards show; the rest wait behind "See all details". `v: 3` marks a layout saved under that rule.
const SIX = ['feels', 'nextrain', 'air', 'goout', 'uv', 'wear']
const ORDER = [...SIX, ...ALL.filter((id) => !SIX.includes(id))]
const STANDARD = { v: 3, order: ORDER, hidden: ORDER.filter((id) => !SIX.includes(id)), size: {} }

/** Saved layouts can be older or newer than this version: unknown cards are dropped, new ones join at the end, hidden. An older layout with cards someone chose is kept as it is; an empty one becomes the six. */
export function cleanLayout(v) {
  if (!v || !Array.isArray(v.order) || !(v.v >= 2) || (v.v === 2 && v.order.every((id) => (v.hidden || []).includes(id)))) return STANDARD
  const order = [...new Set(v.order.filter((id) => cardInfo[id]))]
  const added = ALL.filter((id) => !order.includes(id))
  order.push(...added)
  const size = {}
  for (const [id, s] of Object.entries(v.size || {})) if (cardInfo[id] && SIZES.includes(s)) size[id] = s
  return { v: 3, order, hidden: [...(v.hidden || []).filter((id) => cardInfo[id]), ...added], size }
}

function useLayout() {
  const [layout, set] = useState(() => cleanLayout(load('homeCards', null)))
  useEffect(() => onSaved((k, v, from) => { if (k === 'homeCards' && from === 'cloud') set(cleanLayout(v)) }), [])
  const change = useCallback((fn) => set((l) => { const n = fn(l); if (n !== l) queueMicrotask(() => save('homeCards', n)); return n }), [])
  return [layout, change]
}

const Card = memo(function Card({ id, card, size, edit, dragging, onOpen, onDragStart, onStep, onSize, onHide, first, last, still }) {
  const ref = useRef(null)
  const [live, setLive] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setLive(e.isIntersecting), { threshold: 0.15 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [])
  const label = cardInfo[id].label
  const missing = !card.art
  const says = missing ? `${label}. ${card.meaning}` : `${label}: ${card.aria || [card.value, card.unit, card.note].filter(Boolean).join(' ')}`
  return (
    <motion.article
      ref={ref} layout={edit && !still ? 'position' : false} transition={{ type: 'spring', stiffness: 480, damping: 38 }} data-card={id}
      className={`wc wc-${id} size-${size}${live && !still ? ' is-live' : ''}${edit ? ' is-edit' : ''}${dragging ? ' is-drag' : ''}${missing ? ' is-missing' : ''}${card.wide ? ' is-wide' : ''}`}
    >
      <div className="wc-pane">
        {card.art}
        <button className="wc-open" onClick={() => onOpen(id, ref.current)} aria-label={`${says}. Open details`} disabled={edit} />
        <header aria-hidden="true">{label}</header>
        {id !== 'arc' && (
          <p className={`wc-value${card.text ? ' is-text' : ''}`} aria-hidden="true">
            {missing ? <small>Not available here right now</small> : <>{card.value != null && <strong>{card.value}</strong>}{card.unit && <span>{card.unit}</span>}{card.note && <small className={card.noteColour ? 'has-dot' : undefined} style={card.noteColour ? { '--n': card.noteColour } : undefined}>{card.note}</small>}</>}
          </p>
        )}
      </div>
      {edit && (
        <div className="wc-tools">
          <button className="wc-grip" onPointerDown={(e) => onDragStart(e, id)} aria-label={`Move ${label}. Drag, or use the arrow keys`} onKeyDown={(e) => { const d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); onStep(id, d) } }}><GripVertical size={20} aria-hidden="true" /></button>
          <div>
            <button onClick={() => onStep(id, -1)} disabled={first} aria-label={`Move ${label} earlier`}><ChevronLeft size={18} aria-hidden="true" /></button>
            <button onClick={() => onStep(id, 1)} disabled={last} aria-label={`Move ${label} later`}><ChevronRight size={18} aria-hidden="true" /></button>
            <button onClick={() => onSize(id)} aria-label={`Resize ${label}. Now ${SIZE_NAME[size]}`}><Maximize2 size={16} aria-hidden="true" /></button>
            <button onClick={() => onHide(id)} aria-label={`Hide ${label}`}><EyeOff size={17} aria-hidden="true" /></button>
          </div>
        </div>
      )}
    </motion.article>
  )
})

export default function CardBoard({ data, aq, isNight, units, h12, sky, onForecast }) {
  const { reducedMotion: reduced, level } = useSettings()
  const still = Boolean(reduced) || level === 'lite'
  const [layout, change] = useLayout()
  const [edit, setEdit] = useState(false)
  const [all, setAll] = useState(false)
  const [drag, setDrag] = useState(null)
  const [open, setOpen] = useState(null)
  const [said, setSaid] = useState('')
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => { const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30000); return () => clearInterval(id) }, [])
  const { lat, lon } = data.location; const tz = data.tzOffset ?? 0
  const day = localMidnight(now, tz)
  const times = useMemo(() => ({ sun: dayTimes('sun', day, lat, lon), moon: dayTimes('moon', day, lat, lon) }), [day, lat, lon])
  const festivals = useMemo(() => upcomingFestivals(new Date((day + tz) * 1000), { limit: 5 }).map((f) => (f.id === 'newyear' ? { ...f, days: f.days + 1, date: f.date + 86400e3 } : f)).sort((a, b) => a.days - b.days), [day, tz])
  const hourly = useMemo(() => data.hourly.map((h) => ({ ...h, env: classifyForecast(h).env })), [data.hourly])
  const cards = useMemo(() => {
    const week = data.daily.flatMap((d) => d.hours || []); const all = week.length ? week : hourly
    const cloudAt = (s) => all.find((h) => h.dt <= s && h.dt > s - 3600)?.cloudPct
    const ago = [...all].reverse().find((h) => h.dt <= now - 2.5 * 3600)?.pressure ?? null
    return build({
      current: { ...data.current, env: classifyForecast(data.current).env }, hourly, now, tz, units, h12, isNight, aq, lat, lon, day, sun: sunAt(now, lat, lon),
      today: data.daily.find((d) => fmt.sameLocalDay(d.dt, now, tz)), sunTimes: times.sun, moonTimes: times.moon, festival: festivals[0], festivals, cloudAt, pressureBefore: ago,
    })
  }, [data, hourly, now, tz, units, h12, isNight, aq, lat, lon, day, times, festivals])

  const shown = layout.order.filter((id) => !layout.hidden.includes(id))
  const sizeOf = (id) => layout.size[id] || cardInfo[id].size
  const moveTo = useCallback((id, target) => change((l) => {
    const vis = l.order.filter((x) => !l.hidden.includes(x)); const a = vis.indexOf(id); const b = vis.indexOf(target)
    if (a < 0 || b < 0 || a === b) return l
    const order = l.order.filter((x) => x !== id); order.splice(order.indexOf(target) + (b > a ? 1 : 0), 0, id)
    return { ...l, order }
  }), [change])
  const onStep = useCallback((id, d) => {
    const vis = [...document.querySelectorAll('.wc-board [data-card]')].map((n) => n.dataset.card); const t = vis[vis.indexOf(id) + d]
    if (t) { moveTo(id, t); setSaid(`${cardInfo[id].label} moved to place ${vis.indexOf(t) + 1} of ${vis.length}`) }
  }, [moveTo])
  const onSize = useCallback((id) => change((l) => { const s = l.size[id] || cardInfo[id].size; const n = SIZES[(SIZES.indexOf(s) + 1) % 3]; setSaid(`${cardInfo[id].label} is now ${SIZE_NAME[n]}`); return { ...l, size: { ...l.size, [id]: n } } }), [change])
  const onHide = useCallback((id) => { change((l) => ({ ...l, hidden: [...l.hidden, id] })); setSaid(`${cardInfo[id].label} hidden. Add it back below the cards`) }, [change])
  const onDragStart = useCallback((e, id) => {
    if (e.button) return
    e.preventDefault(); e.currentTarget.focus()
    setDrag(id)
    let last = 0
    const move = (ev) => {
      ev.preventDefault()
      if (ev.clientY < 110) window.scrollBy(0, -14); else if (ev.clientY > window.innerHeight - 130) window.scrollBy(0, 14)
      if (Date.now() - last < 130) return
      const hit = document.elementsFromPoint(ev.clientX, ev.clientY).map((n) => n.closest?.('[data-card]')).find(Boolean)
      if (hit && hit.dataset.card !== id) { last = Date.now(); moveTo(id, hit.dataset.card) }
    }
    const up = () => { setDrag(null); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }, [moveTo])
  const onOpen = useCallback((id, el) => { const r = el.getBoundingClientRect(); setOpen({ id, from: { x: r.x, y: r.y, w: r.width, h: r.height } }) }, [])
  const hidden = layout.order.filter((id) => layout.hidden.includes(id))
  // Light falls on every pane from where the sun or moon really stands.
  const up = (sky?.sunAlt ?? 10) > -3
  const light = { '--lx': `${Math.round((up ? sky?.sunX : sky?.moonX) * 100 || 50)}%`, '--lc': !up ? '205 220 255' : (sky?.sunAlt ?? 30) < 9 ? '255 205 150' : '255 250 235' }
  const none = shown.length === 0
  const same = none && !Object.keys(layout.size).length && layout.order.join() === ORDER.join()
  const slim = none && !edit
  // Buttons that disappear once pressed hand focus on, so the keyboard is never dropped.
  const main = useRef(null)
  const add = (ids, words) => { change((l) => ({ ...l, hidden: l.hidden.filter((x) => !ids.includes(x)) })); setSaid(words) }
  return (
    <section className={`wc-area${edit ? ' is-edit' : ''}`} aria-labelledby="wc-heading">
      <FaceDefs />
      <header className={`wc-bar${slim ? ' is-none' : ''}`}>
        <div className="wc-title">
          <h2 id="wc-heading">{edit ? 'Arrange your cards' : none ? 'Weather cards' : 'Right now'}</h2>
          {slim && <p>Pick the readings you want here.</p>}
        </div>
        <div>
          {edit && !same && <button className="btn btn-ghost" onClick={() => { main.current.focus(); change(() => STANDARD); setSaid('All cards removed and the layout reset') }}><RotateCcw size={15} aria-hidden="true" /> Reset</button>}
          <button ref={main} className={edit ? 'btn btn-accent' : 'btn btn-ghost'} onClick={() => setEdit(!edit)}>{edit ? <Check size={16} aria-hidden="true" /> : none ? <Plus size={15} aria-hidden="true" /> : <LayoutGrid size={15} aria-hidden="true" />}{edit ? 'Done' : none ? 'Add cards' : 'Arrange'}</button>
        </div>
      </header>
      {!none && (
        <div className="wc-board" style={light}>
          {shown.map((id, i) => (
            <Card key={id} id={id} card={cards[id]} size={sizeOf(id)} edit={edit} dragging={drag === id} still={still} first={i === 0} last={i === shown.length - 1}
              onOpen={onOpen} onDragStart={onDragStart} onStep={onStep} onSize={onSize} onHide={onHide} />
          ))}
        </div>
      )}
      {edit && USUAL.some((id) => layout.hidden.includes(id)) && <button className="btn btn-ghost wc-usual" onClick={() => { main.current.focus(); add(USUAL, 'The usual cards were added') }}><LayoutGrid size={15} aria-hidden="true" /> Add the usual set</button>}
      {edit && hidden.length > 0 && (
        <div className="wc-more"><h3>Add a card</h3>{hidden.map((id) => <button key={id} onClick={(e) => { const b = e.currentTarget; const prev = b.previousElementSibling; (b.nextElementSibling || (prev?.tagName === 'BUTTON' ? prev : main.current)).focus(); add([id], `${cardInfo[id].label} added`) }}><Plus size={15} aria-hidden="true" />{cardInfo[id].label}</button>)}</div>
      )}
      {!edit && hidden.length > 0 && <button className="btn btn-ghost wc-all" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'See all details'} <ChevronDown size={16} aria-hidden="true" /></button>}
      {!edit && all && hidden.length > 0 && (
        <div className="wc-rest">
          <div className="wc-board" style={light}>
            {hidden.map((id) => <Card key={id} id={id} card={cards[id]} size={sizeOf(id)} still={still} onOpen={onOpen} onDragStart={onDragStart} onStep={onStep} onSize={onSize} onHide={onHide} />)}
          </div>
        </div>
      )}
      <p className="sr-only" role="status">{said}</p>
      <AnimatePresence>{open && <CardSheet key={open.id} id={open.id} label={cardInfo[open.id].label} card={cards[open.id]} from={open.from} still={still} time={(s) => fmt.time(s, tz, h12)} onClose={() => setOpen(null)} onForecast={onForecast} />}</AnimatePresence>
    </section>
  )
}

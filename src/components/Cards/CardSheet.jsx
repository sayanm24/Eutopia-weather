// A card opened up: the instrument large, what the reading means in plain words, and the hours ahead.
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useDialog } from '../../hooks/useDialog.js'
import MiniChart from './MiniChart.jsx'

const METRIC = { temperature: 1, feels: 1, humidity: 1, wind: 1, direction: 1, gust: 1, uv: 1, visibility: 1, pressure: 1, cloud: 1, precip: 1, pop: 1 }

export default function CardSheet({ id, label, card, from, time, still, onClose, onForecast }) {
  const ref = useDialog(onClose)
  // Grows out of the card that was pressed.
  const start = from && !still ? { opacity: 0.4, x: from.x + from.w / 2 - window.innerWidth / 2, y: from.y + from.h / 2 - window.innerHeight / 2, scale: Math.max(0.25, Math.min(0.9, from.w / Math.min(620, window.innerWidth))) } : { opacity: 0 }
  return createPortal(
    <motion.div className="sheet-back wc-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <motion.div
        className={`sheet wc-sheet wc-${id}`} role="dialog" aria-modal="true" aria-labelledby="wc-title" ref={ref} tabIndex={-1}
        initial={start} animate={{ opacity: 1, x: 0, y: 0, scale: 1 }} exit={still ? { opacity: 0 } : { ...start, opacity: 0 }} transition={still ? { duration: 0.15 } : { type: 'spring', stiffness: 330, damping: 34 }}
      >
        <header><h2 id="wc-title">{label}</h2><button className="icon-btn" onClick={onClose} aria-label="Close" data-autofocus><X size={18} aria-hidden="true" /></button></header>
        <div className={`wc-stage is-live${card.wide ? ' is-wide' : ''}`}>
          {card.art}
          {(card.value != null || card.note) && !card.wide && (
            <p className={`wc-value${card.text ? ' is-text' : ''}`}><strong>{card.value ?? '—'}</strong>{card.unit && <span>{card.unit}</span>}{card.note && <small style={card.noteColour ? { '--n': card.noteColour } : undefined} className={card.noteColour ? 'has-dot' : undefined}>{card.note}</small>}</p>
          )}
        </div>
        <div className="wc-body">
          {card.wide && card.value && <p className="wc-lead">{card.value}</p>}
          <p className="wc-meaning">{card.meaning}</p>
          {card.stats?.length > 0 && <dl className="wc-stats">{card.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          {card.chart && <MiniChart {...card.chart} time={time} />}
          {card.source && <p className="wc-source">{card.source}</p>}
          {METRIC[id] && <button className="btn btn-ghost" onClick={() => { onClose(); onForecast({ type: 'metric', id }) }}>See the whole week in Forecast</button>}
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  )
}

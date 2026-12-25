// Small chart for a card's detail: one reading over the next hours. Move across it (or use the arrow keys) to read a value.
import { useId, useMemo, useRef, useState } from 'react'

const W = 600; const H = 190; const T = 18; const B = 158
export default function MiniChart({ rows, unit = '', bars = false, colour = '#9fd0ff', time, floor = null, ceil = null, label, digits = 0, second = null, secondLabel }) {
  const id = useId().replace(/:/g, '')
  const box = useRef(null)
  const [i, setI] = useState(null)
  const list = useMemo(() => rows.filter((r) => typeof r.v === 'number'), [rows])
  if (list.length < 3) return <p className="wc-nochart">There isn’t enough forecast data to draw this chart right now.</p>
  const all = list.flatMap((r) => [r.v, second ? r.w : null]).filter((v) => typeof v === 'number')
  let lo = floor ?? Math.min(...all); let hi = Math.max(ceil ?? -Infinity, ...all)
  if (hi - lo < 1e-6) hi = lo + 1
  if (floor == null) { const p = (hi - lo) * 0.18; lo -= p; hi += p }
  const x = (k) => (bars ? (k + 0.5) / list.length : k / (list.length - 1)) * W
  const y = (v) => B - ((v - lo) / (hi - lo)) * (B - T)
  const path = (key) => list.map((r, k) => (typeof r[key] === 'number' ? `${k ? 'L' : 'M'}${x(k).toFixed(1)} ${y(r[key]).toFixed(1)}` : '')).join('').replace(/^L/, 'M')
  const peak = list.reduce((a, r, k) => (r.v > list[a].v ? k : a), 0)
  const on = i ?? peak
  const pick = (e) => { const r = box.current.getBoundingClientRect(); const f = (e.clientX - r.left) / r.width; setI(Math.max(0, Math.min(list.length - 1, bars ? Math.floor(f * list.length) : Math.round(f * (list.length - 1))))) }
  const show = (v) => `${v.toFixed(digits)}${unit}`
  const step = Math.ceil(list.length / 6)
  return (
    <figure className="wc-chart">
      <figcaption><span>{label}</span><output>{i == null ? 'Highest: ' : ''}<strong>{show(list[on].v)}</strong>{second && typeof list[on].w === 'number' && <> · {secondLabel} {show(list[on].w)}</>} at {time(list[on].dt)}</output></figcaption>
      <div
        ref={box} className="wc-plot" role="slider" tabIndex={0} aria-label={`${label}, hour by hour`} aria-valuemin={0} aria-valuemax={list.length - 1} aria-valuenow={on} aria-valuetext={`${time(list[on].dt)}: ${show(list[on].v)}`}
        onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setI(null)}
        onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); setI(Math.max(0, Math.min(list.length - 1, on + d))) } }}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={colour} stopOpacity=".5" /><stop offset="1" stopColor={colour} stopOpacity=".03" /></linearGradient></defs>
          {[0, 0.5, 1].map((f) => <path key={f} d={`M0 ${T + f * (B - T)}H${W}`} stroke="#fff" strokeOpacity=".12" vectorEffect="non-scaling-stroke" />)}
          {bars
            ? list.map((r, k) => { const w = W / list.length; const h = Math.max(r.v > 0 ? 2 : 0, B - y(r.v)); return <rect key={r.dt} x={x(k) - w * 0.34} width={w * 0.68} y={B - h} height={h} rx="3" fill={colour} opacity={k === on ? 1 : 0.62} /> })
            : <><path d={`${path('v')}L${W} ${B}L0 ${B}Z`} fill={`url(#${id})`} /><path d={path('v')} fill="none" stroke={colour} strokeWidth="2.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />{second && <path d={path('w')} fill="none" stroke="#fff" strokeOpacity=".65" strokeWidth="1.6" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}</>}
        </svg>
        {!bars && <i style={{ left: `${x(on) / W * 100}%`, top: `${y(list[on].v) / H * 100}%`, background: colour }} />}
        <b style={{ top: `${T / H * 100}%` }}>{show(hi)}</b><b style={{ top: `${B / H * 100}%` }}>{show(lo)}</b>
      </div>
      <div className="wc-axis" aria-hidden="true">{list.filter((_, k) => k % step === 0).map((r) => <span key={r.dt} style={{ left: `${x(list.indexOf(r)) / W * 100}%` }}>{time(r.dt)}</span>)}</div>
    </figure>
  )
}

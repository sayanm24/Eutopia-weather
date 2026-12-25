// The day as one strip: the sun's real path over this city, the moon's, and the colour of the sky at every hour.
// Drag anywhere to see the sky at that time; let go and it returns to now.
import { useEffect, useMemo, useRef } from 'react'
import { sunAt, moonAt, skyMoment } from '../../sky/astro.js'
import { skyScrub, useScrub } from '../../sky/useSky.js'

const W = 360; const H = 120; const LAND = 78
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const MOMENT = { night: 'Night', 'blue-dawn': 'Blue hour', dawn: 'Dawn', sunrise: 'Sunrise', morning: 'Morning', day: 'Day', golden: 'Golden hour', sunset: 'Sunset', dusk: 'Dusk', 'blue-dusk': 'Blue hour' }
const TONE = [[-90, [12, 19, 44]], [-14, [17, 27, 60]], [-7, [43, 58, 112]], [-2, [140, 98, 128]], [1, [240, 146, 88]], [6, [243, 190, 128]], [14, [138, 184, 217]], [35, [84, 153, 208]], [90, [62, 134, 197]]]
const tone = (alt) => { const i = Math.max(1, TONE.findIndex(([a]) => alt <= a)); const [a, p] = TONE[i - 1]; const [b, q] = TONE[i]; const t = (alt - a) / (b - a); return `rgb(${p.map((v, k) => Math.round(v + (q[k] - v) * t)).join(' ')})` }

export default function SkyArc({ day, lat, lon, now, time, tall = false }) {
  const at = useScrub()
  const box = useRef(null)
  const drag = useRef(false)
  const raf = useRef(0)
  const { sun, moon, stops, y } = useMemo(() => {
    const s = []; const m = []
    for (let i = 0; i <= 96; i++) { const t = day + i * 900; s.push(sunAt(t, lat, lon).alt); m.push(moonAt(t, lat, lon).alt) }
    const top = Math.max(18, ...s, ...m)
    const Y = (a) => (a >= 0 ? LAND - (a / top) * (LAND - 16) : LAND + Math.min(1, -a / 70) * (H - LAND - 8))
    const line = (l) => l.map((a, i) => `${i ? 'L' : 'M'}${(i / 96 * W).toFixed(1)} ${Y(a).toFixed(1)}`).join('')
    return { sun: line(s), moon: line(m), stops: s.filter((_, i) => i % 3 === 0).map(tone), y: Y }
  }, [day, lat, lon])
  const t = at ?? now
  const sa = sunAt(t, lat, lon); const ma = moonAt(t, lat, lon)
  const X = clamp((t - day) / 86400, 0, 1)
  const set = (sec) => skyScrub.set(clamp(sec, day, day + 86399))
  const move = (e) => {
    const r = box.current.getBoundingClientRect(); const f = clamp((e.clientX - r.left) / r.width, 0, 1)
    cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(() => { if (drag.current) set(day + f * 86400) })
  }
  const end = () => { drag.current = false; cancelAnimationFrame(raf.current); skyScrub.set(null) }
  useEffect(() => () => { cancelAnimationFrame(raf.current); skyScrub.set(null) }, [])
  const key = (e) => {
    const step = { ArrowRight: 900, ArrowUp: 900, ArrowLeft: -900, ArrowDown: -900, PageUp: 3600, PageDown: -3600 }[e.key]
    if (step) { e.preventDefault(); set(t + step) } else if (e.key === 'Home') { e.preventDefault(); set(day) } else if (e.key === 'End') { e.preventDefault(); set(day + 86399) } else if (e.key === 'Escape' && at != null) { e.preventDefault(); e.stopPropagation(); skyScrub.set(null) }
  }
  const name = MOMENT[skyMoment(sa.alt, sa.hour < 0)]
  return (
    <div
      className={`sky-arc${at != null ? ' is-on' : ''}${tall ? ' is-tall' : ''}`} ref={box} role="slider" tabIndex={0} aria-label="Preview the sky at another time today"
      aria-valuemin={0} aria-valuemax={1439} aria-valuenow={Math.floor((t - day) / 60)} aria-valuetext={`${time(t)}, ${name}${at == null ? ', live' : ''}`}
      onPointerDown={(e) => { if (e.button) return; drag.current = true; e.currentTarget.setPointerCapture?.(e.pointerId); move(e) }}
      onPointerMove={(e) => { if (drag.current) move(e) }} onPointerUp={end} onPointerCancel={end} onKeyDown={key} onBlur={() => { if (at != null) skyScrub.set(null) }}
    >
      <div className="arc-strip" style={{ backgroundImage: `linear-gradient(90deg, ${stops.join(',')})` }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={`M0 ${LAND}H${W}V${H}H0Z`} fill="#0b1424" opacity=".62" />
          <path d={moon} fill="none" stroke="#dfe6f5" strokeOpacity=".6" strokeWidth="1.2" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
          <path d={sun} fill="none" stroke="#fff6dc" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <path d={`M0 ${LAND}H${W}`} stroke="#fff" strokeOpacity=".4" vectorEffect="non-scaling-stroke" />
        </svg>
        <i className="arc-line" style={{ left: `${X * 100}%` }} />
        <i className={`arc-moon${ma.alt < 0 ? ' is-down' : ''}`} style={{ left: `${X * 100}%`, top: `${y(ma.alt) / H * 100}%` }} />
        <i className={`arc-sun${sa.alt < -0.8 ? ' is-down' : ''}`} style={{ left: `${X * 100}%`, top: `${y(sa.alt) / H * 100}%`, '--c': sa.alt > 14 ? '#fff4cf' : '#ffb765' }} />
        {at != null && <span className="arc-tip" style={{ left: `${clamp(X * 100, 16, 84)}%` }}>{time(t)}<small>{name}</small></span>}
      </div>
      <div className="arc-hours" aria-hidden="true">{[0, 6, 12, 18, 24].map((h) => <span key={h}>{time(day + h * 3600)}</span>)}</div>
    </div>
  )
}

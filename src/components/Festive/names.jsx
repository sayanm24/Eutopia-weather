import { useLayoutEffect, useRef, useState } from 'react'
import { snowCap, TOPS, VIEW } from './FestiveLogo.jsx'

/** The two names on the New Year screen, each with snow on its letters and a Santa hat (resources/plates/festive.py). */
const Hat = ({ x, y, w, turn }) => (
  <image href="/newyear/hat.webp" width={w} height={w * 0.78} x={-w / 2} y={-w * 0.69} transform={`translate(${x} ${y}) rotate(${turn})`} />
)

export function SkyHazeName() {
  return (
    <svg className="xl-name xl-name-sky" viewBox={VIEW} role="img" aria-label="SkyHaze">
      <image href="/wordmark.webp" width="1560" height="326" />
      <g className="fx-wordmark">{TOPS.map((t) => <path key={t[0]} className="fx-snow" d={snowCap(t)} />)}</g>
      <Hat x={245} y={48} w={225} turn={10} />
    </svg>
  )
}

// Flat tops of each letter, as fractions of its width.
const FLAT = {
  E: [[0.1, 0.88]], U: [[0.08, 0.3], [0.7, 0.92]], T: [[0.03, 0.97]], O: [[0.24, 0.76]], P: [[0.1, 0.76]],
  I: [[0.18, 0.82]], A: [[0.34, 0.66]], W: [[0.03, 0.2], [0.41, 0.59], [0.8, 0.97]], H: [[0.08, 0.32], [0.68, 0.92]], R: [[0.1, 0.76]],
}
const CAP = -72.5 // top of Sora's capitals at size 100

export function EutopiaName() {
  const ref = useRef(null)
  const [fit, setFit] = useState(null)
  useLayoutEffect(() => {
    let live = true
    const measure = () => {
      const t = ref.current
      if (!live || !t) return
      const b = t.getBBox()
      if (b.width > 0) setFit({ x: b.x, w: b.width, letters: [...t.textContent].map((c, i) => { const e = t.getExtentOfChar(i); return [c, e.x, e.width] }) })
    }
    measure()
    document.fonts?.load('800 40px Sora').then(measure).catch(() => {})
    return () => { live = false }
  }, [])
  return (
    <svg className="xl-name xl-name-eu" viewBox={fit ? `${fit.x - 24} -172 ${fit.w + 36} 184` : '-24 -172 1100 184'} role="img" aria-label="EUTOPIA Weather">
      <text ref={ref} x="0" y="0">EUTOPIA WEATHER</text>
      {fit && (
        <g className="fx-wordmark">
          {fit.letters.flatMap(([c, x, w], i) => (FLAT[c] || []).map(([a, b]) => <path key={`${i}${a}`} className="fx-snow" d={snowCap([x + w * a, x + w * b, CAP], 1)} />))}
        </g>
      )}
      <Hat x={30} y={-58} w={128} turn={-12} />
    </svg>
  )
}

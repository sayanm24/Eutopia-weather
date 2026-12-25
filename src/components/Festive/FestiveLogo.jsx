import { useLayoutEffect, useRef, useState } from 'react'

const FLAKES = [[14, 13, 0.9, 0], [21, 18, 0.7, -1.9], [28, 12, 1, -3.1], [31, 21, 0.7, -0.8], [18, 24, 0.8, -2.5]]

/** The app icon with a Santa hat, snow cap, little pine and drifting flakes. Takes no space of its own. */
export default function FestiveLogo() {
  return (
    <span className="fx-logo">
      <img src="/logo-96.png" width="26" height="26" alt="" aria-hidden="true" />
      <svg className="fx-logo-art" viewBox="0 0 44 44" width="44" height="44" aria-hidden="true" focusable="false">
        {FLAKES.map(([x, y, r, d]) => (
          <circle key={x} className="fx-logo-flake" cx={x} cy={y} r={r} style={{ animationDelay: `${d}s` }} />
        ))}
        <path className="fx-snow" d="M9.4 13.5C9.4 10 11.5 8.8 15 9.2C18 7.6 23 7.8 26 9.1C30 8.2 34.8 8.9 34.8 13.4C34 15 32.4 14.6 32 13C30.2 11.8 29.6 15.6 27.6 15.2C26 14.8 26.6 12.2 23.6 12.2C21.4 12.2 21.6 13.8 19.6 13.6C17.8 13.4 18.2 12 16 12.2C13.6 12.4 13.8 16.2 11.6 16C10.2 15.8 10.6 14 9.4 13.5Z" />
        <g transform="translate(13.5 11.5) rotate(-24)">
          <path className="fx-red" d="M6.5-1C5.6-8 1.4-12-3-10.6C-7-9.2-9-5.4-9.8-1L-7.6-1C-6.8-3.4-5.6-4.6-4.4-4.4L-6-1Z" />
          <rect className="fx-snow" x="-7" y="-2" width="15" height="4.4" rx="2.2" />
          <circle className="fx-snow" cx="-9.2" cy="0" r="2.5" />
        </g>
        <g>
          <rect className="fx-trunk" x="33.9" y="37" width="2.2" height="3" />
          <path className="fx-pine" d="M35 25L39.4 31H37.4L41.6 37.6Q35 39.4 28.4 37.6L32.6 31H30.6Z" />
          <path className="fx-garland" d="M32.4 32.2Q35 34 38 31.6M31 36.2Q35 38 39.4 35" />
          <circle className="fx-red" cx="33.4" cy="33" r="1" />
          <circle className="fx-gold" cx="37" cy="35.8" r="1" />
          <circle className="fx-red" cx="36.2" cy="29.8" r="0.8" />
          <path className="fx-gold" d="M35 22.4L35.8 24.2L37.7 24.4L36.3 25.7L36.7 27.6L35 26.6L33.3 27.6L33.7 25.7L32.3 24.4L34.2 24.2Z" />
        </g>
      </svg>
    </span>
  )
}

// Flat tops of each letter in the footer name, as fractions of the letter's advance width.
const TOPS = {
  E: [[0.1, 0.88]], U: [[0.08, 0.3], [0.7, 0.92]], T: [[0.03, 0.97]], O: [[0.24, 0.76]], P: [[0.1, 0.76]],
  I: [[0.18, 0.82]], A: [[0.34, 0.66]], W: [[0.03, 0.2], [0.41, 0.59], [0.8, 0.97]], H: [[0.08, 0.32], [0.68, 0.92]],
  R: [[0.1, 0.76]],
}
const CAP = -72.5 // Sora 800 cap height at font-size 100 (baseline 0)

function snowCap(x0, x1) {
  const w = x1 - x0
  return `M${x0} ${CAP + 2}C${x0 - 2} ${CAP - 7} ${x0 + w * 0.15} ${CAP - 9} ${x0 + w * 0.3} ${CAP - 7}`
    + `C${x0 + w * 0.45} ${CAP - 12} ${x0 + w * 0.65} ${CAP - 11} ${x0 + w * 0.72} ${CAP - 7}`
    + `C${x0 + w * 0.9} ${CAP - 9} ${x1 + 2} ${CAP - 5} ${x1} ${CAP + 2}`
    + `Q${x0 + w * 0.82} ${CAP + 7} ${x0 + w * 0.66} ${CAP + 1}Q${x0 + w * 0.5} ${CAP - 1} ${x0 + w * 0.36} ${CAP + 2}`
    + `Q${x0 + w * 0.2} ${CAP + 8} ${x0} ${CAP + 2}Z`
}

function SidePine({ x }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <rect className="fx-trunk" x="-3" y="-8" width="6" height="8" />
      <path className="fx-pine" d="M0-58L11-40H6L15-24H9L19-6Q0 0-19-6L-9-24H-15L-6-40H-11Z" />
      <path className="fx-garland" d="M-7-36Q1-31 8-40M-11-20Q1-13 12-24" />
      <circle className="fx-red" cx="-4" cy="-30" r="3" />
      <circle className="fx-gold" cx="6" cy="-19" r="3" />
      <circle className="fx-red" cx="-9" cy="-11" r="3" />
      <circle className="fx-gold" cx="2" cy="-44" r="2.4" />
      <path className="fx-gold" d="M0-68L2.4-62.6L8-62L3.8-58.2L5-52.6L0-55.6L-5-52.6L-3.8-58.2L-8-62L-2.4-62.6Z" />
    </g>
  )
}

/** Decorations for the footer's SVG name. Lives in its own group, so the text's getBBox is unaffected. */
export function WordmarkSnow() {
  const ref = useRef(null)
  const [fit, setFit] = useState(null)
  useLayoutEffect(() => {
    const measure = () => {
      try {
        const t = ref.current?.ownerSVGElement?.querySelector('text')
        const b = t?.getBBox()
        if (!b || !(b.width > 0)) return
        const letters = [...t.textContent].map((c, i) => {
          const e = t.getExtentOfChar(i)
          return { c, x: e.x, w: e.width }
        })
        setFit({ left: b.x, right: b.x + b.width, letters })
      } catch { /* not laid out yet */ }
    }
    // Measuring lays out the whole page, so it waits until the footer is nearly in view.
    const svg = ref.current?.ownerSVGElement
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      measure()
      document.fonts?.ready.then(measure)
      document.fonts?.addEventListener?.('loadingdone', measure)
    }, { rootMargin: '600px' })
    if (svg) io.observe(svg)
    return () => { io.disconnect(); document.fonts?.removeEventListener?.('loadingdone', measure) }
  }, [])
  const first = fit?.letters[0]
  return (
    <g ref={ref} className="fx-wordmark" aria-hidden="true">
      {fit && (
        <>
          {fit.letters.flatMap(({ c, x, w }, i) => (TOPS[c] || []).map(([a, b]) => (
            <path key={`${i}-${a}`} className="fx-snow" d={snowCap(x + w * a, x + w * b)} />
          )))}
          <g transform={`translate(${first.x + first.w * 0.32} ${CAP - 6}) rotate(-20) scale(2.6)`}>
            <path className="fx-red" d="M6.5-1C5.6-8 1.4-12-3-10.6C-7-9.2-9-5.4-9.8-1L-7.6-1C-6.8-3.4-5.6-4.6-4.4-4.4L-6-1Z" />
            <rect className="fx-snow" x="-7.5" y="-2.2" width="16" height="4.6" rx="2.3" />
            <circle className="fx-snow" cx="-9.2" cy="0" r="2.7" />
          </g>
          <SidePine x={fit.left - 22} />
          <SidePine x={fit.right + 24} />
        </>
      )}
    </g>
  )
}

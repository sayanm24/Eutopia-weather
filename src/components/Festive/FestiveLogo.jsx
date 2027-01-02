// Drawn in the pixels of public/wordmark.webp (1560 x 326), so the art always sits on the right letter.
export const VIEW = '0 0 1560 326'
const FLAKES = [[60, 60, 9, 0], [150, 20, 7, -1.9], [350, 40, 9, -3.1], [410, 120, 7, -0.8], [20, 110, 7, -2.5]]
// Flat letter tops that can hold snow: [left, right, top]. S, k, both stems of H, z.
export const TOPS = [[497, 590, 49], [638, 673, 46], [940, 976, 51], [1064, 1101, 51], [1283, 1402, 103]]

function Hat({ x, y, scale, turn = 18 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${scale})`}>
      <path className="fx-red" d="M6.5-1C5.6-8 1.4-12-3-10.6C-7-9.2-9-5.4-9.8-1L-7.6-1C-6.8-3.4-5.6-4.6-4.4-4.4L-6-1Z" />
      <rect className="fx-snow" x="-7.5" y="-2.2" width="16" height="4.6" rx="2.3" />
      <circle className="fx-snow" cx="-9.2" cy="0" r="2.6" />
    </g>
  )
}

/** A Santa hat on the logo's sun, with drifting flakes. Laid over the logo, so it takes no space of its own. */
export default function FestiveLogo() {
  return (
    <svg className="fx-logo-art" viewBox={VIEW} aria-hidden="true" focusable="false">
      {FLAKES.map(([x, y, r, d]) => (
        <circle key={x} className="fx-logo-flake" cx={x} cy={y} r={r} style={{ animationDelay: `${d}s` }} />
      ))}
      <Hat x={240} y={16} scale={7} />
    </svg>
  )
}

export function snowCap([x0, x1, top], k = 1.6) {
  const w = x1 - x0
  const y = (n) => top + n * k
  return `M${x0} ${y(2)}C${x0 - 2} ${y(-7)} ${x0 + w * 0.15} ${y(-9)} ${x0 + w * 0.3} ${y(-7)}`
    + `C${x0 + w * 0.45} ${y(-12)} ${x0 + w * 0.65} ${y(-11)} ${x0 + w * 0.72} ${y(-7)}`
    + `C${x0 + w * 0.9} ${y(-9)} ${x1 + 2} ${y(-5)} ${x1} ${y(2)}`
    + `Q${x0 + w * 0.82} ${y(7)} ${x0 + w * 0.66} ${y(1)}Q${x0 + w * 0.5} ${y(-1)} ${x0 + w * 0.36} ${y(2)}`
    + `Q${x0 + w * 0.2} ${y(8)} ${x0} ${y(2)}Z`
}

function SidePine({ x }) {
  return (
    <g transform={`translate(${x} 246) scale(2)`}>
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

/** Decorations for the big name in the footer. */
export function WordmarkSnow() {
  return (
    <svg className="fx-wordmark" viewBox={VIEW} aria-hidden="true" focusable="false">
      {TOPS.map((t) => <path key={t[0]} className="fx-snow" d={snowCap(t)} />)}
      <Hat x={242} y={16} scale={7} />
      <SidePine x={1608} />
    </svg>
  )
}

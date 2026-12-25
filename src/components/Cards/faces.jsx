// The instruments inside the glass cards. Each is a drawing of the real object that measures or shows the reading,
// with one movement that means something: water stands as high as the humidity, cups spin as fast as the wind.
// Movement is CSS and only runs while the card is on screen (.is-live).
import { memo, useEffect, useRef } from 'react'

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const has = (v) => typeof v === 'number' && Number.isFinite(v)
const seeded = (n) => { let s = n; return () => { s = (s * 16807) % 2147483647; return s / 2147483647 } }
const spots = (n, seed) => { const r = seeded(seed); return Array.from({ length: n }, () => [r(), r(), r(), r()]) }

/** Shared metals, glass and light. Rendered once per board. */
export function FaceDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="wc-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4f1e8" /><stop offset=".35" stopColor="#a8a69c" /><stop offset=".55" stopColor="#e6e2d6" /><stop offset="1" stopColor="#6d6b64" /></linearGradient>
        <linearGradient id="wc-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe9b8" /><stop offset=".4" stopColor="#b98a3e" /><stop offset=".6" stopColor="#ecc981" /><stop offset="1" stopColor="#6f4d1d" /></linearGradient>
        <radialGradient id="wc-dial" cx=".4" cy=".3" r=".9"><stop offset="0" stopColor="#fbf7ea" /><stop offset=".7" stopColor="#e6decb" /><stop offset="1" stopColor="#b7ad96" /></radialGradient>
        <radialGradient id="wc-dark" cx=".4" cy=".25" r=".95"><stop offset="0" stopColor="#33445f" /><stop offset=".65" stopColor="#17233a" /><stop offset="1" stopColor="#0a1122" /></radialGradient>
        <linearGradient id="wc-shine" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset=".5" stopColor="#fff" stopOpacity=".07" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <linearGradient id="wc-tube" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset=".22" stopColor="#fff" stopOpacity=".1" /><stop offset=".75" stopColor="#fff" stopOpacity=".06" /><stop offset="1" stopColor="#fff" stopOpacity=".34" /></linearGradient>
        <linearGradient id="wc-spirit" x1="0" x2="1"><stop offset="0" stopColor="#ff8d78" /><stop offset=".45" stopColor="#e5402f" /><stop offset="1" stopColor="#99170f" /></linearGradient>
        <radialGradient id="wc-bulb" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#ffc4b5" /><stop offset=".35" stopColor="#e5402f" /><stop offset="1" stopColor="#7d0f09" /></radialGradient>
        <linearGradient id="wc-water" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#7fd0e8" stopOpacity=".72" /><stop offset=".3" stopColor="#2f8fb8" stopOpacity=".7" /><stop offset="1" stopColor="#0b3d63" stopOpacity=".86" /></linearGradient>
        <radialGradient id="wc-drop" cx=".62" cy=".72" r=".75"><stop offset="0" stopColor="#fff" stopOpacity=".62" /><stop offset=".45" stopColor="#cfe6f5" stopOpacity=".16" /><stop offset=".85" stopColor="#0c1c2e" stopOpacity=".42" /><stop offset="1" stopColor="#fff" stopOpacity=".3" /></radialGradient>
        <radialGradient id="wc-puff" cx=".4" cy=".3" r=".65"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#e3e9ef" stopOpacity=".92" /><stop offset="1" stopColor="#8fa0b2" stopOpacity="0" /></radialGradient>
        <clipPath id="wc-bore"><rect x="48" y="7" width="10" height="75" rx="4" /></clipPath>
        <linearGradient id="wc-cup" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#c3cad0" /><stop offset="1" stopColor="#525a63" /></linearGradient>
        <linearGradient id="wc-heat" x1="0" x2="1"><stop offset="0" stopColor="#5aa7e8" /><stop offset=".35" stopColor="#8fd3c1" /><stop offset=".6" stopColor="#f2cf66" /><stop offset=".82" stopColor="#ee7d3a" /><stop offset="1" stopColor="#c92f26" /></linearGradient>
      </defs>
    </svg>
  )
}

const Obj = ({ children, className = '', ...p }) => <svg className={`wc-obj ${className}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false" {...p}>{children}</svg>
const Bleed = ({ children, className = '', w = 180, h = 170, ...p }) => <svg className={`wc-bleed ${className}`} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" {...p}>{children}</svg>

/** Spirit thermometer: the column stands between today's low and high. */
export function Thermo({ value, min, max }) {
  const lo = Math.min(min ?? value - 5, value) - 2; const hi = Math.max(max ?? value + 5, value) + 2
  const y = (v) => 72 - ((v - lo) / (hi - lo)) * 58
  return (
    <Obj>
      <rect x="45" y="6" width="16" height="76" rx="8" fill="rgba(8,14,28,.42)" />
      <g clipPath="url(#wc-bore)"><g className="wc-col" style={{ '--y': `${72 - y(value)}` }}><rect x="50" y={y(value)} width="6" height={150 - y(value)} rx="3" fill="url(#wc-spirit)" /></g></g>
      <circle cx="53" cy="83" r="12" fill="url(#wc-bulb)" />
      <rect x="45" y="6" width="16" height="76" rx="8" fill="url(#wc-tube)" stroke="rgba(255,255,255,.4)" strokeWidth=".8" />
      <ellipse cx="48.5" cy="78.5" rx="2.6" ry="4" fill="#fff" opacity=".55" transform="rotate(28 48 78)" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${i % 2 ? 67 : 65} ${14 + i * 7}h${i % 2 ? 4 : 8}`} stroke="#fff" strokeOpacity={i % 2 ? 0.4 : 0.75} strokeWidth="1" />)}
      {has(max) && <path d={`M40 ${y(max)}l-6 -3v6z`} fill="#ffb199" />}
      {has(min) && <path d={`M40 ${y(min)}l-6 -3v6z`} fill="#9fd4ff" />}
    </Obj>
  )
}

/** Air and skin on one heat scale: the bead slides from the real temperature to what it feels like. */
export function Feels({ air, feels }) {
  const x = (v) => 14 + clamp((v + 5) / 50) * 152
  return (
    <Bleed className="wc-feels">
      <rect x="10" y="56" width="160" height="13" rx="6.5" fill="rgba(5,10,24,.5)" />
      <rect x="13" y="59" width="154" height="7" rx="3.5" fill="url(#wc-heat)" />
      <rect x="10" y="56" width="160" height="6" rx="3" fill="#fff" opacity=".22" />
      <g style={{ transform: `translateX(${x(air)}px)` }}><path d="M0 73v7" stroke="#fff" strokeOpacity=".7" /><text y="90" textAnchor="middle" className="wc-tiny">air</text></g>
      <g className="wc-bead" style={{ '--from': `${x(air)}px`, transform: `translateX(${x(feels)}px)` }}>
        <circle cy="63.5" r="12" fill="rgba(0,0,0,.3)" cx="1" /><circle cy="62.5" r="11" fill="url(#wc-metal)" /><circle cy="62.5" r="7" fill="url(#wc-heat)" opacity=".95" style={{ fill: feels >= 33 ? '#e4572e' : feels >= 24 ? '#eab74a' : feels >= 14 ? '#72bfa9' : '#5aa7e8' }} /><ellipse cx="-2.5" cy="58.5" rx="4" ry="2.4" fill="#fff" opacity=".7" />
      </g>
    </Bleed>
  )
}

/** The card is a tank: water stands as high as the humidity, and the glass above it fogs up. */
export function Tank({ value }) {
  const top = 165 - clamp(value / 100) * 145
  const wave = (a) => `M-180 0${Array.from({ length: 9 }, (_, i) => `q22.5 ${i % 2 ? a : -a} 45 0`).join('')}V200H-180Z`
  const beads = Math.round(clamp((value - 45) / 55) * 16)
  return (
    <Bleed>
      {spots(beads, 41).map(([x, y, r, o], i) => <circle key={i} cx={70 + x * 106} cy={8 + y * Math.max(4, top - 14)} r={0.9 + r * 2.1} fill="url(#wc-drop)" opacity={0.5 + o * 0.5} />)}
      <g className="wc-fill" style={{ transform: `translateY(${top}px)` }}>
        <path className="wc-wave slow" d={wave(4)} fill="#8fd9ee" opacity=".3" transform="translate(0 -3)" />
        <path className="wc-wave" d={wave(3)} fill="url(#wc-water)" />
        <path className="wc-wave" d={wave(3).split('V')[0]} fill="none" stroke="#e8fbff" strokeOpacity=".7" strokeWidth="1.1" />
      </g>
    </Bleed>
  )
}

/** Cup anemometer. One turn takes as long as it would for a small real one, within what the eye can follow. */
export function Cups({ speed }) {
  const t = speed < 0.3 ? 0 : clamp(7 / speed, 0.55, 9)
  return (
    <Obj>
      <ellipse cx="50" cy="93" rx="20" ry="4" fill="rgba(0,0,0,.35)" />
      <path d="M48 40h4l1.6 50h-7.2z" fill="url(#wc-metal)" /><rect x="40" y="88" width="20" height="5" rx="2" fill="url(#wc-metal)" />
      <g transform="translate(50 36) scale(1 .42)">
        <g className="wc-spin" style={{ '--t': `${t}s`, animationName: t ? undefined : 'none' }}>
          {[0, 120, 240].map((a) => (
            <g key={a} transform={`rotate(${a})`}>
              <rect x="0" y="-1.6" width="32" height="3.2" rx="1.6" fill="url(#wc-metal)" />
              <ellipse cx="36" cy="0" rx="11" ry="12" fill="url(#wc-cup)" /><ellipse cx="36" cy="4.4" rx="8.6" ry="6.6" fill="#2b333d" opacity=".75" />
            </g>
          ))}
        </g>
      </g>
      <circle cx="50" cy="35" r="5.2" fill="url(#wc-metal)" /><circle cx="48.4" cy="33" r="1.7" fill="#fff" />
    </Obj>
  )
}

const Ticks = ({ n, r1, r2, from = 0, to = 360, every = 5, color = '#2b2a26' }) => Array.from({ length: n }, (_, i) => {
  const a = (from + ((to - from) * i) / (to - from === 360 ? n : n - 1)) * Math.PI / 180
  const big = i % every === 0
  const r = big ? r1 - 3 : r1
  return <path key={i} d={`M${50 + Math.sin(a) * r} ${50 - Math.cos(a) * r}L${50 + Math.sin(a) * r2} ${50 - Math.cos(a) * r2}`} stroke={color} strokeWidth={big ? 1.5 : 0.7} />
})
const Bezel = ({ metal = 'wc-metal', face = 'wc-dial' }) => <><circle cx="51" cy="54" r="46" fill="rgba(0,0,0,.35)" /><circle cx="50" cy="50" r="46" fill={`url(#${metal})`} /><circle cx="50" cy="50" r="40.5" fill="rgba(0,0,0,.55)" /><circle cx="50" cy="50" r="39.6" fill={`url(#${face})`} /></>
const Lens = () => <><path d="M14 42a38 38 0 0 1 64 -20C62 18 34 26 14 42Z" fill="#fff" opacity=".32" /><circle cx="50" cy="50" r="39.6" fill="none" stroke="#000" strokeOpacity=".28" strokeWidth="1.6" /></>

/** Compass: the needle points where the wind comes from and swings with how unsteady it is. */
export function Compass({ deg, sway = 6 }) {
  return (
    <Obj>
      <Bezel metal="wc-brass" face="wc-dark" />
      <Ticks n={36} r1={35} r2={38} every={9} color="#e9dfc6" />
      {[['N', 50, 25], ['E', 78, 53.5], ['S', 50, 82], ['W', 22, 53.5]].map(([t, x, y]) => <text key={t} x={x} y={y} textAnchor="middle" fontSize="9" fontWeight="600" fill={t === 'N' ? '#ff9b80' : '#f4ecd8'}>{t}</text>)}
      <g className="wc-needle" style={{ transform: `rotate(${deg}deg)` }}>
        <g className="wc-sway" style={{ '--s': `${sway}deg` }}><path d="M50 19l5 31h-10z" fill="#f0553b" /><path d="M50 19l0 31h-5z" fill="#b52e1b" /><path d="M50 81l5 -31h-10z" fill="#eee7d8" /><path d="M50 81l0 -31h-5z" fill="#a9a290" /></g>
      </g>
      <circle cx="50" cy="50" r="4" fill="url(#wc-brass)" /><Lens />
    </Obj>
  )
}

/** Windsock: hangs when calm, stands out straight in strong gusts. */
export function Sock({ gust }) {
  const k = clamp(gust / 15)
  const n = 5
  return (
    <Obj>
      <path d="M22 12h3.4v80h-3.4z" fill="url(#wc-metal)" /><ellipse cx="24" cy="93" rx="12" ry="2.6" fill="rgba(0,0,0,.35)" /><circle cx="23.7" cy="11" r="3.4" fill="url(#wc-brass)" />
      <g transform="translate(26 22)"><g style={{ transform: `rotate(${(1 - k) * 74}deg)` }}><g className="wc-flap" style={{ '--t': `${(1.9 - k * 1.25).toFixed(2)}s`, '--s': `${2 + k * 5}deg` }}>
        {Array.from({ length: n }, (_, i) => { const x = i * 13; const a = 11 - i * 1.5; const b = 11 - (i + 1) * 1.5; return <path key={i} d={`M${x} ${-a}Q${x + 6} ${-a + 1.5} ${x + 13} ${-b}Q${x + 15} 0 ${x + 13} ${b}Q${x + 6} ${a - 0.5} ${x} ${a}Q${x + 2.4} 0 ${x} ${-a}`} fill={i % 2 ? '#f5efe2' : '#e8622c'} /> })}
        <path d="M0 -11Q30 -9 65 -4L65 -1Q30 -4 0 -3Z" fill="#fff" opacity=".28" /><path d="M0 11Q30 9 65 4L65 0Q30 3 0 4Z" fill="#000" opacity=".22" />
        <ellipse cx="0" cy="0" rx="2.6" ry="11" fill="#7a2f12" stroke="url(#wc-metal)" strokeWidth="1.4" />
      </g></g></g>
    </Obj>
  )
}

const UV = ['#6fbf73', '#e9c53f', '#ee8a34', '#d8453a', '#9c5bc0']
export const uvColour = (v) => UV[v < 3 ? 0 : v < 6 ? 1 : v < 8 ? 2 : v < 11 ? 3 : 4]
/** The sun through the card: its glow spreads and warms with the index. */
export function Uv({ value }) {
  const k = clamp(value / 11); const c = uvColour(value)
  const pt = (f, r) => { const a = (-125 + 250 * f) * Math.PI / 180; return [50 + Math.sin(a) * r, 50 - Math.cos(a) * r] }
  const arc = (a, b, r) => { const p = pt(a, r); const q = pt(b, r); return `M${p}A${r} ${r} 0 ${b - a > 0.72 ? 1 : 0} 1 ${q}` }
  const [dx, dy] = pt(k, 43)
  return (
    <Obj className="wc-uv" style={{ '--uv': c, '--k': k }}>
      <defs><radialGradient id="wc-uvglow"><stop offset="0" stopColor={c} stopOpacity=".95" /><stop offset=".4" stopColor={c} stopOpacity=".38" /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>
        <radialGradient id="wc-uvsun" cx=".42" cy=".36"><stop offset="0" stopColor={value < 0.5 ? '#5d6677' : '#fffdf0'} /><stop offset=".6" stopColor={value < 0.5 ? '#434c5d' : '#ffe48e'} /><stop offset="1" stopColor={value < 0.5 ? '#2a3140' : c} /></radialGradient></defs>
      {value >= 0.5 && <circle className="wc-glow" cx="50" cy="50" r={24 + k * 40} fill="url(#wc-uvglow)" />}
      <circle cx="50" cy="50" r={17 + k * 3} fill="url(#wc-uvsun)" />
      {UV.map((u, i) => { const e = [0, 3, 6, 8, 11, 12.6].map((v) => v / 12.6); return <path key={u} d={arc(e[i] + 0.008, e[i + 1] - 0.008, 43)} fill="none" stroke={u} strokeWidth="4.5" strokeOpacity=".9" /> })}
      <circle cx={pt(clamp(value / 12.6), 43)[0]} cy={pt(clamp(value / 12.6), 43)[1]} r="5" fill="#fff" stroke="rgba(0,0,0,.45)" strokeWidth="1.6" data-d={dx + dy} />
    </Obj>
  )
}

/** Ridges at 1, 3, 6 and 10 km or more. The ones beyond today's visibility sink into the haze. */
export function Ridges({ metres }) {
  const km = metres / 1000
  const seen = (d) => clamp(1.25 - d / Math.max(0.3, km) * 0.75, 0.05, 1)
  const R = [[16, '#aebfcf', 'M0 72L18 58 33 66 52 44 70 60 92 47 112 62 134 48 156 63 180 52V170H0Z'], [7, '#7f99b0', 'M0 88Q20 72 42 82T88 74 130 84 180 72V170H0Z'], [3, '#4d6d84', 'M0 104Q30 88 62 100T120 94 180 104V170H0Z'], [0.8, '#1f3c4c', 'M0 126Q40 108 84 120T180 116V170H0Z']]
  return (
    <Bleed>
      <defs><linearGradient id="wc-haze" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#dfe8ee" stopOpacity="0" /><stop offset=".5" stopColor="#dfe8ee" stopOpacity=".85" /><stop offset="1" stopColor="#dfe8ee" stopOpacity="0" /></linearGradient></defs>
      {R.map(([d, c, p], i) => (
        <g key={d}><path d={p} fill={c} opacity={seen(d)} />
          {i === 1 && <g opacity={seen(d)} fill="#5f7a91"><path d="M128 84v-22l3 -5 3 5v22zM138 84v-14h7v14z" /></g>}
          {i < 3 && <rect className={`wc-haze h${i}`} x="-60" y={50 + i * 17} width="300" height="42" fill="url(#wc-haze)" opacity={clamp(1.02 - km / 14, 0.06, 0.95)} />}</g>
      ))}
    </Bleed>
  )
}

/** Aneroid barometer: black needle now, brass needle three hours ago, so the gap shows which way it is going. */
export function Barometer({ hpa, before }) {
  const a = (v) => (clamp((v - 960) / 90, 0, 1) - 0.5) * 270
  return (
    <Obj>
      <Bezel metal="wc-brass" />
      <path d="M50 50m-28 19.6a34 34 0 0 1 -5 -14" fill="none" stroke="#4d7ea8" strokeWidth="3" />
      <Ticks n={46} r1={34} r2={37.5} from={-135} to={135} />
      {[[960, 26, 72], [990, 25.5, 40], [1020, 69, 32.5], [1050, 73, 72]].map(([t, x, y]) => <text key={t} x={x} y={y} textAnchor="middle" fontSize="6.4" fontWeight="600" fill="#3a3830">{t}</text>)}
      {has(before) && <g style={{ transform: `rotate(${a(before)}deg)` }} className="wc-turn"><path d="M50 20v36" stroke="#b98a3e" strokeWidth="1.6" /><circle cx="50" cy="23" r="2.4" fill="#b98a3e" /></g>}
      <g className="wc-turn wc-settle" style={{ transform: `rotate(${a(hpa)}deg)`, '--a': `${a(hpa)}deg`, '--b': `${has(before) ? a(before) : a(hpa) - 40}deg` }}><path d="M50 15l1.7 35 1 12h-5.4l1 -12z" fill="#1b1c20" /></g>
      <circle cx="50" cy="50" r="4.6" fill="url(#wc-brass)" /><Lens />
    </Obj>
  )
}

/** A patch of sky with as much of it covered as the real one. */
export function Cover({ pct, night }) {
  const list = spots(16, 97).slice(0, Math.round(clamp(pct / 100) * 16))
  return (
    <Bleed>
      <defs><linearGradient id="wc-patch" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={night ? '#132347' : '#2f77bd'} stopOpacity=".85" /><stop offset=".75" stopColor={night ? '#24365c' : '#93c4e4'} stopOpacity=".6" /><stop offset="1" stopColor="#7fa8c8" stopOpacity="0" /></linearGradient></defs>
      <rect width="180" height="125" fill="url(#wc-patch)" />
      {night && spots(14, 12).map(([x, y, r], i) => <circle key={i} cx={x * 180} cy={y * 80} r={0.4 + r * 0.7} fill="#fff" opacity=".8" />)}
      <g className="wc-drift" opacity={night ? 0.55 : 0.96}>{[0, 260].map((o) => list.map(([x, y, r], i) => { const cx = o + x * 260 - 40; const cy = 26 + y * 62; const s = 13 + r * 15; return <g key={o + i}><circle cx={cx - s * 0.8} cy={cy + s * 0.25} r={s * 0.72} fill="url(#wc-puff)" /><circle cx={cx} cy={cy - s * 0.12} r={s} fill="url(#wc-puff)" /><circle cx={cx + s * 0.9} cy={cy + s * 0.22} r={s * 0.78} fill="url(#wc-puff)" /></g> }))}</g>
    </Bleed>
  )
}

/** Rain gauge: the water is today's total, drops fall while it rains. */
export function Gauge({ now, total }) {
  const y = 86 - clamp(Math.sqrt((total || 0) / 40)) * 58
  return (
    <Obj>
      <ellipse cx="50" cy="93" rx="20" ry="3.4" fill="rgba(0,0,0,.35)" />
      <path d="M32 12h36l-5 13v62a4 4 0 0 1 -4 4h-18a4 4 0 0 1 -4 -4v-62z" fill="rgba(8,14,28,.42)" />
      {total > 0 && <><rect x="38" y={y} width="24" height={89 - y} rx="2" fill="url(#wc-water)" /><ellipse cx="50" cy={y} rx="12" ry="2" fill="#c9f0fb" opacity=".85" /></>}
      {now > 0 && [0, 1, 2].map((i) => <path key={i} className="wc-fall" style={{ '--d': `${i * -0.37}s`, '--t': `${clamp(1.5 - now * 0.12, 0.6, 1.5)}s`, '--h': `${y}px` }} d={`M${45 + i * 5} -6q3 5 0 7q-3 -2 0 -7`} fill="#cdeefa" />)}
      <path d="M32 12h36l-5 13v62a4 4 0 0 1 -4 4h-18a4 4 0 0 1 -4 -4v-62z" fill="url(#wc-tube)" stroke="rgba(255,255,255,.5)" strokeWidth=".9" />
      <ellipse cx="50" cy="12" rx="18" ry="2.8" fill="rgba(255,255,255,.12)" stroke="#fff" strokeOpacity=".6" strokeWidth=".9" />
      {[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M56 ${84 - i * 10}h${i % 2 ? 4 : 6}`} stroke="#fff" strokeOpacity=".7" strokeWidth=".9" />)}
    </Obj>
  )
}

/** Rain on the glass: more and larger drops as the chance rises; some let go and run. */
export function Window({ pct }) {
  const k = clamp((pct || 0) / 100)
  const list = spots(46, 311).slice(0, Math.round(k * 46))
  return (
    <Bleed>
      {list.map(([x, y, r, q], i) => {
        const s = 1.2 + r * r * (2.4 + k * 5); const run = q > 0.78 && s > 1.8
        return <g key={i} className={run ? 'wc-run' : undefined} style={run ? { '--d': `${-q * 23 % 7}s`, '--t': `${7 - k * 2.6 + r * 3}s` } : undefined}><ellipse cx={8 + x * 166} cy={8 + y * 108} rx={s} ry={s * (run ? 1.35 : 1.08)} fill="url(#wc-drop)" /><circle cx={8 + x * 166 - s * 0.32} cy={8 + y * 108 - s * 0.36} r={s * 0.22} fill="#fff" opacity=".9" /></g>
      })}
    </Bleed>
  )
}

/** Specks in the air you'd breathe today: as many as the fine dust reading. */
export function Air({ pm, colour, index }) {
  const n = Math.round(clamp((pm ?? 0) / 150) * 72) + 4
  const list = spots(n, 53)
  return (
    <Bleed>
      <defs><radialGradient id="wc-smog" cx=".7" cy=".3" r=".9"><stop offset="0" stopColor={colour} stopOpacity=".55" /><stop offset="1" stopColor={colour} stopOpacity="0" /></radialGradient></defs>
      <rect width="180" height="170" fill="url(#wc-smog)" opacity={clamp(index / 260, 0.12, 0.8)} />
      {[0, 1, 2].map((g) => <g key={g} className={`wc-float f${g}`}>{list.filter((_, i) => i % 3 === g).map(([x, y, r, o], i) => <circle key={i} cx={x * 180} cy={y * 128} r={0.7 + r * r * 2.6} fill={g === 1 ? '#fff' : colour} opacity={0.35 + o * 0.55} />)}</g>)}
    </Bleed>
  )
}

/** Moon disc: craters and seas from noise, lit from the true side with earthshine on the dark part. */
export const Moon = memo(function Moon({ phase, flip = 0, size = 220 }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current; const g = c.getContext('2d'); const N = size; const img = g.createImageData(N, N); const px = img.data
    const h = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
    const f3 = (x, y, z) => { const X = Math.floor(x); const Y = Math.floor(y); const Z = Math.floor(z); const s = (v) => v * v * (3 - 2 * v); const a = s(x - X); const b = s(y - Y); const d = s(z - Z); const L = (p, q, t) => p + (q - p) * t; return L(L(L(h(X, Y, Z), h(X + 1, Y, Z), a), L(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), a), b), L(L(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), a), L(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), a), b), d) }
    const fbm = (x, y, z) => f3(x, y, z) * 0.5 + f3(x * 2.1, y * 2.1, z * 2.1) * 0.27 + f3(x * 4.3, y * 4.3, z * 4.3) * 0.15 + f3(x * 9, y * 9, z * 9) * 0.08
    const r = seeded(77); const craters = Array.from({ length: 70 }, () => { const u = r() * 2 - 1; const a = r() * 6.283; const k = Math.sqrt(1 - u * u); return [k * Math.cos(a), u, k * Math.abs(Math.sin(a)), 0.02 + r() ** 4 * 0.13] })
    const ang = phase * 2 * Math.PI; const lx = Math.sin(ang) * (flip ? -1 : 1); const lz = -Math.cos(ang); const R = N / 2 - 1.5
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = (i - N / 2 + 0.5) / R; const y = (j - N / 2 + 0.5) / R; const d = x * x + y * y; const o = (j * N + i) * 4
      const edge = clamp((1 - Math.sqrt(d)) * R + 0.5); if (!edge) continue
      const z = Math.sqrt(Math.max(0, 1 - d)); const sea = clamp((fbm(x * 1.6 + 4, y * 1.6 + 2, z * 1.6) - 0.47) * 5.5)
      let v = 0.86 - sea * 0.36 + (fbm(x * 7, y * 7, z * 7 + 9) - 0.5) * 0.28; let bump = 0
      for (const q of craters) { const dd = Math.hypot(x - q[0], y - q[1], z - q[2]) / q[3]; if (dd < 1.35) { if (dd < 1) { v -= 0.07; bump += (x - q[0]) / q[3] * 0.4 } else v += (1.35 - dd) * 0.3 } }
      const lit = clamp((x + bump * 0.35) * lx + z * lz); const l = Math.pow(lit, 0.62) * 0.98 + 0.045
      px[o] = 255 * clamp(v * l * 1.02); px[o + 1] = 255 * clamp(v * l * 0.985); px[o + 2] = 255 * clamp(v * l * 0.92 + (lit < 0.02 ? 0.02 : 0)); px[o + 3] = 255 * edge
    }
    g.putImageData(img, 0, 0)
  }, [Math.round(phase * 200), flip, size]) // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} className="wc-lune" width={size} height={size} aria-hidden="true" />
})

/** Twelve glass tubes, one an hour, filled with the rain that hour should bring. */
export function RainTubes({ hours, label }) {
  return (
    <div className="wc-tubes" aria-hidden="true">
      {hours.slice(0, 12).map((h, i) => {
        const f = clamp(Math.sqrt((h.precip ?? 0) / 8))
        return <span key={h.dt} className={f > 0.1 ? 'is-wet' : undefined}><i style={{ '--f': f, '--d': `${i * 45}ms`, opacity: h.pop != null ? 0.45 + 0.55 * h.pop / 100 : 1 }} />{f > 0.1 && <b style={{ '--d': `${-(i * 0.53) % 1.4}s` }} />}<small>{i % 3 === 0 ? label(h.dt, i) : ' '}</small></span>
      })}
    </div>
  )
}

/** Low sun over water. The nearer golden hour is, the lower and warmer it stands. */
export function Golden({ alt }) {
  const up = alt > -2; const y = 72 - clamp(alt / 50, -0.18, 1) * 52; const warm = clamp(1 - alt / 22)
  return (
    <Bleed className="wc-golden">
      <defs>
        <linearGradient id="wc-dusk" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={up ? '#4b7fb0' : '#1a2748'} stopOpacity=".5" /><stop offset=".7" stopColor={up ? (warm > 0.4 ? '#f0a35e' : '#a9cbe0') : '#6a4a63'} stopOpacity=".85" /><stop offset="1" stopColor={up ? '#f6c177' : '#8a5560'} stopOpacity=".9" /></linearGradient>
        <radialGradient id="wc-low"><stop offset="0" stopColor="#fff6d8" /><stop offset=".22" stopColor={warm > 0.4 ? '#ffc062' : '#fff0c2'} /><stop offset="1" stopColor="#ff9d45" stopOpacity="0" /></radialGradient>
        <linearGradient id="wc-sea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={up ? '#7a6a72' : '#33365a'} /><stop offset="1" stopColor="#0d1a33" /></linearGradient>
        <clipPath id="wc-above"><rect width="180" height="76" /></clipPath>
      </defs>
      <rect width="180" height="76" fill="url(#wc-dusk)" />
      <g clipPath="url(#wc-above)"><circle cx="126" cy={y} r="44" fill="url(#wc-low)" opacity=".9" /><circle cx="126" cy={y} r="12" fill={warm > 0.4 ? '#ffe2a0' : '#fffbe8'} /></g>
      <rect y="76" width="180" height="100" fill="url(#wc-sea)" />
      {up && [0, 1, 2, 3, 4, 5, 6].map((i) => <rect key={i} className="wc-glint" style={{ '--d': `${i * -0.41}s` }} x={126 - (9 + i * 4)} y={79 + i * 6.5} width={(9 + i * 4) * 2} height="1.9" rx="1" fill="#ffd28a" opacity={0.8 - i * 0.09} />)}
    </Bleed>
  )
}

const CLOTH = {
  light: ['#f1eadc', '#cfc3aa'], tee: ['#3f8f86', '#276059'], shirt: ['#d8dfe8', '#94a3b8'], jacket: ['#b0703a', '#74431c'], sweater: ['#a63d40', '#6b2023'], coat: ['#2f4668', '#182740'],
}
/** What to take off the hanger. */
export function Hanger({ top, add = [] }) {
  const [a, b] = CLOTH[top] || CLOTH.tee; const long = !['light', 'tee'].includes(top); const len = top === 'coat' ? 92 : 80
  const body = long
    ? `M38 27Q50 34 62 27L76 34 84 74 74 77 68 52V${len}H32V52L26 77 16 74 24 34Z`
    : `M38 27Q50 35 62 27L79 36 73 51 67 48V${len}H33V48L27 51 21 36Z`
  return (
    <Obj>
      <defs><linearGradient id="wc-cloth" x1="0" x2="1"><stop offset="0" stopColor={b} /><stop offset=".3" stopColor={a} /><stop offset=".68" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
      <path d="M10 6h80" stroke="url(#wc-metal)" strokeWidth="2.6" strokeLinecap="round" />
      <g className="wc-hang">
        <path d="M50 24v-6q6 -2 5.5 -7a5 5 0 0 0 -10 -1" fill="none" stroke="url(#wc-metal)" strokeWidth="1.8" /><path d="M50 23L25 35M50 23l25 12" stroke="#a87844" strokeWidth="3.4" strokeLinecap="round" />
        <path d={body} fill="url(#wc-cloth)" />
        <path d={`M41 46q3 18 0 ${len - 50}M57 50q-2 14 1 ${len - 54}`} fill="none" stroke="#000" strokeOpacity=".16" strokeWidth="1.8" />
        <path d="M38 27Q50 36 62 27Q50 42 38 27Z" fill="#000" opacity=".28" />
        {(top === 'shirt' || top === 'jacket' || top === 'coat') && <path d={`M50 36V${len}`} stroke="#000" strokeOpacity=".35" strokeWidth="1.1" />}
        {(top === 'shirt' || top === 'coat') && [44, 54, 64, 74].map((y) => <circle key={y} cx={top === 'coat' ? 54 : 50} cy={y} r="1.3" fill="#f6f2e6" />)}
        {top === 'sweater' && [48, 53, 58].map((y) => <path key={y} d={`M33 ${y}l4 3 4 -3 4 3 4 -3 4 3 4 -3 4 3 6 -3`} fill="none" stroke="#f3e2c7" strokeWidth="1.3" />)}
        {add.includes('scarf') && <path d="M37 27Q50 40 63 27L65 33Q58 39 56 40L58 62H50L49 41Q40 38 35 33Z" fill="#dca33a" stroke="#8d611a" strokeWidth=".6" />}
        {add.includes('sunglasses') && <g transform="translate(50 47)" fill="#10151f" stroke="#e8d9b0" strokeWidth=".8"><rect x="-13" y="-4" width="11" height="8" rx="3.4" /><rect x="2" y="-4" width="11" height="8" rx="3.4" /><path d="M-2 -1h4" /></g>}
      </g>
      {add.includes('umbrella') && <g className="wc-hang late" transform="translate(0 0)"><path d="M88 6v5M88 11l-4 44q4 5 8 0z" fill="#1f5f8b" stroke="#0e3550" strokeWidth=".8" /><path d="M88 55v14q0 5 -5 4" fill="none" stroke="#a87844" strokeWidth="2.2" strokeLinecap="round" /></g>}
    </Obj>
  )
}

const FIG = {
  walk: <><path d="M4 15c2 -7 6 -8 8 -4 1.5 3 5 4 9 4.5 2 .4 2.5 2.5 2 4.500H4Z" /><path d="M3 20.500h20.5" /></>,
  cricket: <><path d="M17 3l4 3 -9.5 13.5 -5 -3.500z" /><path d="M9 18l-4 5" strokeWidth="2.4" /><circle className="wc-ball" cx="20.5" cy="19" r="2.6" fill="#d2392c" stroke="none" /></>,
  bike: <><circle cx="6" cy="17" r="4.5" /><circle cx="20" cy="17" r="4.5" /><path d="M6 17l4.5 -8h6.500l3 8M10.5 9l3 8H6M17 9l-3.5 8M15.5 6h3l-1.5 3M9 7h3.5" /></>,
}
export function GoOut({ list }) {
  return (
    <div className="wc-go">
      {list.map((s) => (
        <div key={s.id}>
          <svg viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{FIG[s.id]}</svg>
          <span>{s.label}<small>{s.why}</small></span>
          <span className="wc-meter" aria-hidden="true" style={{ '--c': s.score >= 7 ? '#78c98a' : s.score >= 4 ? '#e8b94a' : '#e2705c' }}>{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < s.score ? 'on' : ''} style={{ '--d': `${i * 40}ms` }} />)}</span>
          <strong>{s.score}</strong>
        </div>
      ))}
    </div>
  )
}

const Diya = ({ x, y, s = 1 }) => <g transform={`translate(${x} ${y}) scale(${s})`}><circle className="wc-flicker" cy="-16" r="20" fill="#ffb24a" opacity=".22" /><path d="M-15 0Q0 14 15 0Q17 -3 13 -3Q0 2 -13 -3Q-17 -3 -15 0Z" fill="#a8502a" /><ellipse cy="-2" rx="13" ry="2.6" fill="#5c2410" /><path className="wc-flame" d="M0 -3Q-6 -9 0 -22Q6 -9 0 -3Z" fill="#ffc457" /><path className="wc-flame" d="M0 -4Q-3 -8 0 -14Q3 -8 0 -4Z" fill="#fff6d6" /></g>
const Star = ({ x, y, r, c = '#ffe19a' }) => <path className="wc-tw" style={{ '--d': `${-x % 3}s` }} transform={`translate(${x} ${y})`} d={`M0 ${-r}Q${r * 0.12} ${-r * 0.12} ${r} 0Q${r * 0.12} ${r * 0.12} 0 ${r}Q${-r * 0.12} ${r * 0.12} ${-r} 0Q${-r * 0.12} ${-r * 0.12} 0 ${-r}`} fill={c} />
const MOTIF = {
  lamps: <><Diya x="34" y="80" s=".8" /><Diya x="62" y="86" s="1.05" /><Diya x="87" y="78" s=".62" /></>,
  crescent: <><path d="M64 18a26 26 0 1 0 14 38a21 21 0 1 1 -14 -38" fill="#f6dc9c" /><Star x="80" y="30" r="6" /><Star x="30" y="22" r="4" /></>,
  kites: <g><g className="wc-hang"><path d="M62 14L82 38 58 60 40 34Z" fill="#e4572e" /><path d="M62 14L58 60M40 34q20 -8 42 4" stroke="#fff" strokeOpacity=".7" fill="none" /><path d="M58 60q-6 14 4 20t-4 14" stroke="#f3e2c7" fill="none" /></g><path d="M22 24l9 11 -10 10 -8 -11z" fill="#2f9e8f" /></g>,
  colours: <>{[['#e0457b', 38, 44, 22], ['#f0b429', 68, 34, 18], ['#2f9e8f', 74, 66, 20], ['#4a6fd0', 42, 74, 15]].map(([c, x, y, r]) => <g key={c} className="wc-puffy" style={{ transformOrigin: `${x}px ${y}px` }}><circle cx={x} cy={y} r={r} fill={c} opacity=".6" /><circle cx={x - r * 0.4} cy={y - r * 0.3} r={r * 0.7} fill={c} opacity=".6" />{spots(9, x).map(([a, b, q], i) => <circle key={i} cx={x + (a - 0.5) * r * 3} cy={y + (b - 0.5) * r * 3} r={0.6 + q * 1.8} fill={c} />)}</g>)}</>,
  tree: <><path d="M58 14l12 20h-6l11 18h-7l13 21H35l13 -21h-7l11 -18h-6z" fill="#2f6b4a" /><path d="M58 14l12 20h-6l11 18h-7l13 21H58z" fill="#1f4d36" /><rect x="54" y="73" width="8" height="12" fill="#6b4426" />{[[54, 36, '#ffd36e'], [64, 48, '#f0735a'], [50, 56, '#8fd0ff'], [66, 66, '#ffd36e'], [47, 69, '#f0735a']].map(([x, y, c]) => <circle key={x + y} className="wc-tw" style={{ '--d': `${-(x % 5) / 2}s` }} cx={x} cy={y} r="2.6" fill={c} />)}<Star x="58" y="13" r="8" /></>,
  sparks: <>{[[60, 36, 26, '#ffd98a'], [32, 60, 15, '#ff9d85'], [82, 70, 12, '#9ed7ff']].map(([x, y, r, c], k) => <g key={k} className="wc-burst" style={{ transformOrigin: `${x}px ${y}px`, '--d': `${k * -0.9}s` }}>{Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 6.283; return <path key={i} d={`M${x + Math.cos(a) * r * 0.3} ${y + Math.sin(a) * r * 0.3}L${x + Math.cos(a) * r} ${y + Math.sin(a) * r}`} stroke={c} strokeWidth="1.5" strokeLinecap="round" strokeDasharray={`${r * 0.36} 3 1 3`} /> })}</g>)}</>,
  garland: <g className="wc-hang">{[[6, 14, 8], [50, 14, 11]].map(([x0, y0, n], k) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); const x = x0 + t * 44; const y = y0 + Math.sin(t * Math.PI) * 24; return <g key={k + '-' + i}><circle cx={x} cy={y} r="5" fill={i % 2 ? '#f39a1e' : '#f6c33a'} /><circle cx={x - 1} cy={y - 1.3} r="2.3" fill="#fff2c2" opacity=".5" /></g> }))}{[6, 50, 94].map((x) => Array.from({ length: 6 }, (_, i) => <circle key={x + i} cx={x} cy={20 + i * 8} r={4.6 - i * 0.25} fill={i % 2 ? '#e8772a' : '#f6c33a'} />))}</g>,
  flag: <g><path d="M26 10h2.600v82h-2.600z" fill="url(#wc-metal)" /><g className="wc-flap" style={{ '--t': '2.200s', '--s': '3deg', transformOrigin: '28px 30px' }}><path d="M29 14q16 6 30 0t29 0v14q-15 6 -29 0t-30 0z" fill="#e88a33" /><path d="M29 28q16 6 30 0t29 0v14q-15 6 -29 0t-30 0z" fill="#f7f4ea" /><path d="M29 42q16 6 30 0t29 0v14q-15 6 -29 0t-30 0z" fill="#2c7f4f" /><circle cx="58" cy="36" r="5" fill="none" stroke="#2a3f8f" strokeWidth="1.4" /><path d="M58 31v10M53 36h10M54.5 32.500l7 7M61.5 32.500l-7 7" stroke="#2a3f8f" strokeWidth=".6" /></g></g>,
}
const MOTIF_OF = { diwali: 'lamps', christmas: 'tree', newyear: 'sparks', holi: 'colours', eid: 'crescent', ramadan: 'crescent', lohri: 'kites', makar: 'kites', sankranti: 'kites', independence: 'flag', republic: 'flag' }
export function Festive({ id = '' }) { const k = Object.keys(MOTIF_OF).find((x) => id.replace(/[^a-z]/gi, '').toLowerCase().includes(x)); return <Obj className="wc-fest">{MOTIF[MOTIF_OF[k] || 'garland']}</Obj> }

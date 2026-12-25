// Festival Skies: light motifs drawn over any style. Each is a plain, respectful sign of the day (lamps, kites,
// flowers, colour, stars). No deities, no scripture, and no national flag used as decoration.
import { rng } from './recipe.js'
import { lotus, outline, petal } from './styles/folk/motifs.js'

const TAU = Math.PI * 2
const P = { ink: '#3a1420', ink2: 'rgba(58,20,32,0.45)', line: '#fff6e2', c1: '#d8433a', c2: '#f5a92f', c3: '#2f8a57', c4: '#3567b0' }
const glow = (c, x, y, r, col, a = 1) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},${0.85 * a})`); g.addColorStop(0.3, `rgba(${col},${0.3 * a})`); g.addColorStop(1, `rgba(${col},0)`); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalCompositeOperation = 'source-over' }
const fill = (c, path, col) => { c.fillStyle = col; path(c); c.fill() }

function diya(c, x, y, s, t, k) {
  const f = 1 + Math.sin(t * 7 + k * 5) * 0.06 + Math.sin(t * 11.3 + k * 3) * 0.05
  const lean = Math.sin(t * 1.7 + k) * 0.08
  glow(c, x, y - s * 0.55, s * 3.6 * f, '255,168,70', 0.75)
  const bowl = (q) => { q.beginPath(); q.moveTo(x - s, y - s * 0.12); q.quadraticCurveTo(x - s * 0.55, y + s * 0.62, x, y + s * 0.6); q.quadraticCurveTo(x + s * 0.55, y + s * 0.62, x + s, y - s * 0.12); q.quadraticCurveTo(x, y + s * 0.2, x - s, y - s * 0.12); q.closePath() }
  const g = c.createLinearGradient(0, y - s * 0.2, 0, y + s * 0.6); g.addColorStop(0, '#d9783f'); g.addColorStop(1, '#7a2f1a'); fill(c, bowl, g)
  c.fillStyle = '#5a2212'; c.beginPath(); c.ellipse(x, y - s * 0.07, s * 0.86, s * 0.17, 0, 0, TAU); c.fill()
  c.fillStyle = '#ffcf6b'; c.beginPath(); c.ellipse(x, y - s * 0.06, s * 0.66, s * 0.1, 0, 0, TAU); c.fill()
  c.save(); c.translate(x, y - s * 0.1); c.rotate(lean); c.scale(1, f)
  for (const [w, h, col] of [[0.24, 1.15, '#ff9a2e'], [0.16, 0.86, '#ffd25e'], [0.08, 0.5, '#fffbe6']]) { c.fillStyle = col; c.beginPath(); c.moveTo(0, -s * h); c.bezierCurveTo(s * w * 1.2, -s * h * 0.4, s * w, 0, 0, 0); c.bezierCurveTo(-s * w, 0, -s * w * 1.2, -s * h * 0.4, 0, -s * h); c.fill() }
  c.restore()
}
function bulbs(c, W, y, n, sag, t, cols, r) {
  const at = (u) => [u * W, y + Math.sin(u * Math.PI) * sag + Math.sin(u * TAU * 2) * sag * 0.12]
  c.strokeStyle = 'rgba(20,14,20,0.75)'; c.lineWidth = 1.6; c.beginPath(); for (let i = 0; i <= 40; i++) c[i ? 'lineTo' : 'moveTo'](...at(i / 40)); c.stroke()
  for (let i = 0; i < n; i++) { const [x, b] = at((i + 0.5) / n); const a = 0.62 + 0.38 * Math.sin(t * 1.3 + i * 1.9); const col = cols[i % cols.length]; glow(c, x, b + r, r * 5.5, col, a * 0.8); c.fillStyle = `rgba(${col},1)`; c.beginPath(); c.ellipse(x, b + r * 1.1, r * 0.72, r, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.75)'; c.beginPath(); c.arc(x - r * 0.2, b + r * 0.8, r * 0.24, 0, TAU); c.fill() }
}
/** Marigold string hanging in swags, with mango leaves between. */
function toran(c, W, y, t) {
  const n = 4; const w = W / n
  for (let i = 0; i <= n; i++) for (const s of [-1, 0, 1]) { const q = petal(i * w, y - 6, Math.PI / 2 + s * 0.42 + Math.sin(t + i) * 0.03, 58 - Math.abs(s) * 12, 9); fill(c, q, s ? '#2f7a45' : '#3f9355'); c.strokeStyle = 'rgba(10,50,24,0.6)'; c.lineWidth = 1; c.stroke() }
  for (let i = 0; i < n; i++) for (let k = 0; k <= 13; k++) { const u = k / 13; const x = (i + u) * w; const b = y + Math.sin(u * Math.PI) * 46 + Math.sin(t * 0.9 + i + u * 3) * 1.6; marigold(c, x, b, 9.5, k % 3 === 1 ? '#f7b52c' : '#ee7f1f') }
}
function marigold(c, x, y, r, col) { c.fillStyle = col; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; c.beginPath(); c.arc(x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66, r * 0.42, 0, TAU); c.fill() } c.fillStyle = 'rgba(150,50,0,0.35)'; c.beginPath(); c.arc(x, y, r * 0.62, 0, TAU); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(x - r * 0.08, y - r * 0.1, r * 0.46, 0, TAU); c.fill() }
function kite(c, x, y, s, a, cols, t, k, W) {
  c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + (W / 2 - x) * 0.2 + 30, (y + 1000) / 2 + 60, W * (0.3 + 0.4 * ((k * 0.37) % 1)), 1010); c.stroke()
  c.save(); c.translate(x, y); c.rotate(a)
  const d = (q) => { q.beginPath(); q.moveTo(0, -s); q.lineTo(s * 0.86, 0); q.lineTo(0, s); q.lineTo(-s * 0.86, 0); q.closePath() }
  c.save(); d(c); c.clip(); c.fillStyle = cols[0]; c.fillRect(-s, -s, s * 2, s * 2); c.fillStyle = cols[1]; c.beginPath(); c.moveTo(-s, -s * 0.05); c.lineTo(0, -s * 1.05); c.lineTo(s, -s * 0.05); c.lineTo(0, s * 0.4); c.fill(); c.fillStyle = cols[2]; c.beginPath(); c.arc(0, -s * 0.18, s * 0.24, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(-s, -s, s, s * 2); c.restore()
  c.strokeStyle = 'rgba(40,20,30,0.6)'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(0, -s); c.lineTo(0, s); c.moveTo(-s * 0.86, 0); c.quadraticCurveTo(0, -s * 0.62, s * 0.86, 0); c.stroke()
  c.fillStyle = cols[1]; c.beginPath(); c.moveTo(0, s * 0.86); c.lineTo(s * 0.24, s * 1.32); c.lineTo(-s * 0.24, s * 1.32); c.fill(); c.restore()
}
/** One firework, p 0..1: a rising spark, then a shell of trails that opens fast, droops and fades. */
function burst(c, x, y, R, p, cols, r0) {
  c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'
  if (p < 0.16) { // the climb
    const u = p / 0.16; const at = (k) => y + (1 - k) * (1 - k) * 330
    const g = c.createLinearGradient(0, at(u), 0, at(u) + 70); g.addColorStop(0, `rgba(255,226,170,${0.9 * (1 - u * 0.5)})`); g.addColorStop(1, 'rgba(255,190,120,0)')
    c.strokeStyle = g; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x, at(u)); c.lineTo(x + Math.sin(r0) * 3, at(u) + 70); c.stroke(); c.globalCompositeOperation = 'source-over'; return
  }
  const q = (p - 0.16) / 0.84; const fade = Math.pow(1 - q, 1.25)
  glow(c, x, y, R * 1.15, cols[0], 0.42 * fade); c.globalCompositeOperation = 'lighter'
  const r = rng(1 + Math.floor(r0 * 1000))
  const open = (k) => 1 - Math.pow(1 - Math.max(0, k), 4)
  for (let i = 0; i < 150; i++) {
    // directions spread over a ball, so the shell looks round and filled rather than like a flower
    const a = r() * TAU; const z = r() * 2 - 1; const v = R * Math.sqrt(1 - z * z * 0.9) * (0.9 + r() * 0.16); const col = cols[i % 5 === 0 ? 1 : i % 3 === 0 ? 2 : 0]
    const at = (k) => [x + Math.cos(a) * v * open(k), y + Math.sin(a) * v * open(k) + 84 * k * k]
    const [x1, y1] = at(q); const [x0, y0] = at(q - 0.05 - q * 0.05); const tw = q > 0.45 ? 0.45 + 0.55 * Math.abs(Math.sin(i * 7 + q * 26)) : 1
    c.strokeStyle = `rgba(${col},${fade * 0.75 * tw})`; c.lineWidth = 1.7; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke()
    c.fillStyle = `rgba(255,250,235,${fade * tw})`; c.beginPath(); c.arc(x1, y1, 1.15, 0, TAU); c.fill()
  }
  c.globalCompositeOperation = 'source-over'
}
const fall = (r, n, W) => Array.from({ length: n }, () => ({ x: r() * W, y: r() * 1100, v: r.range(14, 34), a: r() * 6, s: r.range(0.7, 1.35), k: Math.floor(r() * 4) }))
const falling = (c, list, t, W, one) => list.forEach((d) => { const y = (d.y + t * d.v) % 1100 - 50; const x = (((d.x + Math.sin(t * 0.7 + d.a) * 22) % W) + W) % W; c.save(); c.translate(x, y); c.rotate(d.a + t * 0.5 * (d.k % 2 ? 1 : -1)); c.scale(d.s, d.s * (0.55 + 0.45 * Math.abs(Math.sin(t * 0.9 + d.a)))); one(c, d); c.restore() })

const DRAW = {
  diwali(W, r) { const row = Array.from({ length: 7 }, (_, i) => ({ x: ((i + 0.5) / 7) * W, y: 934 + (i % 2) * 26, s: 17 + (i % 2) * 5 })); const sp = [[0.24, 330, 120], [0.77, 262, 132], [0.5, 400, 104]]; const q = r() * 6
    return (c, t) => { sp.forEach(([x, y, R], i) => { const p = ((t + i * 1.5 + q) % 4.5) / 4.5 * 1.35; if (p < 1) burst(c, x * W, y, R, p, [['255,196,96', '255,240,190'], ['255,120,110', '255,206,140'], ['140,190,255', '226,238,255']][i], i + q) }); bulbs(c, W, 46, 13, 34, t, ['255,190,92', '255,120,92', '255,214,140'], 7); const g = c.createLinearGradient(0, 860, 0, 1000); g.addColorStop(0, 'rgba(30,8,20,0)'); g.addColorStop(1, 'rgba(30,8,20,0.72)'); c.fillStyle = g; c.fillRect(0, 860, W, 140); row.forEach((d, i) => diya(c, d.x, d.y, d.s, t, i)) } },
  newyear(W, r) { const q = r() * 9; const S = [[0.25, 330, 140, '255,180,80'], [0.77, 270, 150, '255,96,150'], [0.5, 410, 118, '110,205,255'], [0.3, 236, 104, '190,150,255'], [0.72, 430, 112, '255,226,170']]
    return (c, t) => S.forEach(([x, y, R, col], i) => { const p = ((t + i * 0.98 + q) % 4.9) / 4.9 * 1.25; if (p < 1) burst(c, x * W, y, R, p, [col, '255,255,255', '255,220,160'], 0.3 + i * 1.7 + Math.floor((t + i * 0.98 + q) / 4.9) % 7) }) },
  lohri(W, r) { const K = Array.from({ length: 7 }, (_, i) => ({ x: (0.12 + 0.76 * ((i * 0.618 + r() * 0.1) % 1)) * W, y: 268 + ((i * 97) % 170), s: 23 + ((i * 11) % 19), c: [['#e4483c', '#f7b733', '#fff'], ['#2f7fc4', '#f4efe2', '#e4483c'], ['#2f9a63', '#f7d04a', '#fff'], ['#c43d8a', '#ffd9ec', '#f7b733']][i % 4] }))
    return (c, t) => K.forEach((k, i) => kite(c, k.x + Math.sin(t * 0.5 + i * 2) * 16, k.y + Math.sin(t * 0.8 + i) * 12, k.s, 0.35 + Math.sin(t * 0.9 + i) * 0.22, k.c, t, i, W)) },
  independence(W) { const K = [[0.24, 330, 33, ['#f58b2c', '#ffa44c', '#fff']], [0.55, 420, 37, ['#f8f8f4', '#fff', '#3a5da8']], [0.8, 300, 32, ['#23864b', '#3aa564', '#fff']], [0.4, 530, 21, ['#f58b2c', '#fff', '#f58b2c']], [0.72, 545, 22, ['#23864b', '#fff', '#23864b']]]
    return (c, t) => K.forEach(([x, y, s, cols], i) => kite(c, x * W + Math.sin(t * 0.5 + i * 2) * 14, y + Math.sin(t * 0.8 + i) * 11, s, 0.3 + Math.sin(t * 0.9 + i) * 0.2, cols, t, i, W)) },
  holi(W, r) { const col = ['236,64,122', '255,193,7', '38,166,154', '126,87,194', '66,165,245', '255,112,67']; const B = Array.from({ length: 16 }, (_, i) => ({ x: r() * W, y: r.range(560, 1010), R: r.range(80, 185), c: col[i % 6], a: r() * 6 })); const D = fall(r, 80, W)
    return (c, t) => { B.forEach((b) => { const x = b.x + Math.sin(t * 0.16 + b.a) * 26; const y = b.y - Math.sin(t * 0.12 + b.a) * 20; for (const [dx, dy, k] of [[0, 0, 1], [-0.45, -0.22, 0.66], [0.42, -0.34, 0.6]]) { const R = b.R * k; const g = c.createRadialGradient(x + dx * b.R, y + dy * b.R, 0, x + dx * b.R, y + dy * b.R, R); g.addColorStop(0, `rgba(${b.c},0.5)`); g.addColorStop(0.55, `rgba(${b.c},0.24)`); g.addColorStop(1, `rgba(${b.c},0)`); c.fillStyle = g; c.fillRect(x + dx * b.R - R, y + dy * b.R - R, R * 2, R * 2) } }); D.forEach((d, i) => { const y = 1040 - ((d.y + t * d.v) % 760); c.fillStyle = `rgba(${col[i % 6]},${0.8 * Math.min(1, (y - 280) / 260)})`; c.beginPath(); c.arc(d.x + Math.sin(t + d.a) * 14, y, 1.4 + d.s * 1.7, 0, TAU); c.fill() }) } },
  eid(W) { const L = [[0.13, 262, 1.5], [0.87, 214, 1.66], [0.31, 122, 0.95], [0.69, 92, 0.86]]
    const st = Array.from({ length: 26 }, (_, i) => [((i * 0.618) % 1) * W, 40 + ((i * 137) % 400), 0.7 + (i % 3) * 0.5])
    return (c, t) => { // the thin new crescent that begins the day
      const X = W * 0.5; const Y = 372; const R = 47
      glow(c, X, Y, 210, '255,236,196', 0.34); st.forEach(([x, y, z], i) => { c.fillStyle = `rgba(255,244,220,${0.35 + 0.5 * Math.abs(Math.sin(t * 0.7 + i))})`; c.beginPath(); c.arc(x, y, z, 0, TAU); c.fill() })
      c.save(); c.translate(X, Y); c.rotate(0.62); const g = c.createLinearGradient(-R, 0, R, 0); g.addColorStop(0, '#ffe9b8'); g.addColorStop(1, '#fffaf0'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, -Math.PI / 2, Math.PI / 2); c.bezierCurveTo(R * 0.86, R * 0.62, R * 0.86, -R * 0.62, 0, -R); c.fill(); c.restore()
      L.forEach(([x, y, k], i) => { const a = Math.sin(t * 0.8 + i) * 0.045; c.save(); c.translate(x * W, 0); c.rotate(a); c.strokeStyle = 'rgba(255,220,150,0.7)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -10); c.lineTo(0, y); c.stroke(); lantern(c, 0, y, 36 * k, t, i); c.restore() }) } },
  navratri(W, r) { const F = fall(r, 22, W); return (c, t) => { toran(c, W, 34, t); falling(c, F, t, W, (q, d) => marigold(q, 0, 0, 7, d.k % 2 ? '#f7b52c' : '#e0503c')) } },
  ganesh(W, r) { const F = fall(r, 20, W); return (c, t) => { toran(c, W, 34, t); falling(c, F, t, W, (q, d) => marigold(q, 0, 0, 7, d.k % 2 ? '#f7b52c' : '#ee7f1f')); for (let i = 0; i < 5; i++) diya(c, ((i + 0.5) / 5) * W, 946 + (i % 2) * 14, 18, t, i) } },
  durga(W, r) { // kash grass and falling shiuli, the signs of a Bengal autumn
    const K = Array.from({ length: 46 }, (_, i) => ({ x: ((i * 0.618 + r() * 0.03) % 1) * W * 1.08 - W * 0.04, h: r.range(90, 270) * (0.75 + i / 180), a: r.range(-0.24, 0.24), p: r() * 6, d: i / 46 })); const F = fall(r, 26, W)
    // One plume, painted once: hundreds of silky hairs, dense in the middle and thin at the tip.
    const pl = document.createElement('canvas'); pl.width = 120; pl.height = 300; const g = pl.getContext('2d'); g.translate(60, 292); g.lineCap = 'round'
    for (let i = 0; i < 760; i++) { const u = r(); const y = -u * 236; const side = r.sign(); const l = (0.25 + Math.sin(Math.min(1, u * 1.15 + 0.06) * Math.PI) * 0.95) * r.range(12, 34); const sh = 214 + Math.floor(r() * 41); g.strokeStyle = `rgba(${sh},${sh - 5},${sh - 20},${r.range(0.12, 0.4)})`; g.lineWidth = r.range(0.7, 1.7); g.beginPath(); g.moveTo(r.range(-1.5, 1.5), y); g.quadraticCurveTo(side * l * 0.42, y - l * 0.75, side * l * r.range(0.5, 0.95), y - l * r.range(0.9, 1.7)); g.stroke() }
    return (c, t, s) => { K.forEach((k) => { const lean = k.a + Math.sin(t * 0.9 + k.p) * 0.045 + (s.wind || 0) * 0.14; const X = k.x + Math.sin(lean) * k.h; const Y = 1012 - k.h; c.strokeStyle = k.d > 0.5 ? '#6f8240' : '#8a9a5c'; c.lineWidth = 1.7; c.beginPath(); c.moveTo(k.x, 1012); c.quadraticCurveTo(k.x, 1012 - k.h * 0.6, X, Y); c.stroke(); c.save(); c.translate(X, Y + 20); c.rotate(lean * 1.9); const z = 0.42 + k.d * 0.22; c.globalAlpha = 0.72 + k.d * 0.28; c.drawImage(pl, -60 * z, -292 * z, 120 * z, 300 * z); c.restore() }); falling(c, F, t, W, (q) => { for (let i = 0; i < 6; i++) fill(q, petal(0, 0, (i / 6) * TAU, 10, 3.4), '#fffdf6'); q.fillStyle = '#f07a24'; q.beginPath(); q.arc(0, 0, 2.7, 0, TAU); q.fill() }) } },
  saraswati(W, r) { const F = fall(r, 46, W); return (c, t) => { falling(c, F, t, W, (q, d) => { fill(q, petal(-7, 0, 0, 15, 5), d.k % 2 ? '#ffd23f' : '#ff9f2e'); q.strokeStyle = 'rgba(190,96,0,0.4)'; q.lineWidth = 0.8; q.stroke() }); for (const s of [-1, 1]) lotus(c, W / 2 + s * W * 0.34, 978, 62, 1, { ...P, c1: '#fff3d2', c2: '#ffdf7e', line: '#fffdf4' }) } },
  boishakh(W, r) { const F = fall(r, 26, W); return (c, t) => { c.strokeStyle = '#fffaf0'; c.fillStyle = '#fffaf0'; falling(c, F, t, W, (q, d) => { for (let i = 0; i < 5; i++) fill(q, petal(0, 0, (i / 5) * TAU, 11, 4), d.k % 2 ? '#d8362e' : '#fffaf0'); q.fillStyle = '#f5b02f'; q.beginPath(); q.arc(0, 0, 2.6, 0, TAU); q.fill() }) } },
  christmas(W, r) { const S = Array.from({ length: 90 }, () => ({ x: r() * W, y: r() * 1000, v: r.range(16, 46), s: r.range(1, 3.4), a: r() * 6 })); const N = Array.from({ length: 460 }, (_, i) => ({ u: i / 460, a: r.range(-0.75, 0.75), l: r.range(15, 33), g: r() }))
    return (c, t) => { const at = (u) => [u * W, 26 + Math.sin(u * Math.PI) * 26]; N.forEach((n) => { const [x, y] = at(n.u); for (const m of [-1, 1]) { c.strokeStyle = `rgb(${18 + n.g * 26},${62 + n.g * 58},${44 + n.g * 28})`; c.lineWidth = 2.1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(n.a) * n.l, y + m * Math.cos(n.a) * n.l * (m > 0 ? 1.15 : 0.8)); c.stroke() } }); bulbs(c, W, 38, 11, 34, t, ['255,206,110', '255,86,80', '110,214,140', '120,180,255'], 7.5); S.forEach((d) => { const y = (d.y + t * d.v) % 1010; c.fillStyle = `rgba(255,255,255,${0.35 + d.s * 0.17})`; c.beginPath(); c.arc((((d.x + Math.sin(t * 0.6 + d.a) * 18) % W) + W) % W, y, d.s, 0, TAU); c.fill() }) } },
}
function lantern(c, x, y, s, t, k) {
  const g = '#c98f3a'; const lit = 0.86 + 0.14 * Math.sin(t * 2.2 + k * 2)
  glow(c, x, y + s * 0.95, s * 3.3, '255,186,96', 0.62 * lit)
  const dome = (q) => { q.beginPath(); q.moveTo(x - s * 0.52, y + s * 0.42); q.quadraticCurveTo(x - s * 0.42, y + s * 0.08, x, y); q.quadraticCurveTo(x + s * 0.42, y + s * 0.08, x + s * 0.52, y + s * 0.42); q.closePath() }
  const body = (q) => { q.beginPath(); q.moveTo(x - s * 0.5, y + s * 0.46); q.lineTo(x - s * 0.64, y + s * 1.06); q.lineTo(x - s * 0.4, y + s * 1.6); q.lineTo(x + s * 0.4, y + s * 1.6); q.lineTo(x + s * 0.64, y + s * 1.06); q.lineTo(x + s * 0.5, y + s * 0.46); q.closePath() }
  const b = c.createRadialGradient(x, y + s, 0, x, y + s, s); b.addColorStop(0, '#fff2c4'); b.addColorStop(0.5, '#ffb84d'); b.addColorStop(1, '#b4501f'); fill(c, body, b)
  c.strokeStyle = g; c.lineWidth = s * 0.05; for (const u of [-0.5, 0, 0.5]) { c.beginPath(); c.moveTo(x + u * s * 0.72, y + s * 0.46); c.lineTo(x + u * s * 1.05, y + s * 1.06); c.lineTo(x + u * s * 0.6, y + s * 1.6); c.stroke() }
  for (let i = -1; i <= 1; i++) { c.save(); c.translate(x + i * s * 0.38, y + s * 1.03); c.strokeRect(-s * 0.1, -s * 0.1, s * 0.2, s * 0.2); c.rotate(Math.PI / 4); c.strokeRect(-s * 0.1, -s * 0.1, s * 0.2, s * 0.2); c.restore() }
  outline(c, body, '#5c3412', '#f2cd7c', s * 0.045); fill(c, dome, g); outline(c, dome, '#5c3412', '#f2cd7c', s * 0.04)
  const base = (q) => { q.beginPath(); q.rect(x - s * 0.44, y + s * 1.58, s * 0.88, s * 0.12) }; fill(c, base, g); outline(c, base, '#5c3412', '#f2cd7c', s * 0.03)
}

/** Returns paint(ctx, t, state) in a space 1000 units high and W wide, or null when the festival has no motifs. */
export function festiveLayer(id, W, seed) { const f = DRAW[id]; return f ? f(W, rng(seed + 11)) : null }
export const FESTIVE_IDS = Object.keys(DRAW)

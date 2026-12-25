// Motifs drawn for SkyHaze in the spirit of two living traditions: Alpona, white rice-paste line work made on floors
// in Bengal, and Mithila (Madhubani) painting, with its double outlines, hatching and filled borders.
// Every shape here is our own drawing; nothing is traced from an artist's work.
const TAU = Math.PI * 2

/** Double outline: a dark line with a lighter one inside it, the mark of Mithila line work. */
export function outline(c, path, ink, paper, w = 3) {
  c.lineJoin = 'round'; c.lineCap = 'round'
  c.strokeStyle = ink; c.lineWidth = w * 2.6; path(c); c.stroke()
  c.strokeStyle = paper; c.lineWidth = w * 1.0; path(c); c.stroke()
}
/** Fine parallel strokes inside a shape. */
export function hatch(c, path, colour, x0, y0, x1, y1, gap = 7, angle = 0.6, w = 1.3) {
  c.save(); path(c); c.clip(); c.strokeStyle = colour; c.lineWidth = w; c.beginPath()
  const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2; const R = Math.hypot(x1 - x0, y1 - y0) / 2
  c.translate(cx, cy); c.rotate(angle)
  for (let y = -R; y < R; y += gap) { c.moveTo(-R, y); c.lineTo(R, y) }
  c.stroke(); c.restore()
}
export const petal = (x, y, a, len, wid) => (c) => { const ca = Math.cos(a); const sa = Math.sin(a); const p = (u, v) => [x + ca * u - sa * v, y + sa * u + ca * v]; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(...p(len * 0.3, -wid), ...p(len * 0.75, -wid * 0.9), ...p(len, 0)); c.bezierCurveTo(...p(len * 0.75, wid * 0.9), ...p(len * 0.3, wid), x, y); c.closePath() }
const blob = (x, y, r) => (c) => { c.beginPath(); c.arc(x, y, r, 0, TAU) }
const fill = (c, path, col) => { c.fillStyle = col; path(c); c.fill() }

export function dots(c, n, fn, r, col) { c.fillStyle = col; for (let i = 0; i < n; i++) { const [x, y] = fn(i / n, i); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill() } }

/** Lotus seen from the side; open 0 (closed at night) … 1 (full day). */
export function lotus(c, x, y, s, open, p) {
  const n = 9
  for (const pass of [0, 1]) for (let i = 0; i < n - pass * 2; i++) {
    const m = n - pass * 2
    const u = (i / (m - 1) - 0.5) * 2
    const a = -Math.PI / 2 + u * (0.32 + 1.12 * open) * (pass ? 0.72 : 1)
    const len = s * (pass ? 0.8 : 1) * (1 - Math.abs(u) * 0.12)
    const q = petal(x, y, a, len, s * 0.2 * (0.75 + 0.45 * open))
    fill(c, q, pass ? p.c1 : p.c2); hatch(c, q, p.ink2, x - s, y - s, x + s, y, s * 0.075, a, s * 0.012); outline(c, q, p.ink, p.line, s * 0.022)
  }
  const base = (k) => { k.beginPath(); k.ellipse(x, y + s * 0.03, s * 0.34, s * 0.09, 0, 0, TAU) }
  fill(c, base, p.c3); outline(c, base, p.ink, p.line, s * 0.02)
}

export function fish(c, len, p, k = 0) {
  const h = len * 0.27
  const body = (x) => { x.beginPath(); x.moveTo(-len * 0.5, 0); x.bezierCurveTo(-len * 0.28, -h * 1.35, len * 0.16, -h * 1.05, len * 0.3, 0); x.bezierCurveTo(len * 0.16, h * 1.05, -len * 0.28, h * 1.35, -len * 0.5, 0); x.closePath() }
  const tail = (x) => { x.beginPath(); x.moveTo(len * 0.26, 0); x.quadraticCurveTo(len * 0.42, -h * 1.1, len * 0.56, -h * 1.05); x.quadraticCurveTo(len * 0.44, 0, len * 0.56, h * 1.05); x.quadraticCurveTo(len * 0.42, h * 1.1, len * 0.26, 0); x.closePath() }
  const fin = petal(-len * 0.12, -h * 0.72, -0.75, len * 0.24, h * 0.24)
  const fin2 = petal(-len * 0.12, h * 0.72, 0.75, len * 0.2, h * 0.2)
  for (const f of [fin, fin2, tail]) { fill(c, f, k % 2 ? p.c1 : p.c4); hatch(c, f, p.ink2, -len, -h * 2, len, h * 2, len * 0.03, 0.2, len * 0.006); outline(c, f, p.ink, p.line, len * 0.009) }
  fill(c, body, k % 2 ? p.c4 : p.c1)
  c.save(); body(c); c.clip(); c.strokeStyle = p.line; c.lineWidth = len * 0.012
  for (let x = -len * 0.24; x < len * 0.32; x += len * 0.075) for (let y = -h * 1.1; y < h * 1.2; y += h * 0.42) { c.beginPath(); c.arc(x + ((Math.round(y / (h * 0.42)) & 1) ? len * 0.037 : 0), y, h * 0.25, -Math.PI / 2, Math.PI / 2); c.stroke() }
  c.restore()
  const head = (x) => { x.beginPath(); x.moveTo(-len * 0.5, 0); x.bezierCurveTo(-len * 0.42, -h * 0.58, -len * 0.36, -h * 0.78, -len * 0.29, -h * 0.9); x.quadraticCurveTo(-len * 0.2, 0, -len * 0.29, h * 0.9); x.bezierCurveTo(-len * 0.36, h * 0.78, -len * 0.42, h * 0.58, -len * 0.5, 0) }
  fill(c, head, p.c3); outline(c, head, p.ink, p.line, len * 0.009); outline(c, body, p.ink, p.line, len * 0.012)
  eye(c, -len * 0.355, -h * 0.12, len * 0.042, p)
}
function eye(c, x, y, r, p) { const e = (k) => { k.beginPath(); k.ellipse(x, y, r * 1.35, r, 0, 0, TAU) }; fill(c, e, '#fffaf0'); c.strokeStyle = p.ink; c.lineWidth = r * 0.28; e(c); c.stroke(); fill(c, blob(x, y, r * 0.48), p.ink) }

export function bird(c, s, p, k = 0, flap = 0) {
  const col = [p.c1, p.c4, p.c3, p.c2][k % 4]
  const tail = [0, 1, 2].map((i) => petal(s * 0.28, 0, 0.28 + i * 0.2, s * (0.66 - i * 0.07), s * 0.075))
  tail.forEach((t, i) => { fill(c, t, i % 2 ? p.c3 : p.c2); outline(c, t, p.ink, p.line, s * 0.013) })
  const body = (x) => { x.beginPath(); x.moveTo(-s * 0.4, -s * 0.24); x.bezierCurveTo(-s * 0.2, -s * 0.4, s * 0.02, -s * 0.1, s * 0.36, s * 0.05); x.bezierCurveTo(s * 0.14, s * 0.3, -s * 0.28, s * 0.32, -s * 0.36, s * 0.0); x.bezierCurveTo(-s * 0.5, -s * 0.03, -s * 0.52, -s * 0.2, -s * 0.4, -s * 0.24); x.closePath() }
  fill(c, body, col); outline(c, body, p.ink, p.line, s * 0.018)
  const beak = (x) => { x.beginPath(); x.moveTo(-s * 0.47, -s * 0.18); x.lineTo(-s * 0.63, -s * 0.1); x.lineTo(-s * 0.46, -s * 0.08); x.closePath() }
  fill(c, beak, p.c2); outline(c, beak, p.ink, p.line, s * 0.01)
  c.save(); c.translate(-s * 0.06, -s * 0.02); c.rotate(-0.25 - flap)
  const wing = petal(0, 0, 0.35, s * 0.46, s * 0.15)
  fill(c, wing, p.c2); hatch(c, wing, p.ink, -s, -s, s, s, s * 0.05, 1.3, s * 0.011); outline(c, wing, p.ink, p.line, s * 0.015); c.restore()
  eye(c, -s * 0.38, -s * 0.13, s * 0.038, p)
  c.strokeStyle = p.ink; c.lineWidth = s * 0.018; c.beginPath(); c.moveTo(-s * 0.08, s * 0.24); c.lineTo(-s * 0.08, s * 0.36); c.moveTo(s * 0.02, s * 0.22); c.lineTo(s * 0.02, s * 0.35); c.stroke()
}

/** A face for the sun, or the moon with its real phase. */
export function face(c, r, p, { moon = false, phase = 0.5, turn = 0 } = {}) {
  if (!moon) {
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU + turn; const q = i % 2 ? petal(Math.cos(a) * r, Math.sin(a) * r, a, r * 0.4, r * 0.1) : petal(Math.cos(a) * r, Math.sin(a) * r, a, r * 0.62, r * 0.14); fill(c, q, i % 2 ? p.c1 : p.c2); outline(c, q, p.ink, p.line, r * 0.016) }
  } else dots(c, 28, (u) => [Math.cos(u * TAU + turn) * r * 1.26, Math.sin(u * TAU + turn) * r * 1.26], r * 0.035, p.line)
  const disc = blob(0, 0, r)
  fill(c, disc, moon ? p.moonDark : p.c2)
  if (moon) {
    const k = Math.cos(phase * TAU)
    const lit = (x) => { x.beginPath(); x.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); x.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k > 0); x.closePath() }
    c.save(); if (phase > 0.5) c.scale(-1, 1); fill(c, lit, '#fdf3dc'); hatch(c, lit, 'rgba(150,120,90,0.28)', -r, -r, r, r, r * 0.09, 0.9, r * 0.012); c.restore()
  } else { const ring = blob(0, 0, r * 0.86); c.strokeStyle = p.c1; c.lineWidth = r * 0.05; ring(c); c.stroke(); dots(c, 32, (u) => [Math.cos(u * TAU) * r * 0.93, Math.sin(u * TAU) * r * 0.93], r * 0.022, p.ink) }
  outline(c, disc, p.ink, p.line, r * 0.025)
  c.strokeStyle = moon ? '#6b5872' : p.ink; c.lineWidth = r * 0.035; c.lineCap = 'round'
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * r * 0.5, -r * 0.24); c.quadraticCurveTo(s * r * 0.3, -r * 0.4, s * r * 0.12, -r * 0.24); c.stroke(); const e = (x) => { x.beginPath(); x.moveTo(s * r * 0.5, -r * 0.08); x.quadraticCurveTo(s * r * 0.3, -r * 0.23, s * r * 0.12, -r * 0.06); x.quadraticCurveTo(s * r * 0.3, r * 0.03, s * r * 0.5, -r * 0.08) }; fill(c, e, '#fffaf0'); e(c); c.stroke(); fill(c, blob(s * r * 0.3, -r * 0.085, r * 0.062), p.ink) }
  c.beginPath(); c.moveTo(0, -r * 0.1); c.quadraticCurveTo(-r * 0.1, r * 0.17, r * 0.04, r * 0.18); c.stroke()
  const lips = (x) => { x.beginPath(); x.moveTo(-r * 0.19, r * 0.36); x.quadraticCurveTo(0, r * 0.3, r * 0.19, r * 0.36); x.quadraticCurveTo(0, r * 0.52, -r * 0.19, r * 0.36) }
  fill(c, lips, moon ? '#c98b8f' : p.c1); lips(c); c.stroke()
  fill(c, blob(0, -r * 0.47, r * 0.055), p.c1)
}

/** Rolled cloud: three spirals on a flat base, hatched like rain waiting to fall. */
export function cloud(c, s, p, dark = 0) {
  const path = (x) => { x.beginPath(); x.moveTo(-s, 0); x.bezierCurveTo(-s * 1.16, -s * 0.36, -s * 0.72, -s * 0.5, -s * 0.56, -s * 0.33); x.bezierCurveTo(-s * 0.46, -s * 0.78, s * 0.2, -s * 0.8, s * 0.26, -s * 0.36); x.bezierCurveTo(s * 0.46, -s * 0.6, s * 0.94, -s * 0.46, s * 0.88, -s * 0.2); x.bezierCurveTo(s * 1.12, -s * 0.18, s * 1.08, 0, s, 0); x.closePath() }
  fill(c, path, dark > 0.5 ? p.cloudDark : p.cloud)
  if (dark > 0.2) hatch(c, path, p.ink2, -s, -s, s, 0, s * 0.075, 1.57, s * 0.012)
  c.strokeStyle = p.ink; c.lineWidth = s * 0.026
  for (const [x, y, r, d] of [[-s * 0.62, -s * 0.2, s * 0.15, 1], [-s * 0.12, -s * 0.38, s * 0.24, 1], [s * 0.56, -s * 0.22, s * 0.17, -1]]) { c.beginPath(); for (let a = 0; a < 9.4; a += 0.25) { const q = r * (1 - a / 10); const an = a * d + (d > 0 ? Math.PI * 0.9 : 0); c[a ? 'lineTo' : 'moveTo'](x + Math.cos(an) * q, y + Math.sin(an) * q) } c.stroke() }
  outline(c, path, p.ink, p.line, s * 0.02)
}

export function vine(c, x0, y0, x1, y1, n, amp, p, s, bend = 0) {
  const at = (u) => { const a = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2; const o = Math.sin(u * Math.PI * n) * amp + Math.sin(u * Math.PI) * bend; return [x0 + (x1 - x0) * u + Math.cos(a) * o, y0 + (y1 - y0) * u + Math.sin(a) * o] }
  c.strokeStyle = p.ink; c.lineWidth = s * 0.17; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= n * 14; i++) c[i ? 'lineTo' : 'moveTo'](...at(i / (n * 14))); c.stroke()
  c.strokeStyle = p.c3; c.lineWidth = s * 0.07; c.stroke()
  for (let i = 0; i < n * 3; i++) { const u = (i + 0.5) / (n * 3); const [x, y] = at(u); const [x2, y2] = at(u + 0.004); const a = Math.atan2(y2 - y, x2 - x) + (i % 2 ? 0.95 : -0.95); const q = petal(x, y, a, s, s * 0.27); fill(c, q, i % 3 === 1 ? p.c4 : p.c3); outline(c, q, p.ink, p.line, s * 0.035) }
}

/** Alpona flourish: a tapering white curl with leaves of dots. */
export function curl(c, x, y, a, s, p, flip = 1) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(1, flip); c.strokeStyle = p.line; c.lineCap = 'round'
  for (let i = 0; i < 46; i++) { const f = (q) => { const t = q / 46; const r = s * (1 - t) * 0.62; const an = t * 7.2 - 1.6; return [s * 0.72 * Math.min(1, t * 2.1) + Math.cos(an) * r * Math.min(1, t * 1.7), Math.sin(an) * r * Math.min(1, t * 1.7)] }; c.lineWidth = s * 0.055 * (1 - (i / 46) * 0.62); c.beginPath(); c.moveTo(...f(i)); c.lineTo(...f(i + 1)); c.stroke() }
  for (let i = 0; i < 4; i++) { const q = petal(s * (0.12 + i * 0.17), -s * 0.05, -0.95, s * (0.29 - i * 0.035), s * 0.062); fill(c, q, p.line) }
  c.restore()
}

/** Border patterns. kind: 'petal' clear · 'wave' windy or wet · 'arrow' heat · 'star' night. */
export function border(c, W, H, b, p, kind) {
  c.fillStyle = p.band; c.fillRect(0, 0, W, b); c.fillRect(0, H - b, W, b); c.fillRect(0, 0, b, H); c.fillRect(W - b, 0, b, H)
  const run = (len, place) => { const n = Math.max(2, Math.round(len / (b * 0.92))); for (let i = 0; i < n; i++) { c.save(); place((i + 0.5) * (len / n)); const s = b * 0.42
    if (kind === 'wave') { c.strokeStyle = p.line; c.lineWidth = b * 0.075; for (const o of [-0.2, 0.05, 0.3]) { c.beginPath(); c.moveTo(-len / n / 2, o * b); c.quadraticCurveTo(-len / n / 4, (o - 0.24) * b, 0, o * b); c.quadraticCurveTo(len / n / 4, (o + 0.24) * b, len / n / 2, o * b); c.stroke() } } else if (kind === 'star') { for (let k = 0; k < 8; k++) fill(c, petal(0, 0, (k / 8) * TAU, s * (k % 2 ? 0.6 : 0.95), s * 0.15), k % 2 ? p.c2 : p.line); fill(c, blob(0, 0, s * 0.18), p.c1) } else if (kind === 'arrow') { for (const [k, col] of [[1, p.c1], [0.62, p.c2], [0.28, p.line]]) { c.fillStyle = col; c.beginPath(); c.moveTo(-s * k, s * 0.8 * k); c.lineTo(0, -s * k); c.lineTo(s * k, s * 0.8 * k); c.closePath(); c.fill() } } else { for (const a of [-2.35, -1.57, -0.79]) { const q = petal(0, s * 0.72, a, s * (a === -1.57 ? 1.5 : 1.25), s * 0.3); fill(c, q, a === -1.57 ? p.c1 : p.c2); outline(c, q, p.ink, p.line, s * 0.045) } fill(c, blob(0, s * 0.72, s * 0.24), p.c3) }
    c.restore() } }
  run(W - 2 * b, (x) => c.translate(b + x, b / 2)); run(W - 2 * b, (x) => { c.translate(b + x, H - b / 2); c.rotate(Math.PI) })
  run(H - 2 * b, (y) => { c.translate(b / 2, b + y); c.rotate(-Math.PI / 2) }); run(H - 2 * b, (y) => { c.translate(W - b / 2, b + y); c.rotate(Math.PI / 2) })
  for (const [x, y] of [[b / 2, b / 2], [W - b / 2, b / 2], [b / 2, H - b / 2], [W - b / 2, H - b / 2]]) { fill(c, blob(x, y, b * 0.42), p.c1); for (let i = 0; i < 8; i++) fill(c, petal(x, y, (i / 8) * TAU, b * 0.38, b * 0.09), p.line); fill(c, blob(x, y, b * 0.09), p.c2) }
  for (const [o, w, col] of [[0, b * 0.09, p.ink], [b, b * 0.13, p.ink], [b, b * 0.05, p.line], [b * 1.16, b * 0.045, p.ink]]) { c.strokeStyle = col; c.lineWidth = w; c.strokeRect(o, o, W - 2 * o, H - 2 * o) }
}

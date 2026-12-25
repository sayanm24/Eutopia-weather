// The six foregrounds, painted in daylight colours on one canvas, with a second "mask" canvas:
// red = lamp or window light, green = how far into the haze, blue = mirror (water, wet road).
// Units: 1000 = picture height; x runs 0 … W. All art is original.
import { rng } from '../../recipe.js'

const P = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath() }

function kit(w, h, seed) {
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.scale(h / 1000, h / 1000); x.lineCap = 'round'; x.lineJoin = 'round'; return x }
  const a = mk()
  const m = mk()
  const W = (w / h) * 1000
  const r = rng(seed)
  // Draw a shape once in colour and once in the mask (haze by default).
  const k = {
    a, m, W, cx: W / 2, r, haze: 0,
    fill(path, colour, { glow = 0, water = 0, haze = k.haze } = {}) {
      a.fillStyle = colour
      m.fillStyle = `rgb(${glow * 255 | 0},${haze * 255 | 0},${water * 255 | 0})`
      if (Array.isArray(path)) { P(a, path); a.fill(); P(m, path); m.fill() } else { path(a); a.fill(); path(m); m.fill() }
    },
    line(path, colour, width, o = {}) {
      for (const [x, s] of [[a, colour], [m, `rgb(${(o.glow || 0) * 255 | 0},${(o.haze ?? k.haze) * 255 | 0},0)`]]) { x.strokeStyle = s; x.lineWidth = width; x.beginPath(); path(x); x.stroke() }
    },
    rect: (x, y, ww, hh, c, o) => k.fill([[x, y], [x + ww, y], [x + ww, y + hh], [x, y + hh]], c, o),
    // paint-like texture: soft strokes of a lighter and a darker tone, clipped to what is already painted
    dabs(x0, y0, x1, y1, n, colours, len = 26, th = 5, alpha = 0.35, tilt = 0) {
      a.save(); a.globalCompositeOperation = 'source-atop'; a.globalAlpha = alpha
      for (let i = 0; i < n; i++) { const x = r.range(x0, x1); const y = r.range(y0, y1); const t = tilt + r.range(-0.3, 0.3); const l = len * r.range(0.5, 1.4); a.strokeStyle = r.pick(colours); a.lineWidth = th * r.range(0.4, 1.3); a.beginPath(); a.moveTo(x, y); a.quadraticCurveTo(x + l * 0.5, y + t * l - th, x + l, y + t * l); a.stroke() }
      a.restore()
    },
    // light pooled on the ground or a wall
    pool(x, y, rx, ry, s) {
      m.save(); m.globalCompositeOperation = 'lighter'; m.translate(x, y); m.scale(1, ry / rx)
      const g = m.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(255,0,0,${s})`); g.addColorStop(0.5, `rgba(255,0,0,${s * 0.3})`); g.addColorStop(1, 'rgba(255,0,0,0)')
      m.fillStyle = g; m.fillRect(-rx, -rx, rx * 2, rx * 2); m.restore()
      m.save(); m.globalCompositeOperation = 'destination-over'; m.restore()
    },
    leafCloud(x, y, rx, ry, n, cols, o) {
      for (let i = 0; i < n; i++) { const t = i / n; const an = r.range(0, 6.28); const d = Math.sqrt(r()); const px = x + Math.cos(an) * d * rx; const py = y + Math.sin(an) * d * ry; const s = (rx * 0.16) * r.range(0.5, 1.2) * (1.15 - t * 0.6); const up = (y - py) / ry; const c = cols[Math.max(0, Math.min(cols.length - 1, Math.floor((up * 0.5 + 0.5) * cols.length * 0.8 + t * 1.6 + r.range(-0.6, 0.6))))]; k.fill((q) => { q.beginPath(); q.ellipse(px, py, s, s * 0.72, an, 0, 6.29) }, c, o) }
    },
    grass(y, n, hgt, cols, o) { for (let i = 0; i < n; i++) { const x = r.range(-10, W + 10); const l = hgt * r.range(0.4, 1.2); const b = r.range(-0.35, 0.5) * l; const yy = typeof y === 'function' ? y(x) : y; k.line((q) => { q.moveTo(x, yy + 6); q.quadraticCurveTo(x + b * 0.2, yy - l * 0.6, x + b, yy - l) }, r.pick(cols), r.range(1.4, 3.2), o) } },
  }
  return k
}

function house(k, x, base, w, h, col, roof, { side = 1, haze = 0, lit = 0.6 } = {}) {
  const { r } = k
  const o = { haze }
  k.rect(x, base - h, w, h, col, o)
  k.fill([[x + (side > 0 ? 0 : w), base - h], [x + (side > 0 ? 0 : w), base], [x + (side > 0 ? 0 : w) + side * w * 0.16, base], [x + (side > 0 ? 0 : w) + side * w * 0.16, base - h]], 'rgba(40,40,90,0.2)', o)
  const e = w * 0.09
  k.fill([[x - e, base - h + 5], [x + w + e, base - h + 5], [x + w - w * 0.1, base - h - h * 0.24], [x + w * 0.1, base - h - h * 0.24]], roof, o)
  for (let i = 0; i < 7; i++) k.line((q) => { const u = i / 6; q.moveTo(x - e + (w + 2 * e) * u, base - h + 4); q.lineTo(x + w * 0.1 + w * 0.8 * u, base - h - h * 0.24) }, 'rgba(30,25,60,0.22)', 2, o)
  k.rect(x - e, base - h + 2, w + 2 * e, 6, 'rgba(30,25,60,0.4)', o)
  const cols = Math.max(1, Math.round(w / 85))
  const rows = Math.max(1, Math.round(h / 125))
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const ww = (w / cols) * 0.5; const wh = Math.min(62, (h / rows) * 0.42)
    const wx = x + (w / cols) * (i + 0.25); const wy = base - h + (h / rows) * (j + 0.26)
    const on = r() < lit
    k.rect(wx - 3, wy - 3, ww + 6, wh + 6, '#efe7da', o)
    k.rect(wx, wy, ww, wh, on ? '#ffd58a' : '#6f8fae', { haze, glow: on ? 0.92 : 0 })
    k.rect(wx + ww / 2 - 1.5, wy, 3, wh, '#efe7da', o)
    k.rect(wx, wy + wh * 0.45, ww, 3, '#efe7da', o)
    if (on) k.pool(wx + ww / 2, wy + wh / 2, ww * 1.5, wh * 1.3, 0.3)
    k.rect(wx - 5, wy + wh + 3, ww + 10, 5, 'rgba(40,35,70,0.3)', o)
  }
}

function pole(k, x, base, h, lean, { lamp = true, haze = 0, s = 1 } = {}) {
  const o = { haze }
  k.line((q) => { q.moveTo(x, base); q.lineTo(x + lean, base - h) }, '#4a4560', 9 * s, o)
  for (const [u, w] of [[0.95, 64], [0.87, 48]]) k.line((q) => { q.moveTo(x + lean * u - w * s, base - h * u); q.lineTo(x + lean * u + w * s, base - h * u) }, '#4a4560', 5 * s, o)
  k.rect(x + lean * 0.8 - 11 * s, base - h * 0.82, 22 * s, 34 * s, '#6c6a86', o)
  if (lamp) {
    const lx = x + lean * 0.6 + 44 * s; const ly = base - h * 0.63
    k.line((q) => { q.moveTo(x + lean * 0.6, ly + 10); q.quadraticCurveTo(x + 20 * s, ly - 10, lx, ly - 2) }, '#4a4560', 4 * s, o)
    k.fill((q) => { q.beginPath(); q.ellipse(lx, ly + 5, 13 * s, 6 * s, 0, 0, 6.29) }, '#fff0c4', { haze, glow: 1 })
    k.pool(lx, ly + 8, 90 * s, 90 * s, 0.55)
    k.pool(lx, base + 4, 170 * s, 34 * s, 0.5)
  }
  return [[x + lean * 0.95 - 60 * s, base - h * 0.95 - 4], [x + lean * 0.95 + 60 * s, base - h * 0.95 - 4], [x + lean * 0.87 - 44 * s, base - h * 0.87 - 4]]
}
const wire = (k, a, b, sag, haze = 0) => k.line((q) => { q.moveTo(...a); q.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag, ...b) }, '#3d3a55', 1.8, { haze })

function farHills(k, y, amp, cols) {
  cols.forEach((c, i) => {
    const s = k.r.range(0, 100)
    const pts = [[-20, 1010]]
    for (let x = -20; x <= k.W + 20; x += 8) pts.push([x, y + i * amp * 0.42 - amp * (0.5 + 0.5 * Math.sin(x * 0.0046 + s)) * (0.6 + 0.4 * Math.sin(x * 0.011 + s * 2)) - 3 * Math.sin(x * 0.09 + s)])
    pts.push([k.W + 20, 1010])
    k.fill(pts, c, { haze: 0.78 - i * (0.5 / cols.length) })
  })
}

const SCENES = {
  lane(k) {
    const { W, cx, r } = k
    const vy = 690
    farHills(k, 680, 60, ['#8fb0c9', '#7ba39f'])
    const van = cx + r.range(-30, 30)
    // houses step away towards the end of the lane
    for (let i = 5; i >= 0; i--) {
      const d = Math.pow(0.66, 5 - i)
      const s = 1 / (1 + (5 - i) * 0.62)
      for (const side of [-1, 1]) {
        const edge = van + side * (60 + 430 * s * s + 40 * s)
        const w = 250 * s * r.range(0.85, 1.15)
        const h = 330 * s * r.range(0.72, 1.12)
        const x = side < 0 ? edge - w : edge
        if (x > W + 30 || x + w < -30) continue
        house(k, x, vy + 250 * s * s + 12 * s, w, h, r.pick(['#f1dfc4', '#e9c9b1', '#cfdbe0', '#f4ecd9', '#dcc9d8']), r.pick(['#5a6b94', '#a5564f', '#4c7a7c', '#7c5a86']), { side: -side, haze: 0.42 * (1 - s), lit: 0.62 })
        if (i % 2) k.leafCloud(side < 0 ? x + w + 12 * s : x - 12 * s, vy + 240 * s * s - 26 * s, 52 * s, 46 * s, 60, ['#2f6250', '#3f7f5a', '#66a566', '#9ccb74'], { haze: 0.4 * (1 - s) })
      }
      void d
    }
    // the road, still damp enough to hold the sky
    k.fill([[van - 40, vy + 2], [van + 40, vy + 2], [cx + 430, 1010], [cx - 430, 1010]], '#8b8ba3', { water: 0.34 })
    k.dabs(cx - 400, 720, cx + 400, 1000, 260, ['#a3a2b8', '#74748f', '#9891b0'], 60, 4, 0.3)
    k.fill([[cx - 430, 1010], [cx - 390, 1010], [van - 36, vy + 2], [van - 42, vy + 2]], '#d9d4d4')
    k.fill([[cx + 430, 1010], [cx + 390, 1010], [van + 36, vy + 2], [van + 42, vy + 2]], '#d9d4d4')
    for (let i = 0; i < 6; i++) { const u = i / 6; const y = vy + 14 + 300 * u * u; const t = 4 + 17 * u * u; k.fill([[cx - 2 - 5 * u, y], [cx + 2 + 5 * u, y], [cx + 3 + 7 * u, y + t], [cx - 3 - 7 * u, y + t]], '#f4f1e8') }
    let prev = null
    for (const [s, side] of [[0.3, 1], [0.48, 1], [0.95, 1]]) { const p = pole(k, van + side * (40 + 260 * s), vy + 190 * s * s + 30 * s, 520 * s + 60, 6, { s: 0.35 + s * 0.75, haze: 0.35 * (1 - s) }); if (prev) p.forEach((q, i) => wire(k, prev[i], q, 26 + 30 * s, 0.1)); prev = p }
    prev.forEach((q, i) => wire(k, q, [W + 60, q[1] - 150 + i * 22], 30))
    pole(k, van - 210, vy + 105, 400, -5, { s: 0.72, haze: 0.12 }).forEach((q, i) => { wire(k, q, [-30, q[1] - 60 + i * 20], 26) })
  },
  hill(k) {
    const { W, cx, r } = k
    farHills(k, 770, 90, ['#9cc0d8', '#86b3ba', '#6fa38f'])
    const top = (x) => 830 - 115 * Math.exp(-(((x - cx - W * 0.12) / (W * 0.42 + 90)) ** 2)) + 6 * Math.sin(x * 0.02)
    const hill = [[-10, 1010]]
    for (let x = -10; x <= W + 10; x += 6) hill.push([x, top(x)])
    hill.push([W + 10, 1010])
    k.fill(hill, '#6fae5c')
    k.dabs(0, 720, W, 1000, 900, ['#8cc766', '#4f8f4f', '#a9d873', '#3f7d4c'], 34, 7, 0.4, -0.12)
    // a path up to the tree
    const tx = cx + W * 0.12
    const ty = top(tx) + 4
    k.fill((q) => { q.beginPath(); q.moveTo(cx - 150, 1010); q.bezierCurveTo(cx - 40, 930, tx + 120, 880, tx + 14, ty + 12); q.lineTo(tx + 26, ty + 12); q.bezierCurveTo(tx + 170, 890, cx + 60, 940, cx + 20, 1010); q.closePath() }, '#e3cfa2')
    const D = ['#234a45', '#2f6a4e', '#4a8f57', '#79b95f', '#b4dd7a']
    const branch = (x, y, a, l, w) => { const x2 = x + Math.cos(a) * l; const y2 = y + Math.sin(a) * l; k.line((q) => { q.moveTo(x, y); q.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 6, y + Math.sin(a) * l * 0.5, x2, y2) }, '#5b4350', w); if (w > 5) { const n = r() < 0.5 ? 2 : 3; for (let i = 0; i < n; i++) branch(x2, y2, a + r.range(-0.75, 0.75), l * r.range(0.62, 0.8), w * 0.62) } }
    k.fill([[tx - 19, ty + 8], [tx - 11, ty - 110], [tx + 12, ty - 110], [tx + 24, ty + 8]], '#5b4350')
    branch(tx - 3, ty - 100, -1.9, 82, 17); branch(tx + 5, ty - 100, -1.15, 82, 17)
    for (const [dx, dy, rx, ry, n] of [[0, -240, 165, 100, 190], [-105, -190, 105, 66, 120], [112, -185, 100, 62, 120], [10, -300, 100, 60, 120]]) k.leafCloud(tx + dx, ty + dy, rx, ry, n, D)
    // bench, and a swing that nobody is on
    k.line((q) => { q.moveTo(tx - 92, ty - 160); q.lineTo(tx - 92, ty - 34); q.moveTo(tx - 58, ty - 160); q.lineTo(tx - 58, ty - 34) }, '#6b5866', 2)
    k.rect(tx - 97, ty - 36, 44, 6, '#8c6650')
    k.rect(tx + 70, ty - 16, 74, 6, '#8c5f4a'); k.rect(tx + 70, ty - 34, 74, 6, '#8c5f4a'); k.rect(tx + 76, ty - 16, 5, 26, '#4a4050'); k.rect(tx + 133, ty - 16, 5, 26, '#4a4050')
    k.grass(1000, 420, 74, ['#3f7d4c', '#5fa257', '#9ccf6c', '#2f6a4e'])
    for (let i = 0; i < 130; i++) { const x = r.range(0, W); const y = r.range(905, 995); const s = r.range(2.4, 6) * ((y - 850) / 120); k.fill((q) => { q.beginPath(); q.arc(x, y - 22, s, 0, 6.29) }, r.pick(['#ffffff', '#ffd6e4', '#fff0a8', '#ff9fb5', '#c7d6ff'])) }
  },
  coast(k) {
    const { W, cx, r } = k
    const sea = 690
    k.rect(-10, sea, W + 20, 330, '#3f9fc4', { water: 0.9, haze: 0.25 })
    // headland and lighthouse
    const hx = cx + W * 0.24
    k.fill((q) => { q.beginPath(); q.moveTo(hx - 150, sea + 6); q.bezierCurveTo(hx - 90, sea - 40, hx - 30, sea - 66, hx + 40, sea - 74); q.bezierCurveTo(hx + 160, sea - 96, W + 20, sea - 130, W + 20, sea - 120); q.lineTo(W + 20, sea + 10); q.closePath() }, '#5f9a72', { haze: 0.4 })
    k.dabs(hx - 120, sea - 110, W, sea, 160, ['#7fb87c', '#4a8068'], 24, 5, 0.4)
    k.fill([[hx + 6, sea - 72], [hx + 12, sea - 178], [hx + 34, sea - 178], [hx + 42, sea - 74]], '#ded6d4', { haze: 0.12 })
    k.fill([[hx + 25, sea - 73], [hx + 25, sea - 178], [hx + 34, sea - 178], [hx + 42, sea - 74]], '#a99fb4', { haze: 0.12 })
    for (const y of [sea - 100, sea - 140]) k.rect(hx + 8, y, 33, 13, '#cf4f4c', { haze: 0.1 })
    k.rect(hx + 11, sea - 197, 25, 20, '#ffe9a6', { glow: 1, haze: 0.2 }); k.fill([[hx + 7, sea - 197], [hx + 40, sea - 197], [hx + 23, sea - 216]], '#c4524f', { haze: 0.3 }); k.pool(hx + 23, sea - 187, 120, 90, 0.7)
    // the road curves along the sea wall
    k.fill((q) => { q.beginPath(); q.moveTo(-10, 850); q.bezierCurveTo(W * 0.35, 838, W * 0.75, 800, W + 10, 742); q.lineTo(W + 10, 1010); q.lineTo(-10, 1010); q.closePath() }, '#cfc6bd')
    k.fill((q) => { q.beginPath(); q.moveTo(-10, 878); q.bezierCurveTo(W * 0.35, 864, W * 0.78, 826, W + 10, 768); q.lineTo(W + 10, 1010); q.lineTo(-10, 1010); q.closePath() }, '#7f8199', { water: 0.22 })
    k.dabs(0, 800, W, 1000, 260, ['#8f91a8', '#6c6e88', '#9f99ae'], 70, 5, 0.3, -0.1)
    k.line((q) => { q.moveTo(-10, 958); q.bezierCurveTo(W * 0.4, 942, W * 0.82, 896, W + 10, 850) }, '#f6efdc', 6)
    const rail = (u) => { const a = (1 - u) ** 3; const b = 3 * u * (1 - u) ** 2; const c = 3 * u * u * (1 - u); const d = u ** 3; return [-10 * a + W * 0.35 * b + W * 0.75 * c + (W + 10) * d, 850 * a + 838 * b + 800 * c + 742 * d] }
    for (let i = 0; i <= 26; i++) { const [x, y] = rail(i / 26); const s = 1.15 - (i / 26) * 0.5; k.rect(x - 2.5 * s, y - 40 * s, 5 * s, 44 * s, '#fbf7ee') }
    for (const h of [38, 21]) k.line((q) => { for (let i = 0; i <= 40; i++) { const u = i / 40; const [x, y] = rail(u); const s = 1.15 - u * 0.5; if (i) q.lineTo(x, y - h * s); else q.moveTo(x, y - h * s) } }, '#fbf7ee', 5)
    const p = pole(k, W * 0.2, 868, 430, 4, { s: 0.95 })
    const p2 = pole(k, W * 0.86, 796, 250, 3, { s: 0.55, haze: 0.1 })
    p.forEach((q, i) => { wire(k, q, p2[i], 36); wire(k, q, [-40, q[1] - 80], 20) })
    k.leafCloud(-8, 906, 90, 52, 90, ['#2f6250', '#3f7f5a', '#66a566', '#9ccb74'])
    for (let i = 0; i < 26; i++) k.fill((q) => { q.beginPath(); q.arc(r.range(-10, 78), r.range(866, 930), r.range(3, 6), 0, 6.29) }, r.pick(['#ff8fa8', '#ffd3dd', '#ffffff']))
  },
  rooftops(k) {
    const { W, r } = k
    farHills(k, 730, 40, ['#93aecb'])
    for (let L = 0; L < 4; L++) {
      const haze = 0.62 - L * 0.17
      let x = -40 - r.range(0, 60)
      const base = 740 + L * 74
      while (x < W + 40) {
        const w = r.range(70, 150) * (0.55 + L * 0.28)
        const h = r.range(40, 150) * (0.6 + L * 0.22)
        const col = r.pick(['#e8d3b7', '#d9a58c', '#c9d4d6', '#efe1c9', '#b8c4d8', '#e2b9a2'])
        k.rect(x, base - h, w, h + 330, col, { haze })
        k.rect(x + w * 0.78, base - h, w * 0.22, h + 330, 'rgba(45,40,95,0.25)', { haze })
        k.rect(x - 3, base - h - 7, w + 6, 9, '#f6efe2', { haze })
        const n = Math.max(2, Math.round(w / 34))
        for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const on = r() < 0.4; const ww = (w / n) * 0.42; k.rect(x + (w / n) * (i + 0.3), base - h + 18 + j * 42, ww, 22, on ? '#ffcf7d' : '#64809f', { haze, glow: on ? 0.85 : 0 }) }
        const t = r()
        if (t < 0.42) { const tw = w * 0.26; const tx = x + w * r.range(0.1, 0.6); k.rect(tx + 3, base - h - 26, 4, 22, '#59536e', { haze }); k.rect(tx + tw - 7, base - h - 26, 4, 22, '#59536e', { haze }); k.fill((q) => { q.beginPath(); q.moveTo(tx, base - h - 24); q.lineTo(tx, base - h - 24 - tw * 0.8); q.quadraticCurveTo(tx + tw / 2, base - h - 34 - tw * 0.95, tx + tw, base - h - 24 - tw * 0.8); q.lineTo(tx + tw, base - h - 24); q.closePath() }, r.pick(['#3b4a6b', '#4a7aa0', '#e7e2d6']), { haze }) } else if (t < 0.72) { const ax = x + w * 0.5; k.line((q) => { q.moveTo(ax, base - h); q.lineTo(ax, base - h - 62); for (let i = 0; i < 4; i++) { q.moveTo(ax - 17 + i * 3, base - h - 58 + i * 9); q.lineTo(ax + 17 - i * 3, base - h - 58 + i * 9) } }, '#4a4560', 2.4, { haze }) }
        x += w + r.range(-4, 14)
      }
    }
    // our own terrace: parapet, plants, washing on the line, string lights, a cat looking out
    k.rect(-10, 926, W + 20, 90, '#e9d9c4'); k.rect(-10, 918, W + 20, 13, '#fbf3e4'); k.dabs(0, 930, W, 1000, 130, ['#d5bfa5', '#f5e8d5'], 60, 8, 0.4)
    const py = 640
    for (const x of [W * 0.06, W * 0.94]) k.line((q) => { q.moveTo(x, 930); q.lineTo(x, py) }, '#59495c', 7)
    const line = (u) => [W * 0.06 + W * 0.88 * u, py + 6 + 74 * 4 * u * (1 - u) * 0.5]
    k.line((q) => { for (let i = 0; i <= 24; i++) q[i ? 'lineTo' : 'moveTo'](...line(i / 24)) }, '#40384e', 2)
    for (let i = 1; i < 16; i++) { const [x, y] = line(i / 16); k.fill((q) => { q.beginPath(); q.ellipse(x, y + 9, 5, 7, 0, 0, 6.29) }, '#ffe7a8', { glow: 1 }); k.pool(x, y + 9, 34, 34, 0.42) }
    const wash = [['#ffffff', 40, 74], ['#f08a86', 34, 52], ['#8ec5d8', 44, 60], ['#f7cf72', 32, 48]]
    const y0 = 770
    k.line((q) => { q.moveTo(W * 0.06, y0 - 6); q.quadraticCurveTo(W * 0.3, y0 + 24, W * 0.54, y0 - 2) }, '#40384e', 2)
    wash.forEach(([c, w, h], i) => { const x = W * 0.12 + i * W * 0.1; k.fill((q) => { q.beginPath(); q.moveTo(x, y0 + 8); q.lineTo(x + w * 0.9, y0 + 11); q.quadraticCurveTo(x + w * 1.08, y0 + h * 0.6, x + w * 0.96, y0 + h); q.quadraticCurveTo(x + w * 0.5, y0 + h - 7, x + 3, y0 + h + 2); q.closePath() }, c) })
    const cx = W * 0.7; const cy = 920
    k.fill((q) => { q.beginPath(); q.moveTo(cx - 21, cy); q.bezierCurveTo(cx - 25, cy - 34, cx - 13, cy - 45, cx - 11, cy - 54); q.lineTo(cx - 13, cy - 77); q.lineTo(cx - 3, cy - 67); q.lineTo(cx + 5, cy - 67); q.lineTo(cx + 14, cy - 77); q.lineTo(cx + 13, cy - 54); q.bezierCurveTo(cx + 15, cy - 42, cx + 24, cy - 30, cx + 20, cy); q.closePath() }, '#2f2b42')
    k.line((q) => { q.moveTo(cx + 17, cy - 3); q.bezierCurveTo(cx + 48, cy - 2, cx + 44, cy + 30, cx + 34, cy + 40) }, '#2f2b42', 7)
    for (const [x, s] of [[W * 0.86, 1], [W * 0.18, 0.8]]) { k.fill([[x - 22 * s, 882], [x + 22 * s, 882], [x + 16 * s, 920], [x - 16 * s, 920]], '#c7694f'); k.leafCloud(x, 858, 40 * s, 34 * s, 46, ['#2f6250', '#3f7f5a', '#66a566', '#9ccb74']) }
  },
  train(k) {
    const { W, cx, r } = k
    const y = 716
    farHills(k, 706, 54, ['#a4b9d6', '#8fa9c6'])
    // still, ankle-deep water to the horizon, and rails that run just under it
    k.rect(-10, y, W + 20, 300, '#6aa0c2', { water: 1, haze: 0.2 })
    const ty = y + 8
    k.rect(-10, ty - 3, W + 20, 6, '#5a5472', { haze: 0.12 })
    const cars = Math.ceil(W / 330) + 1
    const x0 = cx - 235
    for (let i = 0; i < 2; i++) {
      const x = x0 + i * 242
      k.fill((q) => { q.beginPath(); q.roundRect(x, ty - 86, 236, 76, 9) }, '#f3ead9', { haze: 0.06 })
      k.rect(x, ty - 32, 236, 15, '#d8665c', { haze: 0.06 }); k.rect(x + 4, ty - 90, 228, 7, '#8a8aa6', { haze: 0.06 })
      for (let j = 0; j < 6; j++) { const d = j === 1 || j === 4; k.rect(x + 13 + j * 37, ty - (d ? 72 : 70), 26, d ? 52 : 30, '#ffdf9a', { glow: 1, haze: 0 }); if (!d && r() < 0.4) k.fill((q) => { q.beginPath(); q.arc(x + 26 + j * 37, ty - 50, 5.4, 0, 6.29); q.rect(x + 19 + j * 37, ty - 45, 14, 6) }, '#5b4a62', { glow: 0.1 }) }
      k.pool(x + 118, ty - 54, 170, 60, 0.32)
      for (const wx of [32, 62, 174, 204]) k.fill((q) => { q.beginPath(); q.arc(x + wx, ty - 7, 9, 0, 6.29) }, '#3f3a55')
    }
    void cars
    const px = [cx - W * 0.42, cx + W * 0.36, cx + W * 0.6, cx - W * 0.75]
    let prev = null
    px.sort((a, b) => a - b).forEach((x) => { k.line((q) => { q.moveTo(x, ty); q.lineTo(x, ty - 168); q.moveTo(x, ty - 150); q.lineTo(x + 46, ty - 150); q.moveTo(x, ty - 126); q.lineTo(x + 40, ty - 150) }, '#4a4560', 4.5, { haze: 0.1 }); const p = [x + 40, ty - 148]; if (prev) { wire(k, prev, p, 16); wire(k, [prev[0], prev[1] + 32], [p[0], p[1] + 32], 6) } prev = p })
    // a small platform with one lamp
    const sx = cx + W * 0.5 - 150
    k.rect(sx, 822, 250, 15, '#cbb9a4'); for (let i = 0; i < 4; i++) k.rect(sx + 14 + i * 60, 836, 9, 46, '#5e4c58')
    k.rect(sx + 34, 742, 6, 82, '#4a4560'); k.fill([[sx + 20, 744], [sx + 54, 744], [sx + 45, 728], [sx + 29, 728]], '#4a4560'); k.fill((q) => { q.beginPath(); q.arc(sx + 37, 750, 8, 0, 6.29) }, '#fff0c4', { glow: 1 }); k.pool(sx + 37, 756, 110, 96, 0.6)
    k.rect(sx + 78, 798, 62, 6, '#8c5f4a'); k.rect(sx + 84, 803, 5, 20, '#4a4050'); k.rect(sx + 130, 803, 5, 20, '#4a4050')
    k.grass(1004, 90, 130, ['#4d6f7a', '#6f9a86', '#a9c79a'])
  },
  bridge(k) {
    const { W, cx, r } = k
    farHills(k, 640, 90, ['#9db9d2', '#7ea2b0'])
    const y = 762
    for (const s of [-1, 1]) { k.leafCloud(cx + s * (W * 0.36 + 60), 690, 200, 120, 170, ['#234a45', '#2f6a4e', '#4a8f57', '#79b95f'], { haze: 0.28 }) }
    k.rect(-10, y, W + 20, 260, '#4f8fa8', { water: 1, haze: 0.05 })
    // banks
    for (const s of [-1, 1]) k.fill((q) => { q.beginPath(); const e = s < 0 ? -10 : W + 10; q.moveTo(e, 700); q.bezierCurveTo(cx + s * W * 0.42, 712, cx + s * 210, 742, cx + s * 175, y + 6); q.lineTo(e, y + 34); q.closePath() }, '#5b8f5f', { haze: 0.1 })
    // the arch
    const arch = (x, h, t) => y - 14 - h * (1 - ((x - cx) / 215) ** 2) - t
    const deck = []; for (let i = 0; i <= 40; i++) deck.push([cx - 215 + i * 10.75, arch(cx - 215 + i * 10.75, 92, 0)])
    k.fill([...deck, ...deck.slice().reverse().map(([x, yy]) => [x, yy + 17])], '#b5483f')
    for (let i = 0; i <= 10; i++) { const x = cx - 205 + i * 41; const yy = arch(x, 92, 0); k.rect(x - 4, yy - 48, 8, 50, '#c9574a'); k.fill((q) => { q.beginPath(); q.arc(x, yy - 51, 6, 0, 6.29) }, '#e8b45e') }
    for (const t of [44, 24]) k.line((q) => deck.forEach(([x, yy], i) => q[i ? 'lineTo' : 'moveTo'](x, yy - t)), '#c9574a', 6)
    for (const x of [cx - 120, cx - 40, cx + 40, cx + 120]) k.fill([[x - 6, arch(x, 92, 0) + 14], [x + 6, arch(x, 92, 0) + 14], [x + 7, y + 14], [x - 7, y + 14]], '#8d3a37')
    // paper lanterns along a line overhead
    const ly = (u) => 566 + 120 * 4 * u * (1 - u) * 0.6
    k.line((q) => { for (let i = 0; i <= 30; i++) q[i ? 'lineTo' : 'moveTo'](W * (i / 30), ly(i / 30)) }, '#40384e', 2)
    const n = Math.max(5, Math.round(W / 82))
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; const x = W * u; const yy = ly(u) + 26; const c = r.pick(['#ff9d5c', '#ff7a66', '#ffcf6e', '#f5a3b5']); k.fill((q) => { q.beginPath(); q.ellipse(x, yy, 15, 19, 0, 0, 6.29) }, c, { glow: 0.95 }); k.rect(x - 7, yy - 21, 14, 4, '#5b3a3f'); k.rect(x - 7, yy + 17, 14, 4, '#5b3a3f'); k.line((q) => { q.moveTo(x, yy + 21); q.lineTo(x, yy + 33) }, '#d9615c', 2); k.pool(x, yy, 76, 76, 0.42) }
    // lights set afloat
    for (let i = 0; i < 9; i++) { const yy = r.range(y + 40, 965); const s = (yy - y) / 160 + 0.4; const x = cx + r.range(-1, 1) * W * 0.44; k.rect(x - 9 * s, yy - 13 * s, 18 * s, 14 * s, '#ffc46b', { glow: 0.95 }); k.fill([[x - 13 * s, yy], [x + 13 * s, yy], [x + 9 * s, yy + 5 * s], [x - 9 * s, yy + 5 * s]], '#7c4a3f'); k.pool(x, yy, 60 * s, 40 * s, 0.4) }
    for (const s of [-1, 1]) { const x0 = cx + s * (W * 0.5 - 14); for (let i = 0; i < 15; i++) { const a = r.range(0.2, 1); const L = r.range(130, 300); k.line((q) => { q.moveTo(x0 + s * 30, 330 + i * 6); q.quadraticCurveTo(x0 - s * 60 * a, 330 + L * 0.3, x0 - s * 78 * a, 340 + L) }, r.pick(['#3f7f5a', '#5a9a5f', '#86b96a']), 4) } }
  },
}

export function paintScene(id, w, h, seed) {
  const k = kit(w, h, seed)
  k.m.fillStyle = '#000'
  SCENES[id](k)
  return { art: k.a.canvas, mask: k.m.canvas }
}
/** Height of the water line in each scene (0 bottom … 1 top); the sky is mirrored below it. */
export const LEVEL = { lane: 0.31, hill: 0.2, coast: 0.31, rooftops: 0.24, train: 0.284, bridge: 0.238 }

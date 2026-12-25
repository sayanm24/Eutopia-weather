// Paints a strip of cloud towers. The strip stores shape, not colour: red = lit from the left, green = lit from the
// right, blue = height within the cloud, alpha = cover. The shader mixes those into the light of any hour.
import { rng } from '../../recipe.js'

const blank = (w, h) => { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c }

export function cloudSheet(seed, { w = 1024, h = 512, towers = 5, size = 1, flat = 0.86, k: detail = 1 }) {
  const r = rng(seed)
  const layers = ['l', 'r', 'h'].map(() => { return blank(w, h).getContext('2d', { willReadFrequently: true }) })
  const puff = (x, y, rad, k) => {
    for (const ox of [-w, 0, w]) { // wraps, so the strip can drift for ever
      if (x + ox < -rad || x + ox > w + rad) continue
      layers.forEach((c, i) => {
        const dx = i === 0 ? -0.42 : i === 1 ? 0.42 : 0
        const g = c.createRadialGradient(x + ox + dx * rad, y - rad * 0.5, rad * 0.08, x + ox + dx * rad * 0.3, y - rad * 0.1, rad * 1.18)
        const v = (a) => { const n = Math.round(255 * Math.max(0, Math.min(1, a))); return `rgb(${n},${n},${n})` }
        if (i < 2) { g.addColorStop(0, v(1)); g.addColorStop(0.45, v(0.8 + k * 0.1)); g.addColorStop(0.78, v(0.52)); g.addColorStop(1, v(0.34)) } else { const b = 1 - y / (h * flat); g.addColorStop(0, v(b + 0.12)); g.addColorStop(1, v(b - 0.1)) }
        c.fillStyle = g
        c.beginPath()
        c.arc(x + ox, y, rad, 0, 6.2832)
        c.fill()
      })
    }
  }
  const base = h * flat
  for (let i = 0; i < towers; i++) {
    const cx = ((i + r.range(0.2, 0.8)) / towers) * w
    const W = w * r.range(0.07, 0.17) * size
    const T = h * r.range(0.24, 0.72) * size
    const puffs = []
    for (let n = 0; n < 130; n++) {
      const u = r() // 0 base … 1 top
      const wide = W * (1 - Math.pow(u, 1.7) * 0.72) * (1 + 0.28 * Math.sin(u * 9 + i * 2))
      const x = cx + (r() + r() - 1) * wide + Math.sin(u * 3 + i) * W * 0.22
      const y = base - u * T
      const rad = (h * 0.024 + h * 0.085 * Math.pow(1 - u, 0.6) * r() + h * 0.034 * r()) * (0.75 + size * 0.3)
      puffs.push([x, Math.min(y, base - rad * 0.35), rad, r()])
    }
    // Back to front: high and large first, then smaller curls on the lit crown.
    puffs.sort((a, b) => b[2] - a[2] + (a[1] - b[1]) * 0.12)
    puffs.forEach((p) => puff(...p))
    for (let n = 0; n < 46; n++) {
      const a = r.range(-Math.PI, 0)
      const u = r.range(0.25, 1)
      puff(cx + Math.cos(a) * W * (1.05 - u * 0.6) + Math.sin(u * 3 + i) * W * 0.22, base - u * T + Math.sin(a) * h * 0.03, h * r.range(0.007, 0.022), r())
    }
  }
  const [L, R, H] = layers.map((c) => c.getImageData(0, 0, w, h).data)
  const out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    // Undersides are level and dissolve, as real cumulus do.
    const fade = Math.max(0, Math.min(1, (base - y) / (h * 0.05)))
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const wob = 0.5 + 0.5 * Math.sin(x * 0.045 * detail + Math.sin(x * 0.017 * detail) * 4)
      out[i] = L[i]; out[i + 1] = R[i]; out[i + 2] = H[i]
      out[i + 3] = L[i + 3] * Math.max(0, Math.min(1, fade * (0.6 + wob * 1.4)))
    }
  }
  return { w, h, data: out }
}

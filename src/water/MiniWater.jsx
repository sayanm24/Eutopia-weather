// A quiet strip of the same water behind the mini player: one line of water that rises with the beat and settles by itself.
import { useEffect, useRef } from 'react'
import { onBeat } from '../music/beatClock.js'
import { lampColours } from './director.js'

export default function MiniWater({ mode, seed, playing }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current; const g = c.getContext('2d'); const N = 72; const h = new Float32Array(N); const v = new Float32Array(N); let raf = 0; let last = 0; let t = 0; let quiet = 0
    const size = () => { const r = c.getBoundingClientRect(); c.width = Math.round(r.width * 1.5); c.height = Math.round(r.height * 1.5) }
    size()
    const col = lampColours(mode, seed).map((x) => x.map((q) => Math.round(255 * Math.min(1, q * 0.72) ** (1 / 2.2))))
    const paint = () => {
      const { width: W, height: H } = c; const y0 = H * 0.5; g.clearRect(0, 0, W, H)
      const wash = g.createLinearGradient(0, 0, W, 0); col.forEach((x, i) => wash.addColorStop(i / (col.length - 1), `rgba(${x.join(',')},.55)`))
      const line = (off, amp) => { g.beginPath(); for (let i = 0; i < N; i++) { const y = y0 + off - h[i] * amp + Math.sin(i * 0.35 + t * 1.1 + off) * 1.3; if (i) g.lineTo((i / (N - 1)) * W, y); else g.moveTo(0, y) } }
      line(0, 1); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fillStyle = wash; g.fill()
      const deep = g.createLinearGradient(0, y0 - 8, 0, H); deep.addColorStop(0, 'rgba(3,7,18,0)'); deep.addColorStop(1, 'rgba(3,7,18,.75)'); g.fillStyle = deep; g.fill()
      line(0, 1); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.4; g.stroke(); line(H * 0.17, 0.5); g.strokeStyle = 'rgba(255,255,255,.13)'; g.stroke()
    }
    const frame = (ms) => {
      raf = 0; if (document.hidden) return
      if (ms - last > 30) {
        last = ms; t += 1 / 30
        for (let k = 0; k < 2; k++) { for (let i = 0; i < N; i++) { const a = h[Math.max(0, i - 1)]; const b = h[Math.min(N - 1, i + 1)]; v[i] = (v[i] + (a + b - 2 * h[i]) * 0.22 - h[i] * 0.006) * 0.985 } for (let i = 0; i < N; i++) h[i] += v[i] }
        let e = 0; for (let i = 0; i < N; i++) e += Math.abs(v[i]); quiet = e < 0.05 && !playing ? quiet + 1 : 0
        paint()
      }
      if (quiet < 20) raf = requestAnimationFrame(frame)
    }
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame) }
    const off = onBeat(({ n, sharp }) => { if (!playing) return; const at = 6 + ((n * 23) % (N - 12)); for (let i = -4; i <= 4; i++) v[at + i] += (sharp ? 3.4 : 2) * Math.exp(-i * i * 0.18); wake() })
    const ro = new ResizeObserver(() => { size(); wake() }); ro.observe(c); document.addEventListener('visibilitychange', wake); wake()
    return () => { cancelAnimationFrame(raf); off(); ro.disconnect(); document.removeEventListener('visibilitychange', wake) }
  }, [mode, seed, playing])
  return <canvas ref={ref} className="mini-water" aria-hidden="true" />
}

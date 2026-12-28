// The water show for phones with little memory (Android 9, 2 GB): real footage of the full show, filmed beforehand
//, kept in step with the song, with live ripples on top for the beat and the finger.
// film = false (Android app, only after the live water failed again and again): a still pool, moved by the ripples alone.
import { useEffect, useRef, useState } from 'react'
import { clock, onBeat } from '../music/beatClock.js'
import { lampColours } from './director.js'

const TONE = { chill: 'cool', sad: 'cool', dreamy: 'violet', romantic: 'violet', party: 'violet', happy: 'warm', epic: 'warm', rage: 'warm', devotional: 'warm' }
const LONG = 4 // every film is 8 beats at 120 beats a minute

export default function LiteWater({ film: films = true, scene, mode, playing }) {
  const show = useRef(null); const pool = useRef(null); const top = useRef(null)
  const [ok, setOk] = useState(false)
  const [wide, setWide] = useState(() => window.innerWidth > window.innerHeight * 1.05) // a weak laptop gets the film shot for its own shape
  useEffect(() => { const box = top.current.parentElement; const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width > e.contentRect.height * 1.05)); ro.observe(box); return () => ro.disconnect() }, [])
  const tone = TONE[mode] || 'cool'; const cut = films && wide && scene !== 'ink' ? '-w' : ''
  const still = scene === 'ink' ? `calm-${tone}` : `calm-${scene}${cut}` // the same place at rest: no rain, no jets, no falling water
  // The show keeps moving after the music stops until the calm pool has taken over: never a frozen picture.
  useEffect(() => {
    if (!films) return undefined
    const v = show.current; let off = 0
    if (playing) v.play().catch(() => {}); else off = setTimeout(() => v.pause(), 1600)
    pool.current.play().catch(() => {})
    if (!playing) return () => clearTimeout(off)
    const id = setInterval(() => {
      if (!v.duration || document.hidden || !clock.running) return
      const want = (((clock.indexAt(clock.position()) / 8) % 1) + 1) % 1 * LONG
      let d = want - v.currentTime; if (d > LONG / 2) d -= LONG; if (d < -LONG / 2) d += LONG
      const rate = Math.min(1.9, Math.max(0.5, clock.bpm / 120))
      if (clock.sharp && Math.abs(d) > 0.45) v.currentTime = want
      v.playbackRate = clock.sharp ? Math.min(2, Math.max(0.4, rate + d * 0.6)) : Math.min(1, rate)
    }, 400)
    return () => clearInterval(id)
  }, [films, playing, scene, tone, cut])

  useEffect(() => {
    const c = top.current; const g = c.getContext('2d'); let rings = []; let raf = 0; let last = 0
    const col = lampColours(mode, 1).map((x) => x.map((q) => Math.round(255 * Math.min(1, q + 0.25) ** 0.45)).join(','))
    const size = () => { const r = c.getBoundingClientRect(); c.width = Math.round(r.width); c.height = Math.round(r.height) }
    size()
    const frame = (ms) => {
      raf = 0; if (document.hidden) { rings = []; return }
      if (ms - last > 32) {
        const dt = Math.min(0.1, last ? (ms - last) / 1000 : 0.033); last = ms; g.clearRect(0, 0, c.width, c.height)
        rings = rings.filter((r) => { r.t += dt; return r.t < r.life })
        for (const r of rings) for (let k = 0; k < 3; k++) {
          const t = r.t - k * 0.16; if (t < 0) continue; const R = 6 + t * 62 * r.s; const a = (1 - r.t / r.life) ** 1.6 * (0.55 - k * 0.15)
          g.lineWidth = 1.7 - k * 0.35; g.strokeStyle = `rgba(${r.c},${a})`; g.beginPath(); g.ellipse(r.x, r.y, R, R * r.flat, 0, 0, 6.2832); g.stroke()
          g.strokeStyle = `rgba(255,255,255,${a * 0.7})`; g.beginPath(); g.ellipse(r.x, r.y - 1, R, R * r.flat, 0, 3.5, 5.6); g.stroke()
        }
      }
      if (rings.length) raf = requestAnimationFrame(frame); else last = 0
    }
    const add = (x, y, s) => { if (rings.length > 9) rings.shift(); rings.push({ x, y, s, t: 0, life: 1.5, flat: scene === 'ink' ? 1 : 0.3, c: col[Math.floor(Math.random() * col.length)] }); if (!raf) raf = requestAnimationFrame(frame) }
    const beat = onBeat(({ n, sharp }) => { if (playing) add(c.width * (0.2 + ((n * 0.381) % 1) * 0.6), c.height * (0.74 + ((n * 0.618) % 1) * 0.17), sharp ? 1 : 0.7) })
    const poke = (e) => { const r = c.getBoundingClientRect(); add(e.clientX - r.left, e.clientY - r.top, 1.35) }
    const host = c.parentElement.parentElement; host.addEventListener('pointerdown', poke)
    const ro = new ResizeObserver(size); ro.observe(c)
    return () => { cancelAnimationFrame(raf); beat(); host.removeEventListener('pointerdown', poke); ro.disconnect() }
  }, [mode, scene, playing])

  const film = (n) => ({ src: `/water/${n}.mp4`, muted: true, loop: true, playsInline: true, preload: 'auto', disablePictureInPicture: true, tabIndex: -1, 'aria-hidden': true })
  return (
    <div className="ws-lite">
      {!films && <img src={`/water/${still}.webp`} alt="" />}
      {films && <video key={still} ref={pool} {...film(still)} />}
      {films && <video key={`${scene}-${tone}${cut}`} ref={show} {...film(`${scene}-${tone}${cut}`)} className={ok && playing ? 'on' : ''} onPlaying={() => setOk(true)} />}
      <canvas ref={top} />
    </div>
  )
}

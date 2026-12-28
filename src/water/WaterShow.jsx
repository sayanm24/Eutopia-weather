// The water on screen: starts the engine, feeds it the song, answers the finger and keeps the picture smooth.
import { useEffect, useRef, useState } from 'react'
import { load, save } from '../utils/storage.js'
import { poolSky, SCENE_INFO, songFeed } from './song.js'
import { isTight, shareSky } from '../sky/share.js'
import { deviceInfo, guessLevel } from '../sky/quality.js'
import LiteWater from './LiteWater.jsx'
import { isNative } from '../native.js'
import { afterError, slower, startLevel } from './steps.js'

const WEEK = 7 * 864e5
const FILM = !isNative // the app always runs the live water; its APK doesn't even hold the films (#89)
/** What is on screen now, for the More panel: a report from a phone then says what really happened. */
export const waterInfo = { level: '', fps: 0, why: '' }
// Kept for the visit: opening full screen starts a new show, which must not climb down the same steps again.
let kept = { asked: '', level: '', res: 1, fps: 0, errors: 0 }
function begin(level, auto) {
  const asked = `${level}|${auto}`
  if (kept.asked === asked && kept.level !== 'lite') return kept.level
  // What this phone kept smooth last time with this setting: start there, not with seconds of lag at full quality.
  const fit = load('waterFit', null)?.[asked]
  if (level !== 'lite' && fit && Date.now() - fit.at < WEEK) {
    kept = { asked, level: fit.level, res: fit.res, fps: 0, errors: 0 }
    return kept.level
  }
  const h = auto ? load('waterLevel', null) : null
  const canLive = level === 'lite' && auto && guessLevel(deviceInfo()) !== 'lite'
  kept = { asked, level: startLevel(level, { auto, h: h && Date.now() - h.at < WEEK ? h : null, canLive, film: FILM }), res: 1, fps: 0, errors: 0 }
  return kept.level
}

function remember(level, res) {
  if (level !== 'lite') save('waterFit', { ...load('waterFit', null), [kept.asked]: { level, res, at: Date.now() } })
}

export default function WaterShow({ scene, mode, seed, level, auto = true, calm = false, playing, duration, tune, taal, sky, onScene }) {
  const box = useRef(null)
  const [now, setNow] = useState(() => begin(level, auto))
  const [round, setRound] = useState(0) // a new engine after a lost graphics context
  const live = useRef({})
  live.current = { scene, mode, seed, calm, playing, duration, tune, taal, sky, onScene }
  const eng = useRef(null)
  useEffect(() => { setNow(begin(level, auto)) }, [level, auto])

  useEffect(() => {
    waterInfo.level = now; waterInfo.fps = 0
    if (now === 'lite') return undefined
    let e = null; let retry = 0; let good = 0; let raf = 0; let last = 0; let gone = false; let seen = true; let held = 0; const started = performance.now()
    let n = 0; let sum = 0; let bad = 0; let song = null; let calmAt = 0; let idle = 0; let rush = 0; let hitch = 0; let was = false // rush = when the song (and its busiest seconds) began
    const canvas = document.createElement('canvas'); box.current.prepend(canvas)
    const go = (next) => { kept.level = next; if (next === now) setRound((r) => r + 1); else setNow(next) }
    const failed = (err) => {
      if (gone || retry) return
      cancelAnimationFrame(raf); raf = 0; waterInfo.why = err; console.warn('Water show:', err)
      const next = afterError(now, ++kept.errors)
      retry = setTimeout(() => go(next), 400 * kept.errors)
    }
    const slow = (fps, ms) => {
      const step = slower({ level: now, res: e.res, tight: isTight(), fps, before: kept.fps, film: FILM })
      if (!step) return
      kept.fps = fps; idle = ms
      if (step.tight) shareSky({ tight: true })
      else if (step.res) { e.res = kept.res = step.res; e.resize(); remember(now, step.res) } else { kept.res = 1; remember(step.level, 1); waterInfo.why = `${Math.round(fps)} fps on ${now}`; if (auto && step.level !== 'lite') save('waterLevel', { level: step.level, at: Date.now() }); go(step.level) }
    }
    const wake = () => { if (!raf && !gone && !retry && seen && !document.hidden) { last = 0; n = 0; sum = 0; raf = requestAnimationFrame(frame) } }
    const frame = (ms) => {
      raf = 0
      if (gone || !seen || document.hidden || !e) return
      raf = requestAnimationFrame(frame)
      if (now === 'medium' && ms - held < 30) return
      held = ms
      const dt = last ? Math.min(0.25, (ms - last) / 1000) : 1 / 60; last = ms
      const L = live.current
      song.read(L.mode, L.duration, L.tune, L.playing && !L.calm, L.taal)
      e.director.trickle = L.calm
      if (e.scene !== L.scene) { e.setScene(L.scene); n = 0; sum = 0; idle = ms }
      if (e.songKey !== `${L.mode}|${L.seed}`) { e.songKey = `${L.mode}|${L.seed}`; e.setSong({ mode: L.mode, seed: L.seed }) }
      if (e.skyKey !== L.sky) { e.skyKey = L.sky; const s = poolSky(L.sky); if (s) { e.sky = s; e.wind[0] = s.wind; e.windy = s.windy } }
      if (L.calm && ms - calmAt > 3800) { calmAt = ms; e.push((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 2, 0.22, -0.03, 0) }
      try { if (!e.frame(dt, song)) { idle = ms; return } } catch (err) { failed(err.message); return }
      if (!canvas.classList.contains('on')) { canvas.classList.add('on'); idle = rush = ms }
      if (L.playing !== was) { was = L.playing; if (was) { rush = ms; n = 0; sum = 0 } }
      // Slow for five seconds: first a little less resolution, then the next level down. A hot phone ends up here too.
      // In a song's first seconds clear slowness is answered within about a second; single hitches (loading) don't count.
      const early = ms - rush < 9000
      if (ms - idle < (early ? 600 : 2000) || ms - started < 1200) return
      if (early && dt > 0.12 && ++hitch < 6) return
      n++; sum += dt
      if (early && sum > 1 && n / sum < (now === 'medium' ? 19 : 36)) { const fps = n / sum; waterInfo.fps = fps; n = 0; sum = 0; bad = 0; slow(fps, ms); return }
      if (sum > 2.5) {
        const fps = n / sum; const need = now === 'medium' ? 23 : 44; n = 0; sum = 0
        window.__waterFps = waterInfo.fps = fps; if (++good >= 4) kept.errors = 0 // ten calm seconds: earlier failures are forgiven
        if (fps >= need) bad = 0
        else if (++bad >= 2 || fps < need * 0.55) { bad = 0; slow(fps, ms) }
      }
    }
    import('./engine.js').then(({ WaterEngine }) => {
      if (gone) return
      song = songFeed()
      e = new WaterEngine(canvas, { level: now, scene: live.current.scene, seed: live.current.seed || 1, still: live.current.calm, onLost: () => failed('graphics context lost') })
      if (kept.res < 1) { e.res = kept.res; e.resize() }
      eng.current = e
      if (import.meta.env.DEV) window.__water = e
      wake()
    }).catch((err) => failed(err.message))
    const io = new IntersectionObserver(([x]) => { seen = x.isIntersecting; wake() }); io.observe(box.current)
    const ro = new ResizeObserver(() => { if (e && !e.dead) e.resize() }); ro.observe(box.current)
    document.addEventListener('visibilitychange', wake)
    return () => { gone = true; clearTimeout(retry); cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', wake); eng.current = null; e?.dispose(); canvas.remove() }
  }, [now, round, auto])

  // A touch splashes, a drag pushes, a quick flick sideways changes the scene.
  const hand = useRef(null)
  const at = (ev) => { const r = (box.current.querySelector('canvas.on') || box.current).getBoundingClientRect(); return [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height, r.width] }
  const down = (ev) => { const [x, y] = at(ev); hand.current = { x, y, x0: ev.clientX, y0: ev.clientY, t: ev.timeStamp }; eng.current?.touch(x, y, 0, 0, true) }
  const move = (ev) => { const h = hand.current; if (!h) return; const [x, y] = at(ev); eng.current?.touch(x, y, x - h.x, y - h.y); h.x = x; h.y = y }
  const up = (ev) => { const h = hand.current; hand.current = null; if (!h) return; const dx = ev.clientX - h.x0; if (ev.timeStamp - h.t < 380 && Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(ev.clientY - h.y0)) onScene?.(dx < 0 ? 1 : -1) }
  return (
    <div ref={box} className="ws-water" data-water={now} data-scene={scene} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { hand.current = null }} role="img" aria-label={`Water show: ${SCENE_INFO[scene]}`}>
      {now === 'lite' && <LiteWater film={FILM} scene={scene} mode={mode} playing={playing && !calm} />}
    </div>
  )
}

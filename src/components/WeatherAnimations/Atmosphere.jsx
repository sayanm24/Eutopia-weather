import SkyFilm from '../../sky/SkyFilm.jsx'
import { onShare, skyRate } from '../../sky/share.js'
import { useEffect, useRef, useState } from 'react'
import { onBeat } from '../../music/beatClock.js'
import { playThunder } from '../../audio/thunder.js'
import { useSettings } from '../../hooks/useSettings.jsx'

const loadEngine = () => import('../../sky/engine.js')
const RENEW = 600000 // a held sky is renewed this often at most
const placeOf = (s) => `${s?.env}|${s?.lat?.toFixed(1)}|${s?.lon?.toFixed(1)}`

/**
 * Full-screen living sky. The WebGL2 engine draws it; films of the same sky take over where WebGL2 is missing, breaks
 * or paints a wrong picture. Lite and reduced motion show a finished still that is renewed once a minute.
 * A CSS gradient in the colours of the moment is visible until the first frame is ready, so nothing pops in.
 */
export default function Atmosphere({ state, waiting = false, paused = false, scrubbing = false }) {
  const box = useRef(null)
  const engine = useRef(null)
  const { settings, level, films, useFilms, reducedMotion, reportFps } = useSettings()
  const [ready, setReady] = useState(false)
  const now = useRef({})
  now.current = { settings, state, paused, waiting }
  const still = level === 'lite' || reducedMotion
  const held = useRef(false) // the water show has the chip
  const drawn = useRef({ at: 0, place: '' })

  useEffect(() => {
    if (films) return undefined
    let gone = false
    let e = null
    let lost = 0
    let losses = 0
    const canvas = document.createElement('canvas')
    box.current.prepend(canvas)
    const onStrike = (delay) => {
      const s = now.current.settings
      if (s.thunderSound) playThunder(s.thunderVolume, delay)
    }
    const size = () => {
      const r = box.current.getBoundingClientRect()
      e?.resize(Math.round(r.width), Math.round(r.height), window.devicePixelRatio || 1)
      if (still || e?.cap < 0) e?.settle()
    }
    setReady(false)
    const start = async () => {
      // A weak phone shows the weather first; the sky is painted once the numbers are on screen.
      if (level === 'lite') { const t0 = Date.now(); while (!gone && now.current.waiting && Date.now() - t0 < 8000) await new Promise((r) => { setTimeout(r, 120) }); await new Promise((r) => { setTimeout(r, 350) }); if (gone) return }
      const { SkyEngine } = await loadEngine()
      if (gone) return
      e = new SkyEngine(canvas, {
        quality: level, still, check: true, hero: true, onStrike, onFps: reportFps,
        onReady: () => { if (!gone) setReady(true) },
        onError: (err) => { console.warn('Sky engine:', err.message); if (!gone) useFilms() },
        // A phone may take the chip away while the page is hidden and give it back; one that stays away, or goes twice, is broken.
        onLost: () => { if (gone) return; losses++; setReady(false); const wait = () => { lost = setTimeout(() => { if (document.hidden) wait(); else if (!gone) useFilms(false) }, 2500) }; if (losses > 1 && !document.hidden) useFilms(); else wait() },
        onRestored: () => clearTimeout(lost),
      })
      if (!e.ok) { useFilms(false); return }
      engine.current = e
      e.setState(now.current.state, { glide: !still })
      size()
      e.setPaused(now.current.paused)
    }
    // Let the first screen of the app paint before compiling shaders.
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200))
    const id = idle(start, { timeout: 900 })
    let t = 0
    const onResize = () => { clearTimeout(t); t = setTimeout(size, 160) }
    window.addEventListener('resize', onResize)
    return () => {
      gone = true
      ;(window.cancelIdleCallback || clearTimeout)(id)
      clearTimeout(t)
      clearTimeout(lost)
      window.removeEventListener('resize', onResize)
      e?.destroy()
      engine.current = null
      canvas.remove()
    }
  }, [level, still, films, useFilms, reducedMotion, reportFps])

  useEffect(() => {
    const e = engine.current
    if (!e) return
    if (still) { e.setState(state, { snap: true }); if (!paused) e.settle(); return }
    const place = placeOf(state)
    if (held.current && e.ready && !paused && (place !== drawn.current.place || Date.now() - drawn.current.at >= RENEW)) {
      drawn.current = { at: Date.now(), place }
      e.setState(state, { snap: true })
      e.settle()
    } else e.setState(state, { tau: scrubbing ? 0.12 : 1.5 })
  }, [state, still, scrubbing, paused])

  useEffect(() => { engine.current?.setPaused(paused) }, [paused])

  // While the water show is on screen the finished sky is held; leaving it, the sky runs at its own rate again.
  useEffect(() => (still ? undefined : onShare((s) => {
    const rate = skyRate(s)
    if (rate < 0 && !held.current) drawn.current = { at: Date.now(), place: placeOf(now.current.state) }
    held.current = rate < 0
    engine.current?.setCap?.(rate)
  })), [still, level, ready])

  // The sky swells very slightly with the music, unless that is switched off.
  useEffect(() => {
    if (still || !settings.pulse) return undefined
    return onBeat(({ sharp }) => { const e = engine.current; if (e && !held.current) e.beat = Math.max(e.beat || 0, sharp ? 0.32 : 0.16) })
  }, [still, settings.pulse])

  // Depth: the land moves a little more than the sky as the page scrolls or the pointer moves; tilt when allowed.
  useEffect(() => {
    if (still) return undefined
    let px = 0
    let py = 0
    const send = () => !held.current && engine.current?.setParallax(px, py - Math.min(1, window.scrollY / 900))
    const onScroll = () => send()
    const onMove = (ev) => { if (ev.pointerType === 'touch') return; px = (ev.clientX / window.innerWidth - 0.5) * 2; py = (0.5 - ev.clientY / window.innerHeight) * 0.8; send() }
    const onTilt = (ev) => { if (ev.gamma == null) return; px = Math.max(-1, Math.min(1, ev.gamma / 28)); py = Math.max(-1, Math.min(1, (ev.beta - 45) / 40)) * 0.6; send() }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointermove', onMove, { passive: true })
    if (settings.tilt) window.addEventListener('deviceorientation', onTilt)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('deviceorientation', onTilt)
    }
  }, [still, settings.tilt])

  return (
    <div ref={box} className={`atmosphere${ready ? ' is-ready' : ''}`} aria-hidden="true" style={paused ? { visibility: 'hidden' } : undefined}>
      {films && <SkyFilm state={state} waiting={waiting} still={reducedMotion || Boolean(navigator.connection?.saveData)} paused={paused} sound={settings.thunderSound} volume={settings.thunderVolume} onReady={() => setReady(true)} />}
      <div className="atmosphere-scrim" />
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { onBeat } from '../../music/beatClock.js'
import { playThunder } from '../../audio/thunder.js'
import { useSettings } from '../../hooks/useSettings.jsx'

const loadEngine = () => import('../../sky/engine.js')
const loadClassic = () => import('../../engines/animationEngine.js')

/**
 * Full-screen living sky. The WebGL2 engine draws it; the Canvas 2D engine takes over where WebGL2 is missing or
 * fails. Lite and reduced motion show a finished still that is renewed once a minute.
 * A CSS gradient in the colours of the moment is visible until the first frame is ready, so nothing pops in.
 */
export default function Atmosphere({ state, scene, waiting = false, paused = false, scrubbing = false }) {
  const box = useRef(null)
  const engine = useRef(null)
  const { settings, level, reducedMotion, reportFps } = useSettings()
  const [classic, setClassic] = useState(false)
  const [ready, setReady] = useState(false)
  const now = useRef({})
  now.current = { settings, state, scene, paused, waiting }
  const still = level === 'lite' || reducedMotion

  useEffect(() => {
    let gone = false
    let e = null
    const canvas = document.createElement('canvas')
    box.current.prepend(canvas)
    const onStrike = (delay) => {
      const s = now.current.settings
      if (s.thunderSound) playThunder(s.thunderVolume, delay)
    }
    const size = () => {
      const r = box.current.getBoundingClientRect()
      if (classic) return
      e?.resize(Math.round(r.width), Math.round(r.height), window.devicePixelRatio || 1)
      if (still) e?.settle()
    }
    setReady(false)
    const start = async () => {
      // A weak phone shows the weather first; the sky is painted once the numbers are on screen.
      if (level === 'lite') { const t0 = Date.now(); while (!gone && now.current.waiting && Date.now() - t0 < 8000) await new Promise((r) => { setTimeout(r, 120) }); await new Promise((r) => { setTimeout(r, 350) }); if (gone) return }
      if (classic) {
        const { AtmosphereEngine } = await loadClassic()
        if (gone) return
        e = new AtmosphereEngine(canvas, { lowPower: level === 'lite' || level === 'medium', reducedMotion, onStrike })
        engine.current = e
        e.setTarget(classicScene(now.current.scene, now.current.state))
        e.setPaused(now.current.paused)
        setReady(true)
        return
      }
      const { SkyEngine } = await loadEngine()
      if (gone) return
      e = new SkyEngine(canvas, {
        quality: level, still, onStrike, onFps: reportFps,
        onReady: () => { if (!gone) setReady(true) },
        onError: (err) => { console.warn('Sky engine:', err.message); if (!gone) setClassic(true) },
      })
      if (!e.ok) { setClassic(true); return }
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
      window.removeEventListener('resize', onResize)
      e?.destroy()
      engine.current = null
      canvas.remove()
    }
  }, [level, still, classic, reducedMotion, reportFps])

  useEffect(() => {
    const e = engine.current
    if (!e) return
    if (classic) e.setTarget(classicScene(scene, state))
    else if (still) { e.setState(state, { snap: true }); if (!paused) e.settle() } else e.setState(state, { tau: scrubbing ? 0.12 : 1.5 })
  }, [state, scene, classic, still, scrubbing, paused])

  useEffect(() => { engine.current?.setPaused(paused) }, [paused, classic])

  // The sky swells very slightly with the music, unless that is switched off.
  useEffect(() => {
    if (still || classic || !settings.pulse) return undefined
    return onBeat(({ sharp }) => { const e = engine.current; if (e) e.beat = Math.max(e.beat || 0, sharp ? 0.32 : 0.16) })
  }, [still, classic, settings.pulse])

  // Depth: the land moves a little more than the sky as the page scrolls or the pointer moves; tilt when allowed.
  useEffect(() => {
    if (still || classic) return undefined
    let px = 0
    let py = 0
    const send = () => engine.current?.setParallax(px, py - Math.min(1, window.scrollY / 900))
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
  }, [still, classic, settings.tilt])

  return (
    <div ref={box} className={`atmosphere${ready ? ' is-ready' : ''}`} aria-hidden="true" style={paused ? { visibility: 'hidden' } : undefined}>
      <div className="atmosphere-scrim" />
    </div>
  )
}

/** The Canvas 2D engine's scene with the sun and moon where they really are. */
function classicScene(scene, s) {
  if (!s) return scene
  const day = s.sunAlt > -4
  return {
    ...scene, sunX: s.sunX, sunY: 0.82 - 0.78 * Math.max(-0.1, s.sunY), moonX: s.moonX, moonY: 0.82 - 0.78 * s.moonY, moonPhase: s.moonPhase,
    sun: day ? scene.sun : 0, moon: s.moonAlt > -1 ? (s.night > 0.5 ? scene.moon : 0.25 * (1 - s.cloud)) : 0,
  }
}

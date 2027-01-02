// The living sky for devices whose graphics chip can't draw it: films shot beforehand with the full SkyEngine, one per
// weather and time of day. Phones play them on their video chip, so they stay smooth where WebGL breaks.
import { useEffect, useRef, useState } from 'react'
import { onShare } from './share.js'
import { playThunder } from '../audio/thunder.js'

/** Film for a SkyState, exported for tests. */
export function filmOf(s) {
  if (!s) return null
  const wx = s.snow > 0.1 ? 'snow' : s.rain > 0.1 || s.storm > 0.3 ? 'rain' : s.fog > 0.45 ? 'fog' : s.cloud > 0.78 ? 'cloud' : s.cloud > 0.3 ? 'partly' : 'clear'
  return `${wx}-${s.sunAlt < -5 ? 'night' : s.sunAlt < 7 ? 'dusk' : 'day'}`
}

export default function SkyFilm({ state, waiting, still, paused, sound, volume, onReady }) {
  const [wide, setWide] = useState(() => window.innerWidth > window.innerHeight)
  const [held, setHeld] = useState(false)
  // The first film waits a moment for the real weather, so a phone doesn't load one it won't use.
  const [due, setDue] = useState(false)
  useEffect(() => { const id = setTimeout(() => setDue(true), 2200); return () => clearTimeout(id) }, [])
  const film = waiting && !due ? null : filmOf(state)
  const name = film && film + (wide ? '-w' : '')
  const [layers, setLayers] = useState([]) // the last one is on top; the one below stays until it has faded in
  const flash = useRef(null)

  useEffect(() => {
    const f = () => setWide(window.innerWidth > window.innerHeight)
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [])
  // Beside the water show the picture holds still: the video chip is busy with the water.
  useEffect(() => onShare((s) => setHeld(s.show)), [])
  useEffect(() => { if (name) setLayers((l) => (l.at(-1) === name ? l : [...l.filter((x) => x !== name).slice(-1), name])) }, [name])

  const storm = state?.storm > 0.1 && !paused
  useEffect(() => {
    if (!storm) return undefined
    let id = 0
    const strike = () => {
      const near = Math.random()
      if (!still) flash.current?.animate([{ opacity: 0 }, { opacity: 0.5 }, { opacity: 0.08 }, { opacity: 0.34 }, { opacity: 0 }], { duration: 620, easing: 'ease-out' })
      if (sound) playThunder(volume, 0.5 + (1 - near) * 5)
      id = setTimeout(strike, 4000 + Math.random() * 11000)
    }
    id = setTimeout(strike, 2500)
    return () => clearTimeout(id)
  }, [storm, still, sound, volume])

  return (
    <>
      {layers.map((n) => (
        <Layer key={n} name={n} play={!still && !paused && !held && n === layers.at(-1)}
          onShown={() => { onReady?.(); setTimeout(() => setLayers((l) => (l.at(-1) === n && l.length > 1 ? [n] : l)), 1600) }} />
      ))}
      <div className="sky-flash" ref={flash} />
    </>
  )
}

function Layer({ name, play, onShown }) {
  const v = useRef(null)
  const [shown, setShown] = useState(false)
  const [moving, setMoving] = useState(false)
  useEffect(() => {
    const go = () => { const el = v.current; if (!el) return; if (play && !document.hidden) el.play().catch(() => {}); else el.pause() }
    go()
    document.addEventListener('visibilitychange', go)
    return () => document.removeEventListener('visibilitychange', go)
  }, [play])
  return (
    <div className={`sky-film${shown ? ' is-shown' : ''}${name === 'clear-dusk' ? ' is-low' : ''}`}>
      <img src={`/sky/${name}.webp`} alt="" draggable="false" onLoad={() => { setShown(true); onShown() }} />
      <video ref={v} className={moving ? 'is-moving' : ''} src={`/sky/${name}.mp4`} muted loop playsInline preload={play ? 'auto' : 'none'} disablePictureInPicture tabIndex={-1} onPlaying={() => setMoving(true)} />
    </div>
  )
}

import { SkyEngine } from '../../../sky/engine.js'
import { paletteOf } from '../../recipe.js'

/** The home screen's engine with a landscape in front: nothing here is drawn twice. */
export function create(canvas, { recipe, state, quality = 'high', exact = false, preserve = false, onReady, onFps, onError }) {
  const p = paletteOf(recipe)
  const e = new SkyEngine(canvas, {
    quality, scene: recipe.comp, seed: recipe.seed, exact, preserve, still: true, onReady, onFps, onError,
    glass: recipe.comp === 'city' ? 0.8 : 0.55, grade: { tint: p.tint, sat: p.sat, contrast: p.contrast, vignette: p.vignette, lift: p.lift, dim: p.dim },
  })
  if (!e.ok) return null
  e.setState(state, { snap: true })
  let clock = null
  return {
    engine: e,
    get programs() { return Object.values(e.P) },
    resize: (w, h, dpr) => e.resize(w, h, dpr),
    setState: (s, o) => e.setState(s, o),
    still: () => { clock = null; return e.still(quality === 'lite' ? 14 : 26) },
    // Exports step the engine by the time between frames, so motion depends on t only.
    frame: (t) => { if (clock == null) e.still(16); else e.step(Math.max(0, t - clock)); clock = t },
    start: () => { e.opts.still = false; e.start() },
    stop: () => e.stop(),
    pulse: (k = 1) => { e.beat = Math.max(e.beat, k) },
    destroy: () => e.destroy(),
  }
}

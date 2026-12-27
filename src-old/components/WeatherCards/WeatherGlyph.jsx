import { useSettings } from '../../hooks/useSettings.jsx'

// Meteocons by Bas Milius (MIT, public/meteocons/LICENSE.txt), "fill" style.
// public/meteocons/anim = the original animated SVGs; public/meteocons/still = the same files with the
// animation tags removed. Loaded as <img>, so each icon is its own document (no clashing gradient ids).
const ICONS = {
  sunny: ['clear-day', 'starry-night'],
  'partly-cloudy': ['partly-cloudy-day', 'partly-cloudy-night'],
  cloudy: ['cloudy', 'cloudy'],
  overcast: ['overcast', 'overcast'],
  'light-rain': ['drizzle', 'drizzle'],
  'heavy-rain': ['rain', 'rain'],
  'thunder-rain': ['thunderstorms-day-rain', 'thunderstorms-night-rain'],
  'thunder-dry': ['thunderstorms-day', 'thunderstorms-night'],
  fog: ['fog-day', 'fog-night'],
  snow: ['snow', 'snow'],
  golden: ['sunset', 'sunset'],
}

/**
 * Weather icon for an environment id. Still by default; `animated` is for the single "now" icon on a screen,
 * and it stays still under Battery saver or reduced motion, so lists of 20+ icons never animate.
 */
export default function WeatherGlyph({ env, isNight = false, size = 22, label, animated = false }) {
  const s = useSettings()
  const move = animated && s?.settings?.quality !== 'low' && !s?.reducedMotion
  const name = (ICONS[env] || ICONS.cloudy)[isNight ? 1 : 0]
  // The artwork fills ~70% of its 64-unit box; draw it larger and pull the margins in so it keeps the old footprint.
  const box = Math.round(size * 1.4)
  const pull = -Math.round((box - size) / 2)
  return (
    <img
      className="wglyph" src={`/meteocons/${move ? 'anim' : 'still'}/${name}.svg`}
      width={box} height={box} style={{ margin: pull }} draggable={false} decoding="async"
      alt={label || ''} aria-hidden={label ? undefined : true}
    />
  )
}

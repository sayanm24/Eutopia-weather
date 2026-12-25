// SkyState: everything a renderer needs to draw one moment of one city's sky. It is plain data, so the home sky,
// the weather cards, all wallpaper styles and (later) Android draw the same moment from the same numbers.
import { halfArc, moonAt, skyMoment, sunAt } from './astro.js'

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

/**
 * Where a body sits in the picture. A phone shows a narrow window of the sky, so instead of leaving the sun outside
 * it most of the day, its real path is fitted to the frame: rise at one edge, highest at its true noon, set at the other.
 * North of the tropics the path runs left → right; in the southern hemisphere it is mirrored, as seen by someone
 * facing it. x: 0..1 across, y: 0 at the horizon, 1 at the top of the frame.
 */
export function screenBody(body, lat) {
  const half = Math.max(halfArc(body.dec, lat), 3)
  let u = clamp(body.hour / half, -1.6, 1.6) // -1 rise · 0 highest · 1 set
  if (lat < 0) u = -u
  const alt = Math.max(body.alt, -25)
  const y = alt > 0 ? 0.92 * Math.pow(Math.sin(Math.min(90, alt) * Math.PI / 180), 0.62) : alt / 60
  return { x: 0.5 + u * 0.36, y: Math.min(y, 0.8) }
}

const ENV = {
  // cloud cover, density (how dark/thick), rain, snow, fog, storm: used when a reading is missing or simulated
  idle: { cloud: 0.25 }, sunny: { cloud: 0.12 }, golden: { cloud: 0.3 }, 'partly-cloudy': { cloud: 0.42 },
  cloudy: { cloud: 0.72, dense: 0.25 }, overcast: { cloud: 0.96, dense: 0.5 },
  'light-rain': { cloud: 0.88, dense: 0.55, rain: 0.35 }, 'heavy-rain': { cloud: 1, dense: 0.85, rain: 1 },
  'thunder-rain': { cloud: 1, dense: 1, rain: 0.85, storm: 1 }, 'thunder-dry': { cloud: 0.9, dense: 0.9, storm: 0.8 },
  fog: { cloud: 0.55, dense: 0.2, fog: 1 }, snow: { cloud: 0.85, dense: 0.3, snow: 0.7 },
}

/** Weather as the renderer wants it (0..1 each), from an environment id plus live readings when there are any. */
export function weatherOf(envId, current = null, { aqi = null, live = true } = {}) {
  const e = { cloud: 0, dense: 0, rain: 0, snow: 0, fog: 0, storm: 0, ...(ENV[envId] || ENV.idle) }
  if (current && live) {
    if (current.cloudPct != null && !e.rain && !e.snow && !e.storm) {
      // The condition sets the look; the measured cover moves it within that look.
      e.cloud = clamp(e.cloud * 0.55 + (current.cloudPct / 100) * 0.45)
    }
    if (e.rain && current.precip1h > 0) e.rain = clamp(Math.max(e.rain * 0.7, Math.sqrt(current.precip1h / 9)), 0.22, 1)
    if (e.snow && current.snow1h > 0) e.snow = clamp(Math.max(e.snow * 0.6, Math.sqrt(current.snow1h / 3)), 0.25, 1)
  }
  const speed = current?.windSpeed ?? 3
  const deg = current?.windDeg ?? 250
  // Wind blows FROM deg. Facing the sun's path, a west wind carries clouds to the... east = left edge → right.
  const across = -Math.sin(deg * Math.PI / 180)
  const wind = clamp(speed / 16) * (Math.abs(across) < 0.3 ? 0.3 * Math.sign(across || 1) : across)
  const vis = current?.visibility
  const haze = clamp(Math.max(aqi != null ? smooth(60, 320, aqi) : 0.08, vis != null && !e.fog ? 0.7 * (1 - smooth(1500, 12000, vis)) : 0))
  return { ...e, wind, gust: clamp((current?.windGust ?? speed * 1.4) / 22), haze, dust: haze > 0.6 && speed > 7 ? clamp((speed - 7) / 9) : 0 }
}

/** The complete state for a place and a moment. */
export function skyState({ sec, lat, lon, env = 'sunny', current = null, aqi = null, live = true, weather = null }) {
  const sun = sunAt(sec, lat, lon)
  const moon = moonAt(sec, lat, lon)
  const w = weather || weatherOf(env, current, { aqi, live })
  const sp = screenBody(sun, lat)
  const mp = screenBody(moon, lat)
  // The disc's lit side in screen terms, turned the way the place sees it.
  const flip = lat < 0 ? Math.PI : 0
  return {
    sec, lat, lon, env,
    sunAlt: sun.alt, sunX: sp.x, sunY: sp.y,
    moonAlt: moon.alt, moonX: mp.x, moonY: mp.y, moonPhase: moon.phase, moonLit: moon.lit, moonFlip: flip,
    rising: sun.hour < 0,
    night: 1 - smooth(-9, 1, sun.alt),
    moment: skyMoment(sun.alt, sun.hour < 0),
    ...w,
  }
}

/** Numeric fields the engine eases, so weather and time changes blend instead of cutting. */
export const EASED = ['sunAlt', 'sunX', 'sunY', 'moonAlt', 'moonX', 'moonY', 'moonPhase', 'moonLit', 'night', 'cloud', 'dense', 'rain', 'snow', 'fog', 'storm', 'wind', 'gust', 'haze', 'dust']

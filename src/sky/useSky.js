// React side of the sky: the live SkyState for the city on screen, its air quality, and the "preview any time" scrub.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { skyState } from './state.js'
import { dayTimes, localMidnight } from './astro.js'
import { fetchAirQuality } from '../services/openMeteoApi.js'

// Time scrub: the Sky Arc card sets a moment while it is dragged, null returns to live.
let scrub = null
const subs = new Set()
export const skyScrub = {
  get: () => scrub,
  set: (sec) => { scrub = sec; subs.forEach((f) => f()) },
  subscribe: (f) => { subs.add(f); return () => subs.delete(f) },
}
export const useScrub = () => useSyncExternalStore(skyScrub.subscribe, skyScrub.get)

const aqCache = new Map() // place|hour → promise of hours
/** Hourly air quality for a place: { now, hours } (null while loading or when unavailable). */
export function useAirQuality(lat, lon) {
  const [state, setState] = useState(null)
  const key = lat == null ? null : `${lat.toFixed(2)},${lon.toFixed(2)}|${Math.floor(Date.now() / 3600e3)}`
  useEffect(() => {
    if (!key) { setState(null); return undefined }
    let live = true
    if (!aqCache.has(key)) {
      if (aqCache.size > 12) aqCache.clear()
      aqCache.set(key, fetchAirQuality(lat, lon).catch(() => { aqCache.delete(key); return null }))
    }
    aqCache.get(key).then((hours) => {
      if (!live) return
      const t = Date.now() / 1000
      const now = hours?.find((h) => t >= h.dt && t < h.dt + 3600) || null
      setState(hours ? { now, hours } : null)
    })
    return () => { live = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state
}

/** The moment a simulated scene stands for: the city's own midday or late evening. */
function simTime(sim, now, tz, lat, lon) {
  if (!sim?.env) return now
  const day = localMidnight(now, tz)
  if (sim.env === 'golden') { const t = dayTimes('sun', day, lat, lon); return t.set ? t.set - 900 : now }
  return sim.time === 'night' ? day + 21.5 * 3600 : sim.time === 'day' ? day + 11 * 3600 : now
}

/** Live SkyState for the weather data on screen, refreshed every 20 s and while scrubbing. */
export function useSky({ data, env, sim, location }) {
  const [now, setNow] = useState(() => Date.now() / 1000)
  useEffect(() => { const id = setInterval(() => setNow(Date.now() / 1000), 20000); return () => clearInterval(id) }, [])
  const at = useScrub()
  const lat = data?.location.lat ?? location?.lat ?? 22.57
  const lon = data?.location.lon ?? location?.lon ?? 88.36
  const tz = data?.tzOffset ?? 19800
  const aq = useAirQuality(data?.location.lat, data?.location.lon)
  const state = useMemo(() => {
    const t = Math.max(now, Date.now() / 1000 - 1)
    return skyState({
      sec: at ?? simTime(sim, t, tz, lat, lon), lat, lon, env, current: data?.current || null, aqi: aq?.now?.usAqi ?? null, live: !sim?.env,
    })
  }, [at, now, sim, tz, lat, lon, env, data, aq])
  return { state, aq, scrubbing: at != null }
}

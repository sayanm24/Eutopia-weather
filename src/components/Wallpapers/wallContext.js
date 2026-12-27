import { useEffect, useMemo, useState } from 'react'
import { cleanLangs } from '../../engines/musicMood.js'
import { festivalsOn } from '../../engines/festivals.js'
import { FESTIVE_IDS } from '../../wallpapers/festive.js'
import { load } from '../../utils/storage.js'
import { useRemoved } from '../../wallpapers/library.js'

/** Everything a wallpaper needs to know about the sky over this city, renewed every 15 minutes. */
export function useWallContext({ data, env, location, aqi }) {
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 900e3))
  useEffect(() => { const id = setInterval(() => setTick(Math.floor(Date.now() / 900e3)), 30e3); return () => clearInterval(id) }, [])
  const live = Boolean(data)
  return useMemo(() => ({
    sec: tick * 900 + 450, lat: data?.location.lat ?? location?.lat ?? 22.57, lon: data?.location.lon ?? location?.lon ?? 88.36, tz: data?.tzOffset ?? 19800,
    place: data?.location.name || '', env: env || 'partly-cloudy', current: data?.current || null, aqi: aqi ?? null, live, country: data?.location.country,
  // Live numbers move a little all the time: only a new quarter hour, place or kind of sky redraws the pictures.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [tick, data?.location.lat, data?.location.lon, data?.location.name, env, live])
}

export function useFestival(ctx) {
  const removed = useRemoved()
  return useMemo(() => {
    const local = new Date((ctx.sec + ctx.tz) * 1000)
    return festivalsOn(local, { languages: cleanLangs(load('musicLangs', [])) || [] }).find((f) => FESTIVE_IDS.includes(f.id) && !removed.includes(`festival/${f.id}`)) || null
  }, [ctx, removed])
}

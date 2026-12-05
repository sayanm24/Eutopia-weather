import { useCallback, useEffect, useState } from 'react'
import { load, onSaved, save } from '../utils/storage.js'
import { sameLoc } from '../utils/location.js'

const GEO_MESSAGES = {
  denied: 'Location permission was denied. Search for a city instead, or allow location access in your browser.',
  unavailable: 'Your device could not determine a location. Search for a city instead.',
  timeout: 'Finding your location took too long. Try again or search for a city.',
  unsupported: 'This browser does not support location detection. Search for a city instead.',
}

const GEO_EVERY = 30 * 60 * 1000 // fresh GPS fix for "My location"
const OPEN_AGAIN = 30 * 60 * 1000 // away this long → back counts as a new app open (fresh GPS fix)

/**
 * Tracks the active location. On first visit it asks the browser for the
 * user's position (the browser shows its own permission prompt).
 */
export function useLocation() {
  const [location, setLocationState] = useState(() => load('location', null))
  const [recents, setRecents] = useState(() => load('recents', []))
  const [favourites, setFavourites] = useState(() => load('favourites', []))
  // Favourites saved from another device arrive through the account sync.
  useEffect(() => onSaved((key, value, from) => {
    if (key === 'favourites' && from === 'cloud' && Array.isArray(value)) setFavourites(value)
  }), [])
  const [geo, setGeo] = useState({ status: 'idle', message: null }) // idle | locating | granted | denied | unavailable | timeout | unsupported

  const setLocation = useCallback((loc) => {
    setLocationState(loc)
    save('location', loc)
    if (loc && !loc.isGeo && loc.name) {
      setRecents((prev) => {
        const next = [loc, ...prev.filter((r) => !sameLoc(r, loc))].slice(0, 6)
        save('recents', next)
        return next
      })
    }
  }, [])

  const isFavourite = useCallback((loc) => favourites.some((f) => sameLoc(f, loc)), [favourites])

  const removeFavourite = useCallback((loc) => {
    setFavourites((prev) => {
      const next = prev.filter((f) => !sameLoc(f, loc))
      save('favourites', next)
      return next
    })
  }, [])

  /** Adds the place to favourites, or removes it if it is already there. */
  const toggleFavourite = useCallback((loc) => {
    if (!loc?.name) return
    setFavourites((prev) => {
      const exists = prev.some((f) => sameLoc(f, loc))
      const entry = { lat: loc.lat, lon: loc.lon, name: loc.name, admin: loc.admin || null, country: loc.country || null, isGeo: false }
      const next = exists ? prev.filter((f) => !sameLoc(f, loc)) : [...prev, entry].slice(-12)
      save('favourites', next)
      return next
    })
  }, [])

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGeo({ status: 'unsupported', message: GEO_MESSAGES.unsupported })
      return
    }
    setGeo({ status: 'locating', message: null })
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({ status: 'granted', message: null })
        setLocation({
          lat: +pos.coords.latitude.toFixed(4),
          lon: +pos.coords.longitude.toFixed(4),
          name: null,
          isGeo: true,
        })
      },
      (err) => {
        const status = err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable'
        setGeo({ status, message: GEO_MESSAGES[status] })
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 },
    )
  }, [setLocation])

  // Every app open (bug #56): a fresh GPS fix becomes the place, even if a searched city was saved last time.
  // The saved place shows meanwhile; quiet (no spinner / error) unless there's no place at all to show.
  // Coming back after OPEN_AGAIN away counts as opening the app again.
  const fixNow = useCallback(() => {
    if (!('geolocation' in navigator) || navigator.onLine === false) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4), name: null, isGeo: true }
        setGeo({ status: 'granted', message: null })
        setLocationState((cur) => {
          if (cur?.isGeo && sameLoc(cur, next)) return cur
          save('location', next)
          return next
        })
      },
      () => {}, // keep the saved place
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 2 * 60 * 1000 },
    )
  }, [])
  useEffect(() => {
    if (!location) locate()
    else fixNow()
    let hiddenAt = 0
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt >= OPEN_AGAIN) fixNow()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Following the device ("My location"): ask for a fresh position every 30 min, and on coming back to the
  // app or back online once 30 min have passed. Quiet: no spinner, no error text; the place changes only
  // if the device really moved (> ~1 km). A searched / favourite place is never replaced.
  const following = Boolean(location?.isGeo)
  useEffect(() => {
    if (!following || !('geolocation' in navigator)) return undefined
    let last = Date.now()
    const refresh = () => {
      if (Date.now() - last < GEO_EVERY - 5000 || navigator.onLine === false) return
      last = Date.now()
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = { lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4), name: null, isGeo: true }
          setLocationState((cur) => {
            if (!cur?.isGeo || sameLoc(cur, next)) return cur
            save('location', next)
            return next
          })
        },
        () => {}, // keep the last known place
        { enableHighAccuracy: false, timeout: 20000, maximumAge: 5 * 60 * 1000 },
      )
    }
    const id = setInterval(refresh, GEO_EVERY)
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', refresh)
    }
  }, [following])

  return { location, setLocation, locate, geo, recents, favourites, isFavourite, toggleFavourite, removeFavourite }
}

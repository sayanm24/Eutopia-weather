import { useCallback, useEffect, useRef, useState } from 'react'
import { load, onSaved, save } from '../utils/storage.js'
import { sameLoc } from '../utils/location.js'
import { isDesktopWeb, watchBestFix } from '../services/deviceLocation.js'
import { isNative } from '../native.js'

const GEO_MESSAGES = {
  denied: isNative
    ? 'Location permission is off for EUTOPIA. Allow it in Settings → Apps → EUTOPIA → Permissions → Location, or search for a place.'
    : 'Location permission was denied. Search for a city instead, or allow location access in your browser.',
  off: 'Your phone’s Location is switched off. Turn it on in quick settings, then tap “Use my location”.',
  unavailable: 'Your device could not determine a location. Search for a city instead.',
  timeout: 'Finding your location took too long. Try again outdoors / near a window, or search for a city.',
  unsupported: 'This browser does not support location detection. Search for a city instead.',
}
// Shown when the best fix we got is still rough (network / IP based, worse than ~2 km).
const APPROX_MESSAGE = isNative
  ? 'Only an approximate location was shared. For your exact area turn on “Use precise location”: Settings → Apps → EUTOPIA → Permissions → Location.'
  : 'Your device shared only an approximate location, so the city is shown. Turn on Location / GPS (and “Precise location” for your browser) for your exact area.'

const GEO_EVERY = 30 * 60 * 1000 // fresh GPS fix for "My location"
const OPEN_AGAIN = 30 * 60 * 1000 // away this long → back counts as a new app open (fresh GPS fix)

// ~300 m: a precise fix this far from the last one is a real move worth refetching for.
const moved = (a, b) => Math.abs(a.lat - b.lat) > 0.003 || Math.abs(a.lon - b.lon) > 0.003

/**
 * Bug #75: whether an automatic fix may replace the current place.
 * - A rough fix (network / IP: the same city-centre point for everyone, e.g. "Bara Bazar") never replaces a
 *   place the user chose or a precise fix. It may replace an older rough fix, or one saved before #75.
 * - A precise fix replaces anything (bug #56: the device's place wins on app open), unless it's the same spot.
 * - Same spot but the saved fix lacks the accuracy flags (saved before #75) or its approx flag differs:
 *   replace, so naming (city only) and the "approximate" tag follow the new fix.
 */
const mayReplace = (cur, next) => {
  if (!cur) return true
  if (cur.isGeo && next.isGeo && sameLoc(cur, next) &&
    (cur.accuracy == null || (cur.approx && !next.approx))) return true // legacy record, or rough → precise (never the reverse)
  if (next.approx) return Boolean(cur.isGeo && cur.approx !== false && !sameLoc(cur, next))
  if (!cur.isGeo || cur.approx !== false) return true
  return moved(cur, next)
}

/**
 * Tracks the active location. On first visit it asks for the user's position
 * (the browser / Android shows its own permission prompt).
 */
export function useLocation() {
  const [location, setLocationState] = useState(() => load('location', null))
  const [recents, setRecents] = useState(() => load('recents', []))
  const [favourites, setFavourites] = useState(() => load('favourites', []))
  // Favourites saved from another device arrive through the account sync.
  useEffect(() => onSaved((key, value, from) => {
    if (key === 'favourites' && from === 'cloud' && Array.isArray(value)) setFavourites(value)
  }), [])
  const [geo, setGeo] = useState({ status: 'idle', message: null }) // idle | locating | granted | denied | off | unavailable | timeout | unsupported

  const stopWatch = useRef(null)
  useEffect(() => () => stopWatch.current?.(), [])
  const watch = useCallback((handlers) => {
    stopWatch.current?.()
    stopWatch.current = watchBestFix(handlers)
  }, [])

  const setLocation = useCallback((loc) => {
    stopWatch.current?.() // a place picked by hand wins over a fix still refining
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

  // Applies an automatic fix through the replacement rules. quiet = nobody asked (app open / return):
  // on a computer (Wi-Fi / IP fix only) that never replaces a searched or favourite place (#75).
  const applyFix = useCallback((next, quiet = false) => {
    setLocationState((cur) => {
      if (quiet && cur && !cur.isGeo && isDesktopWeb()) return cur
      if (!mayReplace(cur, next)) return cur
      save('location', next)
      return next
    })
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

  // "Use my location" (or first visit with nothing saved): the user is waiting, so show the first fix at
  // once and move to each more precise one as GPS refines it (up to ~20 s).
  const locate = useCallback(() => {
    if (!isNative && !('geolocation' in navigator)) {
      setGeo({ status: 'unsupported', message: GEO_MESSAGES.unsupported })
      return
    }
    setGeo({ status: 'locating', message: null })
    let first = true
    watch({
      onFix: (next) => {
        if (first) { first = false; setLocationState(next); save('location', next) } else applyFix(next)
        if (!next.approx) setGeo({ status: 'granted', message: null })
      },
      onDone: (best) => setGeo({ status: 'granted', message: best.approx ? APPROX_MESSAGE : null }),
      onFail: (kind) => setGeo({ status: kind, message: GEO_MESSAGES[kind] || GEO_MESSAGES.unavailable }),
    })
  }, [watch, applyFix])

  // Every app open (bug #56) and every 30 min while following: quiet. The saved place shows meanwhile and
  // only the best fix of the window is applied, through the replacement rules above.
  const fixQuietly = useCallback(() => {
    if (navigator.onLine === false) return
    if (!isNative && !('geolocation' in navigator)) return
    watch({
      onDone: (best) => {
        applyFix(best, true)
        setGeo({ status: 'granted', message: best.approx ? APPROX_MESSAGE : null })
      },
      onFail: (kind) => { if (kind === 'denied' || kind === 'off') setGeo({ status: kind, message: GEO_MESSAGES[kind] }) },
    })
  }, [watch, applyFix])

  useEffect(() => {
    if (!location) locate()
    else fixQuietly()
    let hiddenAt = 0
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt >= OPEN_AGAIN) fixQuietly()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Following the device ("My location"): a fresh fix every 30 min and when coming back online.
  // A searched / favourite place is never replaced here.
  const following = Boolean(location?.isGeo)
  useEffect(() => {
    if (!following) return undefined
    let last = Date.now()
    const refresh = () => {
      if (Date.now() - last < GEO_EVERY - 5000 || navigator.onLine === false) return
      last = Date.now()
      watch({
        onDone: (best) => setLocationState((cur) => {
          if (!cur?.isGeo || !mayReplace(cur, best)) return cur
          save('location', best)
          return best
        }),
      })
    }
    const id = setInterval(refresh, GEO_EVERY)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(id)
      window.removeEventListener('online', refresh)
    }
  }, [following, watch])

  return { location, setLocation, locate, geo, recents, favourites, isFavourite, toggleFavourite, removeFavourite }
}

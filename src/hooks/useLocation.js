import { useCallback, useEffect, useRef, useState } from 'react'
import { load, onSaved, save } from '../utils/storage.js'
import { sameLoc } from '../utils/location.js'
import { watchBestFix } from '../services/deviceLocation.js'
import { decideFix, FRESH_MS, LocationCoordinator } from '../services/locationCoordinator.js'
import { isNative } from '../native.js'

const GEO_MESSAGES = {
  denied: isNative
    ? 'Location permission is off for this app. Allow it in Settings → Apps → EUTOPIA → Permissions → Location, or search for a place.'
    : 'Location permission was denied. Search for a city instead, or allow location access in your browser.',
  off: 'Your phone’s Location is switched off. Turn it on in quick settings, then tap “Use my location”.',
  unavailable: 'Your device could not determine a location. Search for a city instead.',
  timeout: 'Finding your location took too long. Try again outdoors or near a window, or search for a city.',
  unsupported: 'This browser does not support location detection. Search for a city instead.',
}
// Shown when the best fix we got is still rough (network / IP based, worse than ~2 km).
const APPROX_MESSAGE = isNative
  ? 'Only an approximate location was shared. For your exact area turn on “Use precise location”: Settings → Apps → EUTOPIA → Permissions → Location.'
  : 'Your device shared only an approximate location, so the city is shown. Turn on Location / GPS (and “Precise location” for your browser) for your exact area.'

const VISIT_GAP = 30 * 60 * 1000 // away this long → coming back is a new visit (a searched city ends)
const FOLLOW_EVERY = 10 * 60 * 1000 // while the app stays open in front of the user

// A searched city lasts for this visit only: the mark lives in the tab session, not in saved settings.
const VISIT = 'eutopia.visitCity'
const visitCity = {
  get: () => { try { return sessionStorage.getItem(VISIT) === '1' } catch { return false } },
  set: (on) => { try { if (on) sessionStorage.setItem(VISIT, '1'); else sessionStorage.removeItem(VISIT) } catch { /* private mode */ } },
}

/** Place to show the moment the app opens: pinned city → this visit's city → last device position → last place. */
function firstPlace() {
  const pinned = load('pinnedPlace', null)
  if (pinned) return pinned
  const saved = load('location', null)
  if (saved && !saved.isGeo && !visitCity.get()) return load('deviceLocation', null) || saved
  return saved
}

/**
 * Tracks the active location. It follows the device by default; all refreshing goes through one
 * LocationCoordinator. A searched city lasts for the visit, a pinned city stays until it is unpinned.
 */
export function useLocation() {
  const [location, setLocationState] = useState(firstPlace)
  const [pinned, setPinned] = useState(() => load('pinnedPlace', null))
  const [recents, setRecents] = useState(() => load('recents', []))
  const [favourites, setFavourites] = useState(() => load('favourites', []))
  const [phase, setPhase] = useState({ phase: 'idle', at: load('locationAt', 0) })
  const [suggestion, setSuggestion] = useState(null) // a rough fix far from the place on screen
  // Favourites saved from another device arrive through the account sync.
  useEffect(() => onSaved((key, value, from) => {
    if (key === 'favourites' && from === 'cloud' && Array.isArray(value)) setFavourites(value)
  }), [])

  const cur = useRef(location)
  cur.current = location
  const pinnedRef = useRef(pinned)
  pinnedRef.current = pinned
  const asked = useRef(false) // the user tapped "Use my location": show whatever comes, even a rough fix

  const show = useCallback((loc) => {
    cur.current = loc
    setLocationState(loc)
    save('location', loc)
    if (loc?.isGeo) save('deviceLocation', loc)
  }, [])
  const unpin = () => {
    if (!pinnedRef.current) return
    pinnedRef.current = null
    setPinned(null)
    save('pinnedPlace', null)
  }

  const coord = useRef(null)
  if (!coord.current) {
    coord.current = new LocationCoordinator({
      watch: (h) => watchBestFix(h),
      last: load('locationAt', 0),
      online: () => navigator.onLine !== false,
      canRun: () => asked.current || (!pinnedRef.current && !visitCity.get()),
      onFix: (loc, { final }) => {
        const verdict = asked.current && !cur.current?.isGeo ? 'replace' : decideFix(cur.current, loc)
        if (verdict === 'replace') { show(loc); setSuggestion(null) } else if (verdict === 'suggest' && final) setSuggestion(loc)
        if (final) asked.current = false
        save('locationAt', Date.now())
      },
      onPhase: (p) => { if (p.phase === 'failed') asked.current = false; setPhase(p) },
    })
  }

  const setLocation = useCallback((loc) => {
    coord.current.cancel() // a place picked by hand wins over a fix still refining
    asked.current = false
    setSuggestion(null)
    setPhase((p) => ({ phase: 'idle', at: p.at }))
    visitCity.set(Boolean(loc && !loc.isGeo))
    if (!sameLoc(pinnedRef.current, loc)) unpin()
    show(loc)
    if (loc && !loc.isGeo && loc.name) {
      setRecents((prev) => {
        const next = [loc, ...prev.filter((r) => !sameLoc(r, loc))].slice(0, 6)
        save('recents', next)
        return next
      })
    }
  }, [show])

  /** "Use my location" / Retry: the user is waiting, so it runs now whatever the age of the last fix. */
  const locate = useCallback(() => {
    visitCity.set(false)
    unpin()
    setSuggestion(null)
    if (!isNative && !('geolocation' in navigator)) { setPhase({ phase: 'failed', reason: 'unsupported' }); return }
    asked.current = true
    coord.current.request({ force: true })
  }, [])

  /** Keep this city across visits, or go back to following the device. */
  const togglePin = useCallback((place) => {
    if (pinnedRef.current) { locate(); return }
    const keep = { ...place, isGeo: false }
    coord.current.cancel()
    pinnedRef.current = keep
    setPinned(keep)
    save('pinnedPlace', keep)
    visitCity.set(false)
    show(keep)
  }, [locate, show])

  /** The user dragged the pin on the map to where they really are. */
  const adjust = useCallback((lat, lon) => {
    const raw = cur.current
    coord.current.cancel()
    visitCity.set(false)
    show({ lat: +lat.toFixed(5), lon: +lon.toFixed(5), name: null, isGeo: true, accuracy: 25, approx: false, adjusted: raw ? { lat: raw.lat, lon: raw.lon } : { lat, lon } })
  }, [show])

  const acceptSuggestion = useCallback(() => {
    if (!suggestion) return
    visitCity.set(false)
    show(suggestion)
    setSuggestion(null)
  }, [show, suggestion])
  const dismissSuggestion = useCallback(() => setSuggestion(null), [])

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

  // Every way the app can come back to the front. The coordinator keeps them to one refresh.
  useEffect(() => {
    const c = coord.current
    if (!cur.current) { asked.current = true; c.request({ force: true }) } else c.request()
    let hiddenAt = 0
    const open = () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return }
      if (hiddenAt && Date.now() - hiddenAt >= VISIT_GAP && !pinnedRef.current && visitCity.get()) {
        visitCity.set(false) // a new visit: back to following the device
        const device = load('deviceLocation', null)
        if (device) show(device)
      }
      hiddenAt = 0
      c.request()
    }
    document.addEventListener('visibilitychange', open)
    window.addEventListener('pageshow', open)
    window.addEventListener('focus', open)
    window.addEventListener('online', open)
    const id = setInterval(() => { if (document.visibilityState === 'visible') c.request() }, FOLLOW_EVERY)
    return () => {
      c.cancel()
      clearInterval(id)
      document.removeEventListener('visibilitychange', open)
      window.removeEventListener('pageshow', open)
      window.removeEventListener('focus', open)
      window.removeEventListener('online', open)
    }
  }, [show])

  // What the rest of the app reads: status + a sentence the user can act on.
  const geo = {
    status: phase.phase === 'updating' ? 'locating' : phase.phase === 'failed' ? phase.reason : phase.phase === 'done' ? 'granted' : 'idle',
    message: phase.phase === 'failed' ? GEO_MESSAGES[phase.reason] || GEO_MESSAGES.unavailable
      : phase.phase === 'done' && location?.isGeo && location.approx ? APPROX_MESSAGE : null,
    phase: phase.phase,
    retrying: Boolean(phase.retrying),
    at: phase.at || 0,
    fresh: Date.now() - (phase.at || 0) < FRESH_MS,
  }

  return {
    location, setLocation, locate, geo, recents, favourites, isFavourite, toggleFavourite, removeFavourite,
    pinned, togglePin, adjust, suggestion, acceptSuggestion, dismissSuggestion,
  }
}

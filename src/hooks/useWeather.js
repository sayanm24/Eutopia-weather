import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchWeather } from '../services/weatherApi.js'
import { FRESH_MS, metresBetween } from '../services/locationCoordinator.js'

const EMPTY = { data: null, status: 'idle', error: null, refreshing: false }

/**
 * Live weather for a location with a configurable refresh interval.
 * - A location change clears the old data (we never show city A's numbers under city B).
 * - A failed background refresh keeps the last real data and exposes the error (stale state).
 * - Refetches when the connection returns or a hidden tab becomes visible with stale data.
 */
export function useWeather(location, refreshMin) {
  const [state, setState] = useState(EMPTY)
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const req = useRef(0)
  const locRef = useRef(location)
  locRef.current = location
  // #75: name + approx are part of the key — the same point re-labelled (rough fix → city name, or a
  // searched place at the same coordinates) must refetch, or the old name ("Bara Bazar") stays on screen.
  const key = location ? `${location.lat},${location.lon}|${location.name || ''}|${location.approx ? 1 : 0}` : ''

  const run = useCallback(async (silent) => {
    const loc = locRef.current
    if (!loc) return
    const id = ++req.current
    setState((s) => (silent && s.data
      ? { ...s, refreshing: true }
      : { data: null, status: 'loading', error: null, refreshing: true }))
    try {
      const data = await fetchWeather(loc)
      if (id !== req.current) return
      const { naming, ...shownData } = data
      setState((s) => {
        // The name we already had for this very spot beats "Current location" while the new one is looked up.
        const old = s.data?.location
        const keep = naming && old && metresBetween(old, loc) < 150 ? { ...shownData.location, name: old.name, admin: old.admin, country: old.country } : shownData.location
        return { data: { ...shownData, location: keep }, status: 'ready', error: null, refreshing: false }
      })
      naming?.then((place) => { if (place && id === req.current) setState((s) => (s.data ? { ...s, data: { ...s.data, location: place } } : s)) })
    } catch (error) {
      if (id !== req.current) return
      setState((s) => (silent && s.data
        ? { ...s, error, refreshing: false }
        : { data: null, status: 'error', error, refreshing: false }))
    }
  }, [])

  // Initial load / location change
  // (a small move of the same device, e.g. GPS refining, updates in place instead of blanking the page)
  const shown = useRef(null)
  useEffect(() => {
    if (!key) { setState(EMPTY); return }
    const prev = shown.current
    const next = locRef.current
    shown.current = next
    run(Boolean(prev?.isGeo && next?.isGeo && metresBetween(prev, next) < 3000))
  }, [key, run])

  // Periodic refresh
  useEffect(() => {
    if (!key) return
    const id = setInterval(() => { if (!document.hidden) run(true) }, Math.max(1, refreshMin) * 60000)
    return () => clearInterval(id)
  }, [key, refreshMin, run])

  // Connectivity + tab visibility
  const stateRef = useRef(state)
  stateRef.current = state
  useEffect(() => {
    const onOnline = () => { setOnline(true); if (locRef.current) run(Boolean(stateRef.current.data)) }
    const onOffline = () => setOnline(false)
    // Back in front of the user (tab, app switch, back-forward cache): refresh anything over 2 minutes old.
    const onVisible = () => {
      const s = stateRef.current
      if (document.hidden || !locRef.current || s.refreshing || navigator.onLine === false) return
      if (!s.data ? s.status === 'error' : Date.now() - s.data.fetchedAt > FRESH_MS) run(Boolean(s.data))
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [run])

  const refresh = useCallback(() => run(Boolean(stateRef.current.data)), [run])
  return { ...state, online, refresh }
}

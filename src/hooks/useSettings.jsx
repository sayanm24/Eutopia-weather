import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { load, onSaved, save } from '../utils/storage.js'

const DEFAULTS = {
  units: 'metric', // metric | imperial
  h12: false,
  refreshMin: 10,
  thunderSound: false,
  thunderVolume: 0.5,
  quality: 'auto', // auto | low | high
  motion: 'auto', // auto | reduced
}

const SettingsContext = createContext(null)

function useMediaQuery(query) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

export function SettingsProvider({ children }) {
  // `saved` is what's stored on this device; `settings` is what's applied now. Changes apply at once (live
  // preview) but are only kept after saveSettings(); discardSettings() goes back to the saved values.
  const [saved, setSaved] = useState(() => ({ ...DEFAULTS, ...load('settings', {}) }))
  const [settings, setSettings] = useState(saved)
  // Simulation is deliberately NOT persisted: a reload always returns to live weather.
  const [sim, setSim] = useState({ env: null, time: 'day' })

  // Settings saved from another device arrive through the account sync.
  useEffect(() => onSaved((key, value, from) => {
    if (key !== 'settings' || from !== 'cloud') return
    const next = { ...DEFAULTS, ...value }
    setSaved(next)
    setSettings(next)
  }), [])

  const update = useCallback((patch) => setSettings((s) => ({ ...s, ...patch })), [])
  const dirty = Object.keys(DEFAULTS).some((k) => settings[k] !== saved[k])
  const saveSettings = useCallback(() => { save('settings', settings); setSaved(settings) }, [settings])
  const discardSettings = useCallback(() => setSettings(saved), [saved])
  const resetSettings = useCallback(() => setSettings({ ...DEFAULTS }), [])

  // Closing the tab with unsaved changes: let the browser ask first.
  useEffect(() => {
    if (!dirty) return
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const smallScreen = useMediaQuery('(max-width: 820px), (pointer: coarse)')
  const prefersReduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const lowPower = settings.quality === 'low' || (settings.quality === 'auto' && smallScreen)
  const reducedMotion = settings.motion === 'reduced' || prefersReduced

  const value = useMemo(
    () => ({ settings, update, dirty, saveSettings, discardSettings, resetSettings, sim, setSim, lowPower, reducedMotion, prefersReduced }),
    [settings, update, dirty, saveSettings, discardSettings, resetSettings, sim, lowPower, reducedMotion, prefersReduced],
  )
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export const useSettings = () => useContext(SettingsContext)

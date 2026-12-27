import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { load, onSaved, save } from '../utils/storage.js'
import { autoLevel, chipFail, chipFailed, LEVELS, QualityWatch } from '../sky/quality.js'

const DEFAULTS = {
  units: 'metric', // metric | imperial
  h12: false,
  refreshMin: 10,
  thunderSound: false,
  thunderVolume: 0.5,
  quality: 'auto', // auto | lite | medium | high | ultra
  motion: 'auto', // auto | reduced
  tilt: false, // phone tilt moves the sky (asks for permission on iPhone)
  pulse: true, // the page breathes softly with the music
  personal: true, // learn from listening history and use it for picks
  countMisses: false, // count searches that found nothing, without identity (asked first)
}

// Saved before the four levels existed: Low / High.
const modern = (s) => ({ ...DEFAULTS, ...s, quality: s?.quality === 'low' ? 'medium' : s?.quality || 'auto' })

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
  const [saved, setSaved] = useState(() => modern(load('settings', {})))
  const [settings, setSettings] = useState(saved)
  // Simulation is deliberately NOT persisted: a reload always returns to live weather.
  const [sim, setSim] = useState({ env: null, time: 'day' })

  // Settings saved from another device arrive through the account sync.
  useEffect(() => onSaved((key, value, from) => {
    if (key !== 'settings' || from !== 'cloud') return
    const next = modern(value)
    setSaved(next)
    setSettings(next)
  }), [])

  const update = useCallback((patch) => setSettings((s) => ({ ...s, ...patch })), [])
  const dirty = Object.keys(DEFAULTS).some((k) => settings[k] !== saved[k])
  const saveSettings = useCallback(() => { save('settings', settings); setSaved(settings) }, [settings])
  /** Change and keep at once: for choices made outside the Settings page. */
  const keep = useCallback((patch) => {
    const next = { ...modern(load('settings', {})), ...patch }
    save('settings', next); setSaved(next); setSettings((s) => ({ ...s, ...patch }))
  }, [])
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
  // Auto: a guess at the start of the visit that live frame times can only lower (sky/quality.js).
  const [auto, setAuto] = useState(autoLevel)
  // A graphics chip that broke the live sky gets the films everywhere, whatever level is chosen.
  const [films, setFilms] = useState(chipFailed)
  const level = films ? 'lite' : LEVELS.includes(settings.quality) ? settings.quality : auto
  const watch = useRef(null)
  if (!watch.current || watch.current.level !== level || watch.current.auto !== (settings.quality === 'auto')) {
    watch.current = new QualityWatch(level, setAuto, settings.quality === 'auto')
  }
  const reportFps = useCallback((fps) => watch.current.report(fps), [])
  const useFilms = useCallback((keep = true) => { if (keep) chipFail(); setFilms(true) }, [])
  useEffect(() => { document.documentElement.dataset.level = level }, [level])
  const lowPower = level === 'lite' || level === 'medium' || (settings.quality === 'auto' && smallScreen)
  const reducedMotion = settings.motion === 'reduced' || prefersReduced

  const value = useMemo(
    () => ({ settings, update, keep, dirty, saveSettings, discardSettings, resetSettings, sim, setSim, lowPower, level, films, useFilms, reportFps, reducedMotion, prefersReduced }),
    [settings, update, keep, dirty, saveSettings, discardSettings, resetSettings, sim, lowPower, level, films, useFilms, reportFps, reducedMotion, prefersReduced],
  )
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export const useSettings = () => useContext(SettingsContext)

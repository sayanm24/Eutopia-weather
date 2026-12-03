import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {
  Layers, Maximize, Minimize, Play, Pause, X, Loader2, TriangleAlert, Spline, ChevronRight,
} from 'lucide-react'
import { Wind } from '../WeatherCards/meteoIcons.jsx'
import { LAYERS, LEVELS, MODELS, WIND_LAYER, SURFACE_BUNDLE, layerById, isGridLayer, fetchVars, display } from './mapLayers.js'
import { renderField, sample, vectorAt, nearestVector, isolines, timeIndex, legend } from './field.js'
import { ParticleLayer } from './particles.js'
import { BASEMAPS, buildStyle } from './mapStyles.js'
import PointForecast from './PointForecast.jsx'
import { fetchGrid, fetchImagery } from '../../services/mapDataApi.js'
import { useSettings } from '../../hooks/useSettings.jsx'
import { load, save } from '../../utils/storage.js'
import { loadLandMask } from './landMask.js'

const EMPTY_IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
const WORLD = [[-180, 85], [180, 85], [180, -85], [-180, -85]]
const GROUPS = [...new Set(LAYERS.map((l) => l.group))]
const fmtTime = (unix, h12, withDay = true) => new Date(unix * 1000).toLocaleString(undefined, {
  ...(withDay ? { weekday: 'short', day: 'numeric' } : {}), hour: 'numeric', minute: '2-digit', hour12: h12,
})

/** Area to fetch for the current view: the whole world when zoomed out, else the padded viewport. */
function viewBox(map) {
  const z = map.getZoom()
  const b = map.getBounds()
  let w = b.getWest(); let e = b.getEast()
  const s0 = b.getSouth(); const n0 = b.getNorth()
  if (z < 2.3 || e - w >= 150) return { w: -180, e: 180, s: -78, n: 80, nx: 16, ny: 9, global: true }
  const dx = (e - w) * 0.2; const dy = (n0 - s0) * 0.2
  w -= dx; e += dx
  const s = Math.max(-84, s0 - dy); const n = Math.min(84, n0 + dy)
  const shift = Math.floor((w + 180) / 360) * 360
  w -= shift; e -= shift
  const q = (v, f) => f(v * 2) / 2 // 0.5° steps so small pans hit the cache
  const box = { w: q(w, Math.floor), e: q(e, Math.ceil), s: q(s, Math.floor), n: q(n, Math.ceil) }
  const aspect = ((box.e - box.w) * Math.cos((((box.s + box.n) / 2) * Math.PI) / 180)) / Math.max(1, box.n - box.s)
  // ~110 points per request keeps a session well inside Open-Meteo's free per-minute budget.
  const nx = Math.max(7, Math.min(16, Math.round(Math.sqrt(110 * aspect))))
  return { ...box, nx, ny: Math.max(6, Math.min(12, Math.round(110 / nx))), global: false }
}
/** True when the already-fetched area still serves the new view at a similar resolution (no refetch). */
const covers = (v, n) => Boolean(v) && (v.global ? n.global
  : !n.global && n.w >= v.w && n.e <= v.e && n.s >= v.s && n.n <= v.n && v.e - v.w <= (n.e - n.w) * 2.5)

/**
 * Fetches a gridded field for the current view; keeps showing the last one until the next arrives.
 * On a rate limit it waits 30 s and retries by itself.
 */
function useGrid({ src, vars, model, view, enabled }) {
  const [state, setState] = useState({ grid: null, status: 'idle', error: null })
  const [retry, setRetry] = useState(0)
  const key = enabled && view ? `${src}|${vars.join(',')}|${model}|${view.w},${view.s},${view.e},${view.n}|${retry}` : ''
  useEffect(() => {
    if (!key) return undefined
    let live = true
    let timer = 0
    setState((s) => ({ ...s, status: 'loading', error: null }))
    fetchGrid({ src, vars, model: src === 'forecast' ? model : null, bbox: view, nx: view.nx, ny: view.ny, max: view.global ? 330 : 300 })
      .then((grid) => { if (live) setState({ grid: { ...grid, global: view.global }, status: 'ready', error: null }) })
      .catch((error) => {
        if (!live) return
        // Rate limits wait 30 s; passing upstream / network failures retry sooner, backing off to 60 s.
        const limited = error.kind === 'rate-limit'
        const transient = limited || ['server', 'timeout', 'network'].includes(error.kind)
        const wait = limited ? 30 : Math.min(60, 8 * 2 ** Math.min(retry, 3))
        setState((s) => ({ ...s, status: 'error', error: transient ? { message: `${limited ? 'Map data is busy' : 'Map data didn’t load'}. Retrying in ${wait} s…` } : error }))
        if (transient) timer = setTimeout(() => setRetry((r) => r + 1), wait * 1000)
      })
    return () => { live = false; clearTimeout(timer) }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return enabled ? state : { grid: null, status: 'idle', error: null }
}

export default function WeatherMap({ location, h12, onOpenForecast }) {
  const { settings, lowPower, reducedMotion } = useSettings()
  const units = settings.units
  const wrapRef = useRef(null)
  const mapEl = useRef(null)
  const particleEl = useRef(null)
  const mapRef = useRef(null)
  const particlesRef = useRef(null)
  const pointMarker = useRef(null)
  const homeMarker = useRef(null)

  const [base, setBase] = useState('satellite')
  // 2D (flat) or 3D (globe), as on Windy. Remembered; phones and tablets start in the lighter 2D view.
  const [globe, setGlobeState] = useState(() => load('mapGlobe', !lowPower))
  const setGlobe = (on) => { setGlobeState(on); save('mapGlobe', on) }
  const [layerId, setLayerId] = useState('wind')
  const [level, setLevel] = useState('surface')
  const [model, setModel] = useState('best_match')
  const [showParticles, setShowParticles] = useState(true)
  const [showIsobars, setShowIsobars] = useState(false)
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth > 900)
  const [styleGen, setStyleGen] = useState(0) // bumps after every (re)load of the base style
  const [renderTick, setRenderTick] = useState(0) // bumps once overlays are (re)installed
  const [view, setView] = useState(null)
  const [time, setTime] = useState(() => Math.floor(Date.now() / 3600000) * 3600)
  const [frameIdx, setFrameIdx] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [imagery, setImagery] = useState({ radar: [], satellite: [], status: 'idle' })
  const [cursor, setCursor] = useState(null)
  const [point, setPoint] = useState(null)
  const [full, setFull] = useState(false)
  const [mapError, setMapError] = useState(null)
  const [landMask, setLandMask] = useState(null)

  const layer = layerById(layerId)
  // The coastline mask loads only when an ocean layer is first opened (lazy chunk, ~150 kB gzipped).
  useEffect(() => {
    if (layer.src !== 'marine' || landMask) return
    loadLandMask(lowPower ? 1440 : 2880).then(setLandMask).catch(() => setMapError('Coastline data failed to load.'))
  }, [layer.src]) // eslint-disable-line react-hooks/exhaustive-deps
  const gridLayer = isGridLayer(layer)
  const lvl = layer.levels ? level : 'surface'
  const vars = useMemo(() => (gridLayer ? layer.vars(lvl) : []), [layer, lvl, gridLayer])

  // Gridded data: the active layer, plus surface wind for particles and pressure for isobars when overlaid.
  const bundle = useMemo(() => (gridLayer ? fetchVars(layer, lvl) : []), [layer, lvl, gridLayer])
  const mainState = useGrid({ src: layer.src, vars: bundle, model, view, enabled: gridLayer })
  // A grid still held from the previous layer must not be drawn with this layer's variables.
  const main = { ...mainState, grid: mainState.grid?.data?.[vars[0]] ? mainState.grid : null }
  // Particles and isobars both come from the surface bundle: one shared request (often the main one).
  const needWind = showParticles && !layer.particles
  const wind = useGrid({ src: 'forecast', vars: SURFACE_BUNDLE, model, view, enabled: needWind })
  const needPressure = showIsobars && layerId !== 'pressure'
  const pressure = useGrid({ src: 'forecast', vars: SURFACE_BUNDLE, model, view, enabled: needPressure })
  const pressureGrid = layerId === 'pressure' ? main.grid : pressure.grid

  // ── Map setup ─────────────────────────────────────────────
  useEffect(() => {
    let disposed = false
    let map
    buildStyle(base, { globe }).then((style) => {
      if (disposed) return
      map = new maplibregl.Map({
        container: mapEl.current,
        style,
        center: location ? [location.lon, location.lat] : [10, 25],
        zoom: location ? 2.6 : 1.6,
        attributionControl: { compact: true },
        // Like Windy: north-up, no tilt or rotation (also avoids accidental gestures on phones).
        maxPitch: 0,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        // Lighter rendering for low-memory phones: fewer pixels, smaller tile cache, no fades or MSAA.
        ...(lowPower ? {
          pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
          maxTileCacheSize: 60,
          fadeDuration: 0,
          canvasContextAttributes: { antialias: false, powerPreference: 'low-power' },
        } : {}),
      })
      mapRef.current = map
      map.touchZoomRotate.disableRotation()
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
      map.addControl(new maplibregl.ScaleControl({ unit: units === 'imperial' ? 'imperial' : 'metric' }), 'top-left')
      map.on('style.load', () => setStyleGen((g) => g + 1))
      map.on('error', (e) => { if (e?.error?.message && !/tile|Failed to fetch|AbortError/i.test(e.error.message)) setMapError(e.error.message) })
      const update = () => setView((v) => {
        const next = viewBox(map)
        return covers(v, next) ? v : next
      })
      let t = 0
      map.on('moveend', () => { clearTimeout(t); t = setTimeout(update, 350) })
      map.once('load', update)
      // Credits stay behind the (i) button (the imagery licences require them) instead of opening over the map (bug #26).
      // MapLibre opens it whenever the control is (re)built, so close it on every style load too.
      // Stops once the listener taps (i) themselves.
      let creditsTapped = false
      mapEl.current?.addEventListener('click', (e) => { if (e.target.closest?.('.maplibregl-ctrl-attrib-button')) creditsTapped = true })
      const closeCredits = () => { if (!creditsTapped) mapEl.current?.querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show') }
      closeCredits(); map.on('load', closeCredits); map.on('idle', closeCredits); map.on('styledata', closeCredits)
      map.on('click', (e) => setPoint({ lng: e.lngLat.lng, lat: e.lngLat.lat }))
      let raf = 0
      map.on('mousemove', (e) => {
        if (raf) return
        raf = requestAnimationFrame(() => { raf = 0; setCursor({ lng: e.lngLat.lng, lat: e.lngLat.lat }) })
      })
      map.getCanvas().addEventListener('mouseleave', () => setCursor(null))
      particlesRef.current = new ParticleLayer(map, particleEl.current, { lowPower })
    }).catch((err) => setMapError(err.message))
    return () => {
      disposed = true
      particlesRef.current?.destroy()
      map?.remove()
      mapRef.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Base map changes rebuild the style; overlays are re-added on style.load.
  const firstRun = useRef(true)
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return }
    const map = mapRef.current
    if (!map) return
    let cancelled = false
    // diff:false — always rebuild cleanly; overlays are re-added on style.load.
    buildStyle(base, { globe }).then((style) => { if (!cancelled) map.setStyle(style, { diff: false }) }).catch((err) => setMapError(err.message))
    return () => { cancelled = true }
  }, [base]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleGen) return
    map.setProjection({ type: globe ? 'globe' : 'mercator' })
    // Old trails belong to the other projection: wipe and reseed once the new one has rendered.
    map.once('idle', () => { particlesRef.current?.clear(); particlesRef.current?.respawnAll() })
  }, [globe, styleGen])

  // Weather overlay sources/layers, re-installed after every style load.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleGen) return
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    if (!map.getSource('wx-field')) map.addSource('wx-field', { type: 'image', url: EMPTY_IMG, coordinates: WORLD })
    if (!map.getLayer('wx-field')) {
      map.addLayer({ id: 'wx-field', type: 'raster', source: 'wx-field', paint: { 'raster-opacity': 0.72, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, firstSymbol)
    }
    if (!map.getSource('wx-iso')) map.addSource('wx-iso', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
    if (!map.getLayer('wx-iso-line')) {
      map.addLayer({ id: 'wx-iso-line', type: 'line', source: 'wx-iso', paint: { 'line-color': 'rgba(255,255,255,0.7)', 'line-width': 1.1 } })
      map.addLayer({
        id: 'wx-iso-label', type: 'symbol', source: 'wx-iso',
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'symbol-spacing': 280 },
        paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(0,0,0,0.75)', 'text-halo-width': 1.3 },
      })
    }
    setRenderTick((n) => n + 1)
  }, [styleGen])

  // ── Time ──────────────────────────────────────────────────
  const imageryFrames = layer.src === 'radar' ? imagery.radar : layer.src === 'satellite' ? imagery.satellite : []
  const forecastTimes = useMemo(() => {
    const times = main.grid?.times || wind.grid?.times || []
    const now = Math.floor(Date.now() / 3600000) * 3600
    return times.filter((t) => t >= now)
  }, [main.grid, wind.grid])

  // One small index request on open tells us which live imagery RainViewer currently serves.
  useEffect(() => {
    setImagery((s) => ({ ...s, status: 'loading' }))
    fetchImagery()
      .then((d) => setImagery({ ...d, status: 'ready' }))
      .catch(() => setImagery({ radar: [], satellite: [], status: 'error' }))
  }, [])
  const imageryMissing = (l) => (l.src === 'radar' || l.src === 'satellite') && imagery.status !== 'loading' && !imagery[l.src]?.length

  useEffect(() => {
    if (!imageryFrames.length) return
    const lastPast = imageryFrames.map((f) => f.kind).lastIndexOf('past')
    setFrameIdx(lastPast >= 0 ? lastPast : imageryFrames.length - 1)
  }, [layer.src, imageryFrames.length]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!playing) return undefined
    const id = setInterval(() => {
      if (!gridLayer) setFrameIdx((i) => (imageryFrames.length ? (i + 1) % imageryFrames.length : i))
      else {
        setTime((t) => {
          const i = forecastTimes.indexOf(t)
          return forecastTimes[(i + 1) % forecastTimes.length] ?? t
        })
      }
    }, gridLayer ? 750 : 550)
    return () => clearInterval(id)
  }, [playing, gridLayer, imageryFrames.length, forecastTimes])

  const t = timeIndex(main.grid, time)

  // ── Render the colour field ───────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    const src = map?.getSource('wx-field')
    if (!src) return
    if (!gridLayer || !main.grid || t < 0) { src.updateImage({ url: EMPTY_IMG, coordinates: WORLD }); return }
    const ocean = layer.src === 'marine'
    if (ocean && !landMask) { src.updateImage({ url: EMPTY_IMG, coordinates: WORLD }); return } // wait for the mask
    const { url, coordinates } = renderField(main.grid, vars[0], t, layer.palette, lowPower ? 512 : 1024, { mask: ocean ? landMask : null })
    src.updateImage({ url, coordinates })
    map.setPaintProperty('wx-field', 'raster-opacity', base === 'satellite' || base === 'hybrid' ? 0.62 : 0.72)
  }, [main.grid, t, vars, layer, gridLayer, renderTick, base, lowPower, landMask])

  // Radar / satellite tiles
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleGen) return
    const frame = imageryFrames[frameIdx]
    if (map.getLayer('wx-imagery')) map.removeLayer('wx-imagery')
    if (map.getSource('wx-imagery')) map.removeSource('wx-imagery')
    if (gridLayer || !frame) return
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    map.addSource('wx-imagery', { type: 'raster', tiles: [frame.url], tileSize: 256, maxzoom: 7, attribution: '<a href="https://www.rainviewer.com/">RainViewer</a>' })
    map.addLayer({ id: 'wx-imagery', type: 'raster', source: 'wx-imagery', paint: { 'raster-opacity': layer.src === 'satellite' ? 0.75 : 0.85, 'raster-fade-duration': 0 } }, firstSymbol)
  }, [frameIdx, imageryFrames, gridLayer, styleGen, layer.src])

  // Isobars
  useEffect(() => {
    const src = mapRef.current?.getSource('wx-iso')
    if (!src) return
    const on = (showIsobars || layerId === 'pressure') && pressureGrid
    const ti = on ? timeIndex(pressureGrid, time) : -1
    if (!on || ti < 0) { src.setData({ type: 'FeatureCollection', features: [] }); return }
    const fc = isolines(pressureGrid, 'pressure_msl', ti, 4)
    fc.features.forEach((f) => { f.properties.label = `${display('hpa', f.properties.value, units).value}` })
    src.setData(fc)
  }, [pressureGrid, showIsobars, layerId, time, renderTick, units])

  // Particles: the layer's own vectors (wind, waves), or surface wind as an overlay.
  useEffect(() => {
    const pl = particlesRef.current
    if (!pl) return
    const g = layer.particles ? main.grid : wind.grid
    const [sv, dv] = layer.particles ? vars : WIND_LAYER.vars('surface')
    const ti = timeIndex(g, time)
    const ocean = layer.src === 'marine'
    if (!showParticles || reducedMotion || !g || ti < 0 || !g.data[dv] || (ocean && !landMask)) { pl.setField(null); pl.stop(); return }
    // Waves and swell: particles only on water, with the nearest sea value filling coastal gaps.
    const field = ocean
      ? (lng, lat) => vectorAt(g, sv, dv, ti, lng, lat) || nearestVector(g, sv, dv, ti, lng, lat)
      : (lng, lat) => vectorAt(g, sv, dv, ti, lng, lat)
    pl.setField(field, ocean ? 'waves' : 'wind', { mask: ocean ? landMask : null })
    pl.start()
  }, [main.grid, wind.grid, layer, vars, time, showParticles, reducedMotion, landMask])

  // App location → mark it; fly there when it changes (the map already opens centred on it).
  const lastLoc = useRef(location ? `${location.lat},${location.lon}` : '')
  useEffect(() => {
    const map = mapRef.current
    if (!map || !location) return
    homeMarker.current?.remove()
    const el = document.createElement('div'); el.className = 'wm-home'
    homeMarker.current = new maplibregl.Marker({ element: el }).setLngLat([location.lon, location.lat]).addTo(map)
    const key = `${location.lat},${location.lon}`
    if (key !== lastLoc.current) {
      lastLoc.current = key
      map.flyTo({ center: [location.lon, location.lat], zoom: Math.max(map.getZoom(), 4.5), duration: 1600 })
    }
  }, [location?.lat, location?.lon, styleGen > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  // Clicked point marker
  useEffect(() => {
    const map = mapRef.current
    pointMarker.current?.remove()
    if (!map || !point) return
    const el = document.createElement('div'); el.className = 'wm-pin'
    pointMarker.current = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([point.lng, point.lat]).addTo(map)
  }, [point])

  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : wrapRef.current?.requestFullscreen?.())

  const valueAt = useCallback((lng, lat) => {
    if (!gridLayer || !main.grid || t < 0) return null
    const v = sample(main.grid, vars[0], t, lng, lat)
    return Number.isNaN(v) ? null : display(layer.unit, v, units)
  }, [gridLayer, main.grid, t, vars, layer, units])

  const cursorValue = cursor ? valueAt(cursor.lng, cursor.lat) : null
  const lg = gridLayer ? legend(layer.palette) : null
  const loading = main.status === 'loading' || (needWind && wind.status === 'loading')
  const error = main.status === 'error' ? main.error : null
  const frame = imageryFrames[frameIdx]

  // Legend ticks thinned so labels never collide.
  const ticks = useMemo(() => {
    if (!lg) return []
    const out = []
    for (const tk of lg.ticks) if (!out.length || tk.pos - out[out.length - 1].pos >= 13) out.push(tk)
    return out
  }, [lg])

  return (
    <div className={`wmap${full ? ' is-full' : ''}`} ref={wrapRef}>
      <div ref={mapEl} className="wmap-canvas" />
      <canvas ref={particleEl} className="wmap-particles" aria-hidden="true" />

      {/* Base map + view controls */}
      <div className="wm-top glass">
        <div className="segmented" role="radiogroup" aria-label="Base map">
          {BASEMAPS.map((b) => (
            <button key={b.id} role="radio" aria-checked={base === b.id} className={base === b.id ? 'active' : ''} onClick={() => setBase(b.id)}>{b.label}</button>
          ))}
        </div>
        <span className="wm-sep" />
        <div className="segmented wm-dim" role="radiogroup" aria-label="Map view">
          <button role="radio" aria-checked={!globe} className={!globe ? 'active' : ''} onClick={() => setGlobe(false)} title="Flat map">2D</button>
          <button role="radio" aria-checked={globe} className={globe ? 'active' : ''} onClick={() => setGlobe(true)} title="3D globe">3D</button>
        </div>
        <button className="wm-chip icon" onClick={toggleFull} aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen' : 'Full screen'}>
          {full ? <Minimize size={15} /> : <Maximize size={15} />}
        </button>
      </div>

      {/* Layer panel */}
      <button className={`wm-panel-toggle glass${panelOpen ? ' hidden' : ''}`} onClick={() => setPanelOpen(true)}>
        <layer.icon size={16} aria-hidden="true" /><span>{layer.label}</span><Layers size={16} aria-hidden="true" />
      </button>
      <aside className={`wm-panel glass${panelOpen ? ' open' : ''}`} aria-label="Weather layers">
        <header>
          <h2><Layers size={15} aria-hidden="true" /> Layers</h2>
          <button className="icon-btn" onClick={() => setPanelOpen(false)} aria-label="Close layers"><ChevronRight size={18} /></button>
        </header>
        <div className="wm-panel-body">
          {GROUPS.map((g) => (
            <section key={g}>
              <h3>{g}</h3>
              <ul>
                {LAYERS.filter((l) => l.group === g).map((l) => (
                  <li key={l.id}>
                    <button className={l.id === layerId ? 'active' : ''} aria-pressed={l.id === layerId} disabled={imageryMissing(l)}
                      title={imageryMissing(l) ? `${l.label} is not currently provided by RainViewer` : undefined}
                      onClick={() => { setLayerId(l.id); setPlaying(false); if (window.innerWidth <= 900) setPanelOpen(false) }}>
                      <l.icon size={15} strokeWidth={1.7} aria-hidden="true" /><span>{l.label}</span>
                      {imageryMissing(l) && <small className="wm-off">unavailable</small>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <section className="wm-opts">
            <h3>Options</h3>
            {layer.levels && (
              <label className="wm-select">
                <span>Altitude</span>
                <select value={level} onChange={(e) => setLevel(e.target.value)}>
                  {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                </select>
              </label>
            )}
            <label className={`wm-select${layer.src !== 'forecast' ? ' disabled' : ''}`}>
              <span>Forecast model</span>
              <select value={model} onChange={(e) => setModel(e.target.value)} disabled={layer.src !== 'forecast'}>
                {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label} — {m.note}</option>)}
              </select>
            </label>
            {layer.src !== 'forecast' && <p className="wm-note">{layer.src === 'marine' ? 'Marine data comes from the Open-Meteo wave model.' : layer.src === 'air' ? 'Air quality comes from CAMS via Open-Meteo.' : 'Live imagery from RainViewer.'}</p>}
            <button className={`wm-toggle${showParticles ? ' on' : ''}`} onClick={() => setShowParticles((v) => !v)} aria-pressed={showParticles}>
              <Wind size={15} aria-hidden="true" /> Animated {layer.src === 'marine' ? 'waves' : 'wind'} <i aria-hidden="true" />
            </button>
            <button className={`wm-toggle${showIsobars || layerId === 'pressure' ? ' on' : ''}`} disabled={layerId === 'pressure'} onClick={() => setShowIsobars((v) => !v)} aria-pressed={showIsobars || layerId === 'pressure'}>
              <Spline size={15} aria-hidden="true" /> Pressure isobars <i aria-hidden="true" />
            </button>
          </section>
        </div>
      </aside>

      {/* Status */}
      {(loading || error || mapError || (!gridLayer && imagery.status === 'loading')) && (
        <div className="wm-status glass" role="status">
          {error || mapError
            ? <><TriangleAlert size={15} aria-hidden="true" /> {error?.message || mapError}</>
            : <><Loader2 size={15} className="spin" aria-hidden="true" /> Loading {layer.label.toLowerCase()}…</>}
        </div>
      )}

      {/* Legend + cursor value */}
      <div className="wm-legend glass">
        <div className="wm-legend-head">
          <strong><layer.icon size={14} aria-hidden="true" /> {layer.label}{layer.levels && lvl !== 'surface' ? ` · ${LEVELS.find((l) => l.id === lvl).short}` : ''}</strong>
          {cursorValue && <span className="wm-cursor">{cursorValue.value} {cursorValue.unit}</span>}
        </div>
        {lg ? (
          <>
            <div className="wm-legend-bar" style={{ background: lg.gradient }} />
            <div className="wm-legend-ticks">
              {ticks.map((tk) => <span key={tk.v} style={{ left: `${tk.pos}%` }}>{display(layer.unit, tk.v, units).value}</span>)}
              <em>{display(layer.unit, layer.palette[0][0], units).unit}</em>
            </div>
          </>
        ) : (
          <p className="wm-note">{layer.src === 'radar' ? 'Observed precipitation (light → heavy), plus short-range nowcast.' : 'Infrared cloud-top imagery: brighter means higher, colder cloud tops.'}</p>
        )}
      </div>

      {/* Timeline */}
      <div className="wm-timeline glass">
        <button className="play-btn small" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Play'}
          disabled={gridLayer ? forecastTimes.length < 2 : imageryFrames.length < 2}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        {gridLayer ? (
          <ForecastScrubber times={forecastTimes} value={time} onChange={(v) => { setPlaying(false); setTime(v) }} h12={h12} />
        ) : (
          <div className="wm-scrub">
            <input type="range" min="0" max={Math.max(0, imageryFrames.length - 1)} value={Math.max(0, frameIdx)}
              onChange={(e) => { setPlaying(false); setFrameIdx(Number(e.target.value)) }} aria-label="Imagery time"
              style={{ '--fill': `${imageryFrames.length > 1 ? (frameIdx / (imageryFrames.length - 1)) * 100 : 0}%` }} />
          </div>
        )}
        <div className="wm-time">
          <strong>{gridLayer ? fmtTime(time, h12) : frame ? fmtTime(frame.time, h12, false) : '—'}</strong>
          <small>{gridLayer ? `${MODELS.find((m) => m.id === model)?.label} · your time` : frame?.kind === 'nowcast' ? 'Nowcast' : 'Observed'}</small>
        </div>
      </div>

      {point && (
        <PointForecast
          point={point} model={model} units={units} h12={h12} time={time}
          layerValue={valueAt(point.lng, point.lat)}
          layerLabel={`${layer.label}${layer.levels && lvl !== 'surface' ? ` (${LEVELS.find((l) => l.id === lvl).short})` : ''}`}
          onClose={() => setPoint(null)} onOpenForecast={onOpenForecast}
        />
      )}
    </div>
  )
}

/** Hour slider with day marks. */
function ForecastScrubber({ times, value, onChange, h12 }) {
  if (!times.length) return <div className="wm-scrub"><span className="wm-note">Loading forecast hours…</span></div>
  const idx = Math.max(0, times.indexOf(value))
  // Marks past 88% would collide with the one before when flipped to the left edge (bug #26): leave them out.
  const days = times.map((t, i) => ({ t, i })).filter(({ t, i }) => new Date(t * 1000).getHours() === 0 && i / Math.max(1, times.length - 1) <= 0.88)
  return (
    <div className="wm-scrub">
      <input type="range" min="0" max={times.length - 1} value={idx} onChange={(e) => onChange(times[Number(e.target.value)])}
        aria-label="Forecast time" aria-valuetext={fmtTime(times[idx], h12)}
        style={{ '--fill': `${(idx / Math.max(1, times.length - 1)) * 100}%` }} />
      <div className="wm-days" aria-hidden="true">
        {days.map(({ t, i }) => (
          <span key={t} style={{ left: `${(i / (times.length - 1)) * 100}%` }}>
            {new Date(t * 1000).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
          </span>
        ))}
      </div>
    </div>
  )
}

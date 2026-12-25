import { useEffect, useRef, useState } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { X } from 'lucide-react'
import { buildStyle } from '../WeatherMap/mapStyles.js'

/** Drag the map under the pin (or tap a spot) to say exactly where you are. Loaded only when opened. */
export default function AdjustMap({ location, onSave, onClose }) {
  const el = useRef(null)
  const map = useRef(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let gone = false
    const r = location.accuracy || 200
    buildStyle('map', { globe: false }).then((style) => {
      if (gone) return
      const m = new maplibregl.Map({
        container: el.current, style, center: [location.lon, location.lat], attributionControl: { compact: true },
        zoom: r > 5000 ? 10.5 : r > 1000 ? 12.5 : r > 300 ? 14 : 15.5,
      })
      map.current = m
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
      m.on('click', (e) => m.easeTo({ center: e.lngLat }))
      m.on('load', () => {
        if (!location.approx || !location.accuracy) return
        const ring = Array.from({ length: 65 }, (_, i) => {
          const a = (i / 64) * Math.PI * 2
          return [location.lon + (Math.cos(a) * location.accuracy) / (111320 * Math.cos(location.lat * Math.PI / 180)), location.lat + (Math.sin(a) * location.accuracy) / 111320]
        })
        m.addSource('acc', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] } } })
        m.addLayer({ id: 'acc', type: 'fill', source: 'acc', paint: { 'fill-color': '#3b82f6', 'fill-opacity': 0.14, 'fill-outline-color': '#3b82f6' } })
      })
    }).catch(() => setError(true))
    const key = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => { gone = true; map.current?.remove(); window.removeEventListener('keydown', key) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="sheet-back" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="sheet adjust" role="dialog" aria-modal="true" aria-labelledby="adjust-t">
        <header><h2 id="adjust-t">Where are you?</h2><button className="icon-btn" onClick={onClose} aria-label="Close" autoFocus><X size={18} /></button></header>
        <div className="adjust-map">
          <div ref={el} />
          <svg className="adjust-pin" viewBox="0 0 32 44" aria-hidden="true"><path d="M16 1C7.7 1 1 7.7 1 16c0 10.6 15 27 15 27s15-16.4 15-27C31 7.7 24.3 1 16 1Z" fill="#ff5a4e" stroke="#fff" strokeWidth="2" /><circle cx="16" cy="16" r="5.5" fill="#fff" /></svg>
          {error && <p className="adjust-err">The map didn’t load. Check your connection and try again.</p>}
        </div>
        <footer>
          <p>Move the map until the pin sits on your spot.</p>
          <button className="btn btn-accent" onClick={() => { const c = map.current?.getCenter(); if (c) onSave(c.lat, c.lng) }}>Use this spot</button>
        </footer>
      </section>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Loader2, Check, TriangleAlert, Pin, PinOff, MapPinned, CloudOff } from 'lucide-react'
import { isDesktopWeb } from '../../services/deviceLocation.js'

const ago = (at) => {
  const min = Math.floor((Date.now() - at) / 60000)
  return min < 1 ? 'Updated just now' : min < 60 ? `Updated ${min} min ago` : `Updated ${Math.floor(min / 60)} h ago`
}
const SHORT = {
  denied: 'Location is blocked', off: 'Phone location is off', timeout: 'Location timed out',
  unavailable: 'Location not found', unsupported: 'No location support',
}
const radius = (m) => (m >= 1000 ? `±${Math.round(m / 1000)} km` : `±${Math.round(m / 10) * 10} m`)

/** The quiet line under the place name: what the location refresh is doing, and what the user can do about it. */
export default function LocationStatus({ location, geo, pinned, onRetry, onTogglePin, onAdjust }) {
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(id) }, [])
  const following = Boolean(location?.isGeo)
  const phoneRough = following && location.approx && !isDesktopWeb()
  return (
    <div className="loc-status" aria-live="polite">
      {geo.phase === 'updating' && <span className="loc-state"><Loader2 size={13} className="spin" aria-hidden="true" /> {geo.retrying ? 'Still looking for your location…' : 'Updating location…'}</span>}
      {geo.phase === 'done' && following && <span className="loc-state"><Check size={13} aria-hidden="true" /> {ago(geo.at)}</span>}
      {geo.phase === 'offline' && <span className="loc-state"><CloudOff size={13} aria-hidden="true" /> Location updates when you’re back online</span>}
      {geo.phase === 'failed' && (
        <span className="loc-state is-bad" title={geo.message}>
          <TriangleAlert size={13} aria-hidden="true" /> {SHORT[geo.status] || SHORT.unavailable}
          <button className="loc-link" onClick={onRetry}>Retry</button>
        </span>
      )}
      {following && location.approx && geo.phase !== 'updating' && (
        <span className="loc-state">Approximate{location.accuracy ? ` · ${radius(location.accuracy)}` : ''}</span>
      )}
      {following && <button className="loc-link" onClick={onAdjust}><MapPinned size={13} aria-hidden="true" /> Adjust on map</button>}
      {!following && location && (
        <button className="loc-link" onClick={onTogglePin} aria-pressed={Boolean(pinned)}>
          {pinned ? <><PinOff size={13} aria-hidden="true" /> Pinned · follow my location</> : <><Pin size={13} aria-hidden="true" /> Pin this city</>}
        </button>
      )}
      {(geo.phase === 'failed' || phoneRough) && geo.message && <p className="loc-help">{geo.message}</p>}
    </div>
  )
}

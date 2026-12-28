import { useEffect, useState } from 'react'
import { Bell, BellOff, Loader2, Share, SquarePlus } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { alertPrefs, alertsState, change, onAlertPrefs, turnOff, turnOn } from '../../alerts/client.js'
import { isNative, SkyAlerts } from '../../native.js'
import { placeName } from '../../utils/format.js'

const WHY = { // clear states instead of a dead button
  later: ['Not available yet', 'Alerts are built and waiting for their last setup step. You’ll find them here once they’re ready.'],
  app: ['This app is too old for alerts', 'Install the newest SkyHaze app to get them.'],
  unsupported: ['This browser can’t receive alerts', 'Try the newest Chrome, Edge, Firefox or Safari.'],
  signin: ['Sign in first', 'Alerts belong to your account, so you can turn them off from it at any time.'],
  denied: ['Notifications are blocked for this site', 'Open the site settings from the icon next to the address, allow notifications, then come back here.'],
}
if (isNative) WHY.denied = ['Notifications are off for SkyHaze', 'Allow them in your phone’s settings, then come back here.']

export default function AlertsSettings({ Row, location }) {
  const { user } = useAuth() || {}
  const [state, setState] = useState('loading')
  const [p, setP] = useState(alertPrefs)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => onAlertPrefs(setP), [])
  useEffect(() => { let on = true; alertsState(Boolean(user)).then((s) => on && setState(s)); return () => { on = false } }, [user])
  useEffect(() => { // back from the phone's settings: look again
    if (!isNative) return undefined
    const look = () => { if (!document.hidden) alertsState(Boolean(user)).then(setState) }
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [user])

  const here = location && Number.isFinite(location.lat) && Number.isFinite(location.lon) ? { lat: location.lat, lon: location.lon, place: placeName(location) } : null
  const set = (patch) => setP(change(patch, (m) => setMsg(m)))
  const run = async (job) => {
    setBusy(true); setMsg('')
    try { await job() } catch (e) { if (e.message === 'blocked') setState('denied'); else setMsg(e.message || 'That didn’t work. Try again.') } finally { setBusy(false) }
  }
  const on = p.on && state === 'ready'
  const why = WHY[state]

  return (
    <>
      <div className="alert-intro">
        <p>Know before the rain does its thing, and get a clear warning when the weather turns serious.</p>
        {state === 'iphone' ? (
          <div className="alert-ios">
            <h3>On iPhone, add the site to your Home Screen first</h3>
            <ol><li><Share size={17} aria-hidden="true" /> Tap Share in Safari</li><li><SquarePlus size={17} aria-hidden="true" /> Choose Add to Home Screen</li><li><Bell size={17} aria-hidden="true" /> Open it from there and come back to this page</li></ol>
          </div>
        ) : why ? <div className="alert-ios" role="status"><h3>{why[0]}</h3><p>{why[1]}</p>{isNative && state === 'denied' && <button type="button" className="btn btn-ghost" onClick={() => SkyAlerts.settings()}>Open phone settings</button>}</div>
          : on ? <div className="alert-actions"><p role="status"><Bell size={17} aria-hidden="true" /> Alerts are on for {p.place || 'your place'}.</p>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(turnOff)}><BellOff size={15} aria-hidden="true" /> Turn off</button></div>
            : <button type="button" className="btn btn-accent alert-on" disabled={busy} onClick={() => (here ? run(() => turnOn(here)) : setMsg('Choose your city first: search for it at the top, or tap the location button.'))}>{busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />} Turn on alerts</button>}
        {msg && <p className="alert-msg" role="alert">{msg}</p>}
      </div>
      {on && here && here.place !== p.place && <Row title={`Alerts follow ${p.place || 'your first place'}`} hint="Only a rounded area of about 11 km is stored."><button type="button" className="btn btn-ghost" onClick={() => set(here)}>Use {here.place}</button></Row>}
    </>
  )
}

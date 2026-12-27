import { useEffect, useState } from 'react'
import { Bell, BellOff, ChevronDown, Loader2, Share, SquarePlus } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { alertPrefs, alertsState, change, onAlertPrefs, showExample, turnOff, turnOn } from '../../alerts/client.js'
import { useFeatures } from '../../hooks/useFeatures.jsx'
import { word } from '../../alerts/decide.js'
import { LANGS } from '../../alerts/lines.js'
import { placeName } from '../../utils/format.js'

const EXAMPLES = [{ kind: 'rain', agree: true, hour: 17 }, { kind: 'night', temp: '21°' }, { kind: 'morning', now: '24°', max: '31°', rain: null }, { kind: 'rain', agree: false, hour: 19 }]
const WHY = { // clear states instead of a dead button
  later: ['Not available yet', 'Alerts are built and waiting for their last setup step. You’ll find them here once they’re ready.'],
  app: ['Not in the Android app yet', 'Alerts work in the browser for now. The app gets them in a later version.'],
  unsupported: ['This browser can’t receive alerts', 'Try the newest Chrome, Edge, Firefox or Safari.'],
  signin: ['Sign in first', 'Alerts belong to your account, so you can turn them off from it at any time.'],
  denied: ['Notifications are blocked for this site', 'Open the site settings from the icon next to the address, allow notifications, then come back here.'],
}

export default function AlertsSettings({ Row, Switch, Segmented, location }) {
  const { user } = useAuth() || {}
  const { isAdmin } = useFeatures()
  const [state, setState] = useState('loading')
  const [p, setP] = useState(alertPrefs)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [n, setN] = useState(0)
  useEffect(() => onAlertPrefs(setP), [])
  useEffect(() => { let on = true; alertsState(Boolean(user)).then((s) => on && setState(s)); return () => { on = false } }, [user])

  const here = location && Number.isFinite(location.lat) && Number.isFinite(location.lon) ? { lat: location.lat, lon: location.lon, place: placeName(location) } : null
  const set = (patch) => setP(change(patch, (m) => setMsg(m)))
  const run = async (job) => {
    setBusy(true); setMsg('')
    try { await job() } catch (e) { if (e.message === 'blocked') setState('denied'); else setMsg(e.message || 'That didn’t work. Try again.') } finally { setBusy(false) }
  }
  const sample = word(EXAMPLES[n % EXAMPLES.length], p, {}, Date.now(), () => ((n * 7) % 5) / 5)
  const on = p.on && state === 'ready'
  const why = WHY[state]

  return (
    <>
      <div className="alert-intro">
        {/* Examples are for admins, who check the wording. Everyone else sees only what alerts do. */}
        {isAdmin && <><div className="alert-phone" aria-live="polite">
          <img src="/icon-192.png" alt="" width="38" height="38" />
          <div lang={p.lang === 'hindi' ? 'hi' : 'en'}><strong>{sample.title}</strong><p>{sample.body}</p></div>
        </div>
        <button type="button" className="link-btn" onClick={() => setN(n + 1)}>Show another example</button></>}
        <p>Know before the rain does its thing: a nudge about an hour ahead, and a clear warning for storms, extreme heat and poor air. At most two playful ones a day, none between 10 PM and 7 AM.</p>
        {state === 'iphone' ? (
          <div className="alert-ios">
            <h3>On iPhone, add the site to your Home Screen first</h3>
            <ol><li><Share size={17} aria-hidden="true" /> Tap Share in Safari</li><li><SquarePlus size={17} aria-hidden="true" /> Choose Add to Home Screen</li><li><Bell size={17} aria-hidden="true" /> Open it from there and come back to this page</li></ol>
          </div>
        ) : why ? <div className="alert-ios" role="status"><h3>{why[0]}</h3><p>{why[1]}</p></div>
          : on ? <div className="alert-actions"><p role="status"><Bell size={17} aria-hidden="true" /> Alerts are on for {p.place || 'your place'}.</p>
            {isAdmin && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(() => showExample(sample.title, sample.body))}>Send me this example</button>}
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(turnOff)}><BellOff size={15} aria-hidden="true" /> Turn off</button></div>
            : <button type="button" className="btn btn-accent alert-on" disabled={busy || state === 'loading' || !here} onClick={() => run(() => turnOn(here))}>{busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />} Turn on alerts</button>}
        {msg && <p className="alert-msg" role="alert">{msg}</p>}
      </div>
      <Row title="Language"><Segmented label="Alert language" value={p.lang} onChange={(lang) => set({ lang })} options={LANGS.map((l) => ({ value: l.id, label: l.label }))} /></Row>
      <Row title="Tone" hint="Dangerous weather is always told straight."><Segmented label="Alert tone" value={p.tone} onChange={(tone) => set({ tone })} options={[{ value: 'funny', label: 'Playful' }, { value: 'flirty', label: 'Flirty' }, { value: 'simple', label: 'Simple' }]} /></Row>
      <details className="set-more">
        <summary>Choose which alerts<ChevronDown size={17} aria-hidden="true" /></summary>
        <Row title="Rain on its way" hint="About an hour ahead. “Likely” when two forecasts agree, “chance of” when only one does."><Switch on={p.rain} label="Rain alerts" onChange={() => set({ rain: !p.rain })} /></Row>
        <Row title="Morning summary" hint="One notification between 7 and 9 AM with the day ahead: the temperature now, the day’s high and whether to expect rain."><Switch on={p.morning} label="Morning summary" onChange={() => set({ morning: !p.morning })} /></Row>
        <Row title="Hot days, cold nights, clear skies" hint="Now and then, never more than once in three days each."><Switch on={p.extras} label="Hot days, cold nights and clear skies" onChange={() => set({ extras: !p.extras })} /></Row>
        <Row title="Serious warnings" hint="Thunderstorm, extreme heat, poor air."><Switch on={p.serious} label="Serious warnings" onChange={() => set({ serious: !p.serious })} /></Row>
        <Row title="Storm warnings at night too" hint="Off keeps every alert silent from 10 PM to 7 AM."><Switch on={p.serious && p.seriousNight} disabled={!p.serious} label="Storm warnings at night too" onChange={() => set({ seriousNight: !p.seriousNight })} /></Row>
      </details>
      {on && here && here.place !== p.place && <Row title={`Alerts follow ${p.place || 'your first place'}`} hint="Only a rounded area of about 11 km is stored."><button type="button" className="btn btn-ghost" onClick={() => set(here)}>Use {here.place}</button></Row>}
    </>
  )
}

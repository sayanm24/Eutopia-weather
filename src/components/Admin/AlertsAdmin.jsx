// Admin panel → Alerts: how weather alerts reach everyone who turned them on.
import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { alertPrefs, alertsState, showExample } from '../../alerts/client.js'
import { word } from '../../alerts/decide.js'
import { LANGS } from '../../alerts/lines.js'
import { loadPolicy, savePolicy } from '../../alerts/policy.js'
import { fmtDateTime } from './adminData.js'

const EXAMPLES = [{ kind: 'rain', agree: true, hour: 17 }, { kind: 'night', temp: '21°' }, { kind: 'morning', now: '24°', max: '31°', rain: null }, { kind: 'rain', agree: false, hour: 19 }]
const PICKS = [
  ['lang', 'Language', '', LANGS.map((l) => [l.id, l.label])],
  ['tone', 'Tone', 'Dangerous weather is always told straight.', [['funny', 'Playful'], ['flirty', 'Flirty'], ['simple', 'Simple']]],
]
const KINDS = [
  ['rain', 'Rain on its way', 'About an hour ahead. “Likely” when two forecasts agree, “chance of” when only one does.'],
  ['morning', 'Morning summary', 'One notification between 7 and 9 AM with the day ahead: the temperature now, the day’s high and whether to expect rain.'],
  ['extras', 'Hot days, cold nights, clear skies', 'Now and then, never more than once in three days each.'],
  ['serious', 'Serious warnings', 'Thunderstorm, extreme heat, poor air.'],
  ['seriousNight', 'Storm warnings at night too', 'Off keeps every alert silent from 10 PM to 7 AM.'],
]

export default function AlertsAdmin({ firebase }) {
  const { user } = useAuth()
  const [p, setP] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [n, setN] = useState(0)
  const [canSend, setCanSend] = useState(false)
  const why = (e) => setError(e?.code === 'permission-denied' ? 'Firestore refused this. Publish the latest firestore.rules first.' : e?.message || 'That didn’t work. Try again.')
  useEffect(() => { firebase().then(loadPolicy).then(setP).catch(why) }, [firebase])
  useEffect(() => { alertsState(true).then((s) => setCanSend(s === 'ready' && alertPrefs().on)) }, [])

  const set = async (patch) => {
    const before = p
    setP({ ...p, ...patch }); setBusy(true); setError('')
    try { setP(await savePolicy(await firebase(), patch, user)) } catch (e) { setP(before); why(e) } finally { setBusy(false) }
  }
  const sample = p && word(EXAMPLES[n % EXAMPLES.length], p, {}, Date.now(), () => ((n * 7) % 5) / 5)
  return (
    <section className="panel glass adm-panel wide">
      <header className="panel-head"><h2>Alerts</h2><span className="panel-note">For everyone who turned alerts on. A change counts from the next round, within about 15 minutes.</span></header>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {!p ? !error && <p className="adm-empty">Loading…</p> : (
        <>
          <div className="alert-intro">
            <div className="alert-phone" aria-live="polite">
              <img src="/icon-192.png" alt="" width="38" height="38" />
              <div lang={p.lang === 'hindi' ? 'hi' : 'en'}><strong>{sample.title}</strong><p>{sample.body}</p></div>
            </div>
            <button type="button" className="link-btn" onClick={() => setN(n + 1)}>Show another example</button>
            {canSend && <div className="alert-actions"><button type="button" className="btn btn-ghost" onClick={() => showExample(sample.title, sample.body).catch(why)}>Send me this example</button></div>}
          </div>
          {PICKS.map(([k, title, hint, options]) => (
            <div key={k} className="set-row">
              <div className="set-label"><h3>{title}</h3>{hint && <p>{hint}</p>}</div>
              <div className="set-control"><div className="segmented" role="radiogroup" aria-label={title}>
                {options.map(([v, label]) => <button key={v} role="radio" aria-checked={p[k] === v} className={p[k] === v ? 'active' : ''} disabled={busy} onClick={() => p[k] !== v && set({ [k]: v })}>{label}</button>)}
              </div></div>
            </div>
          ))}
          {KINDS.map(([k, title, hint]) => {
            const locked = k === 'seriousNight' && !p.serious
            const on = p[k] && !locked
            return (
              <div key={k} className="set-row">
                <div className="set-label"><h3>{title}</h3><p>{hint}</p></div>
                <div className="set-control"><button className={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={title} disabled={busy || locked} onClick={() => set({ [k]: !p[k] })}><span /></button></div>
              </div>
            )
          })}
          <p className="panel-note" role="status">{busy ? 'Saving…' : p.at ? `Last changed by ${p.name}, ${fmtDateTime(p.at)}` : 'Not changed yet'}</p>
        </>
      )}
    </section>
  )
}

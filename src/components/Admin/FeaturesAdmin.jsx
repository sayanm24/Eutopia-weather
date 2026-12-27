// Admin panel → Features: who may use what. A change reaches people the next time they open or refresh the site.
import { useCallback, useEffect, useState } from 'react'
import { Eye, Loader2 } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { useFeatures } from '../../hooks/useFeatures.jsx'
import { cleanFeatures, FEATURES, featureHistory, LEVEL_LABEL, LEVELS, loadFeatures, setFeature } from '../../services/features.js'
import { site } from '../../version.js'
import { navigate } from '../../utils/route.jsx'
import { fmtDateTime } from './adminData.js'

export default function FeaturesAdmin({ firebase }) {
  const { user } = useAuth()
  const { states, setStates, viewAsUser } = useFeatures()
  const [log, setLog] = useState(null)
  const [ask, setAsk] = useState(null) // the feature waiting for "yes, everyone"
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const why = (e) => setError(e?.code === 'permission-denied' ? 'Firestore refused this. Publish the latest firestore.rules first.' : e?.message || 'That didn’t work. Try again.')
  const read = useCallback(() => firebase().then(featureHistory).then(setLog).catch((e) => { setLog([]); why(e) }), [firebase])
  useEffect(() => { read() }, [read])

  const change = async (feature, to) => {
    setAsk(null); setBusy(feature); setError('')
    try {
      const f = await firebase()
      const now = cleanFeatures(await loadFeatures(f)) // the other admin may have changed something meanwhile
      const next = await setFeature(f, now, feature, to, user)
      site.level = next.newSite // leaving the admin panel opens the right version
      setStates(next)
      await read()
    } catch (e) { why(e) } finally { setBusy(null) }
  }
  const last = (k) => log?.find((l) => l.feature === k)
  return (
    <div className="adm-grid">
      <section className="panel glass adm-panel wide">
        <header className="panel-head"><h2>Features</h2><span className="panel-note">People see a change the next time they open or refresh the site.</span></header>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <ul className="ft-list">
          {Object.entries(FEATURES).map(([k, f]) => {
            const l = last(k)
            return (
              <li key={k}>
                <div><h3>{f.label}</h3><p>{f.hint}</p>{k === 'wallpapers' && states.newSite === 'off' && <p><strong>No effect while New SkyHaze is off.</strong></p>}<small>{l ? `Changed to ${LEVEL_LABEL[l.to]} by ${l.name}, ${fmtDateTime(l.at)}` : 'Not changed yet'}</small></div>
                <div className="segmented" role="radiogroup" aria-label={f.label}>
                  {LEVELS.map((v) => (
                    <button key={v} role="radio" aria-checked={states[k] === v} className={states[k] === v ? 'active' : ''} disabled={Boolean(busy)}
                      onClick={() => { if (states[k] !== v) { if (v === 'all') setAsk(k); else change(k, v) } }}>
                      {LEVEL_LABEL[v]}{busy === k && states[k] === v && <Loader2 size={13} className="spin" aria-hidden="true" />}
                    </button>
                  ))}
                </div>
                {ask === k && (
                  <div className="ft-ask" role="alertdialog" aria-label={`Open ${f.label} to everyone?`}>
                    <p>Open <strong>{f.label}</strong> to every user?</p>
                    <button className="btn btn-ghost" onClick={() => setAsk(null)}>Cancel</button>
                    <button className="btn btn-accent" autoFocus onClick={() => change(k, 'all')}>Yes, everyone</button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      <section className="panel glass adm-panel">
        <header className="panel-head"><h2>View as normal user</h2></header>
        <p>See the site exactly as people without admin rights do. You stay signed in; a button brings you back.</p>
        <button className="btn btn-accent" onClick={() => { viewAsUser(true); navigate('/') }}><Eye size={15} aria-hidden="true" /> View as normal user</button>
      </section>
      <section className="panel glass adm-panel">
        <header className="panel-head"><h2>History</h2></header>
        {!log ? <p className="adm-empty">Loading…</p> : !log.length ? <p className="adm-empty">No changes yet.</p>
          : <ul className="ft-log">{log.map((l) => <li key={l.id}><strong>{FEATURES[l.feature]?.label || l.feature}</strong> {LEVEL_LABEL[l.from]} → {LEVEL_LABEL[l.to]}<small>{l.name}, {fmtDateTime(l.at)}</small></li>)}</ul>}
      </section>
    </div>
  )
}

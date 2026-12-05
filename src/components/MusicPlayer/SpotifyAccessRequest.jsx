import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { firebaseEnabled } from '../../services/firebase.js'
import { loadMyRequest, sendSpotifyRequest } from '../../services/spotifyAccess.js'

/**
 * Under "Connect Spotify" (bug #68): ask the admins to add your Spotify Premium account, then see your place in
 * the queue. Spotify only plays for accounts the admins add by hand, so without this "Connect" can't work.
 */
export default function SpotifyAccessRequest() {
  const { user } = useAuth()
  const [req, setReq] = useState(undefined) // undefined = loading, null = none yet
  const [form, setForm] = useState(false)
  const [name, setName] = useState(user?.name || '')
  const [email, setEmail] = useState(user?.email || '')
  const [premium, setPremium] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = () => loadMyRequest().then(setReq).catch(() => setReq(null))
  useEffect(() => { if (firebaseEnabled && user) refresh() }, [user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps
  // Back to the tab: the queue may have moved.
  useEffect(() => {
    const on = () => { if (!document.hidden && req?.status === 'pending') refresh() }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  if (!firebaseEnabled || !user || req === undefined) return null

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      await sendSpotifyRequest({ spotifyName: name, spotifyEmail: email })
      setForm(false)
      await refresh()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  const who = user.name?.split(/\s+/)[0] || 'you'
  if (req?.status === 'pending') {
    return (
      <div className="sp-req sp-req-status" role="status">
        <Clock size={18} aria-hidden="true" />
        <div>
          <strong>We’ve sent your request to the admins.</strong>
          <p>{req.position ? <>You’re <b>#{req.position}</b> in the queue.</> : 'You’re in the queue.'} Your place moves up as the admins handle requests. Once you’re approved, tap Connect Spotify and log in with {req.spotifyEmail}.</p>
        </div>
      </div>
    )
  }
  if (req?.status === 'approved') {
    return (
      <div className="sp-req sp-req-status ok" role="status">
        <CheckCircle2 size={18} aria-hidden="true" />
        <div>
          <strong>You’re approved, {who}!</strong>
          <p>Tap Connect Spotify above and log in with {req.spotifyEmail}.</p>
        </div>
      </div>
    )
  }
  if (!form) {
    return (
      <div className="sp-req">
        {req?.status === 'rejected' && (
          <p className="sp-req-no"><XCircle size={16} aria-hidden="true" /> Your last request wasn’t approved. You can ask again.</p>
        )}
        <p className="muted">
          Spotify only lets EUTOPIA play for accounts the admins add by hand. Do <strong>you</strong> have Spotify Premium? Ask for access first.
        </p>
        <div><button type="button" className="btn btn-ghost" onClick={() => setForm(true)}>Request Spotify access</button></div>
      </div>
    )
  }
  return (
    <form className="sp-req sp-req-form" onSubmit={submit}>
      <label className="auth-field">
        <span>Your full name on Spotify</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required />
      </label>
      <label className="auth-field">
        <span>Your Spotify account email</span>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} autoComplete="email" required />
        <small>The email you log in to Spotify with. It can be different from your EUTOPIA email.</small>
      </label>
      <label className="fb-consent">
        <input type="checkbox" checked={premium} onChange={(e) => setPremium(e.target.checked)} />
        <span>I have Spotify Premium. I agree that EUTOPIA’s admins see this name and email to add my account.</span>
      </label>
      {error && <p className="fb-error" role="alert">{error}</p>}
      <div className="sp-req-actions">
        <button className="btn btn-accent" type="submit" disabled={busy || !premium || !name.trim() || !email.trim()}>
          {busy && <Loader2 size={15} className="spin" aria-hidden="true" />} Send request
        </button>
        <button className="btn btn-ghost" type="button" onClick={() => { setForm(false); setError('') }}>Cancel</button>
      </div>
    </form>
  )
}

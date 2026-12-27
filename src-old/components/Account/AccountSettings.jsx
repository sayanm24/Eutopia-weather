import { useState } from 'react'
import { Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { PasswordPair, passwordProblem } from './AuthForm.jsx'

/**
 * Settings → Account. Changing the password needs the current one first (or a reset link sent to the
 * account's email); a Google account setting its first password confirms with Google first.
 * `Row` is the Settings row layout (passed in so this stays in step with SettingsView).
 */
export default function AccountSettings({ Row }) {
  const { enabled, user, changePassword, setPassword, resetPassword } = useAuth()
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(null) // null | 'save' | 'link'
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  if (!enabled || !user) return <Row title="Account" hint="Accounts aren’t set up on this site." />

  const google = !user.withPassword
  const close = () => { setOpen(false); setCurrent(''); setPw(''); setPw2(''); setError(''); setShowCurrent(false) }
  const attempt = async (kind, fn, done) => {
    setBusy(kind)
    setError('')
    setNote('')
    try { if ((await fn()) !== null) done() } catch (err) { setError(err.message) } finally { setBusy(null) }
  }

  const save = (e) => {
    e.preventDefault()
    if (!google && !current) { setError('Enter your current password.'); return }
    const problem = passwordProblem(pw, pw2)
    if (problem) { setError(problem); return }
    if (!google && pw === current) { setError('Choose a password different from your current one.'); return }
    attempt('save', () => (google ? setPassword(pw, { confirm: true }) : changePassword(current, pw)), () => {
      close()
      setNote(google ? 'Password set. You can now also sign in with your email and this password.' : 'Password changed.')
    })
  }

  const sendLink = () => attempt('link', () => resetPassword(user.email), () => {
    close()
    setNote(`We sent a link to ${user.email}. Open it to choose a new password.`)
  })

  return (
    <>
      <Row title="Signed in as" hint={`${user.email} · ${google ? 'Google' : 'email and password'}`} />
      <Row
        title="Password" stack={open}
        hint={google
          ? 'You sign in with Google. Set a password to also sign in with your email; we’ll ask you to confirm with Google first.'
          : 'To change it, confirm your current password first.'}
      >
        {!open && (
          <button type="button" className="btn btn-ghost" onClick={() => { setOpen(true); setNote('') }}>
            <KeyRound size={14} aria-hidden="true" /> {google ? 'Set a password' : 'Change password'}
          </button>
        )}
      </Row>
      {open && (
        <form className="set-pw" onSubmit={save}>
          {!google && (
            <label className="auth-field">
              <span>Current password</span>
              <span className="auth-pw">
                <input
                  type={showCurrent ? 'text' : 'password'} autoComplete="current-password"
                  value={current} onChange={(e) => setCurrent(e.target.value)} required
                />
                <button type="button" onClick={() => setShowCurrent((v) => !v)} aria-label={showCurrent ? 'Hide password' : 'Show password'}>
                  {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
          )}
          <PasswordPair password={pw} confirm={pw2} onPassword={setPw} onConfirm={setPw2} />
          {error && <p className="auth-error" role="alert">{error}</p>}
          <div className="set-pw-actions">
            <button type="submit" className="btn btn-accent" disabled={Boolean(busy)}>
              {busy === 'save' && <Loader2 size={14} className="spin" aria-hidden="true" />}
              {google ? 'Confirm with Google and save' : 'Save new password'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={close} disabled={Boolean(busy)}>Cancel</button>
          </div>
          {!google && (
            <p className="set-pw-alt">
              Forgot your current password?{' '}
              <button type="button" className="link-btn" onClick={sendLink} disabled={Boolean(busy)}>
                {busy === 'link' && <Loader2 size={12} className="spin" aria-hidden="true" />} Email me a link to change it
              </button>
            </p>
          )}
        </form>
      )}
      {note && <p className="set-pw-note" role="status">{note}</p>}
    </>
  )
}

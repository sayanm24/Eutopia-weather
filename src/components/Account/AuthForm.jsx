import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Loader2, MailCheck } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { Link } from '../../utils/route.jsx'

const TITLES = {
  signin: 'Sign in to EUTOPIA',
  signup: 'Create your account',
  reset: 'Reset your password',
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

/** Why a new password can't be used yet, or '' when it can. */
export const passwordProblem = (pw, confirm) => (
  pw.length < 8 ? 'Choose a password with at least 8 characters.'
    : pw !== confirm ? 'The two passwords don’t match.' : ''
)

/** Password + Confirm password for a new password (create account, Google accounts setting one). */
export function PasswordPair({ password, confirm, onPassword, onConfirm, required = true }) {
  const [show, setShow] = useState(false)
  return (
    <>
      <label className="auth-field">
        <span>Password</span>
        <span className="auth-pw">
          <input
            type={show ? 'text' : 'password'} autoComplete="new-password" value={password}
            onChange={(e) => onPassword(e.target.value)} minLength={8} required={required}
          />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide passwords' : 'Show passwords'}>
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </span>
        <small>At least 8 characters.</small>
      </label>
      <label className="auth-field">
        <span>Confirm password</span>
        <input
          type={show ? 'text' : 'password'} autoComplete="new-password" value={confirm}
          onChange={(e) => onConfirm(e.target.value)} required={required}
        />
        {confirm && confirm !== password && <small className="auth-mismatch">Doesn’t match the password above.</small>}
      </label>
    </>
  )
}

/**
 * Sign in / sign up / forgot password. Shown on the sign-in screen (SignInScreen.jsx) before the app opens;
 * signing in is required. Successful sign-in is picked up by useAuth, which moves past the screen.
 */
export default function AuthForm() {
  const { signIn, signUp, signInWithGoogle, resetPassword } = useAuth()
  const [mode, setMode] = useState('signin') // signin | signup | reset
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(null) // null | 'form' | 'google'
  const [error, setError] = useState('')
  const [resetSent, setResetSent] = useState(false)
  const firstField = useRef(null)

  useEffect(() => {
    setError('')
    setResetSent(false)
    setPassword('')
    setConfirm('')
    setShowPw(false)
    requestAnimationFrame(() => firstField.current?.focus())
  }, [mode])

  const attempt = async (kind, action) => {
    setError('')
    setBusy(kind)
    try {
      return await action()
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.')
      return false
    } finally {
      setBusy(null)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (mode === 'reset') {
      if (await attempt('form', () => resetPassword(email))) setResetSent(true)
      return
    }
    const problem = mode === 'signup' && passwordProblem(password, confirm)
    if (problem) { setError(problem); return }
    await attempt('form', () => (mode === 'signup' ? signUp(name, email, password) : signIn(email, password)))
  }

  return (
    <div className="auth-dialog glass-strong" role="region" aria-labelledby="auth-title">
      <h2 id="auth-title">{TITLES[mode]}</h2>
      <p className="auth-sub">
        {mode === 'reset'
          ? 'Enter the email you signed up with and we’ll send you a link to choose a new password.'
          : 'Sign in to open EUTOPIA. Your settings, favourite places and liked songs follow you to every device.'}
      </p>

      {mode === 'reset' && resetSent ? (
        <div className="auth-done" role="status">
          <MailCheck size={22} aria-hidden="true" />
          <p>If an account exists for <strong>{email.trim()}</strong>, a reset link is on its way. Check your inbox and spam folder.</p>
          <button className="btn btn-accent" onClick={() => setMode('signin')}>Back to sign in</button>
        </div>
      ) : (
        <>
          {mode !== 'reset' && (
            <>
              <button type="button" className="btn auth-google" onClick={() => attempt('google', signInWithGoogle)} disabled={Boolean(busy)}>
                {busy === 'google' ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <GoogleMark />}
                Continue with Google
              </button>
              <div className="auth-or"><span>or with email</span></div>
            </>
          )}

          <form onSubmit={submit}>
            {mode === 'signup' && (
              <label className="auth-field">
                <span>Name</span>
                <input ref={firstField} type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
              </label>
            )}
            <label className="auth-field">
              <span>Email</span>
              <input
                ref={mode === 'signup' ? undefined : firstField} type="email" autoComplete="email" inputMode="email"
                value={email} onChange={(e) => setEmail(e.target.value)} required
              />
            </label>
            {mode === 'signup' && (
              <PasswordPair password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} />
            )}
            {mode === 'signin' && (
              <label className="auth-field">
                <span>
                  Password
                  <button type="button" className="link-btn" onClick={() => setMode('reset')}>Forgot password?</button>
                </span>
                <span className="auth-pw">
                  <input
                    type={showPw ? 'text' : 'password'} autoComplete="current-password"
                    value={password} onChange={(e) => setPassword(e.target.value)} required
                  />
                  <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
              </label>
            )}

            {error && <p className="auth-error" role="alert">{error}</p>}

            <button type="submit" className="btn btn-accent auth-submit" disabled={Boolean(busy)}>
              {busy === 'form' && <Loader2 size={16} className="spin" aria-hidden="true" />}
              {mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}
            </button>
          </form>

          <p className="auth-switch">
            {mode === 'signup' && <>Already have an account? <button className="link-btn" onClick={() => setMode('signin')}>Sign in</button></>}
            {mode === 'signin' && <>New to EUTOPIA? <button className="link-btn" onClick={() => setMode('signup')}>Create an account</button></>}
            {mode === 'reset' && <>Remembered it? <button className="link-btn" onClick={() => setMode('signin')}>Back to sign in</button></>}
          </p>
        </>
      )}
      {mode !== 'reset' && (
        <p className="auth-legal">
          For ages 18 and over. See our <Link to="/terms">Terms of Service</Link> and <Link to="/privacy">Privacy Policy</Link>.
        </p>
      )}
    </div>
  )
}

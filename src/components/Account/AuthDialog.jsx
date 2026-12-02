import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff, Loader2, MailCheck, X } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'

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

/** Sign in / sign up / forgot password, in one modal. Opened through useAuth().openAuth(mode). */
export default function AuthDialog() {
  const { dialog: mode, openAuth, closeAuth, signIn, signUp, signInWithGoogle, resetPassword } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [busy, setBusy] = useState(null) // null | 'form' | 'google'
  const [error, setError] = useState('')
  const [resetSent, setResetSent] = useState(false)
  const firstField = useRef(null)

  useEffect(() => {
    setError('')
    setResetSent(false)
    setPassword('')
    setShowPw(false)
    if (mode) requestAnimationFrame(() => firstField.current?.focus())
  }, [mode])

  useEffect(() => {
    if (!mode) return undefined
    const onKey = (e) => { if (e.key === 'Escape' && !busy) closeAuth() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, busy, closeAuth])

  const attempt = async (kind, action) => {
    setError('')
    setBusy(kind)
    try {
      const ok = await action()
      return ok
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
    if (mode === 'signup' && password.length < 8) { setError('Choose a password with at least 8 characters.'); return }
    const ok = await attempt('form', () => (mode === 'signup' ? signUp(name, email, password) : signIn(email, password)))
    if (ok) closeAuth()
  }

  const google = async () => {
    if (await attempt('google', signInWithGoogle)) closeAuth()
  }

  return (
    <AnimatePresence>
      {mode && (
        <motion.div
          className="auth-overlay"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) closeAuth() }}
        >
          <motion.div
            className="auth-dialog glass-strong" role="dialog" aria-modal="true" aria-labelledby="auth-title"
            initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            <button className="auth-close" onClick={closeAuth} aria-label="Close" disabled={Boolean(busy)}><X size={18} /></button>
            <h2 id="auth-title">{TITLES[mode]}</h2>
            <p className="auth-sub">
              {mode === 'reset'
                ? 'Enter the email you signed up with and we’ll send you a link to choose a new password.'
                : 'Keep your settings, favourite places and liked songs on every device. EUTOPIA works without an account too.'}
            </p>

            {mode === 'reset' && resetSent ? (
              <div className="auth-done" role="status">
                <MailCheck size={22} aria-hidden="true" />
                <p>If an account exists for <strong>{email.trim()}</strong>, a reset link is on its way. Check your inbox and spam folder.</p>
                <button className="btn btn-accent" onClick={() => openAuth('signin')}>Back to sign in</button>
              </div>
            ) : (
              <>
                {mode !== 'reset' && (
                  <>
                    <button type="button" className="btn auth-google" onClick={google} disabled={Boolean(busy)}>
                      {busy === 'google' ? <Loader2 size={18} className="spin" aria-hidden="true" /> : <GoogleMark />}
                      Continue with Google
                    </button>
                    <div className="auth-or"><span>or with email</span></div>
                  </>
                )}

                <form onSubmit={submit} noValidate={false}>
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
                  {mode !== 'reset' && (
                    <label className="auth-field">
                      <span>
                        Password
                        {mode === 'signin' && <button type="button" className="link-btn" onClick={() => openAuth('reset')}>Forgot password?</button>}
                      </span>
                      <span className="auth-pw">
                        <input
                          type={showPw ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                          value={password} onChange={(e) => setPassword(e.target.value)} minLength={mode === 'signup' ? 8 : undefined} required
                        />
                        <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'}>
                          {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </span>
                      {mode === 'signup' && <small>At least 8 characters.</small>}
                    </label>
                  )}

                  {error && <p className="auth-error" role="alert">{error}</p>}

                  <button type="submit" className="btn btn-accent auth-submit" disabled={Boolean(busy)}>
                    {busy === 'form' && <Loader2 size={16} className="spin" aria-hidden="true" />}
                    {mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}
                  </button>
                </form>

                <p className="auth-switch">
                  {mode === 'signup' && <>Already have an account? <button className="link-btn" onClick={() => openAuth('signin')}>Sign in</button></>}
                  {mode === 'signin' && <>New to EUTOPIA? <button className="link-btn" onClick={() => openAuth('signup')}>Create an account</button></>}
                  {mode === 'reset' && <>Remembered it? <button className="link-btn" onClick={() => openAuth('signin')}>Back to sign in</button></>}
                </p>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

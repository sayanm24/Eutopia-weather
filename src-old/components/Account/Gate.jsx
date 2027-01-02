import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronDown, Loader2, LogOut, MailCheck } from 'lucide-react'
import { Logo } from '../Navigation/Navigation.jsx'
import AuthForm, { PasswordPair, passwordProblem } from './AuthForm.jsx'
import { useAuth } from '../../hooks/useAuth.jsx'
import { Link } from '../../utils/route.jsx'
import NewYearLoader from '../../../src/components/Festive/NewYearLoader.jsx'
import { isNewYear } from '../../festive.js'

const enter = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.3, ease: 'easeOut' } }

/** While Firebase starts and the account loads. */
export function Splash() {
  if (isNewYear()) return <div className="gate"><NewYearLoader brand="eutopia" /></div>
  return (
    <div className="gate">
      <Logo />
      <Loader2 size={22} className="spin gate-spin" aria-label="Loading" />
    </div>
  )
}

/** Shown before the app to anyone who isn't signed in. There is no guest mode. */
export function SignInScreen() {
  return (
    <div className="gate">
      <motion.div className="gate-col" {...enter}>
        <Logo />
        <h1 className="gate-title">Experience the weather,<br />don’t just forecast it.</h1>
        <AuthForm />
      </motion.div>
    </div>
  )
}

/**
 * Email + password accounts, until the address is verified: nothing of the app opens before that. Checks by
 * itself every few seconds and whenever the listener comes back from their email.
 */
export function VerifyEmail() {
  const { user, resendVerification, reloadUser, signOut } = useAuth()
  const [busy, setBusy] = useState(null) // null | 'check' | 'send'
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') reloadUser().catch(() => {}) }
    const id = setInterval(check, 6000)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(id); window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check) }
  }, [reloadUser])

  const act = async (kind, fn, done) => {
    setBusy(kind)
    setError('')
    setNote('')
    try { done(await fn()) } catch (err) { setError(err.message) } finally { setBusy(null) }
  }

  return (
    <div className="gate">
      <motion.div className="gate-col" {...enter}>
        <Logo />
        <div className="auth-dialog glass-strong welcome">
          <div className="auth-done">
            <MailCheck size={26} aria-hidden="true" />
            <h2>Verify your email</h2>
            <p>
              We sent a link to <strong>{user?.email}</strong>. Open it to confirm it’s you, then come back here.
              Can’t find it? Check your spam folder.
            </p>
          </div>
          {note && <p className="account-note" role="status">{note}</p>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button
            className="btn btn-accent auth-submit" disabled={Boolean(busy)}
            onClick={() => act('check', reloadUser, (ok) => { if (!ok) setError('Not verified yet. Open the link in the email first.') })}
          >
            {busy === 'check' && <Loader2 size={16} className="spin" aria-hidden="true" />} I’ve verified, continue
          </button>
          <button className="link-btn" disabled={Boolean(busy)} onClick={() => act('send', resendVerification, () => setNote('Sent again. It can take a minute to arrive.'))}>
            Send the email again
          </button>
          <button className="link-btn welcome-out" onClick={() => signOut()}>
            <LogOut size={13} aria-hidden="true" /> Use a different account
          </button>
        </div>
      </motion.div>
    </div>
  )
}

/**
 * After the first sign-in, and again whenever the Terms or Privacy Policy change (TERMS_VERSION). Accounts made
 * with Google can also set a password here (optional), to sign in with email + password too.
 */
export function WelcomeTerms() {
  const { user, acceptTerms, setPassword, signOut } = useAuth()
  const [agreed, setAgreed] = useState(false)
  const [adult, setAdult] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const first = (user?.name || '').split(' ')[0]
  const offerPassword = Boolean(user && !user.withPassword)

  const go = async () => {
    const wantsPw = offerPassword && Boolean(pw || pw2)
    const problem = wantsPw && passwordProblem(pw, pw2)
    if (problem) { setError(problem); return }
    setBusy(true)
    setError('')
    try {
      if (wantsPw) await setPassword(pw) // done once: the account then has a password and this section goes
      await acceptTerms()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <div className="gate">
      <motion.div className="gate-col" {...enter}>
        <Logo />
        <div className="auth-dialog glass-strong welcome">
          <h2>{first ? `Welcome, ${first}` : 'Welcome to EUTOPIA'}</h2>
          <label className="welcome-check">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              I agree to the <Link to="/terms" target="_blank" rel="noopener">Terms of Service</Link> and
              the <Link to="/privacy" target="_blank" rel="noopener">Privacy Policy</Link>.
            </span>
          </label>
          <label className="welcome-check">
            <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
            <span>I am 18 years of age or older.</span>
          </label>
          {offerPassword && (
            <details className="welcome-pw" open>
              <summary><ChevronDown size={16} className="welcome-pw-arrow" aria-hidden="true" /> Set a password <span className="muted">(optional)</span></summary>
              {/* A <details> ignores grid gaps, so the spacing lives on this wrapper (bug #65). */}
              <div className="welcome-pw-body">
                <p className="muted">Sign in with {user.email} and this password too, not only with Google.</p>
                <PasswordPair password={pw} confirm={pw2} onPassword={setPw} onConfirm={setPw2} required={false} />
              </div>
            </details>
          )}
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="btn btn-accent auth-submit" disabled={!agreed || !adult || busy} onClick={go}>
            {busy && <Loader2 size={16} className="spin" aria-hidden="true" />} Continue
          </button>
          <button className="link-btn welcome-out" onClick={() => signOut()}>
            <LogOut size={13} aria-hidden="true" /> Sign out
          </button>
        </div>
      </motion.div>
    </div>
  )
}

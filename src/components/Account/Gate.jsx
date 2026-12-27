import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2, LogOut, MailCheck } from 'lucide-react'
import { Logo } from '../Navigation/Navigation.jsx'
import AuthForm from './AuthForm.jsx'
import { useAuth } from '../../hooks/useAuth.jsx'
import { Link } from '../../utils/route.jsx'
import ChristmasLoader from '../Festive/ChristmasLoader.jsx'
import { isFestive } from '../../festive.js'

const enter = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.3, ease: 'easeOut' } }

/** While Firebase starts and the account loads. */
export function Splash() {
  if (isFestive()) return <div className="gate"><ChristmasLoader /></div>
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
              Your account is created. One step left: open the link we sent to <strong>{user?.email}</strong>.
              Can’t find it? Check your spam folder. You can close this page and sign in again later.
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
 * After the first sign-in, and again whenever the Terms or Privacy Policy change (TERMS_VERSION). It never
 * asks for a password (#87): Google accounts can add one later in Settings → Account.
 */
export function WelcomeTerms() {
  const { user, acceptTerms, signOut } = useAuth()
  const [agreed, setAgreed] = useState(false)
  const [adult, setAdult] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const first = (user?.name || '').split(' ')[0]

  const go = async () => {
    setBusy(true)
    setError('')
    try {
      await acceptTerms()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <div className="gate">
      <motion.div className="gate-col" {...enter}>
        <Logo />
        <div className="auth-dialog glass-strong welcome">
          <h2>{first ? `Welcome, ${first}` : 'Welcome to SkyHaze'}</h2>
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

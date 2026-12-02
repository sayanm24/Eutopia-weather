import { useState } from 'react'
import { motion } from 'framer-motion'
import { Loader2, LogOut } from 'lucide-react'
import { Logo } from '../Navigation/Navigation.jsx'
import AuthForm from './AuthForm.jsx'
import { useAuth } from '../../hooks/useAuth.jsx'
import { Link } from '../../utils/route.jsx'

const enter = { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.3, ease: 'easeOut' } }

/** While Firebase starts and the account loads. */
export function Splash() {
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

/** After the first sign-in, and again whenever the Terms or Privacy Policy change (TERMS_VERSION). */
export function WelcomeTerms() {
  const { user, acceptTerms, signOut } = useAuth()
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const first = (user?.name || '').split(' ')[0]

  const go = async () => {
    setBusy(true)
    setError('')
    try { await acceptTerms() } catch (err) { setError(err.message) } finally { setBusy(false) }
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
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="btn btn-accent auth-submit" disabled={!agreed || busy} onClick={go}>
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

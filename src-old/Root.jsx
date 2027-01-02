import { lazy, Suspense, useState } from 'react'
import App from './App.jsx'
import { Splash, SignInScreen, VerifyEmail, WelcomeTerms } from './components/Account/Gate.jsx'
import LegalPage from './components/Legal/LegalPage.jsx'
import CookieNotice from './components/Legal/CookieNotice.jsx'
import { useAuth } from './hooks/useAuth.jsx'
import { usePath } from './utils/route.jsx'
import { isNative } from './native.js'
import { isNewYear } from './festive.js'
import { NewYearIntro } from '../src/components/Festive/NewYearLoader.jsx'

const AdminView = lazy(() => import('./components/Admin/AdminView.jsx'))

/**
 * What to show for this URL and account state:
 *   /terms, /privacy, /cookies → readable by anyone
 *   not signed in → sign-in screen (no guest mode)
 *   email + password account not verified yet → verify-email screen
 *   signed in, current Terms not accepted → welcome screen
 *   /admin, /admin/<tab>, /admin/users/<uid> → admin panel (admins only)
 *   anything else → the app
 * Without Firebase config (local dev without VITE_FIREBASE_*) the app opens directly.
 * The cookie notice sits over every screen on the website (not in the Android app, not on /cookies itself).
 */
export default function Root({ initialView }) {
  const path = usePath().replace(/\/+$/, '') || '/'
  const { enabled, ready, user, terms } = useAuth()
  // New Year opening (1 to 31 January): once per page load, on the home address only (not legal pages, admin or Spotify's return).
  const [intro, setIntro] = useState(() => isNewYear() && path === '/' && initialView === 'home')
  const busy = Boolean(enabled && (!ready || (user && !user.needsVerify && terms === 'loading')))
  return (
    <>
      {intro && <NewYearIntro brand="eutopia" busy={busy} onDone={() => setIntro(false)} />}
      <Screen path={path} initialView={initialView} covered={intro} />
      {!isNative && path !== '/cookies' && <CookieNotice />}
    </>
  )
}

function Screen({ path, initialView, covered }) {
  const { enabled, ready, user, terms } = useAuth()

  if (path === '/terms' || path === '/privacy' || path === '/cookies') return <LegalPage page={path.slice(1)} />
  if (!enabled) return <App initialView={initialView} />
  if (!ready) return covered ? null : <Splash />
  if (!user) return <SignInScreen />
  if (user.needsVerify) return <VerifyEmail />
  if (terms === 'loading') return covered ? null : <Splash />
  if (terms === 'needed') return <WelcomeTerms />
  if (path === '/admin' || path.startsWith('/admin/')) return <Suspense fallback={<Splash />}><AdminView /></Suspense>
  return <App initialView={initialView} />
}

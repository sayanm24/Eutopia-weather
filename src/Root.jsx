import { lazy, Suspense } from 'react'
import App from './App.jsx'
import { Splash, SignInScreen, VerifyEmail, WelcomeTerms } from './components/Account/Gate.jsx'
import LegalPage from './components/Legal/LegalPage.jsx'
import CookieNotice from './components/Legal/CookieNotice.jsx'
import { useAuth } from './hooks/useAuth.jsx'
import { usePath } from './utils/route.jsx'
import { isNative } from './native.js'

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
  return (
    <>
      <Screen path={path} initialView={initialView} />
      {!isNative && path !== '/cookies' && <CookieNotice />}
    </>
  )
}

function Screen({ path, initialView }) {
  const { enabled, ready, user, terms } = useAuth()

  if (path === '/terms' || path === '/privacy' || path === '/cookies') return <LegalPage page={path.slice(1)} />
  if (!enabled) return <App initialView={initialView} />
  if (!ready) return <Splash />
  if (!user) return <SignInScreen />
  if (user.needsVerify) return <VerifyEmail />
  if (terms === 'loading') return <Splash />
  if (terms === 'needed') return <WelcomeTerms />
  if (path === '/admin' || path.startsWith('/admin/')) return <Suspense fallback={<Splash />}><AdminView /></Suspense>
  return <App initialView={initialView} />
}

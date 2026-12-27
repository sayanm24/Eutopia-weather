import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { firebaseEnabled, getFirebase } from '../services/firebase.js'
import { anonymizeUserData, checkAdmin, saveTermsAcceptance, startSync } from '../services/userSync.js'
import { startTracking } from '../services/tracking.js'
import { clearAll, load, save } from '../utils/storage.js'
import { anonymizeFeedback } from '../services/feedback.js'
import { deleteMySpotifyRequest } from '../services/spotifyAccess.js'
import { TERMS_VERSION } from '../legal.js'
import { isNative } from '../native.js'

// Accounts (Firebase Authentication): email + password or Google. Signing in is required to use the app
// (see Root.jsx). It syncs settings, favourite places, song languages and liked songs across devices, and
// starts the activity record described in the Privacy Policy (services/tracking.js).
//
// terms: 'loading' until the account document is read, then 'needed' (show the welcome screen) or 'ok'.

const AuthContext = createContext(null)

const MESSAGES = {
  'auth/invalid-credential': 'Email or password is incorrect. New here? Create an account first. Joined with Google? Use “Continue with Google”.',
  'auth/wrong-password': 'Email or password is incorrect. New here? Create an account first. Joined with Google? Use “Continue with Google”.',
  'auth/user-not-found': 'Email or password is incorrect. New here? Create an account first. Joined with Google? Use “Continue with Google”.',
  'auth/invalid-login-credentials': 'Email or password is incorrect. New here? Create an account first. Joined with Google? Use “Continue with Google”.',
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
  'auth/account-exists-with-different-credential': 'This email is already registered with a password. Sign in with your password.',
  'auth/weak-password': 'Choose a longer password (at least 8 characters).',
  'auth/invalid-email': 'That email address doesn’t look right.',
  'auth/missing-email': 'Enter your email address.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes, then try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'Sign-in isn’t allowed on this web address yet (add it under Firebase → Authentication → Settings → Authorized domains).',
  'auth/operation-not-allowed': 'This sign-in method isn’t turned on yet.',
  'auth/requires-recent-login': 'For your security, sign out, sign in again, then try once more.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/provider-already-linked': 'This account already has a password.',
  'auth/credential-already-in-use': 'Another account already uses this email with a password.',
  'permission-denied': 'The database refused this (permission denied). The published Firestore rules may be out of date.',
  unavailable: 'Can’t reach the database. Check your connection and try again.',
}
const SILENT = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])

const alertsOn = () => Boolean(load('alerts', null)?.id)

export class AuthError extends Error {}
const friendly = (err) => {
  if (err instanceof AuthError) return err // already readable
  if (SILENT.has(err?.code)) return null
  console.error('[SkyHaze account]', err)
  return new AuthError(MESSAGES[err?.code] || `Something went wrong (${err?.code || err?.message || 'unknown'}). Please try again.`)
}

/** Email + password accounts open the app only once the email address is verified (Google ones already are). */
const needsVerify = (u) => Boolean(u && !u.emailVerified && u.providerData.some((p) => p.providerId === 'password'))

const snapshot = (u) => u && ({
  uid: u.uid,
  name: u.displayName || '',
  email: u.email || '',
  photo: u.photoURL || '',
  verified: u.emailVerified,
  needsVerify: needsVerify(u),
  withPassword: u.providerData.some((p) => p.providerId === 'password'),
})

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(!firebaseEnabled)
  const [sync, setSync] = useState('idle') // idle | loading | saving | saved | error
  const [terms, setTerms] = useState('loading')
  const [isAdmin, setIsAdmin] = useState(false)
  const fb = useRef(null)
  const stopTrack = useRef(async () => {})
  const stopSync = useRef(() => {})
  const started = useRef(null) // uid whose sync + activity record are running

  /** Starts sync, the activity record and the Terms check for a signed-in, verified account. */
  const begin = useCallback((f, u) => {
    started.current = u.uid
    const localKey = `termsAccepted.${u.uid}`
    stopSync.current = startSync(f, u, setSync, (cloud) => {
      // A deletion that anonymised the data but couldn't remove the login (bug #57): finish it, never reuse it.
      if (cloud?.deletedAt) { f.A.deleteUser(u).catch(() => f.A.signOut(f.auth)); return }
      // Offline / unreadable account → trust this device's record of acceptance, if any.
      const accepted = cloud ? cloud.termsVersion : load(localKey, null)
      if (cloud?.termsVersion) save(localKey, cloud.termsVersion)
      setTerms(accepted === TERMS_VERSION ? 'ok' : 'needed')
    })
    stopTrack.current = startTracking(f, u.uid)
    if (alertsOn()) import('../alerts/client.js').then((m) => m.refreshAlerts()).catch(() => {})
    // Opened offline → the check can't run yet: ask again once back online (or every 30 s).
    const ask = () => checkAdmin(f, u.uid).then((yes) => {
      if (started.current !== u.uid) return
      if (yes === null) { const again = () => { window.removeEventListener('online', again); clearTimeout(t); ask() }; const t = setTimeout(again, 30e3); window.addEventListener('online', again) } else setIsAdmin(yes)
    })
    ask()
  }, [])

  useEffect(() => {
    if (!firebaseEnabled) return undefined
    let stopAuth = () => {}
    let cancelled = false
    getFirebase().then((f) => {
      if (cancelled) return
      fb.current = f
      if (!isNative) f.A.getRedirectResult(f.auth).catch(() => {}) // finishes a Google sign-in that used a redirect
      stopAuth = f.A.onAuthStateChanged(f.auth, (u) => {
        stopSync.current()
        stopSync.current = () => {}
        stopTrack.current()
        stopTrack.current = async () => {}
        started.current = null
        setUser(snapshot(u))
        setIsAdmin(false)
        setTerms('loading')
        setReady(true)
        if (!u) { setSync('idle'); return }
        if (needsVerify(u)) return // verify-email screen first; reloadUser() calls begin() once the link is clicked
        begin(f, u)
      })
    }).catch(() => setReady(true))
    return () => { cancelled = true; stopAuth(); stopSync.current(); stopTrack.current() }
  }, [begin])

  // Runs an auth action with the SDK loaded; turns Firebase error codes into readable messages.
  // Resolves to the action's result, or null when the user simply closed the Google window.
  const run = useCallback(async (fn) => {
    const f = fb.current || await getFirebase()
    try {
      return await fn(f)
    } catch (err) {
      const e = friendly(err)
      if (e) throw e
      return null
    }
  }, [])
  const refresh = (f) => setUser(snapshot(f.auth.currentUser))

  const signUp = useCallback((name, email, password) => run(async (f) => {
    const { user: u } = await f.A.createUserWithEmailAndPassword(f.auth, email.trim(), password)
    if (name.trim()) {
      await f.A.updateProfile(u, { displayName: name.trim() })
      f.F.setDoc(f.F.doc(f.db, 'users', u.uid), { name: name.trim() }, { merge: true }).catch(() => {})
    }
    await f.A.sendEmailVerification(u).catch(() => {}) // the verify screen can send it again
    refresh(f)
    return true
  }), [run])

  const signIn = useCallback((email, password) => run(async (f) => {
    await f.A.signInWithEmailAndPassword(f.auth, email.trim(), password)
    return true
  }), [run])

  const signInWithGoogle = useCallback(() => run(async (f) => {
    if (isNative) {
      // Android app: Google doesn't allow its sign-in page inside apps, so the phone's own Google account
      // picker signs in (needs the Android app + SHA-1 in Firebase), then Firebase takes its token.
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
      let r
      try {
        r = await FirebaseAuthentication.signInWithGoogle()
      } catch (err) {
        if (/cancel/i.test(err?.message || '')) throw Object.assign(new Error('cancelled'), { code: 'auth/user-cancelled' })
        throw err
      }
      await f.A.signInWithCredential(f.auth, f.A.GoogleAuthProvider.credential(r.credential?.idToken))
      return true
    }
    const provider = new f.A.GoogleAuthProvider()
    provider.setCustomParameters({ prompt: 'select_account' })
    try {
      await f.A.signInWithPopup(f.auth, provider)
    } catch (err) {
      if (err?.code !== 'auth/popup-blocked') throw err
      await f.A.signInWithRedirect(f.auth, provider) // leaves the page; comes back signed in
    }
    return true
  }), [run])

  const resetPassword = useCallback((email) => run(async (f) => {
    await f.A.sendPasswordResetEmail(f.auth, email.trim())
    return true
  }), [run])

  const resendVerification = useCallback(() => run(async (f) => {
    await f.A.sendEmailVerification(f.auth.currentUser)
    return true
  }), [run])

  /**
   * Re-reads the account (e.g. after the user clicked the verification link in their email). Newly verified →
   * fresh token (so the database sees it) and the app opens. Resolves to whether the email is verified.
   */
  const reloadUser = useCallback(() => run(async (f) => {
    const u = f.auth.currentUser
    if (!u) return false
    await u.reload()
    if (!needsVerify(u) && started.current !== u.uid) {
      await u.getIdToken(true)
      begin(f, u)
    }
    refresh(f)
    return u.emailVerified
  }), [run, begin])

  /**
   * Google accounts: adds an email + password sign-in to the same account. From Settings (`confirm`), the
   * listener first proves it's them by choosing their Google account again.
   */
  const setPassword = useCallback((password, { confirm = false } = {}) => run(async (f) => {
    const u = f.auth.currentUser
    if (!u?.email) return false
    if (confirm) {
      if (isNative) {
        const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
        const r = await FirebaseAuthentication.signInWithGoogle().catch((err) => {
          throw /cancel/i.test(err?.message || '') ? Object.assign(new Error('cancelled'), { code: 'auth/user-cancelled' }) : err
        })
        await f.A.reauthenticateWithCredential(u, f.A.GoogleAuthProvider.credential(r.credential?.idToken))
      } else {
        const provider = new f.A.GoogleAuthProvider()
        provider.setCustomParameters({ prompt: 'select_account', login_hint: u.email })
        await f.A.reauthenticateWithPopup(u, provider)
      }
    }
    await f.A.linkWithCredential(u, f.A.EmailAuthProvider.credential(u.email, password))
    await u.reload()
    refresh(f)
    return true
  }), [run])

  /** Changes the password after checking the current one (proves the request comes from the account owner). */
  const changePassword = useCallback((current, next) => run(async (f) => {
    const u = f.auth.currentUser
    if (!u?.email) return false
    try {
      await f.A.reauthenticateWithCredential(u, f.A.EmailAuthProvider.credential(u.email, current))
    } catch (err) {
      if (['auth/invalid-credential', 'auth/wrong-password', 'auth/invalid-login-credentials'].includes(err?.code)) {
        throw new AuthError('Your current password is incorrect.')
      }
      throw err
    }
    await f.A.updatePassword(u, next)
    return true
  }), [run])

  const signOut = useCallback(() => run(async (f) => {
    await stopTrack.current() // write what's left while still signed in
    stopTrack.current = async () => {}
    if (alertsOn()) await import('../alerts/client.js').then((m) => m.turnOff()).catch(() => {}) // this device stops getting the account's alerts
    await f.A.signOut(f.auth)
    // Android app: also forget the phone's Google choice, so the next sign-in can pick another account.
    if (isNative) import('@capacitor-firebase/authentication').then((m) => m.FirebaseAuthentication.signOut()).catch(() => {})
    // #73: the account's data is safe in the cloud; the device forgets it, so the next account starts clean.
    clearAll()
    setTimeout(() => window.location.reload(), 300)
    return true
  }), [run])

  /** Accepts the current Terms + Privacy Policy and confirms the listener is 18 or older (welcome screen). */
  const acceptTerms = useCallback(() => run(async (f) => {
    const u = f.auth.currentUser
    if (!u) return false
    await saveTermsAcceptance(f, u.uid, TERMS_VERSION)
    // Best effort: needs the current firestore.rules published; never blocks getting in.
    f.F.setDoc(f.F.doc(f.db, 'users', u.uid), { ageConfirmedAt: f.F.serverTimestamp() }, { merge: true }).catch(() => {})
    save(`termsAccepted.${u.uid}`, TERMS_VERSION)
    setTerms('ok')
    return true
  }), [run])

  /**
   * Deletes the account (bug #57): personal data removed, usage kept anonymously for the admin panel, login
   * deleted, this device wiped. Signing up again — even with the same email — is a brand-new account.
   */
  const deleteAccount = useCallback(() => run(async (f) => {
    const u = f.auth.currentUser
    if (!u) return false
    // Firebase deletes a login only after a recent sign-in: check first, so data isn't anonymised for an account that stays.
    const signedInAt = Date.parse(u.metadata?.lastSignInTime || '') || 0
    if (Date.now() - signedInAt > 4 * 60e3) throw new AuthError(MESSAGES['auth/requires-recent-login'])
    await stopTrack.current() // last flush first, so nothing is written after the delete
    stopTrack.current = async () => {}
    stopSync.current() // no late settings save after the data is anonymised
    stopSync.current = () => {}
    await anonymizeFeedback(f, u.uid).catch(() => {}) // feedback: name + city removed, featured copy taken down
    await import('../alerts/client.js').then((m) => m.forgetAll(f, u.uid)).catch(() => {}) // alerts on every device
    await deleteMySpotifyRequest(f, u.uid) // Spotify access request (has an email address)
    await anonymizeUserData(f, u.uid)
    await f.A.deleteUser(u)
    clearAll() // settings, favourites, liked songs, taste: none of it carries into a new account on this device
    setTimeout(() => window.location.reload(), 300)
    return true
  }), [run])


  /** Firebase handles for the admin panel (SDK already loaded once signed in). */
  const firebase = useCallback(() => (fb.current ? Promise.resolve(fb.current) : getFirebase()), [])

  const value = useMemo(() => ({
    enabled: firebaseEnabled, ready, user, sync, terms, isAdmin, firebase,
    signUp, signIn, signInWithGoogle, resetPassword, resendVerification, reloadUser, setPassword, changePassword, signOut, deleteAccount, acceptTerms,
  }), [ready, user, sync, terms, isAdmin, firebase, signUp, signIn, signInWithGoogle, resetPassword, resendVerification, reloadUser, setPassword, changePassword, signOut, deleteAccount, acceptTerms])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { firebaseEnabled, getFirebase } from '../services/firebase.js'
import { checkAdmin, deleteUserData, saveTermsAcceptance, startSync } from '../services/userSync.js'
import { startTracking } from '../services/tracking.js'
import { load, save } from '../utils/storage.js'
import { TERMS_VERSION } from '../legal.js'
import { isNative } from '../native.js'

// Accounts (Firebase Authentication): email + password or Google. Signing in is required to use the app
// (see Root.jsx). It syncs settings, favourite places, song languages and liked songs across devices, and
// starts the activity record described in the Privacy Policy (services/tracking.js).
//
// terms: 'loading' until the account document is read, then 'needed' (show the welcome screen) or 'ok'.

const AuthContext = createContext(null)

const MESSAGES = {
  'auth/invalid-credential': 'Email or password is incorrect.',
  'auth/wrong-password': 'Email or password is incorrect.',
  'auth/user-not-found': 'Email or password is incorrect.',
  'auth/invalid-login-credentials': 'Email or password is incorrect.',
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
  'permission-denied': 'The database refused this (permission denied). The published Firestore rules may be out of date.',
  unavailable: 'Can’t reach the database. Check your connection and try again.',
}
const SILENT = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])

export class AuthError extends Error {}
const friendly = (err) => {
  if (SILENT.has(err?.code)) return null
  console.error('[EUTOPIA account]', err)
  return new AuthError(MESSAGES[err?.code] || `Something went wrong (${err?.code || err?.message || 'unknown'}). Please try again.`)
}

const snapshot = (u) => u && ({
  uid: u.uid,
  name: u.displayName || '',
  email: u.email || '',
  photo: u.photoURL || '',
  verified: u.emailVerified,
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

  useEffect(() => {
    if (!firebaseEnabled) return undefined
    let stopAuth = () => {}
    let stopSync = () => {}
    let cancelled = false
    getFirebase().then((f) => {
      if (cancelled) return
      fb.current = f
      if (!isNative) f.A.getRedirectResult(f.auth).catch(() => {}) // finishes a Google sign-in that used a redirect
      stopAuth = f.A.onAuthStateChanged(f.auth, (u) => {
        stopSync()
        stopSync = () => {}
        stopTrack.current()
        stopTrack.current = async () => {}
        setUser(snapshot(u))
        setIsAdmin(false)
        setTerms('loading')
        setReady(true)
        if (!u) { setSync('idle'); return }
        const localKey = `termsAccepted.${u.uid}`
        stopSync = startSync(f, u, setSync, (cloud) => {
          // Offline / unreadable account → trust this device's record of acceptance, if any.
          const accepted = cloud ? cloud.termsVersion : load(localKey, null)
          if (cloud?.termsVersion) save(localKey, cloud.termsVersion)
          setTerms(accepted === TERMS_VERSION ? 'ok' : 'needed')
        })
        stopTrack.current = startTracking(f, u.uid)
        checkAdmin(f, u.uid).then((yes) => { if (f.auth.currentUser?.uid === u.uid) setIsAdmin(yes) })
      })
    }).catch(() => setReady(true))
    return () => { cancelled = true; stopAuth(); stopSync(); stopTrack.current() }
  }, [])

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
    f.A.sendEmailVerification(u).catch(() => {})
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

  /** Re-reads the account (e.g. after the user clicked the verification link in their email). */
  const reloadUser = useCallback(() => run(async (f) => {
    await f.auth.currentUser?.reload()
    refresh(f)
    return true
  }), [run])

  const signOut = useCallback(() => run(async (f) => {
    await stopTrack.current() // write what's left while still signed in
    stopTrack.current = async () => {}
    await f.A.signOut(f.auth)
    // Android app: also forget the phone's Google choice, so the next sign-in can pick another account.
    if (isNative) import('@capacitor-firebase/authentication').then((m) => m.FirebaseAuthentication.signOut()).catch(() => {})
    return true
  }), [run])

  /** Accepts the current Terms + Privacy Policy (welcome screen). */
  const acceptTerms = useCallback(() => run(async (f) => {
    const u = f.auth.currentUser
    if (!u) return false
    await saveTermsAcceptance(f, u.uid, TERMS_VERSION)
    save(`termsAccepted.${u.uid}`, TERMS_VERSION)
    setTerms('ok')
    return true
  }), [run])

  /** Deletes the saved data and activity record, then the account itself. Data already on this device is kept. */
  const deleteAccount = useCallback(() => run(async (f) => {
    const u = f.auth.currentUser
    if (!u) return false
    await stopTrack.current() // last flush first, so nothing is written after the delete
    stopTrack.current = async () => {}
    await deleteUserData(f, u.uid)
    await f.A.deleteUser(u)
    return true
  }), [run])


  /** Firebase handles for the admin panel (SDK already loaded once signed in). */
  const firebase = useCallback(() => (fb.current ? Promise.resolve(fb.current) : getFirebase()), [])

  const value = useMemo(() => ({
    enabled: firebaseEnabled, ready, user, sync, terms, isAdmin, firebase,
    signUp, signIn, signInWithGoogle, resetPassword, resendVerification, reloadUser, signOut, deleteAccount, acceptTerms,
  }), [ready, user, sync, terms, isAdmin, firebase, signUp, signIn, signInWithGoogle, resetPassword, resendVerification, reloadUser, signOut, deleteAccount, acceptTerms])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { firebaseEnabled, getFirebase } from '../services/firebase.js'
import { deleteUserData, startSync } from '../services/userSync.js'

// Optional accounts (Firebase Authentication): email + password or Google. Signing in syncs settings,
// favourite places, song languages and liked songs across devices; the app works fully without it.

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
}
const SILENT = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])

export class AuthError extends Error {}
const friendly = (err) => {
  if (SILENT.has(err?.code)) return null
  return new AuthError(MESSAGES[err?.code] || 'Something went wrong. Please try again.')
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
  const [dialog, setDialog] = useState(null) // null | 'signin' | 'signup' | 'reset'
  const fb = useRef(null)

  useEffect(() => {
    if (!firebaseEnabled) return undefined
    let stopAuth = () => {}
    let stopSync = () => {}
    let cancelled = false
    getFirebase().then((f) => {
      if (cancelled) return
      fb.current = f
      f.A.getRedirectResult(f.auth).catch(() => {}) // finishes a Google sign-in that used a redirect
      stopAuth = f.A.onAuthStateChanged(f.auth, (u) => {
        stopSync()
        stopSync = () => {}
        setUser(snapshot(u))
        setReady(true)
        if (u) stopSync = startSync(f, u.uid, setSync)
        else setSync('idle')
      })
    }).catch(() => setReady(true))
    return () => { cancelled = true; stopAuth(); stopSync() }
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
    if (name.trim()) await f.A.updateProfile(u, { displayName: name.trim() })
    f.A.sendEmailVerification(u).catch(() => {})
    refresh(f)
    return true
  }), [run])

  const signIn = useCallback((email, password) => run(async (f) => {
    await f.A.signInWithEmailAndPassword(f.auth, email.trim(), password)
    return true
  }), [run])

  const signInWithGoogle = useCallback(() => run(async (f) => {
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

  const signOut = useCallback(() => run((f) => f.A.signOut(f.auth)), [run])

  /** Deletes the saved data, then the account itself. Data already on this device is kept. */
  const deleteAccount = useCallback(() => run(async (f) => {
    const u = f.auth.currentUser
    if (!u) return false
    await deleteUserData(f, u.uid)
    await f.A.deleteUser(u)
    return true
  }), [run])

  const openAuth = useCallback((mode = 'signin') => setDialog(mode), [])
  const closeAuth = useCallback(() => setDialog(null), [])

  const value = useMemo(() => ({
    enabled: firebaseEnabled, ready, user, sync, dialog, openAuth, closeAuth,
    signUp, signIn, signInWithGoogle, resetPassword, resendVerification, reloadUser, signOut, deleteAccount,
  }), [ready, user, sync, dialog, openAuth, closeAuth, signUp, signIn, signInWithGoogle, resetPassword, resendVerification, reloadUser, signOut, deleteAccount])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

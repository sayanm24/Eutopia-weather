// Firebase (accounts + Firestore). The web config is public by design: it only names the project.
// Access to data is controlled by firestore.rules, not by hiding these values.
// The SDK loads on demand so it never slows the first paint of the weather.
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  // Push needs the sender number. It is the second part of the app ID (1:<number>:web:…), so it needs no setting of its own.
  messagingSenderId: import.meta.env.VITE_FIREBASE_APP_ID?.split(':')[1],
}

export const firebaseEnabled = Boolean(config.apiKey && config.authDomain && config.projectId && config.appId)

let ready = null
/** { auth, db, A (firebase/auth functions), F (firebase/firestore functions) } */
export function getFirebase() {
  if (!firebaseEnabled) return Promise.reject(new Error('Accounts are not set up on this site.'))
  ready ||= Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')])
    .then(([app, A, F]) => {
      const fb = app.getApps().length ? app.getApp() : app.initializeApp(config)
      return { auth: A.getAuth(fb), db: F.getFirestore(fb), A, F }
    })
    .catch((err) => { ready = null; throw err })
  return ready
}

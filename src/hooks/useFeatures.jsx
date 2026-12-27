import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { firebaseEnabled } from '../services/firebase.js'
import { allowed, cleanFeatures, loadFeatures } from '../services/features.js'
import { useAuth } from './useAuth.jsx'

// Anything without a switch of its own comes with New SkyHaze (version.js).
// can('wallpapers') → may this person use it? False until the admin check has passed, so nothing hidden ever flashes up.
// "View as normal user" lets an admin see the site as everyone else does, until they leave it or close the tab.
const Context = createContext(null)
const KEY = 'skyhaze.viewAsUser'
// Local development without accounts: ?as=admin shows the admin side. It doesn't exist in the built site.
const DEV_ADMIN = import.meta.env.DEV && !firebaseEnabled && new URLSearchParams(window.location.search).get('as') === 'admin'

export function FeaturesProvider({ children }) {
  const { user, isAdmin: real, firebase } = useAuth()
  const [states, setStates] = useState(() => cleanFeatures(null))
  const [asUser, setAsUser] = useState(() => sessionStorage.getItem(KEY) === '1')
  const uid = user && !user.needsVerify ? user.uid : null
  useEffect(() => {
    if (!uid) return undefined
    let on = true
    firebase().then(loadFeatures).then((d) => { if (on) setStates(cleanFeatures(d)) }).catch(() => {}) // can't be read: starting values stay
    return () => { on = false }
  }, [uid, firebase])
  const viewAsUser = useCallback((yes) => {
    if (yes) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY)
    setAsUser(yes)
  }, [])
  const value = useMemo(() => {
    const isAdmin = (real || DEV_ADMIN) && !asUser
    return { states, setStates, isAdmin, realAdmin: real || DEV_ADMIN, asUser: (real || DEV_ADMIN) && asUser, viewAsUser, can: (name) => { const key = name === 'wallQuestions' ? 'wallpapers' : name; return !(key in states) || allowed(states[key], isAdmin) } }
  }, [states, real, asUser, viewAsUser])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export const useFeatures = () => useContext(Context)

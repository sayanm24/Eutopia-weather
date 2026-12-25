// Firestore rules, run against the real emulator. Not part of `npm test` (needs Java and firebase-tools):
//   npx firebase-tools emulators:exec --only firestore --project demo-skyhaze "node --test tests/rules/firestore.rules.test.mjs"
// with @firebase/rules-unit-testing installed (npm i --no-save @firebase/rules-unit-testing).
import test, { after, before } from 'node:test'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore'

let env, me, other, nobody, admin
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-skyhaze', firestore: { rules: readFileSync(process.env.RULES || 'firestore.rules', 'utf8'), host: '127.0.0.1', port: +(process.env.PORT || 8080) } })
  await env.clearFirestore()
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins/boss'), { role: 'admin' }))
  me = env.authenticatedContext('me').firestore(); other = env.authenticatedContext('other').firestore(); admin = env.authenticatedContext('boss').firestore(); nobody = env.unauthenticatedContext().firestore()
})
after(() => env.cleanup())

const push = (x) => ({ uid: 'me', token: 't'.repeat(140), lat: 22.5, lon: 88.4, area: '22.5,88.4', tz: 'Asia/Kolkata', lang: 'hindi', tone: 'funny', units: 'metric', rain: true, extras: true, morning: false, serious: true, seriousNight: true, due: 0, updatedAt: serverTimestamp(), ...x })

test('account: own data only, with the new wallpaper and card fields', async () => {
  await assertSucceeds(setDoc(doc(me, 'users/me'), { settings: { units: 'metric' }, wallPrefs: {}, walls: [], homeCards: {}, taste: { m: { n: 1 }, no: {}, more: {} } }, { merge: true }))
  await assertSucceeds(getDoc(doc(me, 'users/me')))
  await assertFails(getDoc(doc(other, 'users/me'))); await assertFails(getDoc(doc(nobody, 'users/me')))
  await assertFails(setDoc(doc(other, 'users/me'), { walls: [] }, { merge: true }))
  await assertFails(setDoc(doc(me, 'users/me'), { role: 'admin' }, { merge: true }))
  await assertFails(deleteDoc(doc(me, 'users/me')))
})
test('activity: own days, new play fields inside plays', async () => {
  await assertSucceeds(setDoc(doc(me, 'users/me/days/2026-12-25'), { date: '2026-12-25', plays: [{ t: 'a', a: 'b', s: 3, skip: true, src: 'youtube', at: 1, w: 'rain:evening', l: 'hi', d: 200, o: 'mix' }] }, { merge: true }))
  await assertFails(getDoc(doc(other, 'users/me/days/2026-12-25')))
  await assertFails(getDocs(collectionGroup(other, 'days'))); await assertSucceeds(getDocs(collectionGroup(admin, 'days')))
})
test('alerts: owner only, checked fields, server state untouchable', async () => {
  await assertSucceeds(setDoc(doc(me, 'push/p1'), push(), { merge: true }))
  await assertSucceeds(setDoc(doc(me, 'push/p1'), push({ tone: 'simple' }), { merge: true }))
  await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'push/p1'), { state: { playful: 2 }, due: 99 }))
  await assertSucceeds(setDoc(doc(me, 'push/p1'), push({ lang: 'english' }), { merge: true })) // the server's state stays in place
  for (const bad of [{ state: {} }, { uid: 'other' }, { lat: 200 }, { due: 5 }, { tone: 'rude' }, { token: 'x' }, { extra: 1 }, { updatedAt: new Date(0) }]) await assertFails(setDoc(doc(me, 'push/p1'), push(bad), { merge: true }))
  await assertFails(setDoc(doc(me, 'push/p2'), push({ state: { playful: 0 } })))
  await assertFails(getDoc(doc(other, 'push/p1'))); await assertFails(getDoc(doc(admin, 'push/p1')))
  await assertFails(setDoc(doc(other, 'push/p1'), push({ uid: 'other' }), { merge: true })); await assertFails(deleteDoc(doc(other, 'push/p1')))
  await assertFails(setDoc(doc(nobody, 'push/p3'), push())); await assertFails(getDocs(collection(me, 'push')))
  await assertSucceeds(getDocs(query(collection(me, 'push'), where('uid', '==', 'me'))))
  await assertFails(getDocs(query(collection(other, 'push'), where('uid', '==', 'me'))))
  await assertSucceeds(deleteDoc(doc(me, 'push/p1')))
  await assertFails(getDoc(doc(me, 'pushMeta/run'))); await assertFails(setDoc(doc(me, 'pushMeta/run'), { at: 1 }))
})
test('missed searches: count up by one, no identity, admins read', async () => {
  const miss = (db, x = {}) => setDoc(doc(db, 'searchMisses/abc123'), { q: 'lost song', lang: 'hi', source: 'youtube', n: increment(1), ...x }, { merge: true })
  await assertSucceeds(miss(me)); await assertSucceeds(miss(other))
  await assertFails(miss(nobody)); await assertFails(miss(me, { n: increment(5) })); await assertFails(miss(me, { uid: 'me' })); await assertFails(miss(me, { q: 'changed' }))
  await assertFails(getDoc(doc(me, 'searchMisses/abc123'))); await assertSucceeds(getDoc(doc(admin, 'searchMisses/abc123')))
  await assertFails(setDoc(doc(me, 'searchMisses/zzz999'), { q: 'x'.repeat(80), lang: 'hi', source: 'youtube', n: 1 }))
})
test('nobody makes themselves an admin', async () => { await assertFails(setDoc(doc(me, 'admins/me'), { role: 'admin' })) })

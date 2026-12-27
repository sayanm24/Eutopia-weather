// Firestore rules, run against the real emulator. Not part of `npm test` (needs Java and firebase-tools):
//   npx firebase-tools emulators:exec --only firestore --project demo-skyhaze "node --test tests/rules/firestore.rules.test.mjs"
// with @firebase/rules-unit-testing installed (npm i --no-save @firebase/rules-unit-testing).
import test, { after, before } from 'node:test'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { arrayRemove, arrayUnion, Bytes, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, increment, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'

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
const openTo = (db, by, states, log = {}) => { const b = writeBatch(db); const l = doc(collection(db, 'featureLog')); if (log) b.set(l, { by, name: 'Boss', feature: 'wallpapers', from: 'admins', to: 'all', at: serverTimestamp(), ...log }); b.set(doc(db, 'siteConfig/features'), { newSite: 'admins', wallpapers: 'admins', change: l.id, updatedAt: serverTimestamp(), ...states }); return b.commit() }
test('feature control: everyone reads, admins change it together with its history line', async () => {
  await assertSucceeds(getDoc(doc(nobody, 'siteConfig/features')))
  await assertSucceeds(openTo(admin, 'boss', { newSite: 'all' }, { feature: 'newSite' }))
  await assertFails(openTo(me, 'me', { wallpapers: 'all' })); await assertFails(openTo(nobody, 'me', {}))
  await assertFails(openTo(admin, 'boss', {}, null)); await assertFails(openTo(admin, 'me', {}))
  for (const bad of [{ wallpapers: 'maybe' }, { newSite: 'yes' }, { waterShow: 'all' }, { updatedAt: new Date(0) }]) await assertFails(openTo(admin, 'boss', bad))
  await assertSucceeds(getDocs(collection(admin, 'featureLog'))); await assertFails(getDocs(collection(me, 'featureLog'))); await assertFails(getDocs(collection(nobody, 'featureLog')))
  const { docs } = await getDocs(collection(admin, 'featureLog')); await assertFails(deleteDoc(docs[0].ref)); await assertFails(updateDoc(docs[0].ref, { to: 'off' }))
})
test('song tunes: everyone reads, only admins write valid ones', async () => {
  const tune = (x) => ({ title: 'Song', artist: 'Singer', bpm: 120.5, first: 0.42, builds: [20], drops: [30.1, 90], by: 'boss', updatedAt: serverTimestamp(), ...x }); const at = (db, id = 'yt_abcdefghijk') => doc(db, 'songTunes', id)
  await assertSucceeds(setDoc(at(admin), tune())); await assertSucceeds(setDoc(at(admin), tune({ bpm: 96 }))); await assertSucceeds(getDoc(at(nobody)))
  for (const db of [me, nobody]) { await assertFails(setDoc(at(db), tune({ by: 'me' }))); await assertFails(deleteDoc(at(db))) }
  for (const bad of [{ bpm: 20 }, { bpm: '120' }, { first: -1 }, { drops: Array(25).fill(1) }, { by: 'me' }, { extra: 1 }, { updatedAt: new Date(0) }]) await assertFails(setDoc(at(admin), tune(bad)))
  await assertFails(setDoc(at(admin, 'x'), tune())); await assertSucceeds(deleteDoc(at(admin)))
})
test('wallpaper library: readable once Wallpapers is open to everyone, only admins write, checked fields', async () => {
  const wall = (x) => ({ kind: 'still', name: 'Rain', type: 'image/png', bytes: 1000, parts: 1, poster: 'data:image/jpeg;base64,AAAA', w: 100, h: 200, seconds: 0, createdAt: serverTimestamp(), ...x })
  const part = { data: Bytes.fromUint8Array(new Uint8Array(1000)) }
  await assertSucceeds(setDoc(doc(admin, 'wallLibrary/a/parts/0'), part))
  await assertSucceeds(setDoc(doc(admin, 'wallLibrary/a'), wall()))
  await assertSucceeds(setDoc(doc(admin, 'wallLibrary/b'), wall({ kind: 'live', type: 'video/mp4', seconds: 12.5, poster: 'data:image/jpeg;base64,' + 'A'.repeat(150000) })))
  for (const db of [me, nobody]) { await assertFails(getDocs(collection(db, 'wallLibrary'))); await assertFails(getDoc(doc(db, 'wallLibrary/a/parts/0'))); await assertFails(getDoc(doc(db, 'siteConfig/wallpapers'))) } // while it is for admins only
  await assertSucceeds(getDocs(collection(admin, 'wallLibrary')))
  await assertSucceeds(openTo(admin, 'boss', { wallpapers: 'all' }))
  await assertSucceeds(getDocs(collection(nobody, 'wallLibrary'))); await assertSucceeds(getDoc(doc(nobody, 'wallLibrary/a/parts/0')))
  for (const db of [me, nobody]) {
    await assertFails(setDoc(doc(db, 'wallLibrary/c'), wall())); await assertFails(setDoc(doc(db, 'wallLibrary/c/parts/0'), part))
    await assertFails(deleteDoc(doc(db, 'wallLibrary/a'))); await assertFails(deleteDoc(doc(db, 'wallLibrary/a/parts/0')))
  }
  for (const bad of [{ extra: 1 }, { kind: 'live' }, { type: 'image/gif' }, { seconds: 3 }, { kind: 'live', type: 'video/mp4', seconds: 61 }, { name: '' }, { name: 'x'.repeat(61) },
    { bytes: 16 * 1024 * 1024, parts: 18 }, { bytes: 2000000 }, { parts: 19 }, { poster: 'https://x.test/a.jpg' }, { poster: 'data:image/jpeg;base64,' + 'A'.repeat(160000) }, { w: 0 }, { h: 1.5 }, { createdAt: new Date(0) }]) await assertFails(setDoc(doc(admin, 'wallLibrary/c'), wall(bad)))
  await assertFails(setDoc(doc(admin, 'wallLibrary/a'), wall({ name: 'Changed' })))
  await assertFails(setDoc(doc(admin, 'wallLibrary/c/parts/18'), part))
  await assertFails(setDoc(doc(admin, 'wallLibrary/c/parts/0'), { data: 'text' }))
  await assertFails(setDoc(doc(admin, 'wallLibrary/c/parts/0'), { data: Bytes.fromUint8Array(new Uint8Array(900001)) }))
  await assertSucceeds(deleteDoc(doc(admin, 'wallLibrary/a/parts/0'))); await assertSucceeds(deleteDoc(doc(admin, 'wallLibrary/a')))
  const cfg = (db) => doc(db, 'siteConfig/wallpapers')
  await assertSucceeds(setDoc(cfg(admin), { removed: arrayUnion('dreamy/lane') }, { merge: true }))
  await assertSucceeds(setDoc(cfg(admin), { removed: arrayUnion('festival/holi') }, { merge: true }))
  await assertSucceeds(setDoc(cfg(admin), { removed: arrayRemove('dreamy/lane', 'festival/holi') }, { merge: true }))
  await assertSucceeds(getDoc(cfg(nobody)))
  await assertFails(setDoc(cfg(me), { removed: [] }))
  await assertFails(setDoc(cfg(admin), { removed: ['<script>'] })); await assertFails(setDoc(cfg(admin), { removed: [], other: 1 })); await assertFails(setDoc(doc(admin, 'siteConfig/other'), { removed: [] }))
})
test('nobody makes themselves an admin', async () => { await assertFails(setDoc(doc(me, 'admins/me'), { role: 'admin' })) })

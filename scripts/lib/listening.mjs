// Shared by the listening scripts: anonymising, replaying and testing. No network, no files.
import './nostorage.mjs'
import { randomBytes } from 'node:crypto'
import { contextOf, emptyModel, learnPlay, playValue, scoreSong } from '../../src/recs/model.js'
import { scriptLang, songInfo } from '../../src/recs/clean.js'
import * as current from '../../src/utils/musicTaste.js'

export const MIN_LISTENERS = 3
const BLOCKS = ['night', 'morning', 'afternoon', 'evening']
const block = (h) => (h < 5 ? 'night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night')

/**
 * Raw day documents → anonymous plays. docs: [{ uid, date, plays: [{ t, a, s, skip, src, at, w?, l?, d?, x? }] }].
 * Out: { u: random id, n: order only, title, artist, src, secs, skip, finished, block, day: weekday|weekend, w?, lang? }.
 * Leaves out names, emails, places, dates and times; plays marked x (personalisation off) are dropped.
 */
export function anonymise(docs, tz = 'Asia/Kolkata') {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' })
  const byUser = new Map()
  for (const d of docs) for (const p of d.plays || []) {
    if (p?.x || !p?.t || !Number.isFinite(p.at)) continue
    if (!byUser.has(d.uid)) byUser.set(d.uid, [])
    byUser.get(d.uid).push({ ...p, date: d.date })
  }
  const out = []
  for (const plays of byUser.values()) {
    const u = `L-${randomBytes(6).toString('hex')}`
    plays.sort((x, y) => x.at - y.at).forEach((p, n) => {
      const secs = Math.max(0, Math.round(p.s || 0))
      const wd = new Date(`${p.date}T12:00:00Z`).getUTCDay()
      out.push({
        u, n, title: String(p.t).slice(0, 200), artist: String(p.a || '').slice(0, 200), src: p.src === 'spotify' ? 'spotify' : 'youtube',
        secs: Math.min(600, Math.round(secs / 5) * 5), skip: Boolean(p.skip),
        // Older plays have no song length: two minutes without a skip counts as finished.
        finished: !p.skip && (p.d ? secs >= p.d * 0.7 : secs >= 120),
        block: block(Number(hour.format(new Date(p.at)))), day: wd === 0 || wd === 6 ? 'weekend' : 'weekday',
        ...(/^[a-z]+:[a-z]+$/.test(p.w || '') ? { w: p.w } : {}),
        ...(['mix', 'search', 'playlist', 'liked'].includes(p.o) ? { from: p.o } : {}),
        lang: ['hi', 'en', 'bn'].includes(p.l) ? p.l : scriptLang(`${p.t} ${p.a}`),
      })
    })
  }
  return out.sort((a, b) => (a.u < b.u ? -1 : a.u > b.u ? 1 : a.n - b.n)) // random ids: the order says nothing either
}

/** Adds the clean song/artist to each play; a label's upload joins the one known singer of that song. */
export function identify(plays) {
  const rows = plays.map((p) => ({ ...p, info: songInfo(p.title, p.artist) }))
  const singers = new Map()
  for (const { info } of rows) if (info.artistKey) {
    const name = info.key.split('|')[0]
    if (!singers.has(name)) singers.set(name, new Map())
    singers.get(name).set(info.artistKey, info.artist)
  }
  for (const r of rows) {
    const known = singers.get(r.info.key.split('|')[0])
    if (!r.info.artistKey && known?.size === 1) {
      const [[artistKey, artist]] = known
      r.info = { ...r.info, artist, artistKey, key: `${r.info.key.split('|')[0]}|${artistKey}` }
    }
    r.key = r.info.key
  }
  return rows
}

const groupBy = (list, f) => { const m = new Map(); for (const x of list) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x) } return m }
const bucketOf = (r) => r.w || `*:${r.block}`

/** Patterns shared by at least MIN_LISTENERS listeners. Nothing below that ever leaves this function. */
export function patternsFrom(rows, { min = MIN_LISTENERS, keep = 12 } = {}) {
  const enjoyed = { songs: new Map(), artists: new Map() } // key → Set of listeners
  const users = groupBy(rows, (r) => r.u)
  for (const [u, list] of users) {
    const tally = { songs: new Map(), artists: new Map() }
    for (const r of list) {
      const v = playValue(r)
      tally.songs.set(r.key, (tally.songs.get(r.key) || 0) + v)
      if (r.info.artistKey) tally.artists.set(r.info.artistKey, (tally.artists.get(r.info.artistKey) || 0) + v)
    }
    for (const kind of ['songs', 'artists']) for (const [k, v] of tally[kind]) if (v >= 1) {
      if (!enjoyed[kind].has(k)) enjoyed[kind].set(k, new Set())
      enjoyed[kind].get(k).add(u)
    }
  }
  const links = (map) => {
    const list = [...map].filter(([, s]) => s.size >= min)
    const out = {}
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const [a, sa] = list[i]; const [b, sb] = list[j]
      let both = 0
      for (const u of sa) if (sb.has(u)) both++
      if (both < min) continue
      // Together more often than chance would put them, trusted more when more listeners share it.
      const lift = both * users.size / (sa.size * sb.size)
      const w = (both / Math.sqrt(sa.size * sb.size)) * (both / (both + 2)) * Math.min(1, Math.max(0, (lift - 0.9) / 0.6))
      if (w < 0.08) continue
      ;(out[a] ||= []).push([b, +w.toFixed(3)]); (out[b] ||= []).push([a, +w.toFixed(3)])
    }
    for (const k in out) out[k] = out[k].sort((x, y) => y[1] - x[1]).slice(0, keep)
    return out
  }
  const popular = Object.fromEntries([...enjoyed.songs].filter(([, s]) => s.size >= min).map(([k, s]) => [k, +(s.size / users.size).toFixed(3)]))
  return { v: 1, minListeners: min, listeners: users.size, songs: links(enjoyed.songs), artists: links(enjoyed.artists), popular }
}

export function seeded(seed) {
  let h = 2166136261
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/**
 * Hide each listener's newest 20% of plays, learn from the rest, then ask both rankings two questions about the hidden part:
 *  - find: where does the song they really finished land among `others` songs? (hit@10, MRR; also for songs new to them)
 *  - choose: of a finished and a skipped hidden song, is the finished one scored higher? (AUC, 0.5 = guessing)
 * The current engine is the site's own code (src/utils/musicTaste.js), fed play by play as the player does.
 */
export function compare(rows, { hide = 0.2, others = 100, minPlays = 10 } = {}) {
  const users = [...groupBy(rows, (r) => r.u)].map(([u, l]) => [u, l.sort((a, b) => a.n - b.n)]).filter(([, l]) => l.length >= minPlays)
  const cut = (l) => l.length - Math.max(1, Math.round(l.length * hide))
  const old = rows.filter((r) => !users.some(([u]) => u === r.u))
  const train = [...old, ...users.flatMap(([, l]) => l.slice(0, cut(l)))]
  const pat = patternsFrom(train)
  const catalogue = [...new Map(train.map((r) => [r.key, r])).values()].sort((a, b) => (a.key < b.key ? -1 : 1)) // same order every run
  const asOld = (r) => ({ id: `${r.src}:${r.title}|${r.artist}`, title: r.title, artist: r.artist, lang: r.lang })
  const variants = groupBy(train, (r) => r.key)
  const asNew = (r) => ({ title: r.info.title, artist: r.info.artist, lang: r.lang })
  const perUser = []
  for (const [u, list] of users) {
    const seen = list.slice(0, cut(list)); const hidden = list.slice(cut(list))
    const heard = new Set(seen.map((r) => r.key))
    current.resetTaste()
    const m = emptyModel()
    for (const r of seen) {
      if (r.skip) current.recordSkip(bucketOf(r), asOld(r))
      else if (r.finished) current.recordComplete(bucketOf(r), asOld(r))
      learnPlay(m, asNew(r), playValue(r), contextOf(bucketOf(r)))
    }
    const memo = { current: new Map(), new: new Map() }
    const cached = (name, f) => (r) => { const k = `${bucketOf.now}|${r.key}`; if (!memo[name].has(k)) memo[name].set(k, f(r)); return memo[name].get(k) }
    const engines = {
      current: cached('current', (r) => Math.max(...[...new Map([r, ...(variants.get(r.key) || [])].map((v) => [asOld(v).id, v])).values()].map((v) => current.tasteScore(bucketOf.now, asOld(v))))),
      new: cached('new', (r) => scoreSong(m, asNew(r), contextOf(bucketOf.now), pat)),
    }
    const res = { current: { hit: 0, rr: 0, fresh: 0, auc: 0 }, new: { hit: 0, rr: 0, fresh: 0, auc: 0 }, n: 0, freshN: 0, pairs: 0 }
    const wins = hidden.filter((r) => r.finished); const skips = hidden.filter((r) => r.skip)
    for (const r of wins) {
      const rnd = seeded(`${u.length}|${r.n}|${r.key}`)
      const pool = catalogue.filter((c) => c.key !== r.key).map((c) => [rnd(), c]).sort((a, b) => a[0] - b[0]).slice(0, others).map((x) => x[1])
      bucketOf.now = bucketOf(r)
      res.n++; if (!heard.has(r.key)) res.freshN++
      for (const e of ['current', 'new']) {
        const mine = engines[e](r)
        let better = 0; let same = 0
        for (const c of pool) { const v = engines[e](c); if (v > mine + 1e-9) better++; else if (Math.abs(v - mine) <= 1e-9) same++ }
        const rank = 1 + better + same / 2 // ties share the middle place: no free wins
        res[e].rr += 1 / rank
        if (rank <= 10) { res[e].hit++; if (!heard.has(r.key)) res[e].fresh++ }
      }
      for (const s of skips) {
        res.pairs++
        for (const e of ['current', 'new']) { const d = engines[e](r) - engines[e](s); res[e].auc += d > 1e-9 ? 1 : d < -1e-9 ? 0 : 0.5 }
      }
    }
    if (res.n) perUser.push(res)
  }
  current.resetTaste()
  const total = (list) => {
    const sum = (f) => list.reduce((a, r) => a + f(r), 0)
    const n = sum((r) => r.n); const f = sum((r) => r.freshN); const p = sum((r) => r.pairs)
    return Object.fromEntries(['current', 'new'].map((e) => [e, { hit10: sum((r) => r[e].hit) / n, mrr: sum((r) => r[e].rr) / n, newHit10: f ? sum((r) => r[e].fresh) / f : null, auc: p ? sum((r) => r[e].auc) / p : null }]).concat([['n', n], ['newN', f], ['pairs', p]]))
  }
  if (!perUser.length) return { listeners: 0, n: 0, better: false, why: 'No listener has enough plays yet.' }
  const all = total(perUser)
  // How sure: draw listeners again 1000 times and look at the difference in MRR.
  const rnd = seeded('boot')
  const diffs = Array.from({ length: 1000 }, () => { const t = total(perUser.map(() => perUser[Math.floor(rnd() * perUser.length)])); return t.new.mrr - t.current.mrr }).sort((a, b) => a - b)
  const low = diffs[50]; const high = diffs[949]
  const enough = perUser.length >= 8 && all.n >= 100
  const aucOk = all.new.auc == null || all.new.auc >= all.current.auc - 0.01
  const better = enough && low > 0 && aucOk
  return {
    listeners: perUser.length, ...all, low, high, better,
    why: better ? 'The new engine finds the songs people really finished higher up, for sure enough listeners.'
      : !enough ? 'Too little history to be sure (needs 8 listeners and 100 hidden finished plays). The current engine stays.'
        : !aucOk ? 'The new engine tells finished and skipped songs apart less well. The current engine stays.' : 'The new engine isn’t clearly better. The current engine stays.',
  }
}

/** The report's numbers. */
export function summary(rows) {
  const top = (list, k = 10) => list.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k)
  const name = new Map(); for (const r of rows) { name.set(r.key, r.info.artist ? `${r.info.title} · ${r.info.artist}` : r.info.title); if (r.info.artistKey) name.set(r.info.artistKey, r.info.artist) }
  const count = (f, key) => { const m = new Map(); for (const r of rows) { const k = key(r); if (k && f(r)) m.set(k, (m.get(k) || 0) + 1) } return top([...m]).map(([k, n]) => [name.get(k) || k, n]) }
  const repeats = new Map()
  for (const [, l] of groupBy(rows.filter((r) => r.finished), (r) => `${r.u}¦${r.key}`)) if (l.length > 1) repeats.set(l[0].key, (repeats.get(l[0].key) || 0) + l.length - 1)
  const share = (key) => { const m = groupBy(rows, key); return [...m].map(([k, l]) => [k, l.length / rows.length, l.filter((r) => r.finished).length / l.length]) }
  return {
    plays: rows.length, listeners: new Set(rows.map((r) => r.u)).size, songs: new Set(rows.map((r) => r.key)).size, rawSongs: new Set(rows.map((r) => `${r.title}|${r.artist}`)).size,
    finishedSongs: count((r) => r.finished, (r) => r.key), finishedArtists: count((r) => r.finished, (r) => r.info.artistKey),
    skippedSongs: count((r) => r.skip, (r) => r.key), skippedArtists: count((r) => r.skip, (r) => r.info.artistKey),
    earlySkips: rows.filter((r) => r.skip && r.secs < 10).length, repeats: top([...repeats]).map(([k, n]) => [name.get(k), n]),
    times: BLOCKS.map((b) => [b, ...(share((r) => r.block).find((x) => x[0] === b)?.slice(1) || [0, 0])]), days: share((r) => r.day), langs: share((r) => r.lang || 'not known').sort((a, b) => b[1] - a[1]),
    name: (k) => name.get(k) || k,
  }
}

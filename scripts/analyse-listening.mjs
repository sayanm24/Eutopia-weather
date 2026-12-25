#!/usr/bin/env node
// What listeners finish, skip and repeat, and whether the new recommendation engine is really better.
//   node scripts/analyse-listening.mjs            reads listening-data/plays.jsonl (made by export-listening.mjs)
//   node scripts/analyse-listening.mjs --sample   uses the made-up sample
//   … --publish                                   also writes public/recs/patterns.json for the website
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { compare, identify, MIN_LISTENERS, patternsFrom, summary } from './lib/listening.mjs'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const sample = process.argv.includes('--sample')
const publish = process.argv.includes('--publish')
const file = path.join(root, 'listening-data', sample ? 'sample-plays.jsonl' : 'plays.jsonl')
if (!existsSync(file)) { console.error(`\nNo ${path.relative(root, file)} yet. Run: node scripts/export-listening.mjs${sample ? ' --sample' : ''}\n`); process.exit(1) }
const rows = identify(readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)))
const pct = (x) => (x == null ? 'n/a' : `${Math.round(x * 100)}%`)
const s = summary(rows)
const lines = []
const say = (t = '') => lines.push(t)
const table = (title, list, unit = '×') => { say(`\n## ${title}`); if (!list.length) say('Nothing yet.'); list.forEach(([k, n], i) => say(`${String(i + 1).padStart(2)}. ${k}  ${n}${unit}`)) }

say(`# Listening report${sample ? ' (SAMPLE: made-up listeners and songs)' : ''}`)
say(`${s.plays} plays, ${s.listeners} listeners, ${s.songs} songs (${s.rawSongs} spellings before clean-up). Skips in the first 10 seconds: ${s.earlySkips}.`)
table('Most finished songs', s.finishedSongs); table('Most finished artists', s.finishedArtists)
table('Most skipped songs', s.skippedSongs); table('Most skipped artists', s.skippedArtists); table('Played again after finishing', s.repeats)
say('\n## When they listen'); s.times.forEach(([b, sh, fin]) => say(`${b.padEnd(10)} ${pct(sh).padStart(4)} of plays, ${pct(fin)} finished`)); s.days.forEach(([d, sh, fin]) => say(`${d.padEnd(10)} ${pct(sh).padStart(4)} of plays, ${pct(fin)} finished`))
say('\n## Languages (older plays only show one when the title is in its own script)'); s.langs.forEach(([l, sh, fin]) => say(`${l.padEnd(10)} ${pct(sh).padStart(4)} of plays, ${pct(fin)} finished`))

const pat = patternsFrom(rows)
const pairs = Object.entries(pat.songs).flatMap(([a, l]) => l.filter(([b]) => a < b).map(([b, w]) => [`${s.name(a)}  +  ${s.name(b)}`, w])).sort((x, y) => y[1] - x[1]).slice(0, 12)
table(`Songs often enjoyed by the same listeners (at least ${MIN_LISTENERS} of them)`, pairs, '')

const sourced = rows.filter((r) => r.from)
say('\n## Liked, but rarely offered by our mixes')
if (sourced.length < 50) say('Not enough plays say where they were started from. This is recorded from this version on, so it fills up with time.')
else {
  for (const [what, key] of [['Artists', (r) => r.info.artistKey], ['Languages', (r) => r.lang]]) {
    const m = new Map(); for (const r of sourced) if (key(r) && r.finished) { const e = m.get(key(r)) || [0, 0]; e[0]++; if (r.from !== 'mix') e[1]++; m.set(key(r), e) }
    const list = [...m].filter(([, [n, own]]) => n >= 5 && own / n >= 0.6).sort((a, b) => b[1][1] - a[1][1]).slice(0, 8)
    say(`${what}: ${list.length ? list.map(([k, [n, own]]) => `${s.name(k)} (${own} of ${n} started by search or playlist)`).join(', ') : 'none stand out'}`)
  }
}
say('Failed searches were never stored before this version, so there is no history of them. New ones are counted in the admin panel, only from people who agreed.')

const c = compare(rows)
say('\n## New engine against the current one (newest 20% of each listener’s plays hidden)')
if (c.n) {
  const row = (label, f, show = (x) => (x == null ? 'n/a' : x.toFixed(3))) => say(`${label.padEnd(46)} ${show(f(c.current)).padStart(8)} ${show(f(c.new)).padStart(8)}`)
  say(`${''.padEnd(46)}  current      new`)
  row('Finished song in the top 10 of 101', (x) => x.hit10, pct); row('The same, songs new to the listener', (x) => x.newHit10, pct)
  row('Mean reciprocal rank', (x) => x.mrr); row('Scores a finished song above a skipped one', (x) => x.auc, pct)
  say(`${c.listeners} listeners, ${c.n} hidden finished plays (${c.newN} new songs), ${c.pairs} finished/skipped pairs.`)
  say(`Difference in reciprocal rank: 90% sure between ${c.low.toFixed(3)} and ${c.high.toFixed(3)}.`)
}
say(`Result: ${c.better ? 'NEW ENGINE' : 'KEEP THE CURRENT ENGINE'}. ${c.why}`)
if (sample) say('These numbers come from made-up listeners. They show that the test works, not that real listeners are served better.')
const text = lines.join('\n')
console.log(text)
writeFileSync(path.join(root, 'listening-data', sample ? 'sample-report.md' : 'report.md'), text + '\n')

if (publish) {
  if (sample) { console.error('\nThe sample can’t be published: its listeners are made up.'); process.exit(1) }
  const out = { ...pat, engine: c.better ? 'new' : 'current' }
  writeFileSync(path.join(root, 'public/recs/patterns.json'), JSON.stringify(out) + '\n')
  console.log(`\nWrote public/recs/patterns.json (engine: ${out.engine}). Only links shared by ${MIN_LISTENERS}+ listeners are in it. Deploy to use it.`)
}

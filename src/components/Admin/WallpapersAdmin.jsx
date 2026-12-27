import '../../styles/wallpapers.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, RotateCcw, Trash2, Upload } from 'lucide-react'
import { FESTIVALS } from '../../engines/festivals.js'
import { FESTIVE_IDS } from '../../wallpapers/festive.js'
import { STYLES } from '../../wallpapers/styles/index.js'
import { makeRecipe } from '../../wallpapers/recipe.js'
import { festivalRecipe, momentOf } from '../../wallpapers/suggest.js'
import { EMPTY_PREFS } from '../../wallpapers/store.js'
import { cleanName, deleteWall, loadItems, loadRemoved, setRemoved, uploadWall, useLibraryItems, useRemoved } from '../../wallpapers/library.js'
import { readWallFile } from '../../wallpapers/decode.js'
import { WallThumb } from '../Wallpapers/WallCard.jsx'

const ACCEPT = 'image/jpeg,image/png,image/webp,video/mp4,video/webm'
const size = (n) => (n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`)
const why = (e) => (e?.code === 'permission-denied' ? 'Firestore refused. Check that the latest firestore.rules are published.' : e?.message || 'Something went wrong.')

function builtIns() {
  const ctx = { sec: Math.floor(Date.now() / 1000), lat: 22.57, lon: 88.36, tz: 19800, place: '', env: 'partly-cloudy', current: null, aqi: null }
  const scenes = STYLES.filter((s) => s.id !== 'photo').flatMap((s) => s.comps.map((c) => ({ key: `${s.id}/${c.id}`, name: c.name, group: s.name, recipe: makeRecipe({ style: s.id, comp: c.id, seed: 3, moment: momentOf(ctx, { time: 'golden' }) }) })))
  const fests = FESTIVALS.filter((f) => FESTIVE_IDS.includes(f.id)).map((f) => ({ key: `festival/${f.id}`, name: f.name, group: 'Festival', recipe: festivalRecipe({ festival: f, styles: STYLES, prefs: EMPTY_PREFS, ctx, seed: 5 }) }))
  return [...scenes, ...fests]
}

/** Admin → Wallpapers: upload live and normal wallpapers, delete them, and hide built-in ones. */
export default function WallpapersAdmin({ firebase }) {
  const items = useLibraryItems()
  const removed = useRemoved()
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')
  const [file, setFile] = useState(null) // { file, poster, w, h, seconds }
  const [name, setName] = useState('')
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState(null)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const abort = useRef(null)
  const input = useRef(null)
  const picked = useRef(0)
  const built = useMemo(builtIns, [])

  const refresh = () => Promise.all([loadItems(true), loadRemoved(true)]).then(() => setStatus('ready'), (e) => { setStatus('error'); setError(why(e)) })
  useEffect(() => { refresh(); return () => abort.current?.abort() }, [])
  useEffect(() => {
    if (progress === null) return undefined
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [progress === null])

  const pick = async (f) => {
    const turn = ++picked.current
    setFile(null); setError(''); setNote('')
    if (!f) return
    setReading(true)
    try {
      const info = await readWallFile(f)
      if (turn !== picked.current) return
      setFile({ file: f, ...info }); setName(cleanName(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')))
    } catch (e) { if (turn === picked.current) setError(why(e)) } finally { if (turn === picked.current) setReading(false) }
  }

  const upload = async (e) => {
    e.preventDefault()
    if (!file || !cleanName(name)) return
    const ac = new AbortController()
    abort.current = ac
    setError(''); setNote(''); setProgress(0)
    try {
      await uploadWall(await firebase(), { ...file, name }, { signal: ac.signal, onProgress: setProgress })
      setFile(null); setName(''); if (input.current) input.current.value = ''
      setNote('Uploaded. Visitors see it the next time they open the site.')
      await refresh()
    } catch (err) {
      if (err?.name === 'AbortError') setNote('Upload cancelled. Nothing was published.'); else setError(why(err))
    } finally { setProgress(null); abort.current = null }
  }

  const act = async (id, job, done) => {
    setBusy(id); setError(''); setNote('')
    try { await job(await firebase()); setNote(done) } catch (e) { setError(why(e)) } finally { setBusy('') }
  }
  const remove = (i) => { if (window.confirm(`Delete “${i.name}” from the server for good? This can’t be undone.`)) act(i.id, (f) => deleteWall(f, i), `Deleted “${i.name}”.`) }
  const toggle = (b) => {
    const gone = removed.includes(b.key)
    if (!gone && !window.confirm(`Hide “${b.name}” from everyone? You can put it back later.`)) return
    act(b.key, (f) => setRemoved(f, b.key, !gone), gone ? `“${b.name}” is back.` : `“${b.name}” is hidden from everyone.`)
  }

  return (
    <>
      <section className="panel glass adm-panel wide">
        <header className="panel-head"><h2>Upload a wallpaper</h2></header>
        <form className="adw-form" onSubmit={upload}>
          <label>Picture or video<input ref={input} type="file" accept={ACCEPT} disabled={progress !== null} onChange={(e) => pick(e.target.files?.[0])} /></label>
          <p className="fineprint">JPEG, PNG or WebP (normal) · MP4 or WebM (live). Up to 15 MB and 60 seconds. Everyone can see and download it, so upload only your own or free-to-use art.</p>
          {reading && <p className="adm-empty" role="status"><Loader2 size={15} className="spin" aria-hidden="true" /> Checking the file…</p>}
          {file && (
            <div className="adw-pick">
              <img src={file.poster} alt="Preview of the chosen file" />
              <div>
                <label>Name<input type="text" value={name} maxLength={60} required disabled={progress !== null} onChange={(e) => setName(e.target.value)} /></label>
                <small>{file.seconds ? `Live · ${Math.round(file.seconds)} s` : 'Normal'} · {file.w}×{file.h} · {size(file.file.size)}</small>
              </div>
            </div>
          )}
          {progress !== null ? (
            <div className="adw-progress">
              <progress value={progress} max={1} aria-label="Upload progress" /><span>{Math.round(progress * 100)}%</span>
              <button type="button" className="btn btn-ghost" onClick={() => abort.current?.abort()}>Cancel</button>
            </div>
          ) : <button type="submit" className="btn btn-accent" disabled={!file || !cleanName(name)}><Upload size={15} aria-hidden="true" /> Upload</button>}
        </form>
        {error && <p className="fb-error" role="alert">{error}</p>}
        <p className="fineprint" role="status">{note}</p>
      </section>

      <section className="panel glass adm-panel wide">
        <header className="panel-head"><h2>Uploaded · {items.length}</h2></header>
        {status === 'loading' && !items.length && <p className="adm-empty"><Loader2 size={15} className="spin" aria-hidden="true" /> Loading…</p>}
        {status === 'ready' && !items.length && <p className="adm-empty">Nothing uploaded yet.</p>}
        <div className="adw-grid">
          {items.map((i) => (
            <article key={i.id}>
              <img src={i.poster} alt="" loading="lazy" />
              <strong>{i.name}</strong>
              <small>{i.kind === 'live' ? 'Live' : 'Normal'} · {size(i.bytes)}</small>
              <button className="btn btn-ghost" disabled={!!busy} onClick={() => remove(i)} aria-label={`Delete ${i.name}`}>{busy === i.id ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />} Delete</button>
            </article>
          ))}
        </div>
      </section>

      <section className="panel glass adm-panel wide">
        <header className="panel-head"><h2>Built-in · {built.filter((b) => !removed.includes(b.key)).length} of {built.length} showing</h2></header>
        <p className="fineprint">Built-in wallpapers are drawn by the site’s code, not stored as files. Deleting one hides it for everyone (For You, Styles, the chooser, festivals and Home). “Put back” shows it again.</p>
        <div className="adw-grid">
          {built.map((b) => {
            const gone = removed.includes(b.key)
            return (
              <article key={b.key} className={gone ? 'is-gone' : ''}>
                <WallThumb recipe={b.recipe} />
                <strong>{b.name}</strong>
                <small>{b.group}{gone ? ' · Hidden' : ''}</small>
                <button className="btn btn-ghost" disabled={!!busy} onClick={() => toggle(b)} aria-label={`${gone ? 'Put back' : 'Delete'} ${b.name}`}>
                  {busy === b.key ? <Loader2 size={14} className="spin" aria-hidden="true" /> : gone ? <RotateCcw size={14} aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />} {gone ? 'Put back' : 'Delete'}
                </button>
              </article>
            )
          })}
        </div>
      </section>
    </>
  )
}

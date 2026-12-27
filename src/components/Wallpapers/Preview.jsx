// Full-screen preview: the real wallpaper, moving, with a sample clock, notifications and icons in front.
import { thumb, thumbNow } from '../../wallpapers/thumbs.js'
import { onBeat } from '../../music/beatClock.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Bookmark, Camera, ChevronDown, ChevronUp, CloudSun, Download, Film, Globe, Heart, Image, Lock, LayoutGrid, Loader2, Mail, MessageCircle, Move, Music2, Phone, RotateCcw, Share2, Shuffle, Smartphone, X } from 'lucide-react'
import { useDialog } from '../../hooks/useDialog.js'
import { useSettings } from '../../hooks/useSettings.jsx'
import { inspect, newSeed, PALETTES, recipeKey } from '../../wallpapers/recipe.js'
import { styleOf } from '../../wallpapers/styles/index.js'
import { createWall, wallName } from '../../wallpapers/wall.js'
import { momentOf, TIMES, WEATHERS } from '../../wallpapers/suggest.js'
import { addRecent, replaceWall, saveWall, toggleLikeWall, learn, useWalls } from '../../wallpapers/store.js'
import { canRecord, download, exportLoop, exportStill, fileName, share, shareImage, targetSize, videoSize } from '../../wallpapers/export.js'
import { ScreenPicker } from './Chooser.jsx'
import { useRemoved } from '../../wallpapers/library.js'

const APPS = [Phone, MessageCircle, Camera, Globe, Mail, Music2, CloudSun, Bell]
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

/** Draws a recipe into a canvas that fills its parent; `moving` decides between the loop and one still. */
export function WallCanvas({ recipe, moving, onCheck, beat }) {
  const host = useRef(null)
  const wall = useRef(null)
  const [state, setState] = useState('loading') // loading | ready | unsupported
  const [stand, setStand] = useState(() => thumbNow({ ...recipe, view: undefined }) || thumbNow(recipe)) // the card's picture, shown while the live one is prepared
  useEffect(() => {
    if (stand) return undefined
    let on = true
    const job = thumb(recipe, true) // small and quick: its shaders are usually warm from the cards
    job.promise.then((p) => on && p && setStand(p))
    return () => { on = false; job.cancel() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const { level, reducedMotion } = useSettings()
  const key = recipeKey({ ...recipe, view: 0 })
  const run = moving && !reducedMotion
  const runRef = useRef(run)
  runRef.current = run
  const check = useRef(onCheck)
  check.current = onCheck
  useEffect(() => {
    let dead = false
    let ro = null
    // A new canvas each time: a drawing context can't change its kind, and the old picture stays until this one is ready.
    const cv = document.createElement('canvas')
    const old = host.current.querySelector('canvas')
    const shown = () => {
      if (dead) return
      setState('ready'); cv.classList.add('is-in')
      setTimeout(() => old?.remove(), 420)
      setTimeout(() => { if (!dead && check.current) try { const o = document.createElement('canvas'); o.width = 180; o.height = 390; const g = o.getContext('2d'); g.drawImage(cv, 0, 0, 180, 390); check.current(inspect(o)) } catch { /* the default text colour stays */ } }, 60)
    }
    createWall(cv, { recipe, quality: level, preserve: true, onReady: shown }).then((w) => {
      if (dead) { w?.destroy(); return }
      if (!w) { setState('unsupported'); return }
      wall.current = w
      host.current.append(cv)
      const fit = () => { const b = host.current?.getBoundingClientRect(); if (!b?.width) return; w.resize(b.width, b.height); if (!runRef.current) w.still() }
      ro = new ResizeObserver(fit); ro.observe(host.current); fit()
      if (runRef.current) w.start()
    }).catch(() => { if (!dead) setState('unsupported') })
    return () => { dead = true; ro?.disconnect(); wall.current?.destroy(); wall.current = null; old?.remove() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, level])
  useEffect(() => { const w = wall.current; if (!w) return; if (run) w.start(); else w.stop() }, [run])
  useEffect(() => { if (beat) wall.current?.pulse?.(0.6) }, [beat])
  // Wallpapers that follow music move with the song playing.
  const musical = Boolean(recipe.follow?.music)
  useEffect(() => (musical && moving !== false ? onBeat(({ sharp }) => wall.current?.pulse?.(sharp ? 0.55 : 0.3)) : undefined), [musical, moving])
  const v = recipe.view
  return (
    <div className="wall-stage">
      <div className="wall-canvas" ref={host} style={v ? { transform: `translate(${(v.x * (v.z - 1)) * 50}%, ${(v.y * (v.z - 1)) * 50}%) scale(${v.z})` } : undefined} />
      {state === 'loading' && stand && <img className="wall-stand" src={stand.url} alt="" />}
      {state === 'loading' && <span className="wall-wait"><Loader2 size={22} className="spin" aria-hidden="true" /> Painting your sky…</span>}
      {state === 'unsupported' && <span className="wall-wait">This device’s browser can’t draw {styleOf(recipe.style).name}. Indian Folk Art works everywhere.</span>}
    </div>
  )
}

function SampleScreen({ view, dark, tz }) {
  const d = new Date(Date.now() + tz * 1000)
  const hh = d.getUTCHours() % 12 || 12
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  const date = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  if (view === 'clean') return null
  return (
    <div className={`sample is-${view}${dark ? ' is-dark' : ''}`} aria-hidden="true">
      {view === 'lock' ? (
        <>
          <div className="sample-clock"><span>{date}</span><b>{hh}:{mm}</b></div>
          <div className="sample-notes"><div><MessageCircle size={17} /><p><strong>Maa</strong>Did you reach home?</p><time>now</time></div><div><CloudSun size={17} /><p><strong>SkyHaze</strong>Clear skies till evening.</p><time>9m</time></div></div>
        </>
      ) : (
        <>
          <div className="sample-widget"><b>{hh}:{mm}</b><span>{date}</span></div>
          <div className="sample-apps">{APPS.map((I, i) => <i key={i}><I size={22} strokeWidth={1.7} /></i>)}</div>
        </>
      )}
    </div>
  )
}

export default function Preview({ start, id = null, ctx, extras, onClose, onOpenAnother, onScreens }) {
  const [recipe, setRecipe] = useState(start)
  const [view, setView] = useState('lock')
  const [panel, setPanel] = useState(start.kind === 'photo' ? 'crop' : 'look')
  const [open, setOpen] = useState(() => matchMedia('(min-width: 900px)').matches) // on a phone the wallpaper comes first
  const [check, setCheck] = useState(null)
  const [busy, setBusy] = useState(null) // { kind, p }
  const [note, setNote] = useState(null)
  const [own, setOwn] = useState(false)
  const abort = useRef(null)
  const walls = useWalls()
  const { level } = useSettings()
  const close = () => { abort.current?.abort(); onClose() }
  const ref = useDialog(close)
  const key = recipeKey(recipe)
  const saved = walls.saved.find((w) => w.id === key)
  const editing = useRef(id)
  const edited = editing.current && key !== editing.current
  const photo = start.kind === 'photo' // photos stay on this device, so they're kept with Create, not in the synced lists
  useEffect(() => { if (!photo) addRecent(start) }, [start, photo])
  useEffect(() => { if (!note) return undefined; const t = setTimeout(() => setNote(null), 7000); return () => clearTimeout(t) }, [note])
  useEffect(() => () => abort.current?.abort(), [])

  const patch = (x) => { setRecipe((r) => ({ ...r, ...x })); setNote(null) }
  const fixed = recipe.kind === 'two' || recipe.kind === 'song' || recipe.kind === 'photo'
  const [pick, setPick] = useState({ time: null, env: null })
  const choose = (x) => { const n = { ...pick, ...x }; setPick(n); patch({ moment: momentOf(ctx, n) }) }
  const setScreens = (screens) => { setRecipe((r) => ({ ...r, screens })); onScreens?.(screens); if (saved) saveWall({ ...recipe, screens }) }
  const moving = view === 'clean' ? recipe.screens.live : recipe.screens[view] === 'live'

  // ── Crop: drag to move, wheel / pinch / slider to zoom ──
  const v = recipe.view || { z: 1, x: 0, y: 0 }
  const setV = useCallback((f) => setRecipe((r) => { const o = r.view || { z: 1, x: 0, y: 0 }; const n = f(o); const z = clamp(n.z, 1, 2.5); return { ...r, view: z === 1 ? null : { z: Math.round(z * 100) / 100, x: clamp(n.x, -1, 1), y: clamp(n.y, -1, 1) } } }), [])
  const pts = useRef(new Map())
  const stage = useRef(null)
  const down = (e) => { if (panel !== 'crop') return; e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, [e.clientX, e.clientY]) }
  const move = (e) => {
    const p = pts.current.get(e.pointerId); if (!p) return
    const b = stage.current.getBoundingClientRect(); const all = [...pts.current.values()]
    const gap = () => { const [a, c] = [...pts.current.values()]; return Math.hypot(a[0] - c[0], a[1] - c[1]) }
    if (all.length === 2) { const g0 = gap(); pts.current.set(e.pointerId, [e.clientX, e.clientY]); const k = gap() / g0; setV((o) => ({ ...o, z: o.z * k })); return }
    const dx = e.clientX - p[0]; const dy = e.clientY - p[1]
    pts.current.set(e.pointerId, [e.clientX, e.clientY])
    setV((o) => ({ ...o, x: o.x + (o.z > 1 ? (2 * dx) / (b.width * (o.z - 1)) : 0), y: o.y + (o.z > 1 ? (2 * dy) / (b.height * (o.z - 1)) : 0) }))
  }
  const up = (e) => pts.current.delete(e.pointerId)
  useEffect(() => {
    const el = stage.current
    const wheel = (e) => { if (panel !== 'crop') return; e.preventDefault(); setV((o) => ({ ...o, z: o.z * Math.exp(-e.deltaY * 0.0012) })) }
    el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel)
  }, [panel, setV])

  // ── Saving ──
  const size = useMemo(() => targetSize({ level, own }), [level, own])
  const desktop = !matchMedia('(pointer: coarse)').matches
  const work = async (kind, fn) => {
    if (busy) return
    abort.current = new AbortController()
    setBusy({ kind, p: 0 }); setNote(null)
    await new Promise((r) => { setTimeout(r, 60) }) // let the progress show before the heavy frame
    try { await fn(abort.current.signal) } catch (e) { if (e?.name !== 'AbortError') setNote({ bad: true, text: e?.message || 'That didn’t work. Please try again.' }) }
    setBusy(null)
  }
  const image = () => work('image', async () => { download(await exportStill(recipe, { ...size, level }), fileName(recipe, 'png')); setNote({ text: `Saved at ${size.w} × ${size.h}. Open it in your gallery and choose “Set as wallpaper”.` }) })
  const video = () => {
    if (!canRecord()) { setNote({ bad: true, text: 'This browser can’t record video. You can still download the image, or open SkyHaze in Chrome.' }); return }
    work('video', async (signal) => { const s = videoSize(size, level); const r = await exportLoop(recipe, { ...s, level, signal, onProgress: (p) => setBusy({ kind: 'video', p }) }); download(r.blob, fileName(recipe, r.ext)); setNote({ text: `Saved an 8-second loop at ${s.w} × ${s.h}. It repeats without a visible cut.` }) })
  }
  const send = () => work('share', async () => { const b = await shareImage(recipe, { ...size, level }); const r = await share(b, fileName(recipe, 'jpg'), 'My sky, made with SkyHaze'); if (r === 'downloaded') setNote({ text: 'This browser can’t share pictures directly, so the picture was downloaded.' }) })
  const keep = () => {
    if (edited) { editing.current = replaceWall(editing.current, recipe); setNote({ text: 'Changes saved in My Walls.' }); return }
    saveWall(recipe); if (!saved) learn(recipe, 0.5); setNote({ text: 'Saved in My Walls.' })
  }
  const st = styleOf(recipe.style)
  const removed = useRemoved()

  return (
    <motion.div className={`preview${open ? ' is-open' : ''}`} role="dialog" aria-modal="true" aria-label={`Preview: ${wallName(recipe)}`} ref={ref} tabIndex={-1} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}>
      <div className="preview-phone">
        <div className={`preview-stage${panel === 'crop' ? ' is-crop' : ''}`} ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <WallCanvas recipe={recipe} moving={moving} onCheck={setCheck} />
          <SampleScreen view={view} dark={check?.text === 'dark'} tz={ctx.tz} />
        </div>
      </div>
      <div className="preview-top">
        <button className="icon-btn" onClick={close} aria-label="Close preview" data-autofocus><X size={21} aria-hidden="true" /></button>
        <div className="seg seg-view" role="group" aria-label="Preview as">
          {[['lock', 'Lock', Lock], ['home', 'Home', LayoutGrid], ['clean', 'Only wallpaper', Image]].map(([k, l, I]) => <button key={k} className={view === k ? 'is-on' : ''} aria-pressed={view === k} onClick={() => setView(k)}><I size={15} aria-hidden="true" /><span>{l}</span></button>)}
        </div>
      </div>
      <section className="preview-panel" aria-label="Wallpaper options">
        <button className="preview-grip" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? <><ChevronDown size={18} aria-hidden="true" /> Hide options</> : <><ChevronUp size={18} aria-hidden="true" /> Customise</>}</button>
        <div className="preview-title">
          <div><h2>{wallName(recipe)}</h2><p>{photo ? 'Saved on this device' : st.hidden ? 'From your music' : st.name}{recipe.moment.place ? `, ${recipe.kind === 'two' ? `${recipe.moment.place} and ${recipe.two.moment.place}` : recipe.moment.place}` : ''}</p></div>
          {!photo && <><button className={`icon-btn${saved?.liked ? ' is-liked' : ''}`} onClick={() => toggleLikeWall(recipe)} aria-pressed={Boolean(saved?.liked)} aria-label="Like"><Heart size={20} fill={saved?.liked ? 'currentColor' : 'none'} aria-hidden="true" /></button>
          <button className={`icon-btn${saved ? ' is-saved' : ''}`} onClick={keep} aria-label={edited ? 'Save changes' : saved ? 'Saved in My Walls' : 'Save to My Walls'}><Bookmark size={20} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" /></button></>}
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div className="preview-more" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: 'easeOut' }}>
              <div className="tabs-mini" role="group" aria-label="Options">
                {[...(photo ? [] : [['look', 'Look', Shuffle]]), ['crop', 'Move and zoom', Move], ['screens', 'Screens', Smartphone]].map(([k, l, I]) => <button key={k} className={panel === k ? 'is-on' : ''} aria-pressed={panel === k} onClick={() => setPanel(k)}><I size={15} aria-hidden="true" />{l}</button>)}
              </div>
              {panel === 'look' && (
                <div className="opts">
                  {extras?.(recipe, setRecipe, onOpenAnother)}
                  {!fixed && <div className="chips" role="group" aria-label="Time"><button className={!pick.time ? 'is-on' : ''} onClick={() => choose({ time: null })}>Now</button>{TIMES.map(([k, l]) => <button key={k} className={pick.time === k ? 'is-on' : ''} aria-pressed={pick.time === k} onClick={() => choose({ time: k })}>{l}</button>)}</div>}
                  {!fixed && <div className="chips" role="group" aria-label="Weather"><button className={!pick.env ? 'is-on' : ''} onClick={() => choose({ env: null })}>Real weather</button>{WEATHERS.map(([k, l]) => <button key={k} className={pick.env === k ? 'is-on' : ''} aria-pressed={pick.env === k} onClick={() => choose({ env: k })}>{l}</button>)}</div>}
                  {recipe.kind !== 'photo' && <div className="chips" role="group" aria-label="Colours">{Object.entries(PALETTES).map(([k, x]) => <button key={k} className={recipe.palette === k ? 'is-on' : ''} aria-pressed={recipe.palette === k} onClick={() => patch({ palette: k })}>{x.label}</button>)}</div>}
                  {!['photo', 'two'].includes(recipe.kind) && (
                    <div className="chips" role="group" aria-label="Scene"><button className="chip-do" onClick={() => patch({ seed: newSeed() })}><Shuffle size={14} aria-hidden="true" /> New version</button>{st.comps.filter((c) => !removed.includes(`${st.id}/${c.id}`)).map((c) => <button key={c.id} className={recipe.comp === c.id ? 'is-on' : ''} aria-pressed={recipe.comp === c.id} onClick={() => patch({ comp: c.id, name: recipe.kind === 'style' ? undefined : recipe.name })}>{c.name}</button>)}</div>
                  )}
                  {check && !check.ok && view === 'lock' && <p className="opt-note">This one is {check.notes[0]}. Try another version, or a darker colour.</p>}
                </div>
              )}
              {panel === 'crop' && (
                <div className="opts opt-crop"><label>Zoom<input type="range" min="1" max="2.5" step="0.01" value={v.z} onChange={(e) => setV((o) => ({ ...o, z: +e.target.value }))} /></label><p className="opt-note">Drag the picture to move it. Pinch or scroll to zoom.</p><button className="btn btn-ghost" onClick={() => patch({ view: null })} disabled={!recipe.view}><RotateCcw size={14} aria-hidden="true" /> Reset</button></div>
              )}
              {panel === 'screens' && <div className="opts"><ScreenPicker value={recipe.screens} onChange={setScreens} /></div>}
            </motion.div>
          )}
        </AnimatePresence>
        {busy ? (
          <div className="preview-busy" role="status"><Loader2 size={18} className="spin" aria-hidden="true" /><span>{busy.kind === 'video' ? `Filming your loop: ${Math.round(busy.p * 100)}%` : busy.kind === 'share' ? 'Preparing your picture…' : 'Painting at full size…'}</span>{busy.kind === 'video' && <><progress value={busy.p} max="1" /><button className="btn btn-ghost" onClick={() => abort.current?.abort()}>Cancel</button></>}</div>
        ) : (
          <div className="preview-acts">
            <button className="btn btn-accent" onClick={image}><Download size={16} aria-hidden="true" /> Download image</button>
            <button className="btn btn-ghost" onClick={video}><Film size={16} aria-hidden="true" /> Download live video</button>
            <button className="btn btn-ghost" onClick={send} aria-label="Share"><Share2 size={17} aria-hidden="true" /> <span>Share</span></button>
          </div>
        )}
        {desktop && !busy && <label className="own-size"><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} /> Use this computer’s screen size</label>}
        <p className={`preview-note${note?.bad ? ' is-bad' : ''}`} role="status">{note?.text || 'One-tap set comes with the Android app.'}</p>
      </section>
    </motion.div>
  )
}

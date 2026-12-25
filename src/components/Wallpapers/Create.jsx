// Create: photos become moving wallpapers. Nothing is uploaded; the photos stay on this device.
import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { createPortal } from 'react-dom'
import { ArrowRight, Brush, Camera, CloudRain, Copy, Eraser, Eye, ImagePlus, Images, Layers, Loader2, Lock, Palette, Pencil, Redo2, Sparkles, Sun, Timer, Trash2, Undo2, Wand2, X } from 'lucide-react'
import { useSettings } from '../../hooks/useSettings.jsx'
import { makeRecipe, PALETTES } from '../../wallpapers/recipe.js'
import { momentOf } from '../../wallpapers/suggest.js'
import { createWall } from '../../wallpapers/wall.js'
import { autoDepth, depthAvailable } from '../../wallpapers/depth.js'
import { CAMERAS, copyProject, dab, deleteProject, emptyFlow, FX, holdProject, LIGHTS, LIMITS, listProjects, PRESETS, readPhoto, saveProject, SKIES } from '../../wallpapers/photo.js'
import { prefs } from '../../wallpapers/store.js'
import Preview from './Preview.jsx'

const TOOLS = [['presets', 'Presets', Wand2], ['depth', 'Depth', Layers], ['brush', 'Motion', Brush], ['camera', 'Camera', Camera], ['weather', 'Weather', CloudRain], ['light', 'Light', Sun], ['colour', 'Colour', Palette], ['time', 'Timing', Timer]]

export const recipeOf = (p, ctx) => makeRecipe({ kind: 'photo', style: 'photo', comp: 'photo', seed: p.seed, photo: p.id, rev: p.rev || 0, name: p.name || 'My photo', screens: p.screens || { ...prefs.get().screens }, moment: momentOf({ ...ctx, place: '' }) })

function Options({ list, value, onPick, label }) {
  return <div className="chips" role="group" aria-label={label}>{list.map(([k, l]) => <button key={k} className={value === k ? 'is-on' : ''} aria-pressed={value === k} onClick={() => onPick(k)}>{l}</button>)}</div>
}
function Slide({ label, value, onChange, onDone, min = 0, max = 1, step = 0.01, show }) {
  return <label className="slide"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} onPointerUp={onDone} onKeyUp={onDone} onBlur={onDone} /><output>{show ? show(value) : `${Math.round(value * 100)}%`}</output></label>
}

function Editor({ start, ctx, onDone, onPreview }) {
  const { level, reducedMotion } = useSettings()
  const [p, setP] = useState(start)
  const [tool, setTool] = useState('presets')
  const [idx, setIdx] = useState(0)
  const [brush, setBrush] = useState({ mode: 'flow', size: 0.09 })
  const [state, setState] = useState('loading')
  const [note, setNote] = useState('')
  const [before, setBefore] = useState(false)
  const [depthJob, setDepthJob] = useState(null)
  const box = useRef(null)
  const over = useRef(null)
  const wall = useRef(null)
  const latest = useRef(p)
  latest.current = p
  const past = useRef([]); const next = useRef([])
  const [, bump] = useState(0)
  const paint = tool === 'brush' || (tool === 'depth' && (brush.mode === 'near' || brush.mode === 'far'))

  // ── Undo: every step keeps the whole project; photos and maps are shared until they change ──
  const mark = () => { past.current = [...past.current.slice(-29), latest.current]; next.current = []; bump((n) => n + 1) }
  const put = (q) => { latest.current = q; setP(q); holdProject(q) }
  const change = (fx, step = true) => { if (step) mark(); put({ ...latest.current, fx: { ...latest.current.fx, ...fx } }); wall.current?.setFx(latest.current.fx); if (reducedMotion) wall.current?.still() }
  const sync = (q) => { put(q); const w = wall.current; if (!w) return; w.setFx(q.fx); if (q.photos.length === w.photos.length) q.photos.forEach((x, i) => w.setMaps(i, x)) }
  const undo = () => { const q = past.current.pop(); if (!q) return; next.current.push(latest.current); sync(q); bump((n) => n + 1) }
  const redo = () => { const q = next.current.pop(); if (!q) return; past.current.push(latest.current); sync(q); bump((n) => n + 1) }
  useEffect(() => { const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.closest?.('input[type=text]')) { e.preventDefault(); if (e.shiftKey) redo(); else undo() } }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k) })
  // A slider drag is one step: the state before it is kept when it first moves.
  const sliding = useRef(false)
  const slide = (fx) => { if (!sliding.current) { sliding.current = true; mark() } change(fx, false) }
  const slid = () => { sliding.current = false }

  // Autosave, a moment after the last change.
  useEffect(() => { const t = setTimeout(() => saveProject(latest.current).catch(() => setNote('This device has no free space left, so the project isn’t saved.')), 700); return () => clearTimeout(t) }, [p])

  const photosKey = p.photos.map((x) => `${x.blob.size}${x.w}`).join()
  useEffect(() => {
    let dead = false; let w = null; let ro = null
    const cv = document.createElement('canvas')
    createWall(cv, { recipe: recipeOf(latest.current, ctx), project: latest.current, quality: level, preserve: true, onReady: () => { if (!dead) setState('ready') } }).then((x) => {
      if (dead) { x?.destroy(); return }
      if (!x) { setState('unsupported'); return }
      w = x; wall.current = x; box.current.replaceChildren(cv)
      const fit = () => { const b = box.current?.getBoundingClientRect(); if (b?.width) { x.resize(b.width, b.height); if (reducedMotion) x.still() } }
      ro = new ResizeObserver(fit); ro.observe(box.current); fit()
      if (!reducedMotion) x.start()
    }).catch(() => { if (!dead) setState('unsupported') })
    return () => { dead = true; ro?.disconnect(); w?.destroy(); wall.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photosKey, level, reducedMotion])
  useEffect(() => { if (wall.current) { wall.current.raw = before; if (reducedMotion) wall.current.still() } }, [before, reducedMotion])
  // While painting, the photo being painted stays on screen.
  useEffect(() => { if (wall.current) wall.current.show = paint || p.photos.length === 1 ? idx : null }, [paint, idx, p.photos.length, state])

  // ── Painting ──
  const stroke = useRef(null)
  const ghost = useCallback(() => { // shows what is painted
    const c = over.current; const w = wall.current
    if (!c || !w) return
    const b = c.getBoundingClientRect(); c.width = b.width; c.height = b.height
    const g = c.getContext('2d'); const ph = latest.current.photos[idx]
    if (!paint || !ph) return
    for (let y = 9; y < b.height; y += 18) for (let x = 9; x < b.width; x += 18) {
      const [u, v] = w.toPhoto(x / b.width, y / b.height, idx); const n = Math.floor(v * 192) * 192 + Math.floor(u * 192)
      if (tool === 'depth') { const d = ph.depth[n] / 255; g.fillStyle = `rgba(255,255,255,${0.08 + d * 0.7})`; g.beginPath(); g.arc(x, y, 1 + d * 4.4, 0, 6.3); g.fill(); continue }
      const k = ph.flow[n * 4 + 2] / 255; if (k < 0.08) continue
      const dx = (ph.flow[n * 4] - 128) / 127; const dy = (ph.flow[n * 4 + 1] - 128) / 127
      g.strokeStyle = `rgba(255,255,255,${0.35 + 0.6 * k})`; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - dx * 6, y - dy * 6); g.lineTo(x + dx * 6, y + dy * 6); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + dx * 6, y + dy * 6, 2.2, 0, 6.3); g.fill()
    }
  }, [idx, paint, tool])
  useEffect(() => { ghost() }, [ghost, p, state])
  const at = (e) => { const b = box.current.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height] }
  const down = (e) => {
    if (!paint || !wall.current) return
    e.currentTarget.setPointerCapture(e.pointerId); mark()
    const q = latest.current; const photos = q.photos.map((x, i) => (i === idx ? { ...x, ...(tool === 'depth' ? { depth: x.depth.slice() } : { flow: x.flow.slice() }) } : x))
    latest.current = { ...q, photos }; stroke.current = { p: at(e), dir: null }; drag(e)
  }
  const drag = (e) => {
    const s = stroke.current; if (!s) return
    const n = at(e); const b = box.current.getBoundingClientRect(); const dx = (n[0] - s.p[0]) * b.width; const dy = (n[1] - s.p[1]) * b.height; const far = Math.hypot(dx, dy)
    if (far > 4) { const d = [dx / far, dy / far]; s.dir = s.dir ? s.dir.map((v, i) => v * 0.6 + d[i] * 0.4) : d }
    if (tool === 'brush' && brush.mode === 'flow' && !s.dir) return // the direction comes from the stroke
    const ph = latest.current.photos[idx]; const steps = Math.max(1, Math.ceil(far / 8))
    const kind = tool === 'depth' ? brush.mode : brush.mode === 'erase' ? 'erase' : 'flow'
    const [cx, cy] = wall.current.cover(wall.current.photos[idx]); void cx
    for (let i = 1; i <= steps; i++) { const [u, v] = wall.current.toPhoto(s.p[0] + ((n[0] - s.p[0]) * i) / steps, s.p[1] + ((n[1] - s.p[1]) * i) / steps, idx); dab(tool === 'depth' ? ph.depth : ph.flow, kind, u, v, brush.size * cy, ph.w / ph.h, s.dir || [0, 0], tool === 'depth' ? 0.16 : 0.42) }
    s.p = n; wall.current.setMaps(idx, tool === 'depth' ? { depth: ph.depth } : { flow: ph.flow }); if (reducedMotion) wall.current.still(); ghost()
  }
  const up = () => { if (stroke.current) { stroke.current = null; put({ ...latest.current }) } }

  // ── Photos ──
  const input = useRef(null)
  const max = LIMITS[level].photos
  const add = async (files) => { setNote(''); try { const more = []; for (const f of [...files].slice(0, max - p.photos.length)) more.push(await readPhoto(f, level)); if (more.length) { mark(); setState('loading'); put({ ...latest.current, photos: [...latest.current.photos, ...more] }) } } catch (e) { setNote(e.message) } }
  const drop = (i) => { mark(); setState('loading'); setIdx(0); put({ ...latest.current, photos: latest.current.photos.filter((_, k) => k !== i) }) }
  const findDepth = async () => {
    setNote(''); setDepthJob({ p: 0 })
    try { const d = await autoDepth(latest.current.photos[idx].blob, (x) => setDepthJob({ p: x })); mark(); const photos = latest.current.photos.map((x, i) => (i === idx ? { ...x, depth: d } : x)); put({ ...latest.current, photos }); wall.current?.setMaps(idx, { depth: d }) } catch { setNote('Automatic depth couldn’t start here. The brush below does the same by hand.') }
    setDepthJob(null)
  }
  const fx = { ...FX, ...p.fx }
  const preset = (x) => { change(x.fx); setP((q) => ({ ...q, preset: x.id })) }

  return (
    <div className="editor">
      <div className="editor-stage">
        <div className={`editor-canvas${paint ? ' is-paint' : ''}`} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up}>
          <div ref={box} className="editor-box" />
          <canvas ref={over} className="editor-over" aria-hidden="true" />
          {state === 'loading' && <span className="wall-wait"><Loader2 size={20} className="spin" aria-hidden="true" /> Waking up your photo…</span>}
          {state === 'unsupported' && <span className="wall-wait">This browser can’t animate photos. Please update it, or open SkyHaze in Chrome.</span>}
        </div>
        <div className="editor-bar">
          <button className="icon-btn" onClick={undo} disabled={!past.current.length} aria-label="Undo"><Undo2 size={19} aria-hidden="true" /></button>
          <button className="icon-btn" onClick={redo} disabled={!next.current.length} aria-label="Redo"><Redo2 size={19} aria-hidden="true" /></button>
          <button className={`btn btn-ghost${before ? ' is-held' : ''}`} aria-pressed={before} onClick={() => setBefore((b) => !b)}><Eye size={15} aria-hidden="true" /> {before ? 'Show after' : 'Show before'}</button>
        </div>
      </div>
      <div className="editor-side">
        <div className="editor-photos">
          {p.photos.map((x, i) => <PhotoChip key={x.blob.size + i} photo={x} on={i === idx} onClick={() => setIdx(i)} onRemove={p.photos.length > 1 ? () => drop(i) : null} n={i + 1} />)}
          {p.photos.length < max && <button className="photo-add" onClick={() => input.current.click()} aria-label="Add another photo"><ImagePlus size={20} aria-hidden="true" /></button>}
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = '' }} />
          <p>{p.photos.length > 1 ? 'Photos melt into each other, one after another' : max > 1 ? 'Add more photos for a slideshow' : 'One photo on this device, to keep it smooth'}</p>
        </div>
        <div className="tool-row" role="tablist" aria-label="Tools">{TOOLS.map(([k, l, I]) => <button key={k} role="tab" aria-selected={tool === k} className={tool === k ? 'is-on' : ''} onClick={() => { setTool(k); if (k === 'brush') setBrush((b) => ({ ...b, mode: 'flow' })); if (k === 'depth') setBrush((b) => ({ ...b, mode: 'none' })) }}><I size={19} strokeWidth={1.7} aria-hidden="true" />{l}</button>)}</div>
        <div className="tool-body">
          {tool === 'presets' && <><p className="opt-note">One tap and it’s ready. Adjust anything afterwards.</p><div className="preset-grid">{PRESETS.map((x) => <button key={x.id} className={p.preset === x.id ? 'is-on' : ''} aria-pressed={p.preset === x.id} onClick={() => preset(x)}>{x.name}</button>)}</div><Slide label="Intensity" value={fx.intensity} onChange={(v) => slide({ intensity: v })} onDone={slid} /></>}
          {tool === 'depth' && <>
            <Slide label="Depth" value={fx.depth} onChange={(v) => slide({ depth: v })} onDone={slid} />
            {depthAvailable(level) && <button className="btn btn-ghost" onClick={findDepth} disabled={Boolean(depthJob)}>{depthJob ? <><Loader2 size={15} className="spin" aria-hidden="true" /> {depthJob.p < 1 ? `Getting ready: ${Math.round(depthJob.p * 100)}%` : 'Looking at your photo…'}</> : <><Sparkles size={15} aria-hidden="true" /> Find depth for me</>}</button>}
            {depthAvailable(level) && <p className="opt-note">Downloads a helper of about 33 MB once. Your photo stays on this device.</p>}
            <Options label="Depth brush" list={[['none', 'Look'], ['near', 'Paint nearer'], ['far', 'Paint farther']]} value={brush.mode} onPick={(mode) => setBrush((b) => ({ ...b, mode }))} />
            {brush.mode !== 'none' && <Slide label="Brush" min={0.03} max={0.25} value={brush.size} onChange={(size) => setBrush((b) => ({ ...b, size }))} show={(v) => (v < 0.08 ? 'Small' : v < 0.16 ? 'Medium' : 'Large')} />}
          </>}
          {tool === 'brush' && <>
            <p className="opt-note">Draw over water, clouds, hair or smoke in the direction it should move.</p>
            <div className="chips" role="group" aria-label="Brush"><button className={brush.mode === 'flow' ? 'is-on' : ''} aria-pressed={brush.mode === 'flow'} onClick={() => setBrush((b) => ({ ...b, mode: 'flow' }))}><ArrowRight size={15} aria-hidden="true" /> Draw motion</button><button className={brush.mode === 'erase' ? 'is-on' : ''} aria-pressed={brush.mode === 'erase'} onClick={() => setBrush((b) => ({ ...b, mode: 'erase' }))}><Eraser size={15} aria-hidden="true" /> Erase</button><button onClick={() => { mark(); const photos = latest.current.photos.map((x, i) => (i === idx ? { ...x, flow: emptyFlow() } : x)); sync({ ...latest.current, photos }) }}>Clear all</button></div>
            <Slide label="Brush" min={0.03} max={0.25} value={brush.size} onChange={(size) => setBrush((b) => ({ ...b, size }))} show={(v) => (v < 0.08 ? 'Small' : v < 0.16 ? 'Medium' : 'Large')} />
            <Slide label="Amount" value={fx.amount} onChange={(v) => slide({ amount: v })} onDone={slid} />
          </>}
          {tool === 'camera' && <Options label="Camera" list={CAMERAS} value={fx.camera} onPick={(camera) => change({ camera })} />}
          {tool === 'weather' && <><Options label="Weather" list={SKIES} value={fx.weather} onPick={(weather) => change({ weather })} /><Slide label="Intensity" value={fx.intensity} onChange={(v) => slide({ intensity: v })} onDone={slid} /></>}
          {tool === 'light' && <><Options label="Light" list={LIGHTS} value={fx.light} onPick={(light) => change({ light })} /><Slide label="Intensity" value={fx.intensity} onChange={(v) => slide({ intensity: v })} onDone={slid} />{fx.light === 'rays' && <Slide label="Sun position" value={(fx.sun || [0.78])[0]} onChange={(v) => slide({ sun: [v, 0.08] })} onDone={slid} show={(v) => (v < 0.35 ? 'Left' : v > 0.65 ? 'Right' : 'Middle')} />}</>}
          {tool === 'colour' && <Options label="Colour mood" list={Object.entries(PALETTES).map(([k, v]) => [k, v.label])} value={fx.palette} onPick={(palette) => change({ palette })} />}
          {tool === 'time' && <><Slide label="Speed" value={fx.speed} onChange={(v) => slide({ speed: v })} onDone={slid} show={(v) => (v < 0.34 ? 'Slow' : v < 0.67 ? 'Medium' : 'Fast')} /><Slide label="Loop length" min={4} max={16} step={1} value={fx.loop} onChange={(v) => slide({ loop: v })} onDone={slid} show={(v) => `${v} s`} /></>}
        </div>
        <p className="walls-msg" role="status">{note}</p>
        <div className="editor-acts"><button className="btn btn-ghost" onClick={async () => { await saveProject(latest.current).catch(() => {}); onDone() }}>Done</button><button className="btn btn-accent" onClick={async () => { const q = { ...latest.current, rev: (latest.current.rev || 0) + 1, at: Date.now() }; put(q); await saveProject(q).catch(() => {}); onPreview(q) }} disabled={state !== 'ready'}>Preview and save <ArrowRight size={16} aria-hidden="true" /></button></div>
      </div>
    </div>
  )
}

const urls = new WeakMap()
const urlOf = (blob) => { if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob)); return urls.get(blob) }
function PhotoChip({ photo, on, onClick, onRemove, n }) {
  return <span className={`photo-chip${on ? ' is-on' : ''}`}><button onClick={onClick} aria-pressed={on} aria-label={`Photo ${n}`}><img src={urlOf(photo.blob)} alt="" /></button>{onRemove && <button className="photo-x" onClick={onRemove} aria-label={`Remove photo ${n}`}><X size={13} aria-hidden="true" /></button>}</span>
}

export default function Create({ ctx }) {
  const { level } = useSettings()
  const [project, setProject] = useState(null)
  const [list, setList] = useState([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [open, setOpen] = useState(null)
  const input = useRef(null)
  const refresh = () => listProjects().then(setList)
  useEffect(() => { refresh() }, [])
  const max = LIMITS[level].photos
  const begin = async (files) => {
    const pick = [...files].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|hei[cf])$/i.test(f.name)).slice(0, max)
    if (!pick.length) { if (files.length) setNote('Please choose a photo.'); return }
    setBusy(true); setNote('')
    try {
      const photos = []
      for (const f of pick) photos.push(await readPhoto(f, level)) // one by one keeps memory low
      const p = { id: `p${Date.now().toString(36)}`, at: Date.now(), seed: 1 + (Date.now() % 9973), name: 'My photo', photos, preset: 'breathe', fx: { ...FX, ...PRESETS[0].fx } }
      holdProject(p); setProject(p)
      if (files.length > max) setNote(`Using the first ${max === 1 ? 'photo' : `${max} photos`}.`)
    } catch (e) { setNote(e.message) }
    setBusy(false)
  }
  if (project) {
    return <>
      <Editor key={project.id} start={project} ctx={ctx} onDone={() => { setProject(null); refresh() }} onPreview={setOpen} />
      {createPortal(<AnimatePresence>{open && <Preview key="photo" start={recipeOf(open, ctx)} ctx={ctx} onScreens={(screens) => saveProject({ ...open, screens })} onClose={() => setOpen(null)} />}</AnimatePresence>, document.body)}
    </>
  }
  return (
    <div className="create">
      <button className="create-drop" onClick={() => input.current.click()} disabled={busy} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); begin(e.dataTransfer.files) }}>
        {busy ? <Loader2 size={34} className="spin" aria-hidden="true" /> : <Images size={38} strokeWidth={1.3} aria-hidden="true" />}
        <strong>{busy ? 'Opening your photos…' : 'Bring a photo to life'}</strong>
        <span>{max === 1 ? 'Choose one photo' : `Choose 1 to ${max} photos`}. Add depth, rain, snow, sunlight or moving water.</span>
        <em className="btn btn-accent">Choose photos</em>
      </button>
      <input ref={input} type="file" accept="image/*" multiple={max > 1} hidden onChange={(e) => { begin(e.target.files); e.target.value = '' }} />
      <p className="create-safe"><Lock size={14} aria-hidden="true" /> Your photos never leave this device. Place and camera details are removed from everything you save.</p>
      <p className="walls-msg" role="status">{note}</p>
      {list.length > 0 && <><h2 className="walls-h">Your creations</h2><div className="wall-grid">{list.map((x) => (
        <div className="mine" key={x.id}>
          <button className="wall-open" onClick={() => setProject(x)} aria-label="Open your creation"><span className="wall-thumb is-ready"><img src={urlOf(x.photos[0].blob)} alt="" /></span>{x.photos.length > 1 && <span className="wall-badge">{x.photos.length} photos</span>}<span className="wall-cap"><strong>{PRESETS.find((q) => q.id === x.preset)?.name || 'My photo'}</strong><small>{new Date(x.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small></span></button>
          <div className="mine-acts"><button className="icon-btn" onClick={() => setProject(x)} aria-label="Edit"><Pencil size={16} aria-hidden="true" /></button><button className="icon-btn" onClick={async () => { await copyProject(x); refresh() }} aria-label="Duplicate"><Copy size={16} aria-hidden="true" /></button><button className="icon-btn" onClick={async () => { await deleteProject(x.id); refresh() }} aria-label="Delete"><Trash2 size={16} aria-hidden="true" /></button></div>
        </div>
      ))}</div></>}
    </div>
  )
}

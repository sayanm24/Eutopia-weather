import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Loader2, Star, X } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { APP_VERSION, MSG_MAX, MSG_MIN, RATINGS, TOPICS, sendFeedback, sentForThisVersion } from '../../services/feedback.js'
import { load, save } from '../../utils/storage.js'

// Asking on its own (bug #66): after every 10 minutes the user has spent in the app (screen visible, signed in),
// until they send feedback for this app version. Closing it just waits another 10 minutes.
const ASK_EVERY = 600 // seconds
const TICK = 15
const timerKey = (uid) => `fbTimer:${uid}`
const doneKey = (uid) => `fbDone:${uid}`

/** Opens from anywhere: window.dispatchEvent(new Event('eutopia:feedback')). */
export const openFeedback = () => window.dispatchEvent(new Event('eutopia:feedback'))

/** Feedback form (bug #58): rating with words, topic, message, permission to show it in the app. */
export default function FeedbackDialog({ city = '' }) {
  const { user } = useAuth()
  const signedIn = Boolean(user && !user.needsVerify)
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [topic, setTopic] = useState('')
  const [message, setMessage] = useState('')
  const [allowShow, setAllowShow] = useState(false)
  const [state, setState] = useState('idle') // idle | sending | sent
  const [error, setError] = useState('')
  const box = useRef(null)

  useEffect(() => {
    const show = () => { setOpen(true); setState((s) => (s === 'sent' ? 'idle' : s)); setError('') }
    window.addEventListener('eutopia:feedback', show)
    return () => window.removeEventListener('eutopia:feedback', show)
  }, [])
  // Count time spent; at 10 minutes, open the form (unless already sent for this version).
  const uid = signedIn ? user.uid : null
  const openRef = useRef(open)
  openRef.current = open
  useEffect(() => {
    if (!uid || load(doneKey(uid), '') === APP_VERSION) return undefined
    let asking = false
    const id = setInterval(async () => {
      if (load(doneKey(uid), '') === APP_VERSION) { clearInterval(id); return }
      if (document.hidden || openRef.current || asking) return
      const spent = (load(timerKey(uid), 0) || 0) + TICK
      if (spent < ASK_EVERY) { save(timerKey(uid), spent); return }
      save(timerKey(uid), 0)
      asking = true
      try {
        if (await sentForThisVersion()) { save(doneKey(uid), APP_VERSION); clearInterval(id); return }
      } catch { /* offline: ask anyway */ }
      asking = false
      if (!openRef.current) openFeedback()
    }, TICK * 1000)
    return () => clearInterval(id)
  }, [uid])

  useEffect(() => {
    if (!open) return undefined
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', esc)
    box.current?.querySelector('button, textarea')?.focus()
    return () => window.removeEventListener('keydown', esc)
  }, [open])
  if (!open) return null

  const text = message.trim()
  const ready = rating > 0 && topic && text.length >= MSG_MIN && text.length <= MSG_MAX && state !== 'sending'
  const shown = hover || rating
  const submit = async (e) => {
    e.preventDefault()
    if (!ready) return
    setState('sending'); setError('')
    try {
      await sendFeedback({ rating, topic, message: text, allowShow, city })
      setState('sent')
      save(doneKey(user.uid), APP_VERSION) // never asks on its own again until the next version
      setRating(0); setTopic(''); setMessage(''); setAllowShow(false)
    } catch (err) {
      setState('idle'); setError(err.message) // what they wrote stays
    }
  }

  return (
    <div className="fb-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
      <div ref={box} className="auth-dialog glass-strong fb-dialog" role="dialog" aria-modal="true" aria-labelledby="fb-title">
        <button className="icon-btn fb-close" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button>
        {state === 'sent' ? (
          <div className="fb-done" role="status">
            <CheckCircle2 size={40} aria-hidden="true" />
            <h2 id="fb-title">Thanks! Your feedback was sent.</h2>
            <p className="auth-sub">We read every message.</p>
            <button className="btn btn-ghost" onClick={() => setOpen(false)}>Close</button>
          </div>
        ) : !signedIn ? (
          <>
            <h2 id="fb-title">Send feedback</h2>
            <p className="auth-sub">Sign in to send feedback.</p>
          </>
        ) : (
          <form onSubmit={submit}>
            <h2 id="fb-title">Send feedback</h2>
            <p className="auth-sub">How is EUTOPIA working for you?</p>

            <fieldset className="fb-rating">
              <legend className="fb-rate-head"><span>Your rating</span><span className="fb-word" aria-live="polite">{shown ? RATINGS[shown - 1].word : 'Tap a star'}</span></legend>
              <div className="fb-stars" onMouseLeave={() => setHover(0)}>
                {RATINGS.map((r) => (
                  <button
                    key={r.v} type="button" className={r.v <= shown ? 'on' : ''} aria-pressed={rating === r.v}
                    aria-label={`${r.v} — ${r.word}`} onMouseEnter={() => setHover(r.v)} onClick={() => setRating(r.v)}
                  >
                    <Star size={28} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="fb-topics">
              <legend>About</legend>
              <div>
                {TOPICS.map((t) => (
                  <button key={t} type="button" className={`chip-btn${topic === t ? ' on' : ''}`} aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>
                ))}
              </div>
            </fieldset>

            <label className="auth-field">
              <span>Your message <small>{text.length}/{MSG_MAX}</small></span>
              <textarea
                rows={5} maxLength={MSG_MAX} value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder="What do you like, what should be better?"
              />
              {text.length > 0 && text.length < MSG_MIN && <small>At least {MSG_MIN} characters.</small>}
            </label>

            <label className="fb-consent">
              <input type="checkbox" checked={allowShow} onChange={(e) => setAllowShow(e.target.checked)} />
              <span>EUTOPIA may show this feedback in the app with my first name and city.</span>
            </label>

            {error && <p className="fb-error" role="alert">{error}</p>}
            <button className="btn btn-accent fb-submit" type="submit" disabled={!ready}>
              {state === 'sending' ? <><Loader2 size={15} className="spin" aria-hidden="true" /> Sending</> : 'Submit feedback'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, CloudOff, KeyRound, Loader2, LogOut, Settings, ShieldCheck, Trash2 } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'
import { Link } from '../../utils/route.jsx'
import { PasswordPair, passwordProblem } from './AuthForm.jsx'

const SYNC_TEXT = {
  error: 'Couldn’t reach your account. Changes are kept on this device and will sync later.',
}

function Avatar({ user, size = 32 }) {
  const [broken, setBroken] = useState(false)
  const initial = (user.name || user.email || '?').trim().charAt(0).toUpperCase()
  return user.photo && !broken
    ? <img className="avatar" src={user.photo} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(true)} />
    : <span className="avatar avatar-initial" style={{ width: size, height: size }} aria-hidden="true">{initial}</span>
}

/** Top-bar account control: "Sign in" when signed out, the user's avatar with a menu when signed in. */
export default function AccountMenu({ onSettings, onAlerts }) {
  const { enabled, ready, user, sync, isAdmin, signOut, deleteAccount, setPassword } = useAuth()
  const [open, setOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [pwOpen, setPwOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const box = useRef(null)

  useEffect(() => {
    if (!open) { setConfirmDelete(false); setNote(''); setPwOpen(false); setPw(''); setPw2(''); return undefined }
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    window.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc) }
  }, [open])

  if (!enabled) return null
  if (!ready) return <span className="account-btn account-wait" aria-hidden="true" />
  if (!user) return null // the sign-in screen (Root.jsx) comes before the app

  const act = async (fn, after) => {
    setBusy(true)
    setNote('')
    try { const ok = await fn(); if (ok !== false) after?.() } catch (err) { setNote(err.message) } finally { setBusy(false) }
  }

  return (
    <div className="account" ref={box}>
      <button className="account-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="true" aria-expanded={open} aria-label={`Account: ${user.name || user.email}`}>
        <Avatar user={user} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="account-menu glass-strong"
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}
          >
            <div className="account-who">
              <Avatar user={user} size={40} />
              <div>
                <strong>{user.name || 'Your account'}</strong>
                <span>{user.email}</span>
              </div>
            </div>

            {onSettings && <button className="account-item" onClick={() => { setOpen(false); onSettings() }}><Settings size={15} aria-hidden="true" /> Settings</button>}
            {onAlerts && <button className="account-item" onClick={() => { setOpen(false); onAlerts() }}><Bell size={15} aria-hidden="true" /> Weather alerts</button>}

            {/* Accounts made with Google: add an email + password sign-in (verified accounts only reach here). */}
            {!user.withPassword && (pwOpen ? (
              <form
                className="account-pw" onSubmit={(e) => {
                  e.preventDefault()
                  const problem = passwordProblem(pw, pw2)
                  if (problem) { setNote(problem); return }
                  act(() => setPassword(pw), () => { setPwOpen(false); setPw(''); setPw2(''); setNote('Password set. You can now sign in with your email and password too.') })
                }}
              >
                <PasswordPair password={pw} confirm={pw2} onPassword={setPw} onConfirm={setPw2} />
                <div className="account-pw-actions">
                  <button type="submit" className="btn btn-accent" disabled={busy}>
                    {busy && <Loader2 size={14} className="spin" aria-hidden="true" />} Save password
                  </button>
                  <button type="button" className="link-btn" onClick={() => { setPwOpen(false); setNote('') }}>Cancel</button>
                </div>
              </form>
            ) : (
              <button type="button" className="btn btn-ghost account-setpw" onClick={() => { setPwOpen(true); setNote('') }}>
                <KeyRound size={14} aria-hidden="true" /> Set a password
              </button>
            ))}

            {sync === 'error' && (
              <p className="account-sync sync-error">
                <CloudOff size={14} aria-hidden="true" />
                <span>{SYNC_TEXT.error}</span>
              </p>
            )}

            {isAdmin && (
              <Link to="/admin" className="btn btn-ghost account-admin" onClick={() => setOpen(false)}>
                <ShieldCheck size={14} aria-hidden="true" /> Admin panel
              </Link>
            )}

            {note && <p className="account-note" role="status">{note}</p>}

            <div className="account-actions">
              <button className="btn btn-ghost" disabled={busy} onClick={() => act(signOut, () => setOpen(false))}>
                <LogOut size={14} aria-hidden="true" /> Sign out
              </button>
              {confirmDelete ? (
                <button className="btn btn-danger" disabled={busy} onClick={() => act(deleteAccount, () => setOpen(false))}>
                  {busy ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />} Permanently delete
                </button>
              ) : (
                <button className="link-btn account-delete" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete account</button>
              )}
            </div>
            {confirmDelete && <p className="account-fine">This deletes your account, your name, email, saved places and settings, and clears this device. Anonymous usage figures are kept. It can’t be undone.</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

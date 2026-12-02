import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Cloud, CloudOff, Loader2, LogOut, MailWarning, Trash2, UserRound } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth.jsx'

const SYNC_TEXT = {
  loading: 'Loading your saved settings…',
  saving: 'Saving to your account…',
  saved: 'Settings, places and liked songs are saved to your account.',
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
export default function AccountMenu() {
  const { enabled, ready, user, sync, openAuth, signOut, deleteAccount, resendVerification, reloadUser } = useAuth()
  const [open, setOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const box = useRef(null)

  useEffect(() => {
    if (!open) { setConfirmDelete(false); setNote(''); return undefined }
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    window.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); window.removeEventListener('keydown', esc) }
  }, [open])

  if (!enabled) return null
  if (!ready) return <span className="account-btn account-wait" aria-hidden="true" />
  if (!user) {
    return (
      <button className="account-btn account-signin" onClick={() => openAuth('signin')}>
        <UserRound size={16} aria-hidden="true" /><span>Sign in</span>
      </button>
    )
  }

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

            {user.withPassword && !user.verified && (
              <div className="account-verify">
                <MailWarning size={15} aria-hidden="true" />
                <p>
                  Please verify your email. We sent a link to {user.email}.{' '}
                  <button className="link-btn" disabled={busy} onClick={() => act(resendVerification, () => setNote('Verification email sent.'))}>Send again</button>
                  {' · '}
                  <button className="link-btn" disabled={busy} onClick={() => act(reloadUser)}>I’ve verified</button>
                </p>
              </div>
            )}

            <p className={`account-sync sync-${sync}`}>
              {sync === 'error' ? <CloudOff size={14} aria-hidden="true" /> : sync === 'saved' ? <Cloud size={14} aria-hidden="true" /> : <Loader2 size={14} className="spin" aria-hidden="true" />}
              <span>{SYNC_TEXT[sync] || SYNC_TEXT.loading}</span>
            </p>
            <p className="account-fine">Your skip and play history stays on this device.</p>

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
            {confirmDelete && <p className="account-fine">This deletes your account and everything saved in it. It can’t be undone.</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

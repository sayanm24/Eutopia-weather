import { useState } from 'react'
import { Bell, X } from 'lucide-react'
import { load, save } from '../../utils/storage.js'
import { isNative } from '../../native.js'

/** One quiet line on Home, until alerts are on or it's closed. It only opens Settings; it never asks for permission. */
export default function AlertNudge({ onOpen }) {
  const [show, setShow] = useState(() => !isNative && !load('alertNudge', false) && !load('alerts', null)?.on)
  if (!show) return null
  return (
    <div className="alert-nudge">
      <Bell size={18} aria-hidden="true" />
      <button type="button" className="link-btn" onClick={onOpen}>Get a nudge before it rains</button>
      <button type="button" className="icon-btn" aria-label="Hide this" onClick={() => { save('alertNudge', true); setShow(false) }}><X size={16} aria-hidden="true" /></button>
    </div>
  )
}

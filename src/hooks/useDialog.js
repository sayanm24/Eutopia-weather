// What every full-screen dialog needs: Escape closes it, Tab stays inside, the page behind stands still, and focus
// returns to the button that opened it.
import { useEffect, useRef } from 'react'

const FOCUS = 'button:not([disabled]),a[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])'
export function useDialog(onClose) {
  const ref = useRef(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const from = document.activeElement
    const box = ref.current
    if (box && !box.contains(document.activeElement)) (box.querySelector('[data-autofocus]') || box).focus?.({ preventScroll: true })
    const key = (e) => {
      if (!box) return
      // With one dialog over another, only the top one listens.
      const all = document.querySelectorAll('[aria-modal="true"]')
      if (all[all.length - 1] !== box) return
      if (e.key === 'Escape') { e.preventDefault(); close.current?.() }
      if (e.key !== 'Tab') return
      const f = [...box.querySelectorAll(FOCUS)].filter((n) => n.offsetParent !== null)
      if (!f.length) return
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === box)) { e.preventDefault(); f[f.length - 1].focus() } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
    }
    const back = (e) => { const all = document.querySelectorAll('[aria-modal="true"]'); if (all[all.length - 1] === box) { e.preventDefault(); close.current?.() } }
    const over = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    document.addEventListener('keydown', key)
    window.addEventListener('eutopia:back', back, true)
    return () => { document.documentElement.style.overflow = over; document.removeEventListener('keydown', key); window.removeEventListener('eutopia:back', back, true); from?.focus?.({ preventScroll: true }) }
  }, [])
  return ref
}

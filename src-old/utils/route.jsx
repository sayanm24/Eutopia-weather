// Tiny path router for the few real URLs the site has: /terms, /privacy and /admin. Everything else is the app.
// Hosting already falls back to index.html for any path (vercel.json, server/index.js, Vite dev).
import { useEffect, useState } from 'react'

const listeners = new Set()

export function navigate(path) {
  if (path !== window.location.pathname + window.location.hash) window.history.pushState(null, '', path)
  listeners.forEach((fn) => fn(window.location.pathname))
  const hash = window.location.hash.slice(1)
  // After the new page renders: jump to its #section, or to the top.
  requestAnimationFrame(() => {
    const el = hash && document.getElementById(hash)
    if (el) el.scrollIntoView({ block: 'start' })
    else window.scrollTo({ top: 0 })
  })
}

export function usePath() {
  const [path, setPath] = useState(() => window.location.pathname)
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname)
    listeners.add(setPath)
    window.addEventListener('popstate', onPop)
    return () => { listeners.delete(setPath); window.removeEventListener('popstate', onPop) }
  }, [])
  return path
}

/** An <a> that changes the path without reloading the page (still a real link: new tab, copy link work). */
export function Link({ to, children, onClick, ...rest }) {
  const go = (e) => {
    onClick?.(e)
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target) return
    e.preventDefault()
    navigate(to)
  }
  return <a href={to} onClick={go} {...rest}>{children}</a>
}

// Grouped listening patterns, made by scripts/analyse-listening.mjs on the owner's PC and published as one static file.
// Every link in it was seen from at least 3 listeners; it holds no user, no date and no place.
// `engine` says which ranking won the test on hidden plays: 'new' or 'current'. Without proof it stays 'current'.
const EMPTY = { engine: 'current', songs: {}, artists: {}, popular: {} }
let data = EMPTY
let asked = null

const forced = () => { try { return new URLSearchParams(window.location.search).get('recs') || sessionStorage.getItem('recs') } catch { return null } }

// ?recs=new tries the new engine on this tab before it's proven (?recs=current goes back).
const choice = ['new', 'current'].find((x) => x === forced())
if (choice) { try { sessionStorage.setItem('recs', choice) } catch { /* blocked */ } }

export const patterns = () => data
export const engineName = () => choice || (data.engine === 'new' ? 'new' : 'current')
export function loadPatterns() {
  return (asked ||= fetch('/recs/patterns.json').then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (j?.v === 1 && j.minListeners >= 3) data = { ...EMPTY, ...j }
    return data
  }).catch(() => { asked = null; return data }))
}

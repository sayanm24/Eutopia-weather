// The live sky and the water show share one graphics chip. On the Music tab the sky holds the picture
// it has finished, and the whole chip belongs to the water.
let state = { show: false, tight: false, full: false }
const all = new Set()
export function shareSky(next) { const s = { ...state, ...next }; if (Object.keys(s).every((k) => s[k] === state[k])) return; state = s; all.forEach((f) => f(state)) }
export function onShare(f) { all.add(f); f(state); return () => { all.delete(f) } }
export const isTight = () => state.tight
/** Pictures a second for the sky: 0 = its own rate, -1 = hold the picture. */
export const skyRate = (s) => (s.show ? -1 : 0)

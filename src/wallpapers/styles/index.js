// Every folder in here is a style. A new one is picked up by itself: see README.md in this folder.
const found = import.meta.glob('./*/index.js', { eager: true, import: 'default' })

export const STYLES = Object.values(found).sort((a, b) => a.order - b.order)
export const styleOf = (id) => STYLES.find((s) => s.id === id) || STYLES[0]
export const compOf = (recipe) => { const s = styleOf(recipe.style); return s.comps.find((c) => c.id === recipe.comp) || s.comps[0] }

const loaded = new Map()
/** The style's drawing code, downloaded on first use so the first page load never pays for it. */
export function loadStyle(id) {
  const s = styleOf(id)
  if (!loaded.has(s.id)) loaded.set(s.id, s.load().catch((e) => { loaded.delete(s.id); throw e }))
  return loaded.get(s.id)
}

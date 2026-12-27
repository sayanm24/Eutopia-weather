/** A small number that belongs to a song, so it always looks the same. */
export const seedOf = (t) => { let s = 7; for (const ch of `${t?.id || ''}`) s = (s * 31 + ch.charCodeAt(0)) % 9973; return s }

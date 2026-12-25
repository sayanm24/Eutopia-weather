// Reading a YouTube or YouTube Music playlist: its address, and which of its videos can play here.
// Used by the server (public playlists) and by the browser (the listener's own, with their Google permission).

/** { id } of a playlist from a link or a bare id, or { error } in words for the listener. */
export function parsePlaylist(text) {
  const s = String(text || '').trim()
  let id = ''
  if (/^(LL|LM|WL|[\w-]{10,64})$/.test(s) && !/^https?$/i.test(s)) id = s
  else {
    let u
    try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`) } catch { return { error: 'Paste a YouTube or YouTube Music playlist link.' } }
    if (!/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(u.hostname)) return { error: 'That isn’t a YouTube link. Paste a YouTube or YouTube Music playlist link.' }
    id = u.searchParams.get('list') || (u.pathname.match(/\/browse\/VL([\w-]+)/) || [])[1] || ''
    if (!id) return { error: 'That link is for one video, not a playlist. Open the playlist, tap Share and copy that link.' }
  }
  if (!/^[\w-]{2,64}$/.test(id)) return { error: 'That playlist link doesn’t look complete. Copy it again from YouTube.' }
  if (/^(LL|LM|WL)$/.test(id)) return { error: 'Liked videos and Watch later are private to your YouTube account, so a link can’t open them.' }
  if (/^RD(?!CLAK)/.test(id)) return { error: 'That’s a mix YouTube makes on the spot for one person. YouTube doesn’t share those with other apps. Save the songs to a playlist first, then paste that.' }
  return { id }
}

export const isoSeconds = (iso = '') => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0 }

/** Turns playlistItems + videos answers into songs, and counts what had to be left out and why. */
export function playlistTracks(items, videos, region = 'IN', decode = (s) => s) {
  const info = new Map(videos.map((v) => [v.id, v]))
  const skipped = { private: 0, deleted: 0, blocked: 0 }
  const seen = new Set()
  const tracks = []
  for (const it of items) {
    const id = it.contentDetails?.videoId || it.snippet?.resourceId?.videoId
    if (!id || seen.has(id)) continue
    seen.add(id)
    const v = info.get(id)
    if (it.status?.privacyStatus === 'private' || v?.status?.privacyStatus === 'private') { skipped.private++; continue }
    if (!v) { skipped[/^private/i.test(it.snippet?.title || '') ? 'private' : 'deleted']++; continue }
    const rr = v.contentDetails?.regionRestriction || {}
    if (v.status?.embeddable === false || rr.blocked?.includes(region) || (rr.allowed && !rr.allowed.includes(region)) || v.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted') { skipped.blocked++; continue }
    const s = v.snippet || it.snippet || {}
    const th = s.thumbnails || {}
    tracks.push({
      id: `yt:${id}`, source: 'youtube', videoId: id, title: decode(s.title || ''), album: '',
      artist: decode(v.snippet?.channelTitle || it.snippet?.videoOwnerChannelTitle || '').replace(/\s*-\s*Topic$/, '').replace(/VEVO$/, ''),
      artwork: th.high?.url || th.medium?.url || '', artworkSmall: th.medium?.url || th.default?.url || '',
      duration: isoSeconds(v.contentDetails?.duration), tags: [], lang: null, pageUrl: `https://www.youtube.com/watch?v=${id}`,
    })
  }
  return { tracks, skipped }
}

/** "3 songs were left out: 2 private, 1 blocked here." or '' */
export function skippedText({ private: p = 0, deleted = 0, blocked = 0 } = {}) {
  const n = p + deleted + blocked
  if (!n) return ''
  const parts = [p && `${p} private`, deleted && `${deleted} deleted`, blocked && `${blocked} that YouTube doesn’t let other sites play`].filter(Boolean)
  return `${n} video${n === 1 ? ' was' : 's were'} left out: ${parts.join(', ')}.`
}

/** The name of a song's tuning in Firestore: yt_<video> or sp_<track>; null for anything that isn't a real song. */
export function tuneId(track) {
  if (!track || track.placeholder) return null
  if (track.source === 'youtube') return /^[\w-]{11}$/.test(track.videoId || '') ? `yt_${track.videoId}` : null
  const id = String(track.uri || '').split(':').pop()
  return /^[A-Za-z0-9]{10,40}$/.test(id) ? `sp_${id}` : null
}

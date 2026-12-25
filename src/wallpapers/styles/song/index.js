// Song Wallpaper: used by the music button, not listed as a style of its own.
export default {
  id: 'song', name: 'Song Colours', order: 90, hidden: true,
  blurb: 'A song’s mood and tempo as moving light',
  supports: ['music'], moods: ['romantic', 'chill', 'energetic', 'sad', 'party'], colours: ['vibrant', 'dark'],
  comps: [
    { id: 'silk', name: 'Silk', tags: ['calm'] }, { id: 'tide', name: 'Tide', tags: ['calm', 'water'] },
    { id: 'orbs', name: 'Lanterns', tags: ['warm'] }, { id: 'burst', name: 'Pulse', tags: ['bold'] },
  ],
  preview: { comp: 'silk', seed: 5 },
  load: () => import('./render.js'),
}

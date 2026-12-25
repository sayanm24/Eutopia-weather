export default {
  id: 'dreamy', name: 'Dreamy Skies', order: 20,
  blurb: 'Painted skies, tall clouds and quiet streets',
  supports: ['weather', 'time', 'moon', 'music', 'festival', 'two'],
  moods: ['romantic', 'chill', 'energetic', 'party'], colours: ['pastel', 'vibrant', 'warm'],
  comps: [
    { id: 'lane', name: 'Evening Lane', tags: ['city', 'warm', 'calm'] },
    { id: 'hill', name: 'The Old Tree', tags: ['nature', 'calm', 'wide'] },
    { id: 'coast', name: 'Coast Road', tags: ['water', 'wide', 'warm'] },
    { id: 'rooftops', name: 'Rooftops', tags: ['city', 'india', 'night'] },
    { id: 'train', name: 'Last Train', tags: ['water', 'night', 'bold'] },
    { id: 'bridge', name: 'Lantern Bridge', tags: ['water', 'night', 'festival'] },
  ],
  preview: { comp: 'hill', seed: 4 },
  load: () => import('./render.js'),
}

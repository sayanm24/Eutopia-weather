export default {
  id: 'folk', name: 'Indian Folk Art', order: 30,
  blurb: 'Alpona and Madhubani inspired, alive with the weather',
  supports: ['weather', 'time', 'moon', 'music', 'festival', 'two'],
  moods: ['devotional', 'romantic', 'party'], colours: ['warm', 'vibrant', 'dark'],
  comps: [
    { id: 'mandala', name: 'Alpona Lotus', tags: ['india', 'festival', 'calm'] },
    { id: 'pond', name: 'Fish Pond', tags: ['india', 'water', 'calm'] },
    { id: 'tree', name: 'Tree of Birds', tags: ['india', 'nature', 'bold'] },
    { id: 'peacock', name: 'Monsoon Peacock', tags: ['india', 'rain', 'bold'] },
    { id: 'boat', name: 'River Boat', tags: ['india', 'water', 'warm'] },
    { id: 'suns', name: 'Sun and Moon', tags: ['india', 'night', 'festival'] },
  ],
  preview: { comp: 'peacock', seed: 2 },
  load: () => import('./render.js'),
}

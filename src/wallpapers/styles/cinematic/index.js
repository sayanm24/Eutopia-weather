export default {
  id: 'cinematic', name: 'Cinematic Realistic', order: 10,
  blurb: 'Real light on mountains, water and cities',
  supports: ['weather', 'time', 'moon', 'music', 'festival', 'two'],
  moods: ['chill', 'sad', 'romantic'], colours: ['cool', 'dark', 'natural', 'warm'],
  comps: [
    { id: 'lake', name: 'Mountain Lake', tags: ['calm', 'nature', 'water'] },
    { id: 'sea', name: 'Open Sea', tags: ['calm', 'water', 'wide'] },
    { id: 'city', name: 'River City', tags: ['city', 'night', 'party'] },
    { id: 'forest', name: 'Misty Forest', tags: ['calm', 'nature', 'fog'] },
    { id: 'peaks', name: 'Above the Clouds', tags: ['bold', 'nature', 'snow'] },
    { id: 'dunes', name: 'Desert Dunes', tags: ['warm', 'wide', 'bold'] },
    { id: 'paddy', name: 'Bengal Fields', tags: ['india', 'nature', 'rain'] },
  ],
  preview: { comp: 'lake', seed: 1 },
  load: () => import('./render.js'),
}

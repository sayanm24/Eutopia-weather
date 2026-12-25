// Pictures made in Create. The photos live only on this device (IndexedDB); the recipe just names the project.
export default {
  id: 'photo', name: 'My photo', order: 95, hidden: true, blurb: 'Made from your photos',
  supports: ['music'], moods: [], colours: [], comps: [{ id: 'photo', name: 'My photo', tags: [] }], preview: { comp: 'photo', seed: 1 },
  load: () => import('./render.js'),
}

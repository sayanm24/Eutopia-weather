# Adding a wallpaper style

Create `src/wallpapers/styles/<id>/` with two files. Nothing else needs to change: the folder is found by itself and
appears in the choice form, Styles, For You, Create, preview and export.

**`index.js`** (small, loaded with the Wallpapers page)

```js
export default {
  id: 'ink', name: 'Ink Wash', order: 40,
  blurb: 'One line for the picker',
  supports: ['weather', 'time', 'moon', 'music', 'festival', 'two'], // inputs it reacts to
  moods: ['chill', 'sad'],                                            // music moods it suits
  colours: ['cool', 'dark'],                                          // colour choices it suits
  comps: [{ id: 'bamboo', name: 'Bamboo', tags: ['calm', 'nature'] }], // at least 6 different pictures
  preview: { comp: 'bamboo', seed: 3 },
  load: () => import('./render.js'),
}
```

**`render.js`** (loaded on first use) exports one function:

```js
export function create(canvas, { recipe, state, quality, preserve, onReady, onFps }) → {
  resize(cssW, cssH, dpr),  // exact pixels = cssW * dpr when `exact` was passed
  setState(state, { snap }),// a SkyState (src/sky/state.js); ease towards it
  still(),                  // draw one finished picture now (also the Lite version)
  frame(t),                 // draw the picture at t seconds: exports call this, so t alone must decide the motion
  start(), stop(), destroy(),
  pulse?(strength),         // optional: a beat from the music
}
```

Optional: `export const prepare = async (opts) => …` for slow work (use a worker); its result arrives in `create` as
`opts.prep`. Expose compiled shaders as `programs` so the page can wait for them without freezing.

Rules: take every random choice from `rng(recipe.seed)`; apply `paletteOf(recipe)`; keep the top quarter calm for the
clock; draw original work only. `Runner` in `../runner.js` gives you the loop, easing, visibility and frame caps.

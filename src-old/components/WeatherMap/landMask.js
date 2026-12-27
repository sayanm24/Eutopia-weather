// Land / water mask from Natural Earth 1:50m land polygons (bundled, so it works offline).
// Rasterised once into a small equirectangular bitmap; each lookup is then a single array read,
// cheap enough for every wave particle on every frame and every pixel of the colour field.

let pending = null

/** Resolves to { isLand(lng, lat) }. `width` is the mask resolution (height = width / 2). */
export function loadLandMask(width = 2048) {
  if (!pending) {
    pending = Promise.all([import('world-atlas/land-50m.json'), import('topojson-client')]).then(([topoMod, { feature }]) => {
      const topo = topoMod.default || topoMod
      const land = feature(topo, topo.objects.land)
      const W = width; const H = width / 2
      const canvas = document.createElement('canvas')
      canvas.width = W; canvas.height = H
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.fillStyle = '#fff'
      const X = (lng) => ((lng + 180) / 360) * W
      const Y = (lat) => ((90 - lat) / 180) * H

      // `land` is a FeatureCollection (or a single Feature) of Polygons / MultiPolygons.
      const polys = (land.features || [land]).flatMap(({ geometry: g }) => (
        !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
      ))
      for (const poly of polys) {
        ctx.beginPath()
        for (const ring of poly) {
          // Unwrap longitudes so rings crossing the antimeridian stay continuous, then draw the
          // shape at −360/0/+360 so the part beyond the edge lands on the other side.
          let prev = ring[0][0]; let shift = 0
          const pts = ring.map(([lng, lat]) => {
            if (lng - prev > 180) shift -= 360
            else if (prev - lng > 180) shift += 360
            prev = lng
            return [lng + shift, lat]
          })
          // A ring that circles a pole (Antarctica) ends ~360° from where it starts: close it along the pole.
          const span = pts[pts.length - 1][0] - pts[0][0]
          if (Math.abs(span) > 300) {
            const pole = pts.reduce((s, p) => s + p[1], 0) / pts.length < 0 ? -90 : 90
            pts.push([pts[pts.length - 1][0], pole], [pts[0][0], pole])
          }
          for (const off of [-360, 0, 360]) {
            pts.forEach(([lng, lat], i) => (i ? ctx.lineTo(X(lng + off), Y(lat)) : ctx.moveTo(X(lng + off), Y(lat))))
            ctx.closePath()
          }
        }
        ctx.fill('evenodd')
      }

      const px = ctx.getImageData(0, 0, W, H).data
      const bits = new Uint8Array(W * H)
      for (let i = 0; i < bits.length; i++) bits[i] = px[i * 4 + 3] > 127 ? 1 : 0
      return {
        isLand(lng, lat) {
          let x = Math.floor(((lng + 180) / 360) * W) % W
          if (x < 0) x += W
          const y = Math.min(H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * H)))
          return bits[y * W + x] === 1
        },
      }
    }).catch((err) => { pending = null; console.error('land mask:', err); throw err })
  }
  return pending
}

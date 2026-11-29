// Animated flow particles (wind or waves) drawn on a canvas above the map. Particles live in
// lng/lat and are projected every frame, so they follow the globe and the flat map alike.
// Tuned for low-end phones: half frame rate and fewer particles in low-power mode, one projection
// per particle per frame, nothing drawn while the map moves or the tab is hidden.

const DEG = Math.PI / 180

function angularDistance(a, b) {
  const s = Math.sin((b.lat - a.lat) * DEG / 2) ** 2 +
    Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin((b.lng - a.lng) * DEG / 2) ** 2
  return 2 * Math.asin(Math.min(1, Math.sqrt(s))) / DEG
}

export class ParticleLayer {
  constructor(map, canvas, { lowPower = false } = {}) {
    this.map = map
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.lowPower = lowPower
    this.particles = []
    this.field = null // (lng, lat) => { u, v, speed } | null
    this.mask = null // land mask: particles live only on water when set
    this.mode = 'wind'
    this.running = false
    this.moving = false
    this.tick = 0
    this.frame = 0
    this.onMoveStart = () => { this.moving = true; this.clear() }
    this.onMoveEnd = () => { this.moving = false; this.clear(); this.respawnAll() }
    this.onResize = () => this.resize()
    this.onVisibility = () => { if (document.hidden) cancelAnimationFrame(this.frame); else if (this.running) this.loop() }
    map.on('movestart', this.onMoveStart)
    map.on('moveend', this.onMoveEnd)
    map.on('resize', this.onResize)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.resize()
  }

  resize() {
    const c = this.map.getContainer()
    this.dpr = Math.min(window.devicePixelRatio || 1, this.lowPower ? 1 : 2)
    this.w = c.clientWidth; this.h = c.clientHeight
    this.canvas.width = this.w * this.dpr; this.canvas.height = this.h * this.dpr
    this.canvas.style.width = `${this.w}px`; this.canvas.style.height = `${this.h}px`
    const target = Math.min(this.lowPower ? 1200 : 4500, Math.round((this.w * this.h) / (this.lowPower ? 1100 : 420)))
    this.particles = Array.from({ length: target }, () => ({ lng: 0, lat: 0, x: 0, y: 0, age: 0, max: 0 }))
    this.respawnAll()
  }

  setField(field, mode = 'wind', { mask = null } = {}) {
    this.field = field
    this.mode = mode
    this.mask = mask
    this.clear()
    this.respawnAll()
  }

  isGlobe() {
    return this.map.getProjection?.()?.type === 'globe' && this.map.getZoom() < 6
  }

  allowed(lng, lat) {
    if (this.mask && this.mask.isLand(lng, lat)) return false
    if (!this.globe) return true
    return angularDistance(this.center, { lng, lat }) < 78
  }

  spawn(p) {
    for (let tries = 0; tries < 12; tries++) {
      const x = Math.random() * this.w; const y = Math.random() * this.h
      const ll = this.map.unproject([x, y])
      if (!ll || Math.abs(ll.lat) > 84 || !this.allowed(ll.lng, ll.lat)) continue
      // On the globe, a screen point in space beside the sphere unprojects to the horizon. Keep only
      // spawn points that project back onto themselves (i.e. really lie on the visible surface).
      if (this.globe) {
        const back = this.map.project(ll)
        if (Math.abs(back.x - x) + Math.abs(back.y - y) > 2) continue
      }
      p.lng = ll.lng; p.lat = ll.lat; p.x = x; p.y = y
      p.age = 0; p.max = 40 + Math.random() * 70
      return true
    }
    p.age = p.max = 0
    return false
  }

  respawnAll() {
    this.globe = this.isGlobe()
    this.center = this.map.getCenter()
    for (const p of this.particles) { this.spawn(p); p.age = Math.random() * p.max }
  }

  clear() { this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height) }

  loop() {
    this.frame = requestAnimationFrame(() => {
      if (!this.running || document.hidden) return
      // Low-power devices animate at ~30 fps: half the work, still smooth to the eye.
      if (!this.lowPower || (this.tick++ & 1) === 0) this.step()
      this.loop()
    })
  }

  start() {
    if (this.running) return
    this.running = true
    this.loop()
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.frame)
    this.clear()
  }

  step() {
    const { ctx, dpr } = this
    if (!this.field || this.moving) return
    this.globe = this.isGlobe()
    this.center = this.map.getCenter()
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = this.lowPower ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.9)'
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.globalCompositeOperation = 'source-over'

    const degPerPx = 360 / (512 * 2 ** this.map.getZoom())
    const speedMul = this.lowPower ? 2 : 1 // half the frames → twice the step, same apparent speed
    ctx.lineWidth = (this.mode === 'waves' ? 1.6 : 1.1) * dpr
    ctx.strokeStyle = this.mode === 'waves' ? 'rgba(235,245,255,0.8)' : 'rgba(255,255,255,0.82)'
    ctx.beginPath()
    for (const p of this.particles) {
      if (p.age >= p.max && !this.spawn(p)) continue
      p.age += 1
      const vec = this.field(p.lng, p.lat)
      if (!vec || !vec.speed) { p.age = p.max; continue }
      // Screen speed grows with the real speed (waves: with height) but stays readable at any zoom.
      const pxPerFrame = (this.mode === 'waves' ? 0.45 + Math.min(vec.speed, 8) * 0.12 : Math.min(0.15 + vec.speed * 0.11, 4.5)) * speedMul
      const k = (pxPerFrame * degPerPx) / vec.speed
      const lat2 = p.lat + vec.v * k
      const lng2 = p.lng + (vec.u * k) / Math.max(0.2, Math.cos(p.lat * DEG))
      if (!this.allowed(lng2, lat2)) { p.age = p.max; continue }
      const b = this.map.project([lng2, lat2])
      // Near the globe's horizon a point can be just out of sight and project off the sphere.
      // Round-trip it: an occluded point unprojects to a different place on the visible side.
      if (this.globe && angularDistance(this.center, { lng: lng2, lat: lat2 }) > 55) {
        const back = this.map.unproject([b.x, b.y])
        if (!back || angularDistance(back, { lng: lng2, lat: lat2 }) > 1.5) { p.age = p.max; continue }
      }
      if (Math.abs(p.x - b.x) + Math.abs(p.y - b.y) < 40) {
        ctx.moveTo(p.x * dpr, p.y * dpr)
        ctx.lineTo(b.x * dpr, b.y * dpr)
      }
      p.lng = lng2; p.lat = lat2; p.x = b.x; p.y = b.y
    }
    ctx.stroke()
  }

  destroy() {
    this.stop()
    this.map.off('movestart', this.onMoveStart)
    this.map.off('moveend', this.onMoveEnd)
    this.map.off('resize', this.onResize)
    document.removeEventListener('visibilitychange', this.onVisibility)
  }
}

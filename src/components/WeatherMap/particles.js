// Animated flow particles (wind or waves) drawn on a canvas above the map. Particles live in
// lng/lat and are projected every frame, so they follow the globe and the flat map alike.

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
    this.mode = 'wind'
    this.running = false
    this.moving = false
    this.frame = 0
    this.onMoveStart = () => { this.moving = true }
    this.onMoveEnd = () => { this.moving = false; this.clear(); this.respawnAll() }
    this.onResize = () => this.resize()
    map.on('movestart', this.onMoveStart)
    map.on('moveend', this.onMoveEnd)
    map.on('resize', this.onResize)
    this.resize()
  }

  resize() {
    const c = this.map.getContainer()
    this.dpr = Math.min(window.devicePixelRatio || 1, this.lowPower ? 1 : 2)
    this.w = c.clientWidth; this.h = c.clientHeight
    this.canvas.width = this.w * this.dpr; this.canvas.height = this.h * this.dpr
    this.canvas.style.width = `${this.w}px`; this.canvas.style.height = `${this.h}px`
    const target = Math.min(this.lowPower ? 1800 : 4500, Math.round((this.w * this.h) / (this.lowPower ? 900 : 420)))
    this.particles = Array.from({ length: target }, () => ({ lng: 0, lat: 0, age: 0, max: 0 }))
    this.respawnAll()
  }

  setField(field, mode = 'wind') {
    this.field = field
    this.mode = mode
    this.clear()
    this.respawnAll()
  }

  isGlobe() {
    return this.map.getProjection?.()?.type === 'globe' && this.map.getZoom() < 6
  }

  visible(lng, lat) {
    if (!this.isGlobe()) return true
    const c = this.map.getCenter()
    return angularDistance({ lng: c.lng, lat: c.lat }, { lng, lat }) < 78
  }

  spawn(p) {
    for (let tries = 0; tries < 12; tries++) {
      const ll = this.map.unproject([Math.random() * this.w, Math.random() * this.h])
      if (!ll || Math.abs(ll.lat) > 84 || !this.visible(ll.lng, ll.lat)) continue
      p.lng = ll.lng; p.lat = ll.lat
      p.age = 0; p.max = 40 + Math.random() * 70
      return true
    }
    p.age = p.max = 0
    return false
  }

  respawnAll() {
    for (const p of this.particles) { this.spawn(p); p.age = Math.random() * p.max }
  }

  clear() { this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height) }

  start() {
    if (this.running) return
    this.running = true
    const loop = () => {
      if (!this.running) return
      this.step()
      this.frame = requestAnimationFrame(loop)
    }
    this.frame = requestAnimationFrame(loop)
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.frame)
    this.clear()
  }

  step() {
    const { ctx, dpr } = this
    if (!this.field) { this.clear(); return }
    // Fade old trails (or wipe them while the map moves so nothing smears).
    if (this.moving) this.clear()
    else {
      ctx.globalCompositeOperation = 'destination-in'
      ctx.fillStyle = 'rgba(0,0,0,0.9)'
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
      ctx.globalCompositeOperation = 'source-over'
    }
    const degPerPx = 360 / (512 * 2 ** this.map.getZoom())
    ctx.lineWidth = (this.mode === 'waves' ? 1.6 : 1.1) * dpr
    ctx.strokeStyle = this.mode === 'waves' ? 'rgba(235,245,255,0.75)' : 'rgba(255,255,255,0.82)'
    ctx.beginPath()
    for (const p of this.particles) {
      if (p.age >= p.max && !this.spawn(p)) continue
      p.age += 1
      const vec = this.field(p.lng, p.lat)
      if (!vec || !vec.speed) { p.age = p.max; continue }
      // Screen speed grows with the real speed (waves: with height) but stays readable at any zoom.
      const pxPerFrame = this.mode === 'waves' ? 0.45 + Math.min(vec.speed, 8) * 0.12 : Math.min(0.15 + vec.speed * 0.11, 4.5)
      const k = (pxPerFrame * degPerPx) / vec.speed
      const lat2 = p.lat + vec.v * k
      const lng2 = p.lng + (vec.u * k) / Math.max(0.2, Math.cos(p.lat * DEG))
      if (this.visible(lng2, lat2)) {
        const a = this.map.project([p.lng, p.lat]); const b = this.map.project([lng2, lat2])
        if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 40) {
          ctx.moveTo(a.x * dpr, a.y * dpr)
          ctx.lineTo(b.x * dpr, b.y * dpr)
        }
      } else p.age = p.max
      p.lng = lng2; p.lat = lat2
    }
    ctx.stroke()
  }

  destroy() {
    this.stop()
    this.map.off('movestart', this.onMoveStart)
    this.map.off('moveend', this.onMoveEnd)
    this.map.off('resize', this.onResize)
  }
}

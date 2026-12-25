// Small WebGL2 toolkit: programs that compile without blocking, render targets, one full-screen triangle.
import { VERT } from './shaders/common.js'

export function getGL(canvas, opts = {}) {
  let gl = null
  try {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false, ...opts })
  } catch { /* blocked or unsupported */ }
  if (!gl) return null
  // Light is kept in half floats; without a way to draw into them the Canvas 2D sky is the better picture.
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null
  gl.par = gl.getExtension('KHR_parallel_shader_compile')
  gl.vao = gl.createVertexArray()
  gl.bindVertexArray(gl.vao)
  return gl
}

export class Prog {
  constructor(gl, frag, name = '') {
    this.gl = gl
    this.name = name
    this.vs = this.shader(gl.VERTEX_SHADER, VERT)
    this.fs = this.shader(gl.FRAGMENT_SHADER, frag)
    this.p = gl.createProgram()
    gl.attachShader(this.p, this.vs)
    gl.attachShader(this.p, this.fs)
    gl.linkProgram(this.p)
    this.locs = null
  }
  shader(type, src) {
    const s = this.gl.createShader(type)
    this.gl.shaderSource(s, src)
    this.gl.compileShader(s)
    return s
  }
  /** True once the driver has finished (it compiles on its own thread where the browser allows it). */
  ready() { return this.locs ? true : !this.gl.par || this.gl.getProgramParameter(this.p, this.gl.par.COMPLETION_STATUS_KHR) }
  use() {
    const { gl } = this
    if (!this.locs) {
      if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) {
        if (gl.isContextLost()) throw new Error('context lost')
        throw new Error(`${this.name}: ${gl.getShaderInfoLog(this.fs) || gl.getProgramInfoLog(this.p)}`)
      }
      this.locs = {}
      const n = gl.getProgramParameter(this.p, gl.ACTIVE_UNIFORMS)
      let unit = 0
      gl.useProgram(this.p)
      for (let i = 0; i < n; i++) {
        const u = gl.getActiveUniform(this.p, i)
        const key = u.name.replace('[0]', '')
        const loc = gl.getUniformLocation(this.p, u.name)
        const tex = u.type === gl.SAMPLER_2D || u.type === gl.SAMPLER_3D
        this.locs[key] = { loc, type: u.type, unit: tex ? unit : -1 }
        if (tex) gl.uniform1i(loc, unit++)
      }
      gl.deleteShader(this.vs)
      gl.deleteShader(this.fs)
    }
    gl.useProgram(this.p)
    return this
  }
  set(values) {
    const { gl } = this
    for (const k in values) {
      const u = this.locs[k]
      if (!u) continue
      const v = values[k]
      switch (u.type) {
        case gl.FLOAT: gl.uniform1f(u.loc, v); break
        case gl.INT: gl.uniform1i(u.loc, v); break
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, v); break
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, v); break
        case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, v); break
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, v?.tex || v); break
        case gl.SAMPLER_3D: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_3D, v); break
        default:
      }
    }
    return this
  }
  destroy() { this.gl.deleteProgram(this.p) }
}

/** A texture (or `count` of them) to draw into. */
export function target(gl, w, h, { count = 1, linear = true, half = true } = {}) {
  const texs = []
  const fb = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
  for (let i = 0; i < count; i++) {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texStorage2D(gl.TEXTURE_2D, 1, half ? gl.RGBA16F : gl.RGBA8, w, h)
    const f = linear ? gl.LINEAR : gl.NEAREST
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)
    texs.push(t)
  }
  if (count > 1) gl.drawBuffers(texs.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  return { fb, tex: texs[0], texs, w, h }
}
export function freeTarget(gl, t) {
  if (!t) return
  t.texs.forEach((x) => gl.deleteTexture(x))
  gl.deleteFramebuffer(t.fb)
}

export function draw(gl, prog, dst, uniforms, scissor = null) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null)
  const w = dst ? dst.w : gl.drawingBufferWidth
  const h = dst ? dst.h : gl.drawingBufferHeight
  gl.viewport(0, 0, w, h)
  prog.use().set({ uRes: [w, h], ...uniforms })
  if (scissor) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...scissor) }
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  if (scissor) gl.disable(gl.SCISSOR_TEST)
}

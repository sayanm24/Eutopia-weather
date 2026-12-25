// The light behind the player: slow liquid colour in the song's mood, washed with the weather outside. Each beat sends a
// ripple out from the cover and lifts the glow a little. With only an estimated tempo nothing hits: it breathes.
import { useEffect, useRef, useState } from 'react'
import { draw, getGL, noiseTexture, Prog, release, TEXTURE_NOISE } from '../../sky/gl.js'
import { HEAD } from '../../sky/shaders/common.js'
import { clock } from '../../music/beatClock.js'

const FRAG = HEAD + `
uniform float uE,uBeat,uSeed,uRain,uSnow,uWind,uQ;uniform vec2 uArt;uniform vec4 uRip,uRipA;uniform vec3 uA,uB,uC,uD,uSky;
out vec4 o;
${TEXTURE_NOISE}float H(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float f3(vec2 p){return tn(p)*.6+tn(p*2.1+7.)*.27+tn(p*4.3+3.)*.13;}
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec2 p=vec2(uv.x*uAspect,uv.y);float t=uTime*(.045+.09*uE);
 vec2 a=vec2(uArt.x*uAspect,uArt.y);vec2 d=p-a;float r=length(d);
 float push=0.,ring=0.;
 for(int i=0;i<4;i++){float age=uRip[i];float R=age*.62;float w=.05+age*.07;float k=uRipA[i]*exp(-age*1.7);float x=(r-R)/w;float g=exp(-x*x);push+=x*g*k*.05;ring+=g*k;}
 vec2 q=p+normalize(d+1e-4)*push;
 vec2 w1=vec2(f3(q*1.15+vec2(t+uWind*t,uSeed)),f3(q*1.15+vec2(uSeed*1.7,-t*.8)+4.));
 vec2 w2=vec2(f3(q*1.5+w1*2.2+vec2(t*.6,2.+uSeed)),f3(q*1.5+w1*2.2+vec2(7.,t*.5)));
 float m=f3(q*1.05+w2*2.1+uSeed);
 vec3 c=mix(uD,uA,smoothstep(.28,.66,m));c=mix(c,uB,smoothstep(.42,.86,w2.x)*.85);c=mix(c,uC,smoothstep(.56,.92,w2.y*.62+m*.4)*.8);
 float fold=m-f3((q+vec2(.012,.018))*1.05+w2*2.1+uSeed);c*=1.+fold*5.5;                    // light catches the folds
 c=mix(c,c*.55+uSky*.5,.3);                                                                  // the weather's own colour
 c+=mix(uC,vec3(1.),.25)*exp(-r*(3.4-uBeat*.5))*(.2+.26*uBeat);                             // glow behind the cover
 c+=mix(uB,vec3(1.),.35)*ring*(.10+.12*uE);
 if(uQ>1.5)for(int L=0;L<3;L++){float f=float(L);float s=7.+f*5.;                            // dust in the light; rain or snow when it falls outside
  vec2 g=p*s;float fall=uTime*(uSnow>.05?.35+f*.12:uRain>.05?3.4+f:-.12-.1*uE-f*.03);g.y+=fall;g.x+=uWind*fall*.3+sin(g.y*.6+f)*.25*(1.-min(uRain*4.,1.));
  vec2 id=floor(g),h=fract(g)-.5;float n=H(id+f*17.);if(n<.62)continue;vec2 off=(vec2(H(id+3.),H(id+9.))-.5)*.6;vec2 z=h-off;if(uRain>.05)z*=vec2(3.2,.32);
  float l=length(z);float tw=.5+.5*sin(uTime*(.7+n*1.6)+n*40.);c+=mix(uC,vec3(1.),.5)*smoothstep(.09,.0,l)*(.22+.5*tw)*(.5+.5*uBeat)*(uRain>.05?.45:.8);}
 c*=.93+.09*uBeat;
 c*=mix(.62,1.,smoothstep(.0,.55,uv.y));                                                    // darker under the controls
 c*=1.-.35*pow(length((uv-.5)*vec2(1.,1.15)),2.2)*1.6;c=c/(1.+max(max(c.r,max(c.g,c.b))-.6,0.)*.9);
 c+=(H(gl_FragCoord.xy+floor(uTime*20.))-.5)/100.;o=vec4(c,1.);}`

const hsl = (h, s, l) => { const f = (n) => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; return [f(0), f(8), f(4)] }
/** Colours from the mood, steered by the song: calm and sad go to deep teal and ink, bright to amber and rose. */
export function sceneColours({ energy = 0.5, valence = 0.55 }, seed = 0) {
  const r = (seed % 100) / 100
  const h = (valence < 0.4 ? 0.58 + r * 0.08 : valence < 0.66 ? 0.51 + r * 0.06 : 0.02 + r * 0.09) % 1
  const s = 0.42 + energy * 0.3
  return { uA: hsl(h, s, 0.3 + energy * 0.06), uB: hsl((h + 0.91 + r * 0.03) % 1, s, 0.4), uC: hsl((h + 0.055) % 1, Math.min(0.95, s + 0.2), 0.61), uD: hsl((h + 0.86) % 1, 0.5, 0.12) }
}
export const seedOf = (t) => { let s = 7; for (const ch of `${t?.id || ''}`) s = (s * 31 + ch.charCodeAt(0)) % 9973; return s }

export default function MusicScene({ mood, seed, weather = {}, level, still, active, art = [0.22, 0.55] }) {
  const ref = useRef(null)
  const live = useRef({})
  const [failed, setFailed] = useState(false)
  live.current = { mood, seed, weather, active, art }
  const flat = still || level === 'lite' || failed
  const col = sceneColours(mood, seed)
  const css = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`
  useEffect(() => {
    if (flat) return undefined
    const c = ref.current
    const gl = getGL(c)
    if (!gl) { setFailed(true); return undefined }
    let prog; let raf = 0; let seen = true; let t = 0; let last = 0; let run = 0.25; let n = null; let cur = null; let quiet = 0
    const rip = [9, 9, 9, 9]; const amp = [0, 0, 0, 0]; let slot = 0
    const gap = level === 'medium' ? 1000 / 31 : 0
    const scale = { ultra: 1, high: 0.75, medium: 0.5 }[level] || 0.75
    const noise = noiseTexture(gl)
    prog = new Prog(gl, FRAG, 'music')
    const size = () => { const r = c.getBoundingClientRect(); const k = scale * Math.min(window.devicePixelRatio || 1, 2); c.width = Math.max(2, Math.round(r.width * k)); c.height = Math.max(2, Math.round(r.height * k)) }
    size()
    const frame = (ms) => {
      raf = 0
      if (!seen || document.hidden) return
      raf = requestAnimationFrame(frame)
      if (gap && ms - quiet < gap) return
      quiet = ms
      if (!prog.ready()) return
      const dt = Math.min(0.1, last ? (ms - last) / 1000 : 0.016); last = ms
      const L = live.current
      // Paused: the colours settle to a slow drift instead of stopping dead.
      run += ((L.active ? 1 : 0.22) - run) * Math.min(1, dt * 1.6); t += dt * run
      const want = sceneColours(L.mood, L.seed); const W = L.weather
      const to = { ...want, e: L.mood.energy ?? 0.5, sky: W.night ? [0.05, 0.08, 0.18] : W.rain || W.storm ? [0.2, 0.27, 0.34] : W.snow ? [0.62, 0.7, 0.8] : (W.cloud ?? 0.3) > 0.7 ? [0.4, 0.45, 0.5] : [0.36, 0.58, 0.8] }
      if (!cur) cur = { ...to, uA: [...to.uA], uB: [...to.uB], uC: [...to.uC], uD: [...to.uD], sky: [...to.sky] }
      const k = Math.min(1, dt * 1.3)
      for (const key of ['uA', 'uB', 'uC', 'uD', 'sky']) for (let i = 0; i < 3; i++) cur[key][i] += (to[key][i] - cur[key][i]) * k
      cur.e += (to.e - cur.e) * k
      const b = clock.beat(); const beatNo = b && (clock.sharp ? b.n : Math.floor(b.n / 4))
      if (b && beatNo !== n) { if (n != null) { rip[slot] = 0; amp[slot] = clock.sharp ? 1 : 0.5; slot = (slot + 1) % 4 } n = beatNo } else if (!b) n = null
      for (let i = 0; i < 4; i++) rip[i] += dt * (clock.sharp ? 1 : 0.6)
      try {
        draw(gl, prog, null, { uNoise: noise, uAspect: c.width / c.height, uTime: t, uE: cur.e, uBeat: clock.level(), uSeed: (L.seed % 61) + 0.3, uArt: L.art, uRip: rip, uRipA: amp, uA: cur.uA, uB: cur.uB, uC: cur.uC, uD: cur.uD, uSky: cur.sky, uRain: W.rain || 0, uSnow: W.snow || 0, uWind: W.wind || 0, uQ: level === 'medium' ? 1 : 2 })
        c.style.opacity = 1
      } catch { cancelAnimationFrame(raf); raf = 0; setFailed(true) }
    }
    const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame) } }
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake() }); io.observe(c)
    const ro = new ResizeObserver(size); ro.observe(c)
    document.addEventListener('visibilitychange', wake)
    wake()
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', wake); release(gl) }
  }, [flat, level])
  return (
    <div className="np-light" aria-hidden="true" style={{ background: `radial-gradient(70% 90% at 22% 30%, ${css(col.uB)}, transparent 70%), radial-gradient(80% 90% at 90% 90%, ${css(col.uA)}, transparent 75%), ${css(col.uD)}` }}>
      {!flat && <canvas key={level} ref={ref} style={{ opacity: 0 }} />}
    </div>
  )
}

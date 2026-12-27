// The light behind the player: four colours of the song's mood melting into each other. Each beat moves the blend one step
// on and lifts the light. The mode (music/modes.js) decides the colours and
// what drifts in them: frost, rain, petals, gold, confetti, fire, sparks, marigolds or stars. All of it moves with the beat.
import { useEffect, useRef, useState } from 'react'
import { draw, getGL, noiseTexture, Prog, release, TEXTURE_NOISE } from '../../sky/gl.js'
import { HEAD } from '../../sky/shaders/common.js'
import { clock } from '../../music/beatClock.js'
import { MODES } from '../../music/modes.js'

const FRAG = HEAD + `
uniform float uE,uBeat,uTurn,uSeed,uFlow,uDots,uQ;uniform int uKind;uniform vec3 uA,uB,uC,uD,uTint;
out vec4 o;
${TEXTURE_NOISE}float H(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float f3(vec2 p){return tn(p)*.72+tn(p*1.9+7.)*.28;}
vec3 hue(float h){return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);}
// kinds: 0 frost · 1 rain · 2 petals · 3 gold · 4 confetti · 5 fire · 6 sparks · 7 marigold · 8 stars
vec4 dots(vec2 p){vec3 c=vec3(0.);float cover=0.;int N=uQ>1.5?4:2;
 for(int L=0;L<N;L++){float f=float(L);float s=uKind==1?9.+f*4.:uKind==8?9.+f*7.:uKind==5||uKind==6?7.+f*4.:5.+f*2.6;vec2 g=p*s;
  float col=floor(g.x);float v=.7+.6*H(vec2(col,f*7.+1.));                                       // every column at its own speed
  if(uKind==1){g.x+=g.y*.06;g.y=g.y*.32+uFlow*(2.6+f*.5);}
  else if(uKind==2||uKind==7)g.y+=uFlow*(.55+f*.12);
  else if(uKind==4)g.y+=uFlow*(.38+f*.1);
  else if(uKind==5||uKind==6)g.y-=uFlow*(1.5+f*.45)*v;
  else if(uKind==8)g.x+=uFlow*.04;
  else g.y-=uFlow*(.16+f*.06);
  vec2 id=floor(g),h=fract(g)-.5;float n=H(id+f*17.3),n2=H(id+f*5.1+40.),n3=H(id+f*9.7+80.);
  float want=uKind==5?.62:uKind==8?.6:uKind==1?.55:.42;if(n>want)continue;
  vec2 o=(vec2(n2,n3)-.5)*.5;float life=uTime*(.8+n2*1.4)+n3*6.28;
  if(uKind!=1&&uKind!=8)o.x+=sin(life)*.16;
  vec2 z=h-o;float near=1.-f*.13;
  if(uKind==0){float r=length(z);float tw=.55+.45*sin(life*1.3);float star=exp(-abs(z.x)*46.)*exp(-abs(z.y)*7.)+exp(-abs(z.y)*46.)*exp(-abs(z.x)*7.);
   c+=uTint*(exp(-r*r*70.)*.34+star*tw*.6*step(n,.2))*(.5+uBeat);}
  else if(uKind==1){float r=smoothstep(.035,.0,abs(z.x))*smoothstep(.46,.1,abs(z.y));c+=uTint*r*(.16+.2*uBeat)*near;}
  else if(uKind==2||uKind==7){float a=life*.7+n*20.;float cs=cos(a),sn=sin(a);z=mat2(cs,-sn,sn,cs)*z;z.y/=.4+.6*abs(sin(life*.9));
   float w=(.13+.07*n2)*(1.+.18*uBeat);vec2 e=z/w;float d=uKind==2?length(vec2(e.x*(1.25+.55*e.y),e.y*.85)):length(e)*(1.+.14*cos(atan(e.y,e.x)*9.));
   float m=smoothstep(1.,.8,d);vec3 k=uKind==2?mix(uTint,vec3(1.,.86,.9),n3*.6):mix(uTint,vec3(1.,.36,.05),n3*.75);k*=.55+.5*(1.-d)+.25*uBeat;c=mix(c,k,m*near*.85);cover=max(cover,m*near*.85);}
  else if(uKind==3){float r=length(z);float tw=pow(.5+.5*sin(life*2.1),3.);c+=uTint*(exp(-r*r*95.)*(.25+tw)+exp(-r*9.)*.09)*(.55+.8*uBeat);}
  else if(uKind==4){float a=life*1.6;float cs=cos(a),sn=sin(a);z=mat2(cs,-sn,sn,cs)*z;z.y/=.25+.75*abs(cos(life*2.));vec2 q=abs(z)/((.075+.04*n2)*(1.+.45*uBeat));
   float m=n3>.45?smoothstep(1.1,.9,max(q.x,q.y*1.7)):smoothstep(1.05,.85,length(q));c+=mix(hue(n3*3.1+n2),vec3(1.),.18)*m*(.45+.6*uBeat)*near;}
  else if(uKind==5||uKind==6){z.x+=sin(g.y*3.+n*30.)*.05;float up=clamp(1.15-p.y*(uKind==5?.95:.6),0.,1.);z.y*=.42;float r=length(z);float fl=.55+.45*sin(uTime*(9.+n2*9.)+n*40.);
   float hot=exp(-r*r*(uKind==5?420.:620.));vec3 k=mix(uTint,vec3(1.,.9,.55),hot*.8);c+=k*(hot*1.5+exp(-r*16.)*.24)*fl*up*(.55+.9*uBeat);}
  else{float r=length(z);float tw=.35+.65*pow(.5+.5*sin(life*1.7),2.);c+=mix(uTint,vec3(1.),n2)*(exp(-r*r*620.)*1.1+exp(-r*20.)*.09)*tw*(.6+.55*uBeat);}}
 return vec4(c,cover);}
// tongues of flame along the foot of the picture
vec3 flames(vec2 p){float y=p.y/(.34+.16*uBeat);if(y>1.3)return vec3(0.);float n=tn(vec2(p.x*3.2,p.y*2.6-uFlow*.95))*.62+tn(vec2(p.x*7.5+4.,p.y*5.-uFlow*1.6))*.38;
 float k=clamp(n*1.45-y*.85-.12,0.,1.);return vec3(1.,.13,.015)*k*1.05+vec3(1.,.5,.08)*pow(k,2.2)*1.3+vec3(1.,.85,.5)*pow(k,5.)*1.4;}
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec2 p=vec2(uv.x*uAspect,uv.y);float t=uTime*(.03+.05*uE);
 vec2 w1=vec2(f3(p*.62+vec2(t,uSeed)),f3(p*.62+vec2(uSeed*1.7,-t*.8)+4.));
 vec2 q=p*.55+w1*1.5+.05*uBeat*(w1-.5);
 float m=f3(q+vec2(uSeed*2.3,t*.7)),k=f3(q*1.15+vec2(9.-t*.5,uSeed));
 // each colour owns a band of the slow field; a beat slides every band one step, so neighbours melt into each other
 float a=(m*1.5+k*.7+(uv.x-uv.y)*.16)*6.2832-uTurn*.7854;
 vec4 w=vec4(cos(a),cos(a-1.5708),cos(a-3.1416),cos(a-4.7124))*.5+.5;w=w*w*(.35+w);w/=w.x+w.y+w.z+w.w;
 vec3 c=sqrt(uA*uA*w.x+uB*uB*w.y+uC*uC*w.z+uD*uD*w.w);
 float lift=smoothstep(.3,.75,k);c=mix(vec3(lum(c)),c,1.18);c*=.86+.14*uE+uBeat*(.16+.3*lift);                        // the light swells with the beat, most where it is already bright
 if(uKind==5)c+=flames(p)*uDots*.8;
 c*=mix(.66,1.,smoothstep(.0,.6,uv.y));                                                      // darker under the controls
 c*=1.-.3*dot(uv-.5,uv-.5)*2.;vec4 d=dots(p);c=c*(1.-d.a*uDots)+d.rgb*uDots;c=c/(1.+max(max(c.r,max(c.g,c.b))-.62,0.)*.9);
 c+=(H(gl_FragCoord.xy+floor(uTime*20.))-.5)/100.;o=vec4(c,1.);}`

const hsl = (h, s, l) => { const f = (n) => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; return [f(0), f(8), f(4)] }
const KINDS = ['frost', 'rain', 'petals', 'gold', 'confetti', 'fire', 'sparks', 'marigold', 'stars']
/** The mode's four colours, turned a little for each song so two of a kind don't look the same. */
export function sceneColours(mode, seed = 0) {
  const m = MODES[mode] || MODES.chill; const r = ((seed % 100) / 100 - 0.5) * (mode === 'rage' ? 0.015 : 0.045)
  const [uA, uB, uC, uD] = m.h.map((h, i) => hsl((h + r + 1) % 1, m.s[i], m.l[i]))
  return { uA, uB, uC, uD }
}
export const seedOf = (t) => { let s = 7; for (const ch of `${t?.id || ''}`) s = (s * 31 + ch.charCodeAt(0)) % 9973; return s }

export default function MusicScene({ mode, seed, level, still, active }) {
  const ref = useRef(null)
  const live = useRef({})
  const [failed, setFailed] = useState(false)
  live.current = { mode, seed, active }
  const flat = still || level === 'lite' || failed
  const col = sceneColours(mode, seed)
  const css = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`
  useEffect(() => {
    if (flat) return undefined
    const c = ref.current
    const gl = getGL(c)
    if (!gl) { setFailed(true); return undefined }
    let prog; let raf = 0; let seen = true; let t = 0; let last = 0; let run = 0.25; let n = null; let cur = null; let quiet = 0
    let turn = 0; let turnTo = 0; let flow = 0; let kind = null; let dots = 0; let shown = 'chill'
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
      flow += dt * run * (0.55 + 0.5 * (MODES[L.mode]?.energy ?? 0.4) + 1.5 * clock.level()) // everything that drifts surges on the beat
      const M = MODES[L.mode] || MODES.chill; const want = sceneColours(L.mode, L.seed)
      const to = { ...want, e: M.energy }
      // The old particles fade out before the new mode's come in.
      if (kind == null) { kind = M.dots; shown = L.mode }
      dots += ((kind === M.dots ? 1 : 0) - dots) * Math.min(1, dt * 2.6)
      if (kind !== M.dots && dots < 0.05) { kind = M.dots; shown = L.mode }
      if (!cur) cur = { ...to, uA: [...to.uA], uB: [...to.uB], uC: [...to.uC], uD: [...to.uD] }
      const k = Math.min(1, dt * 1.3)
      for (const key of ['uA', 'uB', 'uC', 'uD']) for (let i = 0; i < 3; i++) cur[key][i] += (to[key][i] - cur[key][i]) * k
      cur.e += (to.e - cur.e) * k
      const b = clock.beat(); if (b && b.n !== n) { if (n != null) turnTo += clock.sharp ? 1 : 0.5; n = b.n } else if (!b) n = null
      turn += (turnTo - turn) * (1 - Math.exp(-dt * (clock.sharp ? 7 : 2.5)))
      try {
        draw(gl, prog, null, { uNoise: noise, uAspect: c.width / c.height, uTime: t, uE: cur.e, uBeat: clock.level(), uTurn: turn % 8, uSeed: (L.seed % 61) + 0.3, uA: cur.uA, uB: cur.uB, uC: cur.uC, uD: cur.uD, uKind: KINDS.indexOf(kind), uTint: MODES[shown].tint, uDots: dots, uFlow: flow, uQ: level === 'medium' ? 1 : 2 })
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

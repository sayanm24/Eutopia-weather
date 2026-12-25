// Dreamy Skies: a painted sky shader behind an original Canvas foreground, both lit from the same SkyState.
import { draw, getGL, noiseTexture, Prog, release, TEXTURE_NOISE } from '../../../sky/gl.js'
import { HEAD, PARTICLES, SMOOTH } from '../../../sky/shaders/common.js'
import { paletteOf } from '../../recipe.js'
import { Runner } from '../../runner.js'
import { cloudSheet } from './clouds.js'
import { LEVEL, paintScene } from './scenes.js'

// Colours of the hour, by the sun's height: top, middle, horizon · cloud light, body, shade · light on the ground.
const HOURS = [
  [-18, '#0a1035', '#1a2a66', '#3f569f', '#7e92d2', '#3a4a8d', '#20295e', [0.3, 0.38, 0.72]],
  [-9, '#141a52', '#3d3f8f', '#8a6cb0', '#a48fd0', '#5b559f', '#343874', [0.4, 0.42, 0.76]],
  [-4, '#2b3585', '#9a5aa6', '#ff9d7d', '#ffb0a0', '#a868ac', '#554a92', [0.66, 0.54, 0.8]],
  [1.5, '#3c58bd', '#ee8c98', '#ffd191', '#ffe0b4', '#f29aa0', '#8f70ba', [1, 0.79, 0.72]],
  [8, '#3f74cf', '#b9b9dd', '#ffca82', '#ffedc0', '#f8bd9c', '#a48fc9', [1.1, 0.9, 0.74]],
  [16, '#2f7fdf', '#86c4f2', '#ffe9c2', '#fffaea', '#f2d8cc', '#92aadd', [1.05, 0.97, 0.88]],
  [28, '#1264d6', '#44a4f3', '#bfe9fb', '#ffffff', '#cfe5f8', '#84b0e4', [1.02, 1.01, 1]],
]
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
const TABLE = HOURS.map(([alt, ...c]) => [alt, ...c.map((v) => (typeof v === 'string' ? hex(v) : v))])
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
const clamp = (x) => Math.max(0, Math.min(1, x))
function hour(alt) {
  let i = 0
  while (i < TABLE.length - 2 && alt > TABLE[i + 1][0]) i++
  const [a, b] = [TABLE[i], TABLE[i + 1]]
  const t = clamp((alt - a[0]) / (b[0] - a[0]))
  return a.slice(1).map((c, n) => mix3(c, b[n + 1], t))
}

const FRAG = (q) => HEAD + `
#define RAIN_LAYERS ${q === 'lite' ? 2 : 4}
uniform sampler2D uArt,uMask,uA,uB;uniform vec3 uTop,uMid,uLow,uCL,uCM,uCS,uAmb,uTint;uniform vec2 uSun,uMoon;uniform float uDay,uNight,uMoonUp,uPhase,uRain,uSnow,uWind,uFog,uCover,uStorm,uLamps,uSat,uContrast,uVig,uLift,uDim,uBeat,uSunUp,uLow2,uFlashA,uDense;
out vec4 o;
${TEXTURE_NOISE}${SMOOTH}${PARTICLES}
float n2(vec2 p){return tn(p)*.6+tn(p*2.7)*.4;}
vec4 sheet(sampler2D s,vec2 uv,float x,float y,float w,float h){vec2 p=vec2((uv.x*uAspect+x)/w,1.-(uv.y-y)/h);if(p.y<0.||p.y>1.)return vec4(0.);vec2 d=(vec2(n2(uv*vec2(uAspect,1.)*70.),n2(uv*vec2(uAspect,1.)*70.+9.))-.5)*.006;return texture(s,p+d);}
vec3 shade(vec4 c,vec2 uv,float far){float side=S(-.45,.45,(uSun.x-uv.x)*uAspect);float l=mix(c.r,c.g,side);float br=(n2(uv*vec2(uAspect,1.)*34.)-.5)*.16;l+=br;
 // three flat tones with a soft painted seam between them
 vec3 k=mix(uCS,uCM,S(.42,.62,l+c.b*.3));k=mix(k,uCL,S(.72,.9,l+c.b*.2));
 k=mix(k,mix(uCS,uCM,S(.3,.95,l+c.b*.25)),uNight*.62); // moonlight is soft: no bright curls at night
 float near=exp(-pow(length((uv-uSun)*vec2(uAspect,1.))*2.3,2.));k+=uLow*near*uSunUp*.22*(1.-uCover*.6);
 return mix(k,mix(uLow,uMid,.3),far);}
vec3 sky(vec2 uv){float y=uv.y;float h=S(.18,1.,y);float br=(n2(vec2(uv.x*uAspect*2.4,uv.y*17.))-.5)*.05;h+=br;vec3 c=mix(uLow,uMid,S(.0,.46,h));c=mix(c,uTop,S(.34,.98,h));
 vec2 a=vec2(uAspect,1.);float ds=length((uv-uSun)*a);
 c+=(uLow*.55+.1)*exp(-ds*4.2)*uSunUp*(1.-uCover*.7);
 if(uNight>.03){vec2 p=uv*a;vec3 st=vec3(0.);for(int L=0;L<3;L++){float s=26.+float(L)*31.;vec2 g=p*s+float(L)*7.;vec2 i=floor(g),f=fract(g)-.5;vec2 r=h22(i);float m=pow(h21(i+5.),9.);vec2 q=f-(r-.5)*.7;float tw=.65+.35*sin(uTime*(1.+r.x*2.)+r.y*30.);float d=length(q);st+=mix(vec3(1.,.93,.8),vec3(.78,.88,1.),r.x)*m*tw*(S(.09,.02,d)+.2*S(.3,.0,d)+(m>.55?S(.012,.0,min(abs(q.x),abs(q.y)))*S(.32,.0,d):0.));}
  vec2 b=mat2(.78,.62,-.62,.78)*(p-vec2(uAspect*.5,.62));float bd=exp(-pow(b.y*3.6,2.));float nn=n2(b*vec2(3.,6.)+3.);c+=mix(vec3(.3,.34,.75),vec3(.75,.5,.8),nn)*bd*S(.3,.8,nn)*.34*uNight*uNight;c+=st*uNight*uNight*S(.2,.5,y);
  // now and then one falls
  float ph=fract(uTime/11.);vec2 sp=vec2(uAspect*(.15+.6*h11(floor(uTime/11.))),.95-.1*h11(floor(uTime/11.)+3.));vec2 dr=normalize(vec2(1.,-.42));vec2 rel=p-(sp+dr*ph*5.);float al=dot(rel,dr),ac=abs(dot(rel,vec2(-dr.y,dr.x)));c+=vec3(.9,.95,1.)*S(.0016,.0,ac)*S(-.16,.0,al)*step(al,0.)*step(ph,.2)*uNight*uNight;}
 if(uSunUp>.01){float R=mix(.03,.06,uLow2);c=mix(c,mix(vec3(1.),vec3(1.,.93,.74),uLow2),S(R,R*.93,ds)*uSunUp);c+=vec3(1.,.8,.55)*S(R*2.6,R,ds)*.24*uSunUp;}
 if(uMoonUp>.01){vec2 p=(uv-uMoon)*a/.05;float r2=dot(p,p);p=mat2(.91,.41,-.41,.91)*p;float ph=uPhase*2.*PI;if(r2<1.){vec3 n=vec3(p,sqrt(1.-r2));float li=S(-.03,.12,dot(n,vec3(sin(ph),0.,-cos(ph))));float sp=S(.5,.62,n2(p*2.1+4.));vec3 m=mix(vec3(1.,.97,.86),vec3(.86,.85,.86),sp*.7);c=mix(c,mix(c*1.08+.02,m,li),S(1.,.93,sqrt(r2))*uMoonUp*mix(.55,1.,uNight));}
  c+=vec3(.6,.66,1.)*exp(-max(sqrt(r2)-1.,0.)*.8)*.2*uNight*uMoonUp*step(1.,r2)*clamp(1.-abs(uPhase-.5)*1.6,.1,1.);}
 // cloud strips: far and pale, middle, near and tall
 float t=uTime*(.0022+.012*abs(uWind))*(uWind<0.?-1.:1.);float cv=S(.05,.5,uCover);
 vec4 k;k=sheet(uB,uv,-t*.35+.6,.2,1.15,.3);c=mix(c,shade(k,uv,.55),k.a*mix(.6,1.,cv));
 k=sheet(uA,uv,-t*.6,.17,1.75,.55);c=mix(c,shade(k,uv,.2),k.a*S(-.05,.25,uCover));
 if(uCover>.3){k=sheet(uB,uv,-t+1.7,mix(1.05,.42,S(.3,.85,uCover)),1.9,.7);c=mix(c,shade(k,uv,.0),k.a*S(.3,.55,uCover));}
 // high brushed cirrus
 float ci=n2(vec2(uv.x*uAspect*1.5-t,uv.y*13.+sin(uv.x*3.)*.7));c=mix(c,uCL,S(.6,.86,ci)*S(.45,.8,y)*.4*(1.-uCover));
 float ov=S(.62,1.,uCover);if(ov>.0){float b=n2(vec2(uv.x*uAspect*1.7-t*1.5,uv.y*5.2))*.65+n2(vec2(uv.x*uAspect*4.-t*2.,uv.y*13.))*.35;vec3 d=mix(uCS,uCM,S(.36,.5,b));d=mix(d,uCL,S(.58,.7,b)*.65);c=mix(c,d,ov*S(.3,.62,y+(b-.5)*.3)*.92);}
 c+=vec3(.7,.75,1.)*uFlashA*(.1+.4*exp(-length((uv-vec2(.6,.8))*a)*2.6));
 return c;}
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec2 q=vec2(uv.x*uAspect,uv.y);vec3 c=sky(uv);
 vec4 a=texture(uArt,vec2(uv.x,1.-uv.y));vec3 m=texture(uMask,vec2(uv.x,1.-uv.y)).rgb;
 vec3 lamp=mix(vec3(1.,.66,.3),vec3(1.,.82,.5),.35);
 if(a.a>.004){vec3 al=a.rgb/max(a.a,.004);vec3 g=al*uAmb*mix(1.,.78,uDense*uDay);
  // ground nearer the sun's side catches its colour
  g+=al*uLow*.24*uSunUp*S(.7,.0,abs(uv.x-uSun.x))*(1.-uCover*.7)*uLow2;
  if(uSnow>.01)g=mix(g,vec3(.9,.94,1.)*uAmb,uSnow*.55*S(.55,.75,lum(al)+.12*n2(q*60.)));
  float w=m.b>.5?m.b:uRain>.02&&m.b>.1?min(1.,m.b+.35*uRain):m.b*.16; // a dry road only shines a little
  if(w>.01){float d=max(uHz-uv.y,0.);float rp=(sin(uv.y*240./(1.+d*9.)+uTime*1.1+n2(q*vec2(9.,40.))*5.)*.5+n2(vec2(q.x*16.,uv.y*130.+uTime*.8))-.5);vec2 ru=vec2(uv.x+rp*.006*(1.+uRain),2.*uHz-uv.y+rp*.004);
   vec3 r=sky(vec2(ru.x,clamp(ru.y,uHz+.002,.999)));vec4 ra=texture(uArt,vec2(ru.x,1.-ru.y));vec3 rm=texture(uMask,vec2(ru.x,1.-ru.y)).rgb;if(rm.b<.5)r=mix(r,ra.rgb/max(ra.a,.01)*uAmb*.82+lamp*rm.r*uLamps*1.1,ra.a);
   r*=mix(vec3(.86,.92,1.),vec3(1.),.4);float gl=S(.72,.95,n2(vec2(q.x*24.,uv.y*170.-uTime*.6)))*exp(-pow((uv.x-uSun.x)*uAspect*4.4,2.))*uSunUp;r+=(uLow+.3)*gl*.5*(1.-uCover*.8);
   if(uRain>.02){vec2 z=vec2(q.x*30.,uv.y*70.);vec2 id=floor(z),f=fract(z)-.5;float ph=fract(uTime*1.1+h21(id));float dd=length(f);r+=.22*S(.06,.0,abs(dd-ph*.5))*(1.-ph)*step(h21(id+3.),uRain*.7);}
   g=mix(g,r,w*.88);}
  g=mix(g,mix(uLow,uMid,.35)*mix(1.,.9,uCover),m.g*mix(.62,.88,max(uFog,uRain*.6)));
  float fl=1.-.06*sin(uTime*7.+uv.x*40.)*sin(uTime*3.1);g+=lamp*m.r*uLamps*fl*(1.+uBeat*.5)*mix(.55,1.,S(.35,.9,m.r));
  c=mix(c,g,a.a);}
 if(uFog>.01){float f=n2(vec2(q.x*1.6+uTime*.02,uv.y*4.))*.6+.4;c=mix(c,mix(uLow,uMid,.35)*1.02,uFog*f*S(.95,.1,uv.y)*.85);}
 float L=mix(.12,.8,uDay);
 if(uRain>.01)c=mix(c,c*1.1+vec3(.75,.85,1.)*L*.3,sat(streaks(q,uTime)*.5));
 if(uSnow>.01)c=mix(c,vec3(.95,.97,1.)*(L*.8+.25),sat(flakes(q,uTime)*.95));
 if(uSunUp>.0&&uRain<.05){for(int i=0;i<12;i++){float f=float(i);vec2 p=vec2(fract(h11(f)+uTime*(.004+.006*h11(f+9.))*(uWind<0.?-1.:1.))*uAspect,fract(h11(f+3.)*.34+.03+sin(uTime*.2+f)*.03));float d=length(q-p);c+=(uLow+.2)*S(.005+.005*h11(f+6.),.0,d)*.3*uLow2;}}
 float g=lum(c);c=mix(vec3(g),c,uSat);c=mix(c,c*c*(3.-2.*c),uContrast*.6);c*=mix(uTint,vec3(1.),.45)*uDim;c=mix(c,vec3(1.,.97,.98),uLift*(1.-g*.6));
 vec2 v=(uv-.5)*vec2(min(uAspect,1.2),1.);c*=1.-uVig*.5*dot(v,v);
 float paper=(tn(gl_FragCoord.xy*.55)-.5)*.018+(h21(gl_FragCoord.xy)-.5)*.016;o=vec4(c+paper,1.);}`

class Dreamy extends Runner {
  constructor(canvas, opts) {
    super(canvas, opts)
    this.gl = getGL(canvas, { preserveDrawingBuffer: Boolean(opts.preserve), premultipliedAlpha: true })
    if (!this.gl) return
    this.ok = true
    this.prog = new Prog(this.gl, FRAG(this.quality), 'dreamy')
    const [a, b] = opts.prep || sheetsFor(opts).map(([s, o]) => cloudSheet(s, o))
    this.a = this.tex(a, true)
    this.b = this.tex(b, true)
    this.programs = [this.prog]
    this.noise = noiseTexture(this.gl)
    this.flashA = 0
    this.lost = (e) => { e.preventDefault(); this.dead = true; this.halt() }
    canvas.addEventListener('webglcontextlost', this.lost)
  }
  tex(img, wrap = false) {
    const { gl } = this
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    if (img.data) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, img.w, img.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.data) } else { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img) }
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  onSize() {
    if (!this.ok) return
    const { gl } = this
    if (this.art) { gl.deleteTexture(this.art); gl.deleteTexture(this.mask) }
    const { art, mask } = paintScene(this.recipe.comp in LEVEL ? this.recipe.comp : 'hill', this.w, this.h, this.recipe.seed)
    this.art = this.tex(art)
    this.mask = this.tex(mask)
    art.width = 0; mask.width = 0 // give the memory back at once on small phones
  }
  draw(t) {
    if (!this.ok || this.dead || !this.art) return
    const s = this.cur
    const p = paletteOf(this.recipe)
    let [top, mid, low, cl, cm, cs, amb] = hour(s.sunAlt)
    const grey = clamp(s.cloud * 1.25 - 0.45) * (0.45 + 0.55 * s.dense)
    const g = (c, to, k) => mix3(c, to.map((v) => v * (0.3 * c[0] + 0.5 * c[1] + 0.2 * c[2] + 0.12)), k)
    const slate = [0.86, 0.98, 1.12]
    top = g(top, slate, grey * 0.85); mid = g(mid, slate, grey * 0.8); low = g(low, [0.95, 1, 1.04], grey * 0.7)
    cl = g(cl, slate, grey * 0.8).map((v) => v * (1 - 0.3 * s.dense)); cm = g(cm, slate, grey * 0.8).map((v) => v * (1 - 0.38 * s.dense)); cs = g(cs, slate, grey * 0.8).map((v) => v * (1 - 0.42 * s.dense))
    amb = g(amb, [1.02, 1.06, 1.16], grey * 0.6).map((v) => v * (1 - 0.22 * s.dense))
    const day = clamp((s.sunAlt + 6) / 12)
    const hz = LEVEL[this.recipe.comp] ?? 0.24
    const storm = s.storm > 0.2 ? Math.max(0, Math.sin(t * 0.9)) ** 60 * s.storm : 0
    draw(this.gl, this.prog, null, {
      uNoise: this.noise, uAspect: this.w / this.h, uHz: hz, uFov: 1, uTime: t, uArt: this.art, uMask: this.mask, uA: this.a, uB: this.b,
      uTop: top, uMid: mid, uLow: low, uCL: cl, uCM: cm, uCS: cs, uAmb: amb, uTint: p.tint, uSat: p.sat, uContrast: p.contrast, uVig: p.vignette, uLift: p.lift, uDim: p.dim,
      uSun: [s.sunX, hz + 0.02 + s.sunY * (0.96 - hz)], uMoon: [s.moonX, hz + 0.02 + s.moonY * (0.96 - hz)],
      uSunUp: clamp((s.sunAlt + 2) / 3) * (1 - 0.85 * grey), uLow2: 1 - clamp((s.sunAlt - 2) / 20), uDay: day, uNight: s.night, uMoonUp: clamp((s.moonAlt + 1) / 4) * (1 - grey * 0.8), uPhase: s.moonPhase,
      uRain: s.rain, uSnow: s.snow, uWind: s.wind, uFog: s.fog, uCover: s.cloud, uDense: s.dense, uStorm: s.storm, uLamps: clamp((7 - s.sunAlt) / 9) * 0.95 + s.dense * 0.25 * day, uBeat: this.beat, uFlashA: storm,
    })
    if (!this.told) { this.told = true; this.onReady?.() }
  }
  free() {
    if (!this.gl) return
    for (const t of [this.a, this.b, this.art, this.mask]) if (t) this.gl.deleteTexture(t)
    this.canvas.removeEventListener('webglcontextlost', this.lost)
    release(this.gl)
  }
}

/** What the two cloud strips need: seed and size, by how large the picture will be. */
function sheetsFor({ recipe, quality, exact, small }) {
  const big = small || quality === 'lite' ? 0.5 : quality === 'ultra' || exact ? 1 : 0.75
  return [[recipe.seed, { w: 2048 * big, h: 900 * big, towers: 5, size: 1.05, k: 1 / big }], [recipe.seed + 77, { w: 1536 * big, h: 512 * big, towers: 7, size: 0.8, k: 1 / big }]]
}
// The strips take over a second to paint, so a worker does it; the last few are kept for the next picture.
const kept = new Map()
let worker = null
let count = 0
const waiting = new Map()
function paint(seed, opts) {
  const key = `${seed}|${opts.w}|${opts.towers}`
  if (kept.has(key)) return kept.get(key)
  const p = new Promise((res) => {
    const here = () => res(cloudSheet(seed, opts))
    if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') { here(); return }
    try {
      if (!worker) {
        worker = new Worker(new URL('./clouds.worker.js', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); if (data.sheet) w?.res(data.sheet); else w?.here() }
        worker.onerror = () => { waiting.forEach((w) => w.here()); waiting.clear() }
      }
      const id = ++count
      waiting.set(id, { res, here }); worker.postMessage({ id, seed, opts })
    } catch { here() }
  })
  kept.set(key, p)
  if (kept.size > 8) kept.delete(kept.keys().next().value)
  return p
}
export const prepare = (opts) => Promise.all(sheetsFor(opts).map(([s, o]) => paint(s, o)))

export function create(canvas, opts) {
  const d = new Dreamy(canvas, opts)
  return d.ok ? d : null
}

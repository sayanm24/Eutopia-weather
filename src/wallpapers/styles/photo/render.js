// Brings photos to life: depth parallax, painted motion, camera, weather and light in one pass.
import { draw, getGL, noiseTexture, Prog, release, TEXTURE_NOISE } from '../../../sky/gl.js'
import { HEAD, PARTICLES, SMOOTH } from '../../../sky/shaders/common.js'
import { Runner } from '../../runner.js'
import { paletteOf } from '../../recipe.js'
import { FX, loadProject, MAP } from '../../photo.js'

const FRAG = (lite) => HEAD + `
#define RAIN_LAYERS ${lite ? 2 : 4}
uniform sampler2D uA,uB,uDA,uDB,uFA,uFB;uniform vec2 uCovA,uCovB,uSunP;uniform vec3 uTint,uCam;uniform vec2 uPar;
uniform float uMix,uDepthK,uFlowK,uPhase,uRain,uSnow,uWind,uFogK,uBolt,uLeaf,uGlow,uRays,uNeon,uStars,uBeat,uSat,uContrast,uVig,uLift,uDim,uRaw,uSeed,uTouch;
out vec4 o;
${TEXTURE_NOISE}${SMOOTH}${PARTICLES}
float n2(vec2 p){return tn(p)*.6+tn(p*2.7)*.4;}
vec2 cover(vec2 uv,vec2 cov){return (uv-.5)*cov+.5;}
vec3 lookup(sampler2D ph,sampler2D dp,sampler2D fl,vec2 cov,vec2 uv,out float d){
 vec2 p=cover((uv-.5)/uCam.z+.5+uCam.xy,cov);d=texture(dp,p).r;
 // walk towards the viewer until the surface is met: near things cover far ones instead of stretching
 if(uDepthK>0.){vec2 s=uPar*uDepthK;vec2 q=p+s*.5;float h=1.;for(int i=0;i<${lite ? 6 : 14};i++){float z=texture(dp,q).r;if(h<=z)break;h-=1./${lite ? '6.' : '14.'};q-=s/${lite ? '6.' : '14.'};}p=q;d=texture(dp,p).r;}
 vec3 f=texture(fl,p).rgb;vec2 v=(f.rg-.502)*2.*vec2(1.,1.)*uFlowK;
 if(f.b>.02){float a=fract(uPhase),b=fract(uPhase+.5);float w=abs(a*2.-1.);vec2 wob=(vec2(n2(p*26.+uTime*.35),n2(p*26.+9.-uTime*.3))-.5)*.008*uFlowK*8.;
  vec3 x=texture(ph,p-(v*(a-.5)+wob)*f.b).rgb,y=texture(ph,p-(v*(b-.5)+wob)*f.b).rgb;return mix(x,y,w);}
 return texture(ph,p).rgb;}
vec3 soft(sampler2D ph,vec2 p,float l){vec2 e=exp2(l)*.6/vec2(textureSize(ph,0));return (textureLod(ph,p+e*vec2(1,.4),l).rgb+textureLod(ph,p+e*vec2(-.4,1),l).rgb+textureLod(ph,p+e*vec2(-1,-.4),l).rgb+textureLod(ph,p+e*vec2(.4,-1),l).rgb)*.25;}
// Adds light the way film does: bright places fill up slowly instead of turning flat white.
vec3 lit(vec3 c,vec3 a){a=max(a,0.);return c+a*(1.-sat(c))*(1.-.55*lum(sat(c)));}
void main(){vec2 uv=gl_FragCoord.xy/uRes;uv.y=1.-uv.y;vec2 q=vec2(uv.x*uAspect,1.-uv.y);float d,d2;
 if(uRaw>.5){vec2 p=cover(uv,uCovA);o=vec4(texture(uA,p).rgb,1.);return;}
 vec3 c=lookup(uA,uDA,uFA,uCovA,uv,d);
 vec2 p=cover((uv-.5)/uCam.z+.5+uCam.xy,uCovA);vec3 blurA=soft(uA,p,5.);
 if(uMix>0.){float k=S(0.,1.,sat(uMix*1.5-(1.-uv.y)*.5+(n2(q*3.)-.5)*.25));vec3 b=lookup(uB,uDB,uFB,uCovB,uv,d2);c=mix(c,b,k);d=mix(d,d2,k);blurA=mix(blurA,soft(uB,cover((uv-.5)/uCam.z+.5+uCam.xy,uCovB),5.),k);}
 float far=1.-d;
 if(uRain>0.||uSnow>0.||uFogK>0.)c=mix(c,c*vec3(.84,.91,1.),.5*max(uRain,max(uSnow*.6,uFogK*.5)));
 if(uFogK>0.){float f=0.;for(int i=0;i<3;i++){float z=float(i);vec2 m=vec2(q.x*(1.4+z*.7)-uTime*(.035+.02*z),q.y*(2.4+z)+z*7.);f+=S(.36,.86,n2(m+n2(m*1.7+uTime*.03)*.5))*(.5-.11*z);}f*=mix(.35,1.,far)*S(1.,.1,q.y*.9);c=mix(c,vec3(lum(blurA))*.3+vec3(.66,.7,.76)*(.35+.65*lum(blurA)+.2),sat(f*uFogK*1.25));}
 if(uGlow>0.){vec3 g=soft(uA,p,3.5);g+=blurA;c=lit(c,max(g*.5-.3,0.)*1.1*uGlow*(1.+.14*sin(uTime*.9)+uBeat*.2));c=mix(c,blurA,.07*uGlow);}
 if(uRays>0.){vec2 s=uSunP;vec3 r=vec3(0.);vec2 st=(s-uv)/${lite ? '14.' : '26.'};float j=ign(gl_FragCoord.xy);vec2 x=uv+st*j;float w=1.,W=0.;for(int i=0;i<${lite ? 14 : 26};i++){vec3 k=textureLod(uA,cover(clamp(x,.0,1.),uCovA),3.).rgb;r+=max(k-.42,0.)*w;W+=w;w*=.955;x+=st;}
  float a=atan(uv.y-s.y,(uv.x-s.x)*uAspect);float beam=.45+.75*n2(vec2(a*6.+uSeed,uTime*.16))*n2(vec2(a*15.,uTime*.11+4.))*2.;float D=length((uv-s)*vec2(uAspect,1.));
  float calm=1.-.5*S(.3,.75,lum(textureLod(uA,vec2(.5),8.).rgb));c*=1.-.16*uRays;c=lit(c,(r/W*1.5+vec3(1.,.82,.55)*exp(-D*1.75)*.5)*beam*uRays*calm*vec3(1.,.87,.66));c=lit(c,vec3(1.,.9,.7)*exp(-D*5.)*.5*uRays);}
 if(uNeon>0.){float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));float sa=S(.22,.6,hi-lo)*S(.35,.75,hi);vec2 cell=floor(p*vec2(7.,5.));float r=h21(cell);
  // slow swells with a soft dip now and then: never more than two changes a second
  float f=.86+.2*sin(uTime*(1.1+r)+r*40.)-.5*S(.9,1.,sin(uTime*.7+r*30.))*(.5+.5*sin(uTime*9.));c=mix(c,c*(f+.35)+max(blurA-.2,0.)*.6,sa*uNeon);c+=max(blurA-vec3(lum(blurA))*.8,0.)*uNeon*.55*(.8+.2*sin(uTime*1.3));}
 if(uStars>0.){float dark=S(.55,.12,lum(blurA))*S(.62,.2,d)*S(.22,.55,q.y);for(int L=0;L<3;L++){float s=15.+float(L)*17.;vec2 g=q*s+float(L)*9.;vec2 i=floor(g),f=fract(g)-.5;vec2 r=h22(i);if(r.x<.62)continue;f-=(r.yx-.5)*.6;float tw=.35+.65*pow(.5+.5*sin(uTime*(.7+r.y*1.6)+r.x*50.),2.);float D=length(f);float cr=max(0.,1.-abs(f.x*f.y)*900.)*S(.42,.0,D);c+=(S(.09,.0,D)+cr*.28*step(.86,r.x))*tw*mix(vec3(.75,.85,1.),vec3(1.,.9,.75),r.y)*dark*uStars*1.3;}
  float ph=fract(uTime/9.);vec2 a=vec2(uAspect*(.15+.5*h11(floor(uTime/9.))),.96);vec2 dr=normalize(vec2(1.,-.45));vec2 e=q-a-dr*ph*5.;float al=dot(e,dr);c+=vec3(.9,.95,1.)*S(.0035,.0,abs(dot(e,vec2(-dr.y,dr.x))))*S(-.16,0.,al)*step(al,0.)*step(ph,.16)*uStars*S(.6,.2,lum(blurA));}
 if(uBolt>0.){c*=1.-.22*uBolt;float cy=floor(uTime/6.5);float ph=fract(uTime/6.5)*6.5;float a=exp(-ph*3.4)*S(0.,.08,ph);float x0=uAspect*(.25+.5*h11(cy));float y=q.y;float x=x0+(n2(vec2(y*7.,cy*9.))-.5)*.34+(n2(vec2(y*31.,cy*5.))-.5)*.07;float D=abs(q.x-x);float up=S(.38,.46,y);c+=(vec3(.85,.9,1.)*S(.0045,.0,D)+vec3(.45,.55,1.)*exp(-D*26.)*.55)*a*up*uBolt*1.5;c+=vec3(.5,.58,.85)*a*uBolt*(.1+.3*far)*lum(c+.25);}
 if(uRain>0.){c=mix(c,c*1.1+vec3(.7,.8,.95)*.42,sat(streaks(q,uTime)*.62));}
 if(uSnow>0.)c=mix(c,vec3(.97,.985,1.),sat(flakes(q,uTime)));
 if(uLeaf>0.){for(int i=0;i<${lite ? 8 : 18};i++){float f=float(i)+uSeed;vec3 r=vec3(h11(f),h11(f+31.),h11(f+67.));float sp=.05+.06*r.y;float y=1.12-fract(r.z+uTime*sp)*1.24;float x=fract(r.x+uTime*.025*(r.y+.3)+.05*sin(uTime*(.7+r.y)+f))*1.2*uAspect-.1*uAspect;vec2 e=q-vec2(x,y);float a=uTime*(.5+r.x)*(r.y>.5?1.:-1.)+f;e=mat2(cos(a),sin(a),-sin(a),cos(a))*e;float z=.013+.017*r.z;e/=z*vec2(1.,.35+.6*abs(cos(uTime*(.8+r.z)+f)));float w=(1.-e.x*e.x)*.46;float m=S(.06,-.03,abs(e.y)-w)*step(abs(e.x),1.);vec3 k=mix(vec3(.86,.42,.12),mix(vec3(.93,.68,.16),vec3(.7,.2,.12),r.x),r.y);k*=.8+.35*S(.0,.3,e.y)-.3*S(.07,.0,abs(e.y));c=mix(c,k*(.45+.75*lum(blurA)+.2),m*.96*uLeaf);}}
 c*=1.+uBeat*.05;c*=uTint*uDim;float g=lum(c);c=mix(vec3(g),c,uSat);c=mix(c,c*c*(3.-2.*c),uContrast*.6);c=c*(1.-uLift)+uLift;c*=1.-uVig*.75*pow(length((uv-.5)*vec2(.9,1.)),2.6);
 c+=(h21(gl_FragCoord.xy)-.5)/255.;o=vec4(sat(c),1.);}`

/** The project: passed in by the editor, or read from this device. */
export async function prepare({ recipe, project }) {
  const p = project || await loadProject(recipe.photo)
  if (!p) return null
  const images = await Promise.all(p.photos.map((x) => createImageBitmap(x.blob, { premultiplyAlpha: 'none' })))
  return { project: p, images }
}

class Photo extends Runner {
  constructor(canvas, opts) {
    super(canvas, opts)
    this.gl = opts.prep ? getGL(canvas, { preserveDrawingBuffer: Boolean(opts.preserve) }) : null
    if (!this.gl) return
    this.ok = true
    this.prog = new Prog(this.gl, FRAG(this.quality === 'lite'), 'photo')
    this.programs = [this.prog]
    this.noise = noiseTexture(this.gl)
    this.photos = opts.prep.images.map((im, i) => ({ w: im.width, h: im.height, tex: this.image(im), depth: this.map(opts.prep.project.photos[i].depth, false), flow: this.map(opts.prep.project.photos[i].flow, true) }))
    this.fx = { ...FX, ...opts.prep.project.fx }
    this.raw = false
    if (this.quality === 'lite') this.maxFps = 24
  }
  image(im) {
    const { gl } = this
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT], [gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    return t
  }
  map(data, colour, old = null) {
    const { gl } = this
    const t = old || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, colour ? gl.RGBA8 : gl.R8, MAP, MAP, 0, colour ? gl.RGBA : gl.RED, gl.UNSIGNED_BYTE, data); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    return t
  }
  // The editor changes these while the picture moves.
  setFx(fx) { this.fx = { ...FX, ...fx } }
  setMaps(i, { depth, flow }) { const p = this.photos[i]; if (depth) this.map(depth, false, p.depth); if (flow) this.map(flow, true, p.flow) }
  /** Where a point of the screen (0..1, from the top) lies on photo i. */
  toPhoto(x, y, i = 0) { const [cx, cy] = this.cover(this.photos[i]); return [(x - 0.5) * cx + 0.5, (y - 0.5) * cy + 0.5] }
  cover(p) { const a = this.w / this.h; const b = p.w / p.h; return b > a ? [a / b, 1] : [1, b / a] }
  draw(t) {
    if (!this.ok || !this.w) return
    const { fx, photos } = this
    const k = fx.intensity
    const rate = 0.35 + fx.speed * 1.3
    // Everything periodic turns once per loop, so camera and painted motion meet their own start exactly.
    const u = ((t * rate) / Math.max(4, fx.loop)) % 1
    const s = Math.sin(u * Math.PI * 2); const co = Math.cos(u * Math.PI * 2)
    const n = photos.length
    const each = Math.max(3.5, fx.loop / n) / rate
    const pos = n > 1 && this.show == null ? (t / each) % n : this.show || 0
    const i = Math.floor(pos)
    const mix = n > 1 && this.show == null ? Math.max(0, (pos - i - 0.72) / 0.28) : 0
    const A = photos[i % n]; const B = photos[(i + 1) % n]
    const z = 1.045 + fx.depth * 0.035
    const cam = { none: [0, 0, z], zoom: [0, 0, z + (0.5 - 0.5 * co) * 0.13 * (0.4 + k)], pan: [s * 0.032 * (0.5 + k), 0, z + 0.075], drift: [s * 0.014, co * 0.011, z + 0.02 + (0.5 - 0.5 * co) * 0.03] }[fx.camera] || [0, 0, z]
    const p = paletteOf({ palette: fx.palette })
    const w = (id) => (fx.weather === id ? k : 0)
    const l = (id) => (fx.light === id ? k : 0)
    draw(this.gl, this.prog, null, {
      uNoise: this.noise, uAspect: this.w / this.h, uTime: t * (0.6 + fx.speed * 0.8), uA: A.tex, uB: B.tex, uDA: A.depth, uDB: B.depth, uFA: A.flow, uFB: B.flow, uCovA: this.cover(A), uCovB: this.cover(B), uMix: mix,
      uCam: cam, uPar: [s * 0.055, co * 0.026], uDepthK: fx.depth, uFlowK: 0.1 * (0.3 + fx.amount), uPhase: t * rate * 0.28,
      uRain: w('rain'), uSnow: w('snow'), uWind: 0.25, uFogK: w('fog'), uBolt: w('lightning'), uLeaf: w('leaves') > 0 ? 1 : 0, uGlow: l('glow'), uRays: l('rays'), uNeon: l('neon'), uStars: l('stars'), uSunP: fx.sun || [0.78, 0.08],
      uBeat: this.beat, uTint: p.tint, uSat: p.sat - 0.06, uContrast: p.contrast * 0.6, uVig: p.vignette * 0.7, uLift: p.lift, uDim: p.dim === 1 ? 1 : 0.78, uRaw: this.raw ? 1 : 0, uSeed: this.recipe.seed % 50,
    })
    if (!this.told) { this.told = true; this.onReady?.() }
  }
  free() { if (!this.gl) return; this.photos?.forEach((p) => [p.tex, p.depth, p.flow].forEach((t) => this.gl.deleteTexture(t))); release(this.gl) }
}
export function create(canvas, opts) { const p = new Photo(canvas, opts); return p.ok ? p : null }

// Song Wallpaper: colour from the song's brightness, movement from its energy, a soft swell on its beat.
import { draw, getGL, noiseTexture, Prog, release, TEXTURE_NOISE } from '../../../sky/gl.js'
import { HEAD } from '../../../sky/shaders/common.js'
import { paletteOf, rng } from '../../recipe.js'
import { Runner } from '../../runner.js'

const COMP = { silk: 0, tide: 1, orbs: 2, burst: 3 }
const FRAG = HEAD + `
uniform float uComp,uEnergy,uBeat,uSeed,uSat,uVig,uDim,uLift,uContrast;uniform vec3 uA,uB,uC,uD,uTint;
out vec4 o;
${TEXTURE_NOISE}float S(float a,float b,float x){float k=clamp((x-a)/(b-a),0.,1.);return k*k*(3.-2.*k);} // works with either edge first
float n(vec2 p){return tn(p)*.55+tn(p*2.1+7.)*.3+tn(p*4.3+3.)*.15;}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){vec2 vUv=gl_FragCoord.xy/uRes;
 vec2 p=vec2((vUv.x-.5)*uAspect,vUv.y-.5);float t=uTime*(.05+.13*uEnergy);float s=uSeed;
 vec3 c=mix(uD*.55,uD,S(-.5,.6,p.y+n(p*1.3+s)*.5-.2));
 if(uComp<.5){ // silk: folded sheets of cloth, lit from one side
  for(int i=0;i<6;i++){float f=float(i);vec2 q=rot(-.42+f*.05)*p;float w=n(vec2(q.x*1.5+f*1.7+s,t*.7+f))*.42+sin(q.x*2.6+t*1.4+f*1.3)*.07;float y=q.y+.02+f*.16-w;
   float body=S(.006,-.006,y);float fold=.5+.5*sin(y*26.+n(vec2(q.x*2.6,y*5.+f)+s)*8.+f);float rim=exp(-abs(y)*46.);
   vec3 k=mix(uA,mix(uB,uC,S(2.,5.,f)),S(0.,3.,f)+q.x*.35);k*=.3+.85*fold*fold;c*=1.-.5*exp(-max(y,0.)*22.);c=mix(c,k*(1.-.45*S(0.,-.55,y)),body);c+=mix(uC,vec3(1.),.35)*rim*(.34+.5*uBeat);}
 }else if(uComp<1.5){ // tide: slow layered water under a low light
  float gl=exp(-length((p-vec2(.0,.13))*vec2(1.,1.25))*3.4);c+=uC*gl*.75;float disc=S(.112,.108,length(p-vec2(0.,.13)));c=mix(c,mix(uC,vec3(1.),.6),disc*.92);
  for(int i=0;i<9;i++){float f=float(i);float y=.075-f*.07;float w=sin(p.x*(5.-f*.3)+t*(1.6+f*.2)+f*2.1+s)*.012*(1.+f*.35)+(n(vec2(p.x*2.4+f*3.+s,t+f))-.5)*.05*(1.+f*.16);float d=p.y-(y+w);
   vec3 k=mix(mix(uB,uD,.32),uD*.9,pow(f/8.,.7));k*=.8+.35*n(vec2(p.x*3.,p.y*26.+t*2.));k+=uC*exp(-abs(p.x)*4.5)*.75*(1.-f/11.)*(.5+.5*n(vec2(p.x*11.,p.y*60.+t*5.)));c=mix(c,k,S(.003,-.003,d));c+=mix(uC,vec3(1.),.4)*exp(-abs(d)*190.)*(.22+.4*uBeat)*exp(-abs(p.x)*1.7);}
 }else if(uComp<2.5){ // lanterns: soft discs at many depths
  for(int L=0;L<4;L++){float f=float(L);float z=1.6+f*1.05;vec2 q=p*z+vec2(sin(t+f)*.12,-t*(.5+f*.16))+f*5.3+s;vec2 id=floor(q);
   for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){vec2 g=id+vec2(a,b);vec2 r=h22(g+f*9.);if(r.x<.36)continue;vec2 d=q-g-.5-(r-.5)*.62;float R=.15+.24*r.y;R*=1.+uBeat*.1;float l=length(d);float soft=mix(.16,.02,f/3.);
    float e=S(R,R*(1.-soft*3.2),l);vec3 k=mix(uA,mix(uB,uC,r.y),r.x);c+=k*e*(.2+.26*f/3.)*(.75+.6*S(0.,R,l));c+=k*exp(-max(l-R,0.)*9.)*.045*(1.+uBeat);c+=mix(k,vec3(1.),.5)*exp(-abs(l-R*.97)*(64.))*.11;}}
 }else{ // pulse: petals of light opening from a low centre
  vec2 q=p-vec2(0.,-.13);float r=length(q),a=atan(q.y,q.x);
  for(int i=0;i<7;i++){float f=float(i);float k=5.+mod(floor(s)+f,4.);float w=.1+f*.072+.045*sin(a*k+t*(1.5-f*.14)*(mod(f,2.)*2.-1.)+f*1.9)+.05*(n(vec2(cos(a),sin(a))*1.1+vec2(t,f*3.)+s)-.5)+uBeat*.02*(1.+f*.3);
   float d=abs(r-w);vec3 m=mix(uC,mix(uA,uB,mod(f,2.)),S(0.,4.,f));c+=m*(.0042/(d+.0042))*(.95-f*.09);c+=m*S(w,w-.1,r)*.06;}
  c+=uC*exp(-r*13.)*(.8+uBeat*.6);
 }
 c*=uTint*uDim;float g=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(g),c,uSat);c=c/(1.+max(c-.72,0.)*.9);c=mix(c,c*c*(3.-2.*c),uContrast*.5);c=c*(1.-uLift)+uLift;
 c*=1.-uVig*.8*pow(length((vUv-.5)*vec2(.9,1.)),2.4);c*=1.-.28*S(.68,.95,vUv.y);
 c+=(h21(gl_FragCoord.xy+floor(uTime*24.)*17.)-.5)/110.;o=vec4(c,1.);}`

const hsl = (h, s, l) => { const f = (n) => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; return [f(0), f(8), f(4)] }

class Song extends Runner {
  constructor(canvas, opts) {
    super(canvas, opts)
    this.gl = getGL(canvas, { preserveDrawingBuffer: Boolean(opts.preserve) })
    if (!this.gl) return
    this.ok = true
    this.prog = new Prog(this.gl, FRAG, 'song')
    this.programs = [this.prog]
    this.noise = noiseTexture(this.gl)
    const { energy = 0.5, valence = 0.55, bpm = 100 } = opts.recipe.mood || {}
    this.energy = energy
    this.bpm = bpm
    const r = rng(opts.recipe.seed)
    // Sad and calm songs live in blue and violet; bright ones in coral, gold and pink; the seed picks within that.
    const h = (valence < 0.4 ? 0.58 + r() * 0.16 : valence < 0.62 ? 0.74 + r() * 0.18 : 0.87 + r() * 0.08) % 1
    const s = 0.52 + energy * 0.34
    this.col = { uA: hsl(h, s, 0.44 + energy * 0.08), uB: hsl((h + 0.1 + r() * 0.07) % 1, s, 0.56), uC: hsl((h + 0.17 + r() * 0.05) % 1, Math.min(1, s + 0.15), 0.68), uD: hsl((h + 0.93) % 1, 0.55, 0.075 + valence * 0.06) }
  }
  draw(t) {
    if (!this.ok || !this.w) return
    const p = paletteOf(this.recipe)
    // A swell on each beat, never a flash: at most +12 % light, eased both ways.
    const phase = (t * this.bpm / 60) % 1
    const swell = Math.exp(-phase * 3.4) * Math.min(1, phase * 9) * (0.3 + this.energy * 0.5)
    draw(this.gl, this.prog, null, { ...this.col, uNoise: this.noise, uAspect: this.w / this.h, uTime: t, uComp: COMP[this.recipe.comp] ?? 0, uEnergy: this.energy, uBeat: Math.max(swell, this.beat * 0.8), uSeed: (this.recipe.seed % 97) + 0.5, uTint: p.tint, uSat: p.sat, uVig: p.vignette, uDim: p.dim, uLift: p.lift, uContrast: p.contrast })
    if (!this.told) { this.told = true; this.onReady?.() }
  }
  free() { release(this.gl) }
}
export function create(canvas, opts) { const s = new Song(canvas, opts); return s.ok ? s : null }

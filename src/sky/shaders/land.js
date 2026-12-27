import { HEAD } from './common.js'

// ── Landscapes. Drawn once per composition and size into two buffers (surface direction, distance, material and
//    colour); after that every frame only relights them, so a detailed mountain costs almost nothing to keep alive. ──
// Materials: 0 sky · 1 rock/earth · 2 plants · 3 building · 4 water · 5 sand
export const SCENES = ['home', 'lake', 'sea', 'city', 'forest', 'peaks', 'dunes', 'paddy']

const TERRAIN = `
uniform float uSeed;
const float CAM=.075;
float ridge(vec2 p,int o){float a=.55,s=0.,w=1.;for(int i=0;i<o;i++){float n=1.-abs(vn(p)*2.-1.);n*=n;s+=a*n*w;w=sat(n*1.6);p=mat2(1.55,1.18,-1.18,1.55)*p+7.7;a*=.46;}return s;}
float H(vec2 p,int o){vec2 q=p+uSeed*vec2(13.7,5.3);
#if SCENE==0
 float r=ridge(q*.16,o)*3.;float e=smoothstep(7.,15.,p.y);
 // folded foothills in front of the mountains, so the near land has spurs and valleys instead of one smooth slope
 float ft=ridge(q*.38+2.3,o);return e*r*.92+smoothstep(3.6,7.5,p.y)*(ft*.62+fbm(q*.5,o)*.2)-.12;
#elif SCENE==1
 float v=smoothstep(.3,4.2,abs(p.x+sin(p.y*.35+uSeed)*1.1));float back=smoothstep(9.,16.,p.y);
 float r=ridge(q*.21+.3,o);return max(v*smoothstep(1.5,6.,p.y),back)*r*3.5+back*1.25*exp(-pow((p.x-1.2+uSeed)*.3,2.))-.24;
#elif SCENE==2
 float s=0.;vec2 w=p+(vec2(fbm(q*2.1,4),fbm(q.yx*2.1+9.,4))-.5)*.9;for(int i=0;i<6;i++){float f=float(i);float r=h11(f*7.+uSeed),r2=h11(f*3.+1.+uSeed);float side=mod(f,2.)*2.-1.;vec2 c=vec2(side*(.9+r2*1.1+f*.42),4.2+f*1.9);
  float d=length((w-c)*vec2(1.,.7))/(.32+.55*r+(f>3.?.6:0.));float body=1.-smoothstep(.5,1.05,d);s=max(s,body*(.4+.62*r2)*(1.-.45*smoothstep(.0,.9,d)));}
 float led=fbm(vec2(q.x*2.,q.y*2.),o);return s*(.72+.62*led)+smoothstep(17.,24.,p.y)*ridge(q*.12,o)*.75*smoothstep(.2,.9,vn(q*.13))-.1;
#elif SCENE==5
 float r=ridge(q*.17,o);float big=2.6*exp(-pow((p.x-.4)*.42,2.)-pow((p.y-10.)*.24,2.));return r*2.4*smoothstep(2.,8.,p.y)+big*(.72+.5*r)-1.15;
#elif SCENE==6
 float w=fbm(q*.2,3)*3.6;float a=p.x*.5+p.y*.62+w;float s=fract(a/2.4);float cr=s<.72?s/.72:(1.-s)/.28;cr=smoothstep(0.,1.,cr);
 float amp=mix(.35,1.45,smoothstep(1.,7.,p.y))*(.3+1.1*vn(q*.17+4.));
 return cr*amp+fbm(q*.4,3)*.14-.1+smoothstep(10.,26.,p.y)*vn(q*.09)*1.1;
#else
 return -1.;
#endif
}
float hit(vec3 ro,vec3 rd,float tmax){float t=.12,pt=t,ph=0.;for(int i=0;i<230;i++){vec3 p=ro+rd*t;float h=p.y-H(p.xz,5);if(h<.0006*t){float a=pt,b=t;for(int k=0;k<7;k++){float m=(a+b)*.5;vec3 q=ro+rd*m;if(q.y<H(q.xz,6))b=m;else a=m;}return b;}
 pt=t;ph=h;t+=max(h*.36,.0035*t);if(t>tmax||(rd.y>0.&&p.y>6.))break;}return -1.;}
`

export const BAKE = (scene) => HEAD + `
#define SCENE ${scene}
${TERRAIN}
uniform vec2 uTile;
layout(location=0) out vec4 g0;layout(location=1) out vec4 g1;
vec3 N(vec2 p,float t){float e=max(.0012*t,.0014);float h=H(p,10);return normalize(vec3(h-H(p+vec2(e,0),10),e,h-H(p+vec2(0,e),10)));}
void put(vec3 n,float d,float m,vec3 a,float w){g0=vec4(n.xy,d,m+.25*step(n.z,0.));g1=vec4(a,w);}
// skyline of conifers: triangles of irregular height, a few taller than the rest
float firs(float x,float s,float seed){float b=0.;for(int k=0;k<3;k++){float f=s*(1.+float(k)*.62);float c=floor(x*f+float(k)*.37);for(int i=-1;i<=1;i++){float id=c+float(i);float r=h11(id*1.7+seed+float(k)*31.);
 float cx=(id+.5+(r-.5)*.7-float(k)*.37)/f;float w=(.34+.3*r)/f;float hh=(.9+2.1*r*r)/f;float u=abs(x-cx)/w;float tier=fract((1.-u)*5.)*.09;b=max(b,hh*(1.-u-tier*step(u,.93)));}}return max(b,0.);}
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec3 rd=rayDir(uv);vec3 ro=vec3(0.,CAM,0.);
 put(vec3(0,0,-1),1000.,0.,vec3(0.),0.);
#if SCENE==0||SCENE==1||SCENE==2||SCENE==5||SCENE==6
#if SCENE==5
 ro.y=1.5;
#elif SCENE==6
 ro.y=.95;
#endif
 float t=hit(ro,rd,60.);float tw=rd.y<0.?-ro.y/rd.y:1e5;
#if SCENE==5||SCENE==6
 tw=1e5;
#endif
 if(t>0.&&t<tw){vec3 p=ro+rd*t;vec3 n=N(p.xz,t);float hh=p.y;float nz=fbm(p.xz*7.,5),n2=fbm(p.xz*31.,3);
#if SCENE==6
  float rip=sin((p.x*1.3+p.z*2.1+fbm(p.xz*2.,3)*1.6)*42.)*exp(-t*.55);n=normalize(n+vec3(rip*.1,0.,rip*.06));
  put(n,t,5.,mix(vec3(.62,.38,.2),vec3(.78,.53,.3),nz),0.);
#else
  float steep=1.-n.y;vec3 rock=mix(vec3(.17,.155,.15),vec3(.33,.3,.275),nz)*(.75+.5*n2);rock=mix(rock,vec3(.36,.29,.22),smoothstep(.45,.75,fbm(p.xz*1.7+p.y*5.,4))*.5);
  vec3 veg=mix(vec3(.035,.07,.028),vec3(.1,.14,.05),n2*nz*2.);
  float line=SCENE==5?-.4:.95;float vv=smoothstep(.62,.35,steep)*smoothstep(line+.35,line-.35,hh+(nz-.5)*.9);
  float sn=smoothstep(.5,.24,steep)*smoothstep(SCENE==5?.1:1.55,SCENE==5?.75:2.15,hh+(nz-.5)*.8);
#if SCENE==0
  // woods, open meadow and bare earth; gullies darker and crests paler, so the relief reads in flat light too
  float wood=smoothstep(.4,.58,fbm(p.xz*1.15+4.,5));float crown=vn(p.xz*vec2(17.,11.));veg=mix(mix(vec3(.1,.135,.045),vec3(.2,.2,.085),nz),vec3(.02,.05,.022)+vec3(.045,.065,.025)*crown,wood);
  veg=mix(veg,rock*.9,smoothstep(.3,.5,steep+(nz-.5)*.3)*.75);
  float cr=.16+.012*t;float cav=hh-.25*(H(p.xz+vec2(cr,0.),6)+H(p.xz-vec2(cr,0.),6)+H(p.xz+vec2(0.,cr),6)+H(p.xz-vec2(0.,cr),6));float relief=clamp(1.+cav/cr*3.2,.45,1.5);rock*=relief;veg*=relief;
#endif
  vec3 a=mix(rock,veg,vv);float m=mix(1.,2.,step(.5,vv));
  if(vv>.4)n=normalize(n+vec3(n2-.5,0.,fbm(p.zx*31.,3)-.5)*.9*vv);
  put(n,t,m,a,sn);
#endif
 }else if(tw<1e4)put(vec3(0,1,0),tw,4.,vec3(.02,.05,.06),0.);
#endif
#if SCENE==0
 // a dark near bank so the page never ends on empty water
 float bx=uv.x*uAspect;float bank=uHz*.17+fbm(vec2(bx*2.2+uSeed,1.),4)*uHz*.2-.03+pow(vn(vec2(bx*150.,uSeed)),3.)*.016*vn(vec2(bx*9.,3.))+pow(vn(vec2(bx*61.,uSeed+9.)),6.)*.03;
 if(uv.y<bank){float e=h21(gl_FragCoord.xy);put(normalize(vec3((e-.5)*.7,.75,-.6)),.7,2.,vec3(.03,.05,.03)*(.6+.8*e),0.);}
#endif
#if SCENE==4
 for(int i=0;i<8;i++){float f=float(i);float dep=30.*pow(.62,f);float x=((uv.x-.5)*uAspect+f*3.7+uSeed*2.)*(1.+.12*f);
  float base=uHz+.27-f*.082+(fbm(vec2(x*(1.1+.1*f),f*9.),5)-.5)*(.46-.028*f);float s=mix(86.,9.5,pow(f/7.,1.25));
  float tr=firs(x,s,f*17.+uSeed)*(.62+.5*step(6.5,f));
  if(uv.y<base+tr){float e=vn(vec2(x*s*7.,uv.y*s*9.));float dp=(base+tr-uv.y);put(normalize(vec3((vn(vec2(x*s*2.,f))-.5)*1.6,.62,-.75)),dep*(1.-.2*sat(dp*3.)),2.,mix(vec3(.022,.05,.03),vec3(.06,.1,.05),e*.8),0.);}}
#endif
#if SCENE==3
 if(rd.y<-.004)put(vec3(0,1,0),CAM/-rd.y,4.,vec3(.02,.04,.05),0.);
 if(abs(uv.y-uHz)<.005)put(vec3(0.,.3,-.9),6.,1.,vec3(.05),0.);
 for(int L=0;L<4;L++){float f=float(L);float dep=9.-f*2.15;float W=.055+.022*f;float x=(uv.x-.5)*uAspect+f*7.31+uSeed*3.;float id=floor(x/W);
  for(int k=-1;k<=1;k++){float i=id+float(k);float r=h11(i*3.1+f*57.+uSeed),r2=h11(i*7.7+f*91.),r3=h11(i*1.9+f*13.+4.);
   float cx=(i+.5+(r2-.5)*.35)*W,w=W*(.36+.2*r3);float env=exp(-pow(((uv.x-.5)*uAspect-.1*sin(uSeed+f))*1.7,2.));
   float hh=(.035+.1*r*r+.2*pow(r3,4.)*env+.09*env*r)*(1.12-.13*f);float y=uv.y-uHz+.004;float u=(x-cx)/w;
   if(r3>.72){w*=y>hh*.72?.6:y>hh*.5?.82:1.;u=(x-cx)/w;}
   float spire=r3>.86?.035*r:0.;bool sp=abs(x-cx)<.0011&&y<hh+spire;
   if((abs(u)<1.&&y<hh&&y>0.)||(sp&&y>0.)){float side=(r-.5)*1.1;bool left=u<side;vec3 n=left?normalize(vec3(-.8,.05,-.6)):normalize(vec3(.8,.05,-.6));
    float fw=.0046+.0014*f,fh=.0062+.0016*f;vec2 c=vec2((u-side)*w/fw,y/fh);vec2 q=fract(c);float win=step(.22,q.x)*step(q.x,.8)*step(.3,q.y)*step(q.y,.82)*step(.012,y)*step(y,hh-.006);
    float glassy=step(.55,r2);vec3 a=mix(mix(vec3(.3,.27,.25),vec3(.42,.38,.34),r),vec3(.12,.17,.21),glassy)*(sp?.3:1.);
    a*=win>.5?mix(.55,.8,glassy):1.;float id2=.08+.92*h21(floor(c)+vec2(i*17.+f*131.,left?3.:9.));
    put(n,dep+y,3.,a,sp?0.:win*id2);}}}
#endif
#if SCENE==7
 // Bengal in the monsoon: flooded fields between low banks, a far tree line, palms and a hut close by
 if(rd.y<-.002){float t=.05/-rd.y;vec2 p=vec2(rd.x/rd.z*t,t);vec2 g=p*vec2(1.25,.8)+vec2(fbm(p*.8+uSeed,2)*.5,fbm(p.yx*.7,2)*.6);vec2 q=abs(fract(g)-.5);float edge=smoothstep(.455,.475,max(q.x,q.y)+(vn(p*60.)-.5)*.02);
  float id=h21(floor(g)+uSeed);float rows=smoothstep(.2,.75,sin((p.x*.94+p.y*.34+vn(p*9.)*.03)*170.)*.5+.5);float tuft=smoothstep(.3,.62,vn(p*vec2(190.,120.))+rows*.3);float rice=id>.62?1.:id>.3?tuft*smoothstep(.0,.35,rows):0.;float gr=max(edge,rice);
  vec3 a=mix(vec3(.07,.13,.035),vec3(.19,.23,.075),vn(p*40.))*(edge>.5?.6:1.);
  if(gr>.5)put(normalize(vec3((vn(p*130.)-.5)*.9,.9,-.35)),t,2.,a,0.);else put(vec3(0,1,0),t,4.,vec3(.05,.06,.04),0.);}
 float x=(uv.x-.5)*uAspect;float line=uHz+.012+fbm(vec2(x*5.+uSeed,2.),5)*.055+fbm(vec2(x*40.,7.),3)*.014;
 if(uv.y<line&&uv.y>uHz-.004)put(normalize(vec3((vn(vec2(x*70.,uv.y*90.))-.5)*1.5,.6,-.6)),7.,2.,vec3(.05,.1,.035)*(.6+.8*vn(vec2(x*160.,uv.y*200.))),0.);
 for(int i=0;i<6;i++){float f=float(i);float r=h11(f*5.3+uSeed*2.1),s=(i<2?1.:.42)*(.8+.4*r);float side=mod(f,2.)*2.-1.;float bx=side*uAspect*(i<2?.33+.1*r:.08+.38*r);float by=uHz-(i<2?.085:.004);float ht=(i<2?.36:.27)*s;
  vec2 p=vec2(x-bx,uv.y-by);float ty=p.y/ht;float bend=side*-.055*s*ty*ty;float th=(.0075-.0035*ty)*s*(1.+.18*step(.5,fract(ty*34.)));
  vec3 nn=normalize(vec3((p.x-bend)/max(th,.001),.1,-.8));float dd=i<2?.9:4.;
  if(ty>0.&&ty<1.&&abs(p.x-bend)<th)put(nn,dd,1.,vec3(.12,.095,.07),0.);
  vec2 c=p-vec2(side*-.055*s,ht);for(int k=0;k<13;k++){float a=-.75+float(k)/12.*4.64+(h11(f*9.+float(k))-.5)*.25;float L=(.115+.035*h11(float(k)*3.+f))*s;vec2 dr=vec2(cos(a),sin(a));float al=dot(c,dr);float u=al/L;
   u=clamp(abs(dr.x)>.35?c.x/(dr.x*L):u,0.,1.1);if(al>0.&&u<1.){float droop=-u*u*L*.75;float dy=c.y-dr.y*u*L-droop;float slope=abs(dr.x)>.35?abs(dr.x):1.;float dx=abs(dr.x)>.35?0.:c.x-dr.x*u*L;float side2=dy*slope+dx;float d2=abs(side2);
    float env=.03*s*pow(sin(PI*pow(min(u+.04,1.),.7)),.8);float comb=.25+.75*smoothstep(.15,.6,abs(fract(u*26.-d2/s*30.)-.5)*2.);float wdt=side2>0.?env*.45*comb:env*comb;if(d2<max(wdt,.0012*s))put(normalize(vec3(dr.x*.4,.75,-.5)),dd,2.,mix(vec3(.03,.065,.022),vec3(.085,.13,.04),u),0.);}}}
 {float hx=-uAspect*.19+.02*uSeed;vec2 p=vec2(x-hx,uv.y-uHz+.022);float W=.075,Hh=.042;if(abs(p.x)<W*.82&&p.y>0.&&p.y<Hh){bool dr=abs(p.x-.012)<.011&&p.y<.03;bool wn=abs(p.x+.035)<.008&&abs(p.y-.024)<.0075;put(normalize(vec3(.25,.1,-1.)),2.6,3.,dr||wn?vec3(.03):vec3(.34,.22,.13),dr||wn?.09:0.);}
  float ry=p.y-Hh+.006;float rw=W*(1.08-ry*7.);if(ry>0.&&ry<.055&&abs(p.x)<rw){float s=vn(vec2(p.x*420.,ry*60.));put(normalize(vec3(.1,.75,-.6)),2.6,1.,mix(vec3(.25,.18,.09),vec3(.42,.32,.17),s),0.);}}
#endif
}`

// Shadows and sky openness for raymarched land; redone only when the light has moved.
export const SHADOW = (scene) => HEAD + `
#define SCENE ${scene}
${TERRAIN}
uniform sampler2D uG0;uniform vec3 uL;out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec4 g=texture(uG0,uv);o=vec4(1.);
#if SCENE==0||SCENE==1||SCENE==2||SCENE==5||SCENE==6
 if(g.w<.5||g.z>90.||(g.w>3.9&&g.w<4.5))return;vec3 ro=vec3(0.,SCENE==5?1.5:SCENE==6?.95:CAM,0.);vec3 p=ro+rayDir(uv)*g.z;p.y=max(p.y,H(p.xz,6))+.012+.002*g.z;
 vec3 l=normalize(vec3(uL.x*1.4,max(uL.y,.02),uL.z*.35));float s=1.,t=.05;for(int i=0;i<44;i++){vec3 q=p+l*t;float h=q.y-H(q.xz,5);s=min(s,h/(t*.09)+.5);if(s<0.)break;t+=clamp(h*.6,.04,.7);if(q.y>5.)break;}
 float ao=0.;for(int i=1;i<6;i++){float r=.09*float(i)*float(i);float a=float(i)*2.4;ao+=sat((H(p.xz+vec2(cos(a),sin(a))*r,5)-p.y)/r)*.24;}
 o=vec4(smoothstep(0.,1.,sat(s)),sat(1.-ao),0.,1.);
#endif
}`

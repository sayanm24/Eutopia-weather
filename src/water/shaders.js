// GLSL for the water show. Every drop and every column is the same water: it left a nozzle at some moment and has fallen
// freely since. The moment it left is looked up in the history of that nozzle, so nothing needs to be stored per drop.
import { G, JETS, STRIDE } from './director.js'
import { TEXTURE_NOISE } from '../sky/gl.js'

export const HIST = 256 // steps of history, 1/60 s each
export const HX = 9; export const HZ = 7 // half the pool, in world units
export const EVENTS = 192

const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
#define sat(x) clamp(x,0.,1.)
#define GR ${G.toFixed(3)}
const vec2 HP=vec2(${HX.toFixed(1)},${HZ.toFixed(1)});
uniform vec2 uRes;uniform float uTime;
float H1(float p){uint x=floatBitsToUint(p+.137);x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return float(x)/4294967295.;}
float H2(vec2 p){ivec2 i=ivec2(floor(p));uint x=uint(i.x*374761393+i.y*668265263);x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return float(x)/4294967295.;}
`
/* Eight lamps under the water. Their light is folded into itself by a slow swirl, the way ink mixes, never averaged to grey. */
const LAMPS = `uniform vec4 uLP[8];uniform vec3 uLC[8];
vec3 lampRaw(vec2 p,float wide){vec3 s=vec3(0.);float W=0.,X=0.;for(int i=0;i<8;i++){vec2 d=p-uLP[i].xy;float r=uLP[i].z*wide;float w=exp(-dot(d,d)/(r*r));float w3=w*w*w;s+=uLC[i]*uLP[i].w*w3;W+=w3;X+=w;}s*=min(X,1.7)/max(W,1e-5);
 float m=max(s.r,max(s.g,s.b)),g=dot(s,vec3(.33));return max(vec3(0.),mix(vec3(g),s,1.5))*(1./(1.+m*.30));}
vec3 lampAt(vec2 p){vec2 q=p;for(int i=0;i<3;i++){float f=float(i);q+=.34*vec2(sin(q.y*1.3+uTime*.21+f*2.1),cos(q.x*1.1-uTime*.17+f*1.3));}return lampRaw(q,1.);}
`
/* The night around the pool: the live SkyHaze sky with its lights turned down, far trees and a few lamps out of focus. */
const SKY = `uniform vec3 uSkyA,uSkyB,uMoon;uniform float uCover,uStars,uNeon;
vec3 bokeh(vec2 p,float n,vec3 c,float r){vec2 g=vec2(p.x*n,p.y);float id=floor(g.x);vec2 o=vec2(H1(id+n),H1(id*3.+n));vec2 d=vec2((fract(g.x)-.5-(o.x-.5)*.5)/n,p.y-.012-o.y*.034);
 float l=length(d);return c*(.35+.65*H1(id*7.))*(smoothstep(r,r*.7,l)*(.7+.5*smoothstep(r*.55,r,l)))*step(.42,H1(id*5.+n));}
vec3 sky(vec3 d){float y=max(d.y,0.);float az=d.x/max(.2,-d.z);
 vec3 c=mix(uSkyB,uSkyA,pow(sat(y*1.9),.55));
 vec2 q=d.xz/(y+.12);float cl=tn(q*.9+uTime*.01)*.6+tn(q*2.1-uTime*.013)*.3+tn(q*4.3)*.1;cl=smoothstep(1.-uCover*.95,1.35-uCover*.6,cl+.18);
 c=mix(c,uSkyB*1.5+uMoon*.02,cl*.55*smoothstep(0.,.2,y));
 vec3 md=normalize(vec3(uMoon.xy,-1.));float m=dot(d,md);c+=vec3(.8,.88,1.)*uMoon.z*(smoothstep(.99990,.99994,m)*1.1*(1.-cl*.8)+pow(sat(m),700.)*.07+pow(sat(m),40.)*.008);
 vec2 sg=vec2(atan(d.x,-d.z)*70.,y*80.);float s=H2(sg);vec2 sf=fract(sg)-.5;c+=vec3(.8,.9,1.)*step(.985,s)*smoothstep(.22,.0,length(sf))*uStars*(1.-cl)*smoothstep(.05,.3,y)*(.5+.5*sin(uTime*(1.+s*3.)+s*90.))*.7;
 float ridge=.024+.03*tn(vec2(az*2.2+3.,1.))+.012*tn(vec2(az*9.,4.));float land=smoothstep(ridge+.004,ridge-.004,y);
 c=mix(c,uSkyB*.16,land);
 c+=bokeh(vec2(az,y),9.,vec3(1.,.62,.3)*.22,.0055)+bokeh(vec2(az+.3,y),6.,vec3(.55,.75,1.)*.16,.0075);
 if(uNeon>.01){for(int i=0;i<7;i++){float f=float(i);float x=(f-3.)*.21+.04*sin(f*7.);float h=.1+.13*H1(f+2.),b=.035+.05*H1(f*3.);float w=.006+.004*H1(f*9.);
   vec3 k=uLC[i];float dx=abs(az-x);dx=length(vec2(dx,max(0.,max(b-y,y-b-h))));float in_=1.;float bar=smoothstep(w,w*.35,dx);
   if(i%3==1){float r=length(vec2(az-x,y-b-h*.6));bar=smoothstep(w,w*.3,abs(r-.05));in_=1.;dx=abs(r-.05);}
   c+=uNeon*(k*(bar*in_*3.2+exp(-dx*26.)*in_*.32+exp(-dx*7.)*.05)+vec3(1.)*bar*in_*.35);}}
 return c;}
`
/* Water that left nozzle j at time te: where from, how fast, and was there any? */
const FLIGHT = `uniform sampler2D uHist;uniform float uNow;uniform vec3 uWind;uniform mat4 uVP;uniform float uFlip;uniform vec3 uCam;
bool leave(int j,float te,out vec3 p,out vec3 v,out float on,out float rad){float s=te*60.;if(te<=0.||uNow-te>4.1){on=0.;return false;}
 float f=floor(s);int a=int(mod(f,${HIST}.)),b=int(mod(f+1.,${HIST}.));float k=s-f;if((f+1.)/60.>uNow)b=a;
 vec4 A=texelFetch(uHist,ivec2(a,j*2),0),B=texelFetch(uHist,ivec2(a,j*2+1),0),C=texelFetch(uHist,ivec2(b,j*2),0),D=texelFetch(uHist,ivec2(b,j*2+1),0);
 on=B.y;rad=B.z;p=vec3(A.x,0.,A.y);bool same=distance(A.xy,C.xy)<.01&&D.y>0.&&abs(D.z-B.z)<.01;v=same?mix(vec3(A.z,A.w,B.x),vec3(C.z,C.w,D.x),k):vec3(A.z,A.w,B.x);return on>.001;}
// Small drops are slowed by the air (k) and carried by the wind; big ones hardly notice either.
vec3 fly(vec3 p,vec3 v,float k,float t){float e=(1.-exp(-k*t))/k;vec3 w=uWind*(1.-exp(-k*t*.8));return p+vec3(v.x*e+w.x*(t-e),(v.y+GR/k)*e-GR*t/k,v.z*e+w.z*(t-e));}
vec3 speed(vec3 v,float k,float t){float e=exp(-k*t);return vec3(mix(uWind.x,v.x,e),(v.y+GR/k)*e-GR/k,mix(uWind.z,v.z,e));}
float landAt(float y0,float vy,float k){float t=(vy+sqrt(max(0.,vy*vy+2.*GR*y0)))/GR;for(int i=0;i<3;i++){float e=exp(-k*t);float y=y0+(vy+GR/k)*(1.-e)/k-GR*t/k,d=(vy+GR/k)*e-GR/k;t-=y/min(d,-.2);}return max(t,.02);}
`
/* All drops. uMode 0 flowing jets · 1 thrown jets and crowns (event list) · 2 rain · 3 curtain. */
const DROPS = `uniform int uMode,uPer;uniform sampler2D uEvent,uValve;uniform float uRain,uSpan,uHigh,uBody;uniform vec4 uTouch;
struct Drop{vec3 p,v;float r,a,land,mist,age,k;vec2 at;};
bool drop(int id,out Drop d){float n=float(id);float r1=H1(n+.5),r2=H1(n*1.7+9.),r3=H1(n*2.3+31.),r4=H1(n*3.1+77.),r5=H1(n*4.7+5.);
 vec3 p,v;float on,rad,age,life;d.mist=step(.86,r4);d.a=1.;
 float th=r2*6.2831853,sp=pow(r3,.8);vec3 J=vec3(cos(th)*sp,(r5-.5)*1.1,sin(th)*sp);
 if(uMode==0){int j=id%${JETS};life=3.9;age=mod(uNow+r1*life,life);float te=uNow-age;if(!leave(j,te,p,v,on,rad))return false;if(r2*.999>on)return false;
  float s=(mix(.03,.085,d.mist)+.05*r5*r5)*uBody;v+=J*length(v)*s;v.y*=1.-.30*sp*sp*r5;p.xz+=J.xz*.05*rad;d.k=mix(.05,.16,r5)+d.mist*.75;d.r=mix(.0026,.0105,r5*r5*r5*r5)*mix(1.,.55,d.mist);}
 else if(uMode==1){int e=id/uPer;vec4 A=texelFetch(uEvent,ivec2(0,e),0),B=texelFetch(uEvent,ivec2(1,e),0),C=texelFetch(uEvent,ivec2(2,e),0);
  float te=A.w+r1*C.x;age=uNow-te;if(age<0.||age>4.5||A.w<=0.)return false;p=vec3(A.x,A.z,A.y);v=B.xyz;
  if(B.w<.5){float q=r1;v*=1.-.3*q*q;v+=J*length(v)*C.y*uBody*mix(.8,2.1,d.mist);v.y*=1.-.34*sp*sp*r5-.05*r4;p.xz+=J.xz*.06*C.z;d.k=mix(.03,.12,r5)+d.mist*.7;d.r=mix(.003,.0135,r5*r5*r5*r5)*mix(1.,.5,d.mist)*mix(.85,1.15,C.z*.6);}
  else{float ring=C.y;float a=th;float sp2=B.y*(.55+.6*r5)*(1.+.22*sin(a*floor(9.+C.w*7.)+C.w*40.));v=vec3(cos(a)*sp2*.52,sp2,sin(a)*sp2*.52)+vec3(B.x,0.,B.z)*.12;p.xz+=vec2(cos(a),sin(a))*ring;d.k=.12+d.mist*.8;d.r=mix(.003,.0115,r5*r5*r5)*C.z*mix(1.,.5,d.mist);}}
 else if(uMode==2){life=1.15;float cyc=floor((uNow+r1*life)/life);age=mod(uNow+r1*life,life);float a=H1(n+cyc*17.),b=H1(n*1.3+cyc*29.);if(r5>uRain)return false;
  p=vec3((a*2.-1.)*HP.x*.8,5.2,mix(-HP.y*.9,HP.y*.62,b));v=vec3(uWind.x*.7,-6.5-r4*1.5,0.);d.mist=0.;d.k=.02;d.r=.0042+.003*r3;}
 else{float u=r1;life=3.;float per=1.+.6*r2;age=mod(uNow+r2*per*3.1+r3,per);float te=uNow-age;if(te<=0.)return false;int V=textureSize(uValve,0).y;float w=texelFetch(uValve,ivec2(int(mod(floor(te*60.),${HIST}.)),int(u*float(V))),0).r;if(w<.5)return false;
  p=vec3((u*2.-1.)*uSpan,uHigh,0.);v=vec3(J.x*.05,-.3,J.z*.16);d.k=.06+d.mist*.5;d.r=mix(.003,.009,r5*r5*r5);}
 float T=landAt(p.y,v.y,d.k);vec3 l=fly(p,v,d.k,T);d.at=l.xz;d.land=age-T;d.age=age/T;
 if(age<T){d.p=fly(p,v,d.k,age);d.v=speed(v,d.k,age);}
 else{float q=age-T;float up=(.55+.9*r3)*(uMode==2?1.15:1.)*min(1.6,abs(speed(v,d.k,T).y)*.24);vec3 w=vec3(cos(th)*up*.55,up,sin(th)*up*.55);float E=2.*w.y/GR;if(q>E||r4>.62)return false;d.p=l+w*q-vec3(0.,.5*GR*q*q,0.);d.v=w-vec3(0.,GR*q,0.);d.r*=.62;d.a=1.-q/E*.4;}
 return true;}
`
const OUT = 'gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;'

/* ── Drops on screen: stretched along their path, bent light inside, a bright rim and a spark ── */
export const DROP_VS = HEAD + LAMPS + FLIGHT + DROPS + `uniform float uPx,uShutter;uniform int uSoft;out vec2 q;out vec4 vC;out vec3 vN;flat out float vS;
void main(){Drop d;if(!drop(gl_InstanceID,d)){${OUT}return;}
 if(uSoft==1&&d.mist<.5&&H1(float(gl_InstanceID)+3.)>.3){${OUT}return;}
 vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;q=c;vec3 p=d.p;p.y*=uFlip;vec3 v=d.v;v.y*=uFlip;
 vec4 A=uVP*vec4(p,1.);if(A.w<.3){${OUT}return;}
 vec4 B=uVP*vec4(p-v*uShutter,1.);vec2 a=A.xy/A.w,b=B.xy/B.w;vec2 asp=vec2(uRes.x/uRes.y,1.);vec2 dir=(a-b)*asp;float len=length(dir);dir=len>1e-5?dir/len:vec2(0.,1.);
 float px=2./uRes.y;float r=d.r*uPx/A.w;float want=r;r=max(r,px*.52);float fade=min(1.,want/r);fade=mix(fade,sqrt(fade),.35);float big=smoothstep(.0025,.0095,d.r);fade*=mix(.42,1.25,big);
 vec3 L=lampAt(p.xz*vec2(1.,1.)),near=lampRaw(p.xz,1.5);float h=max(p.y*uFlip,0.);
 float up=(.46*exp(-h*.40)+.17)*(d.land>0.?.8:1.);vec3 col=mix(L,near,.35)*up;
 if(uSoft==1){float R=(.16+.2*H1(float(gl_InstanceID)*1.9))*uPx/A.w;gl_Position=vec4(a+c*R/asp,.0,1.);vC=vec4(col,sat(d.age*1.6)*(d.land>0.?.3:1.));vN=vec3(0.);vS=0.;return;}
 float R=r*1.35;vec2 n=vec2(-dir.y,dir.x);vec2 o=(dir*c.y*(R+len*.5)+n*c.x*R)/asp-dir*len*.5/asp;gl_Position=vec4(a+o,0.,1.);
 float hidden=mix(.12,1.,smoothstep(.04,.34,d.age));// close to the nozzle the water is still one body
 float tw=H1(float(gl_InstanceID)*5.1);float spark=pow(sat(sin(uTime*(9.+tw*14.)+tw*70.)),24.)*step(.86,tw)*big;
 vC=vec4(col,fade*d.a*hidden*mix(1.,.5,d.mist));vN=vec3(dir,len/(R+1e-5));vS=spark;}
`
export const DROP_FS = HEAD + `uniform int uSoft;uniform float uMacro;uniform vec3 uKey;in vec2 q;in vec4 vC;in vec3 vN;flat in float vS;out vec4 o;
void main(){if(uSoft==1){float g=exp(-dot(q,q)*3.2)-.04;if(g<=0.)discard;o=vec4(vC.rgb*g*.0062*vC.a,g*.0030*vC.a);return;}
 float e=1.+vN.z*.5;vec2 p=vec2(q.x,q.y*e);p.y=sign(p.y)*max(0.,abs(p.y)-(e-1.));float r2=dot(p,p);if(r2>1.)discard;float z=sqrt(1.-r2);
 // The lamp stands below, so its light is gathered in the upper half of a drop; the rim bends in the sky.
 vec2 w=vN.xy*q.y+vec2(-vN.y,vN.x)*q.x;float lens=.45+.95*smoothstep(-.6,.9,w.y)*z;float rim=pow(1.-z,2.4);float hi=smoothstep(.55,.0,length(p-vec2(-.32,.38)));
 float a=smoothstep(1.,.72,r2)*vC.a;vec3 c=vC.rgb*(lens*1.15+rim*.7)+uKey*(rim*.10+hi*.34)+(vC.rgb*1.6+max(vC.r,max(vC.g,vC.b))*1.5+uKey*1.5)*vS*(hi+.25)*5.;
 if(uMacro>.5){float pk=max(vC.r,max(vC.g,vC.b));float turned=smoothstep(.25,-.85,w.y)*z;c=vC.rgb*(.10+2.6*turned*turned+1.5*rim)+vec3(pk)*(smoothstep(.30,.12,length(p-vec2(-.34,.42)))*4.5+rim*.35)+vC.rgb*smoothstep(.2,.05,length(p-vec2(.4,-.45)))*4.;o=vec4(c*a,a*.86);return;}
 o=vec4(c*a,a*.38);}
`
/* ── The same drops, met by the pool: only those that land in this very step leave a mark ── */
export const HIT_VS = HEAD + FLIGHT + DROPS + `uniform float uStep,uTex,uGain;out float vP;
void main(){Drop d;d.land=0.;d.at=vec2(0.);d.r=.01;drop(gl_VertexID,d);
 if(d.land<=0.||d.land>uStep||d.at!=d.at){${OUT}vP=0.;return;}
 vec2 u=d.at/HP;if(abs(u.x)>.99||abs(u.y)>.99){${OUT}vP=0.;return;}gl_Position=vec4(u,0.,1.);gl_PointSize=clamp((.05+d.r*3.2)*uTex,1.5,9.);vP=uGain*(d.r/.02)*(d.r/.02)*(uMode==2?1.5:1.);}
`
export const HIT_FS = HEAD + `in float vP;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float g=exp(-dot(q,q)*3.);o=vec4(0.,-vP*g,abs(vP)*g*2.6,0.);}`

/* A heavy landing, a finger, a beat: soft-edged pushes. ring > 0 makes a circle of that radius. */
export const PUSH_FS = HEAD + `uniform vec4 uAt;uniform vec4 uHow;out vec4 o;// x z radius ring · push foam dirx dirz
void main(){vec2 p=(gl_FragCoord.xy/uRes*2.-1.)*HP-uAt.xy;float r=length(p);float s=uAt.w>0.?exp(-pow((r-uAt.w)/uAt.z,2.)):exp(-r*r/(uAt.z*uAt.z));
 float dirp=dot(p,uHow.zw)/uAt.z;o=vec4(0.,uHow.x*s*(uAt.w>0.?1.:1.)+dirp*s,uHow.y*s,0.);}`

/* ── The pool: a height field. r height · g speed · b foam. Edges reflect the waves. ── */
export const WAVE_FS = HEAD + `uniform sampler2D uW;uniform vec2 uK;uniform float uDamp;out vec4 o;
void main(){vec2 t=1./uRes,u=gl_FragCoord.xy*t;vec4 c=texture(uW,u),l=texture(uW,u-vec2(t.x,0.)),r=texture(uW,u+vec2(t.x,0.)),d=texture(uW,u-vec2(0.,t.y)),e=texture(uW,u+vec2(0.,t.y));
 float lap=(l.r+r.r-2.*c.r)*uK.x+(d.r+e.r-2.*c.r)*uK.y;float v=(c.g+lap)*uDamp;v+=((l.g+r.g+d.g+e.g)*.25-c.g)*.035;float h=(c.r+v)*.9988;
 float f=mix(c.b,(l.b+r.b+d.b+e.b)*.25,.16)*.974;o=vec4(clamp(h,-.9,.9),clamp(v,-.5,.5),min(f,1.6),0.);}`

/* ── A column of solid water, breaking up as it climbs ── */
const SEG = 44
export const COLUMN_VERTS = SEG * 6
export const COLUMN_VS = HEAD + LAMPS + FLIGHT + `uniform float uPx,uBody;uniform int uStrands;out vec2 q;out vec4 vC;out vec4 vM;
void main(){int j=gl_InstanceID/uStrands,s=gl_InstanceID%uStrands;float n=float(j*7+s*31);int c6=gl_VertexID%6;int e1=(c6==1||c6==2||c6==4)?1:0;int seg=gl_VertexID/6+e1;int other=gl_VertexID/6+1-e1;float side=(c6==0||c6==1||c6==3)?-1.:1.;if(c6==4)side=1.;if(c6==3)side=-1.;if(c6==5)side=1.;
 float a=float(seg)/${SEG}.;float t=a*a*.35+a*.65;t*=1.75;float te=uNow-t-.004;vec3 p,v;float on,rad;bool ok=leave(j,te,p,v,on,rad);float a2=float(other)/${SEG}.;float t2=(a2*a2*.35+a2*.65)*1.75;vec3 p2,v2;float on2,rad2;ok=leave(j,uNow-t2-.004,p2,v2,on2,rad2)&&ok&&distance(p,p2)<.05&&abs(rad-rad2)<.02&&distance(v,v2)<1.6;
 float fs=float(s);float th=H1(n)*6.28;float sp=uStrands==1?0.:.026+.012*fs;
 if(ok){float f=${(1 / 60).toFixed(5)};vec3 J=vec3(cos(th),(H1(n+3.)-.5)*.6,sin(th))*(s==0?0.:sp);v+=J*length(v);}
 vec3 P=ok?p+v*t+uWind*.05*t*t-vec3(0.,.5*GR*t*t,0.):vec3(0.,-1.,0.);vec3 V=v-vec3(0.,GR*t,0.);
 float top=max(v.y/GR,.05);float br=t/top;// 1 = the highest point
 P.y*=uFlip;V.y*=uFlip;vec4 A=uVP*vec4(P,1.),B=uVP*vec4(P+V*.02+vec3(0.,.0001,0.),1.);vec2 x=A.xy/A.w,y=B.xy/B.w;vec2 asp=vec2(uRes.x/uRes.y,1.);vec2 dir=(y-x)*asp;dir/=max(length(dir),1e-6);
 float narrow=pow(max(v.y,.4)/max(length(V),v.y*.32),.5);float r=.060*uBody*rad*narrow*(s==0?1.:.62)*(1.+.9*smoothstep(.35,1.1,br));float R=max(r*uPx/max(A.w,.3),1.3/uRes.y);
 vec2 wd=vec2(-dir.y,dir.x);if(wd.x<0.)wd=-wd;gl_Position=!ok||A.w<.3||P.y*uFlip<-.12?vec4(x,2.,1.):vec4(x+wd*side*R/asp,0.,1.);
 vec3 L=mix(lampAt(P.xz),lampRaw(P.xz,1.4),.4);float h=max(P.y*uFlip,0.);
 q=vec2(side,te);vC=vec4(L*(.62*exp(-h*.42)+.15),ok?on:0.);vM=vec4(br,n,t,dir.y);}
`
export const COLUMN_FS = HEAD + TEXTURE_NOISE + `uniform vec3 uKey;in vec2 q;in vec4 vC;in vec4 vM;out vec4 o;
void main(){float x=q.x,z=sqrt(max(0.,1.-x*x));float te=q.y;
 // The pattern belongs to the water: it was made when the water left, and climbs with it.
 float a=tn(vec2(x*2.6+vM.y,te*8.)),b=tn(vec2(x*6.5+vM.y*1.7+te*2.,te*13.)),c=tn(vec2(x*13.+vM.y,te*21.));float n=a*.5+b*.3+c*.2;
 float br=smoothstep(.10,.98,vM.x);float hole=smoothstep(br*.92-.16,br*.92+.10,n+.10-abs(x)*.22*br-(1.-sat(vC.a))*.95);float body=hole*smoothstep(1.,.86,abs(x));
 float fade=1.-smoothstep(.72,1.22,vM.x);float al=body*fade*smoothstep(.0,.25,vC.a);if(al<.004)discard;
 vec3 N=normalize(vec3(x+(b-.5)*.8,(a-.5)*.9,z+.12));float F=.04+.96*pow(1.-sat(N.z),3.);
 // Light climbs inside the column and leaks out where the surface is rough; edges pick up the night.
 float core=.16+.62*pow(z,1.5)*(.35+1.3*a*a);float thread=pow(sat(1.-abs(2.*b-1.)),5.)*(.3+.9*c);float s1=pow(sat(dot(N,normalize(vec3(-.55,.5,.66)))),46.),s2=pow(sat(dot(N,normalize(vec3(.7,-.2,.68)))),30.);
 float hot=exp(-vM.x*5.);float pk=max(vC.r,max(vC.g,vC.b));
 vec3 col=vC.rgb*(core+thread*1.5+F*.55+hot*.8)+(vC.rgb*.7+pk*.3)*(s1*3.+thread*b*1.+hot*.25*z)+uKey*(s1*2.2+s2*.8+F*.3);
 float alpha=mix(.80,.46,br);o=vec4(col*al,al*alpha);}
`
/* ── Mist: thrown off by the drops, then carried by the wind and its own small eddies ── */
export const MIST_FS = HEAD + TEXTURE_NOISE + `uniform sampler2D uM;uniform vec2 uMove;uniform float uKeep;out vec4 o;
void main(){vec2 u=gl_FragCoord.xy/uRes;vec2 p=u*vec2(uRes.x/uRes.y,1.)*5.;float e=.05;float t=uTime*.35;
 #define PSI(a) (tn((a)+vec2(0.,t))*.65+tn((a)*2.3-vec2(t,0.))*.35)
 float a=PSI(p+vec2(0.,e)),b=PSI(p-vec2(0.,e)),c=PSI(p+vec2(e,0.)),d=PSI(p-vec2(e,0.));vec2 v=vec2(a-b,(d-c)*.4)/(2.*e)*.0009+uMove;
 vec4 m=texture(uM,u-v)*uKeep;vec2 s=1./uRes;m=mix(m,(texture(uM,u-v+vec2(s.x,0.))+texture(uM,u-v-vec2(s.x,0.))+texture(uM,u-v+vec2(0.,s.y))+texture(uM,u-v-vec2(0.,s.y)))*.25*uKeep,.35);o=max(m-1e-4,0.);}`

/* ── Everything behind the jets: sky, far bank and the pool with what it reflects and what shines in it ── */
export const POOL_FS = HEAD + TEXTURE_NOISE + LAMPS + SKY + `uniform sampler2D uW,uRefl;uniform vec3 uCam,uF,uR,uU;uniform vec2 uTan;uniform vec2 uTexel;uniform float uDeep,uWindy,uFine;out vec4 o;
vec2 slope(vec2 u,float w){vec2 e=uTexel*w;float l=texture(uW,u-vec2(e.x,0.)).r,r=texture(uW,u+vec2(e.x,0.)).r,d=texture(uW,u-vec2(0.,e.y)).r,t=texture(uW,u+vec2(0.,e.y)).r;return vec2(r-l,t-d)/(4.*HP*e);}
float ripple(vec2 p){return tn(p*2.3+vec2(uTime*.23,uTime*.11))*.55+tn(p*5.1-vec2(uTime*.31,-uTime*.2))*.3+tn(p*11.+vec2(-uTime*.5,uTime*.42))*.15;}
float caustic(vec2 p){p+=.18*vec2(tn(p*2.+uTime*.3),tn(p*2.+9.-uTime*.26));float a=1.-abs(2.*tn(p*2.6+vec2(uTime*.22,0.))-1.),b=1.-abs(2.*tn(p*3.4-vec2(.3,uTime*.25))-1.);return pow(sat(min(a,b)*1.12),5.)*2.6;}
void main(){vec2 s=gl_FragCoord.xy/uRes;vec2 n=(s*2.-1.)*uTan;vec3 d=normalize(uF+uR*n.x+uU*n.y);
 float t=d.y<-.0005?-uCam.y/d.y:1e4;vec3 P=uCam+d*t;
 if(t>200.||P.z<-HP.y){vec3 c=sky(vec3(d.x,max(d.y,-.0),d.z));
  // The stone edge on the far side, wet and catching the colours.
  float tz=(-HP.y-uCam.z)/d.z;float y=uCam.y+d.y*tz;if(y<.16&&tz>0.){float x=uCam.x+d.x*tz;float k=smoothstep(.16,.15,y);vec3 st=vec3(.012,.013,.018)*(1.+.6*tn(vec2(x*6.,y*30.)))+lampRaw(vec2(x,-HP.y+.6),1.8)*.10*smoothstep(.17,.0,y)+uSkyB*.35*smoothstep(.12,.16,y);c=mix(c,st,k);}o=vec4(c,1.);return;}
 vec2 u=P.xz/(2.*HP)+.5;float dist=t;float w=1.+dist*.05;vec2 g=slope(u,w);float foam=texture(uW,u).b;float hgt=texture(uW,u).r;
 vec2 e=vec2(.03,0.);float r0=ripple(P.xz);vec2 fine=vec2(ripple(P.xz+e.xy)-r0,ripple(P.xz+e.yx)-r0)/e.x*(.020+.03*uWindy)*uFine;
 float far=1./(1.+dist*dist*.012);vec3 N=normalize(vec3(-(g*1.35+fine*far).x,1.,-(g*1.35+fine*far).y));
 float cosv=max(dot(N,-d),.02);float F=.02+.98*pow(1.-cosv,5.);
 vec3 r=reflect(d,N);r.y=abs(r.y)+.002;vec3 S=sky(r);
 // Reflections break where the surface tilts, more so up and down than sideways: that is what makes them dance.
 vec2 k=vec2(N.x*.30,-N.z*.62)/(1.+dist*.07);vec4 M=texture(uRefl,clamp(s+k,vec2(.002),vec2(.998)));vec4 M2=texture(uRefl,clamp(s+k*1.6+vec2(0.,.004),vec2(.002),vec2(.998)));M=mix(M,M2,.4);
 S=S*(1.-M.a)+M.rgb;
 vec3 q=refract(d,N,.752);float deep=uDeep;vec2 f=P.xz+q.xz/max(-q.y,.2)*deep;
 vec3 L=lampAt(f);float lap=(texture(uW,f/(2.*HP)+.5+vec2(uTexel.x*3.,0.)).r+texture(uW,f/(2.*HP)+.5-vec2(uTexel.x*3.,0.)).r+texture(uW,f/(2.*HP)+.5+vec2(0.,uTexel.y*3.)).r+texture(uW,f/(2.*HP)+.5-vec2(0.,uTexel.y*3.)).r-4.*texture(uW,f/(2.*HP)+.5).r);
 float ca=caustic(f)*(.55+.45*sat(1.-dist*.05))+clamp(-lap*26.,-.5,2.2);
 vec2 tl=abs(fract(f*1.25)-.5);float seam=smoothstep(.485,.47,max(tl.x,tl.y));vec3 stone=vec3(.052,.06,.07)*(.65+.5*H2(floor(f*1.25+.5)+7.))*mix(.35,1.,seam);
 vec3 bed=stone*(L*(1.1+ca*2.6)+uSkyA*.2);
 // Light on its way through the water: the glow around each lamp.
 vec3 glow=vec3(0.);for(int i=0;i<8;i++){vec2 c=uLP[i].xy;vec2 dd=f-c;float a=length(dd);glow+=uLC[i]*uLP[i].w*(.055/(.05+a*a*2.2)+.028*exp(-a*.9));}
 vec3 mid=lampAt(mix(P.xz,f,.45));vec3 body=bed*exp(-vec3(.42,.16,.12)*deep*1.2)+glow*.62+mid*.052+vec3(.0015,.004,.0065);
 vec3 lift=lampAt(P.xz)*sat(length(g)*1.9)*.24*sat(1.-g.y*2.);// slopes facing a lamp light up from inside
 vec3 col=mix(body+lift,S,F);
 float ft=sat(foam*1.1)*(.45+.75*tn(P.xz*9.+hgt*6.)*tn(P.xz*23.));vec3 fl=mix(lampAt(P.xz),lampRaw(P.xz,1.6),.5)*.62+uSkyB*.6+.006;col=mix(col,fl,sat(ft)*.72);
 vec3 key=normalize(vec3(uMoon.xy,-1.));float sp=pow(sat(dot(r,key)),900.)*uMoon.z*1.1;col+=vec3(.85,.92,1.)*sp;
 col=mix(col,uSkyB*.35,smoothstep(HP.y*.5,HP.y,-P.z)*.25);o=vec4(max(col,0.),1.);}
`
/* ── The falling curtain. Gaps were cut where the water left; gravity stretches them. ── */
export const CURTAIN_FS = HEAD + TEXTURE_NOISE + LAMPS + `uniform sampler2D uValve;uniform vec3 uCam,uF,uR,uU,uKey;uniform vec2 uTan;uniform float uNow,uSpan,uHigh,uFlip;out vec4 o;
float valve(float x,float te){if(te<=0.||uNow-te>4.)return 0.;ivec2 Z=textureSize(uValve,0);float X=x*float(Z.y)-.5;float s=te*60.;int a=int(mod(floor(s),${HIST}.)),b=int(mod(floor(s)+1.,${HIST}.));if((floor(s)+1.)/60.>uNow)b=a;int i=int(floor(X));float f=X-float(i),k=fract(s);
 int i1=clamp(i+1,0,Z.y-1);i=clamp(i,0,Z.y-1);return mix(mix(texelFetch(uValve,ivec2(a,i),0).r,texelFetch(uValve,ivec2(a,i1),0).r,f),mix(texelFetch(uValve,ivec2(b,i),0).r,texelFetch(uValve,ivec2(b,i1),0).r,f),k);}
void main(){vec2 s=gl_FragCoord.xy/uRes;vec2 n=(s*2.-1.)*uTan;vec3 d=normalize(uF+uR*n.x+uU*n.y);float t=-uCam.z/d.z;vec3 P=uCam+d*t;P.y*=uFlip;
 if(abs(P.x)>uSpan+.1||P.y<0.||P.y>uHigh+.16)discard;
 if(P.y>uHigh){float h=(P.y-uHigh)/.16;vec3 m=vec3(.03,.034,.045)*(1.+1.5*pow(1.-abs(h-.6),6.))+lampRaw(vec2(P.x,0.),1.6)*.05*(1.-h);float e=smoothstep(uSpan+.1,uSpan+.08,abs(P.x));o=vec4(m*e,e);return;}
 float fall=uHigh-P.y;float v0=.3;float T=(-v0+sqrt(v0*v0+2.*GR*fall))/GR;float te=uNow-T;float x=(P.x/uSpan)*.5+.5;
 float wob=(tn(vec2(x*40.,te*5.))-.5)*.006*T;float w=valve(x+wob,te);
 float tear=T/1.45;float strand=tn(vec2(x*150.,te*3.5)),fine=tn(vec2(x*390.,te*9.)),bead=tn(vec2(x*210.,te*46.));
 float sheet=smoothstep(.30,.62,w);float open=smoothstep(tear*.62-.12,tear*.62+.2,strand*.55+fine*.3+bead*.25*tear+.12);float a=sheet*open*smoothstep(uSpan,uSpan-.05,abs(P.x));if(a<.004)discard;
 float e=.0016;vec2 gN=vec2(tn(vec2((x+e)*150.,te*3.5))-strand,tn(vec2(x*150.,(te+.02)*3.5))-strand)*vec2(2.6,1.4);vec3 N=normalize(vec3(-gN.x*2.,-gN.y,1.));float edge=sheet*(1.-smoothstep(.62,.95,w));
 vec3 L=mix(lampAt(vec2(P.x,.2)),lampRaw(vec2(P.x+N.x*1.4,-.8),1.3),.5);float up=1.25*exp(-P.y*.42)+.34;
 float F=.05+.9*pow(1.-N.z,1.6);float s1=pow(sat(dot(N,normalize(vec3(-.5,.35,.78)))),40.);
 vec3 c=L*up*(.42+1.25*pow(strand,2.)+.9*edge+bead*.35)+uKey*(F*.22+s1*.42+edge*.25)+L*s1*1.6;o=vec4(c*a,a*mix(.72,.42,tear));}
`
/* ── Drop: one drop falling into still water, seen from very close. The surface is traced, not drawn. ── */
export const MACRO_FS = HEAD + TEXTURE_NOISE + LAMPS + SKY + `uniform sampler2D uW;uniform vec3 uCam,uF,uR,uU,uKey;uniform vec2 uTan,uTexel;uniform vec4 uD[4];uniform vec4 uE[4];uniform float uNow;uniform int uSteps;uniform float uTop;out vec4 o;
// uD: x z, landing time, size · uE: seed fall strong –
float splash(vec2 p,int i){float t=uNow-uD[i].z;if(t<0.||t>2.6)return 0.;vec2 q=p-uD[i].xy;float r=length(q),a=atan(q.y,q.x),z=uD[i].w,s=uE[i].x;
 float k=t/(.95*sqrt(z));// one splash, 0..~1 crown, then the jet
 float R=z*(.55+1.75*sqrt(max(k,0.)));float up=sat(k*5.)*exp(-k*2.4);float teeth=1.+up*1.1*(pow(sat(.5+.5*sin(a*floor(11.+s*6.)+s*30.)),2.)*.9+.35*sin(a*7.+s*11.));
 float wall=exp(-pow((r-R)/(z*(.21+.22*k)),2.))*z*1.75*up*teeth;
 float pit=-z*1.25*exp(-pow(r/(R*.86),4.))*sat(k*4.)*exp(-k*1.55);
 float j=k-1.15;float jet=j>0.?z*3.1*sin(min(j*1.25,3.1416))*step(j*1.25,3.1416)*exp(-pow(r/(z*(.34+.16*j)),2.)):0.;
 float ring=z*.32*exp(-t*1.5)*sin((r-t*1.35)*9./(z*2.4+.5))*exp(-pow((r-t*1.35)/(.5+t*.5),2.))*sat(k-.5);
 return wall+pit+jet+ring;}
float height(vec2 p){float h=texture(uW,p*3./(2.*HP)+.5).r*.34;for(int i=0;i<4;i++)h+=splash(p,i);return h;}
vec3 normal(vec2 p,float e){float a=height(p);return normalize(vec3(a-height(p+vec2(e,0.)),e,a-height(p+vec2(0.,e))));}
vec3 inside(vec3 P,vec3 q){float D=1.5;vec2 f=P.xz+q.xz/max(-q.y,.25)*D;vec3 L=lampAt(f*1.5);float c=pow(sat(1.-abs(2.*tn(f*3.+uTime*.25)-1.)),5.)+pow(sat(1.-abs(2.*tn(f*4.1-uTime*.2)-1.)),6.);
 return L*(.13+.48*c)+lampAt(P.xz*1.5)*.16+vec3(.001,.004,.007);}
// What the glassy shapes mirror: long soft lamps in the dark, placed so that calm water stays black and every slope lights up.
vec3 studio(vec3 r){r.y=abs(r.y);float az=atan(r.x,-r.z);vec3 A=lampRaw(vec2(-3.,.4),2.4),B=lampRaw(vec2(3.,.4),2.4),C=lampRaw(vec2(0.,-1.4),2.4);
 float over=smoothstep(.70,.765,r.y)*smoothstep(.80,.768,r.y);vec3 c=mix(C,vec3(max(C.r,max(C.g,C.b))),.12)*over*4.2*pow(sat(1.-abs(az)/1.25),1.5);c+=C*.16*smoothstep(.5,.98,r.y)*smoothstep(1.5,.2,abs(az));
 c+=A*6.*smoothstep(.30,.0,abs(az+1.25))*smoothstep(.04,.2,r.y)*smoothstep(.85,.5,r.y)+B*6.*smoothstep(.30,.0,abs(az-1.25))*smoothstep(.04,.2,r.y)*smoothstep(.85,.5,r.y);
 c+=uKey*7.*smoothstep(.985,.995,dot(r,normalize(vec3(.35,.86,-.25))));return c+uSkyB*.5;}
vec3 shade(vec3 P,vec3 N,vec3 d){float F=.025+.975*pow(1.-max(dot(N,-d),0.),4.2);vec3 S=studio(reflect(d,N));
 vec3 q=refract(d,N,.752);float thin=sat((P.y-.03)*5.);float bend=1.-abs(N.y);
 vec3 b=inside(P,q)*(1.-thin*.55);vec3 L=mix(lampAt(P.xz*1.5+N.xz*1.2),lampRaw(P.xz*1.5-N.xz,1.5),.4);b+=L*thin*(.10+.95*pow(bend,3.)+.35*pow(sat(1.-abs(2.*tn(vec2(atan(P.z,P.x)*9.,P.y*7.))-1.)),4.));
 return mix(b,S,sat(F+.05*bend));}
bool ball(vec3 c,float r,vec3 d,out float t,out vec3 N){vec3 oc=uCam-c;float b=dot(oc,d),q=b*b-dot(oc,oc)+r*r;if(q<0.)return false;t=-b-sqrt(q);N=(uCam+d*t-c)/r;return t>0.;}
void main(){vec2 s=gl_FragCoord.xy/uRes;vec2 n=(s*2.-1.)*uTan;vec3 d=normalize(uF+uR*n.x+uU*n.y);
 float hi=uTop;float t0=d.y<0.?max(0.,(hi-uCam.y)/d.y):0.;if(uCam.y<hi)t0=0.;float t1=d.y<-.001?(-.55-uCam.y)/d.y:1e3;vec3 col;float hit=1e4;
 if(t1>60.)col=vec3(0.);else{float t=t0,dt=(t1-t0)/float(uSteps),h=0.,prev=t0;bool got=false;for(int i=0;i<uSteps;i++){vec3 P=uCam+d*t;h=P.y-height(P.xz);if(h<0.){got=true;break;}prev=t;t+=clamp(h*.42,dt*.32,dt*3.);if(t>t1)break;}
  if(got||t>=t1){float a=prev,b=min(t,t1);for(int i=0;i<6;i++){float m=(a+b)*.5;vec3 P=uCam+d*m;if(P.y<height(P.xz))b=m;else a=m;}t=b;}
  vec3 P=uCam+d*t;vec3 N=normal(P.xz,.006+t*.0012);col=shade(P,N,d);col*=1.-.9*smoothstep(3.2,8.,t);hit=t;}
 // Falling drops, and the bead thrown off the top of each jet: clear balls that turn the scene upside down.
 for(int i=0;i<4;i++){float t=uNow-uD[i].z;for(int m=0;m<2;m++){vec3 c;float r=uD[i].w*(m==0?.62:.3);if(m==0){if(t>=0.||t<-uE[i].y)continue;c=vec3(uD[i].x,-t*3.4-.875*t*t+r,uD[i].y);}else{float k=t/(.95*sqrt(uD[i].w))-1.15;if(k<.9||k>3.4)continue;float a=k-.9;c=vec3(uD[i].x,uD[i].w*(3.+1.7*a-1.25*a*a),uD[i].y);if(c.y<0.)continue;}
  vec3 dd=d;float wob=1.+.07*sin(uNow*26.+uE[i].x*9.)*(m==0?1.:.6);vec3 oc=uCam-c;vec3 S=vec3(1.,1./wob,1.);float R=r;vec3 od=dd*S;float A=dot(od,od);vec3 oo=oc*S;float b=dot(oo,od),q=b*b-A*(dot(oo,oo)-R*R);if(q<0.)continue;float tt=(-b-sqrt(q))/A;if(tt<0.||tt>hit)continue;vec3 N=normalize((oo+od*tt)*S);hit=tt;
  float F=.03+.97*pow(1.-max(dot(N,-d),0.),4.);vec3 rr=reflect(d,N),q1=refract(d,N,.752);vec3 N2=normalize(q1*dot(q1,-N)*-2.-N*-1.);vec3 q2=normalize(q1+N*-.55);
  vec3 through=q2.y<0.?inside(vec3(c.x,0.,c.z)+vec3(q2.x,0.,q2.z)*.6,q2)*2.2:studio(q2)*.5;through+=lampRaw(c.xz*1.5+N.xz*2.,1.5)*(.12+.65*pow(sat(N.y*.6+.4),3.));
  float nv=max(dot(N,-d),0.);through*=.16+1.15*smoothstep(.95,.35,nv)*smoothstep(.5,-.75,N.y)+.42*smoothstep(.6,1.,nv);// dark heart, light gathered in a crescent at the foot
  vec3 S1=studio(rr)*1.3+uKey*9.*smoothstep(.972,.985,dot(rr,normalize(vec3(.5,.75,.45))));col=mix(through,S1,F);}}
 o=vec4(max(col,0.),1.);}
`
/* ── Ink in clear water: a fluid carries it; light comes from behind and is swallowed by what it passes ── */
export const ADVECT_FS = HEAD + `uniform sampler2D uVel,uQ;uniform float uDt,uKeep;uniform vec2 uLift;out vec4 o;
void main(){vec2 u=gl_FragCoord.xy/uRes;vec2 v=texture(uVel,u).xy;vec2 m=u-uDt*v*.5;vec2 p=u-uDt*texture(uVel,m).xy;vec4 c=texture(uQ,p)*uKeep;o=c+vec4(uLift*uDt,0.,0.);}`
export const CURL_FS = HEAD + TEXTURE_NOISE + `uniform sampler2D uVel,uInk;uniform float uDt,uSwirl,uAsp;out vec4 o;
float cu(vec2 u,vec2 t){return texture(uVel,u+vec2(t.x,0.)).y-texture(uVel,u-vec2(t.x,0.)).y-texture(uVel,u+vec2(0.,t.y)).x+texture(uVel,u-vec2(0.,t.y)).x;}
void main(){vec2 t=1./uRes,u=gl_FragCoord.xy*t;float c=cu(u,t),l=abs(cu(u-vec2(t.x,0.),t)),r=abs(cu(u+vec2(t.x,0.),t)),d=abs(cu(u-vec2(0.,t.y),t)),e=abs(cu(u+vec2(0.,t.y),t));
 vec2 f=vec2(e-d,l-r);f/=length(f)+1e-4;vec2 v=texture(uVel,u).xy+f*c*uSwirl*uDt;vec4 k=texture(uInk,u);float w=dot(k,vec4(1.));v.y-=w*.045*uDt;// ink is a little heavier than water
 vec2 p=u*vec2(uAsp,1.)*3.;v+=uDt*.010*vec2(tn(p+uTime*.2)-.5,tn(p+30.-uTime*.17)-.5);vec2 b=smoothstep(vec2(0.),vec2(.03),u)*smoothstep(vec2(0.),vec2(.03),1.-u);o=vec4(v*b.x*b.y*.9985,0.,0.);}`
export const DIV_FS = HEAD + `uniform sampler2D uVel;out vec4 o;void main(){vec2 t=1./uRes,u=gl_FragCoord.xy*t;o=vec4(.5*(texture(uVel,u+vec2(t.x,0.)).x*uRes.x-texture(uVel,u-vec2(t.x,0.)).x*uRes.x+texture(uVel,u+vec2(0.,t.y)).y*uRes.y-texture(uVel,u-vec2(0.,t.y)).y*uRes.y));}`
export const JACOBI_FS = HEAD + `uniform sampler2D uP,uDiv;out vec4 o;void main(){vec2 t=1./uRes,u=gl_FragCoord.xy*t;o=vec4((texture(uP,u-vec2(t.x,0.)).x+texture(uP,u+vec2(t.x,0.)).x+texture(uP,u-vec2(0.,t.y)).x+texture(uP,u+vec2(0.,t.y)).x-texture(uDiv,u).x)*.25);}`
export const GRAD_FS = HEAD + `uniform sampler2D uP,uVel;out vec4 o;void main(){vec2 t=1./uRes,u=gl_FragCoord.xy*t;vec2 g=.5*vec2(texture(uP,u+vec2(t.x,0.)).x-texture(uP,u-vec2(t.x,0.)).x,texture(uP,u+vec2(0.,t.y)).x-texture(uP,u-vec2(0.,t.y)).x);o=vec4(texture(uVel,u).xy-g*t,0.,0.);}`
export const BLOT_FS = HEAD + TEXTURE_NOISE + `uniform vec4 uAt,uAdd;uniform float uAsp;out vec4 o;void main(){vec2 p=(gl_FragCoord.xy/uRes-uAt.xy)*vec2(uAsp,1.);float a=atan(p.y,p.x);float r=length(p)*(1.+.5*(tn(vec2(a*2.5+uAt.w,uTime*3.))-.5));o=uAdd*exp(-r*r/(uAt.z*uAt.z));}`
export const INK_FS = HEAD + TEXTURE_NOISE + SKYLESS() + `
void main(){vec2 u=gl_FragCoord.xy/uRes;vec2 t=1./vec2(textureSize(uInk,0));u+=.0035*vec2(tn(u*vec2(uAsp,1.)*34.+uTime*.1)-.5,tn(u*vec2(uAsp,1.)*34.+50.-uTime*.1)-.5);vec4 k=texture(uInk,u);vec4 kx=texture(uInk,u+vec2(t.x*2.,0.)),ky=texture(uInk,u+vec2(0.,t.y*2.)),lx=texture(uInk,u-vec2(t.x*2.,0.)),ly=texture(uInk,u-vec2(0.,t.y*2.));
 vec4 one=vec4(1.);float w=dot(k,one);vec2 g=vec2(sqrt(dot(kx,one))-sqrt(dot(lx,one)),sqrt(dot(ky,one))-sqrt(dot(ly,one)));vec3 N=normalize(vec3(-g*3.4,.42));
 // Ink folds as it sinks: threads run along lines of equal thickness.
 float th=tn(vec2(w*5.5+u.x*7.,k.x*6.-k.y*4.+u.y*7.)),t2=tn(vec2(w*17.+u.y*15.,(k.z-k.w+k.x)*15.+u.x*15.));float fold=pow(sat(1.-abs(2.*th-1.)),2.)*.7+pow(sat(1.-abs(2.*t2-1.)),3.)*.5;
 vec2 q=(u-.5)*vec2(uAsp,1.);
 // Clear water lit from behind and above, with shafts that move.
 float sh=0.;for(int i=0;i<3;i++){float f=float(i);sh+=pow(tn(vec2((q.x+q.y*(.22+.1*f))*(3.+f*2.)+f*7.,uTime*(.09+.03*f))),3.)*(.55-.12*f);}
 vec3 water=mix(uDeepC,uLite,exp(-dot(q-vec2(-.12,.42),q-vec2(-.12,.42))*2.1))*(.5+1.25*sh*smoothstep(-.7,.5,q.y));
 // How much light is left after the ink between here and the lamp: a short walk towards it.
 float through=0.;vec2 st=normalize(vec2(-.12,.42)-q+1e-4)*vec2(1./uAsp,1.)*.016;for(int i=1;i<=7;i++)through+=dot(texture(uInk,u+st*float(i)*(1.+.12*float(i))),one);
 float lit=.05+.95*exp(-through*.62);vec4 m=k/max(w,1e-4);m=pow(m,vec4(1.7));m/=dot(m,one)+1e-5;vec3 c=uInkC[0]*m.x+uInkC[1]*m.y+uInkC[2]*m.z+uInkC[3]*m.w;
 float dens=1.-exp(-w*(1.1+1.5*fold));float rim=pow(1.-N.z,1.5);float dif=.35+.65*sat(dot(N,normalize(vec3(-.3,.75,.6))));
 vec3 ink=c*(.03+.95*lit*dif*(.35+1.05*fold))+c*lit*rim*1.25+uLite*rim*lit*.5;ink+=c*exp(-w*1.7)*lit*(.5+.8*fold);
 // The same cloud further back, out of focus: depth.
 vec2 bu=(u-.5)*.72+.5+vec2(.03,-.02);bu.x=1.-bu.x;vec4 bk=vec4(0.);for(int i=0;i<8;i++){float a=float(i)*.785;bk+=texture(uInk,bu+vec2(cos(a)/uAsp,sin(a))*.018);}bk*=.125;float bw=dot(bk,one);vec4 bm=bk/max(bw,1e-4);vec3 bc=uInkC[0]*bm.x+uInkC[1]*bm.y+uInkC[2]*bm.z+uInkC[3]*bm.w;water=mix(water,bc*.10+water*.35,1.-exp(-bw*1.1));
 vec3 col=mix(water*exp(-(1.-c)*w*1.1),ink,dens);float sp=pow(sat(dot(N,normalize(vec3(-.35,.6,.72)))),36.)*dens*lit;col+=(uLite+.05)*sp*.5;
 vec2 b=u*vec2(uAsp,1.)*26.;float id=H2(b);vec2 bp=fract(b)-.5;float bub=step(.985,H2(floor(b)+floor(uTime*.02)))*smoothstep(.12,.05,abs(length(bp)-.16));col+=bub*uLite*.0*(1.-dens);
 o=vec4(max(col,0.),1.);}
`
function SKYLESS() { return 'uniform sampler2D uInk;uniform vec3 uInkC[4];uniform vec3 uDeepC,uLite;uniform float uAsp;out vec4 o;' }

/* ── Lens: glow, a little depth blur, film-like tone curve, dither ── */
export const DOWN_FS = HEAD + `uniform sampler2D uS;uniform float uFirst;out vec4 o;vec3 g(vec2 u){vec3 c=min(texture(uS,u).rgb,vec3(24.));if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=1./(1.+l*.25);}return c;}
void main(){vec2 u=gl_FragCoord.xy/uRes,t=.5/uRes;vec3 c=g(u)*4.+g(u+t*vec2(1.,1.)*1.5)+g(u+t*vec2(-1.,1.)*1.5)+g(u+t*vec2(1.,-1.)*1.5)+g(u-t*1.5);o=vec4(c/8.,1.);}`
export const UP_FS = HEAD + `uniform sampler2D uS,uB;uniform float uMix;out vec4 o;void main(){vec2 u=gl_FragCoord.xy/uRes,t=1.2/vec2(textureSize(uB,0));vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture(uB,u+vec2(x,y)*t).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(texture(uS,u).rgb+c/16.*uMix,1.);}`
export const LENS_FS = HEAD + `uniform sampler2D uS,uB,uSoftS,uMist;uniform float uGlow,uDof,uHor,uFade,uMistOn,uExp;out vec4 o;
vec3 tone(vec3 c){c*=uExp;float l=max(c.r,max(c.g,c.b));if(l<1e-5)return vec3(0.);// the curve works on brightness, so strong colours stay colours
 float k=l*(1.+l*.055)/(1.+l*.86);vec3 r=c/l*k;float w=smoothstep(.72,1.12,k);return mix(min(r,vec3(1.)),vec3(min(k,1.)),w*.72);}
void main(){vec2 u=gl_FragCoord.xy/uRes;vec3 c=texture(uS,u).rgb;
 float d=uDof*(smoothstep(uHor-.16,.0,u.y)*.85+smoothstep(uHor+.02,uHor+.09,u.y)*.0);c=mix(c,texture(uSoftS,u).rgb,sat(d));
 if(uMistOn>.5){vec4 m=texture(uMist,u);c=c*(1.-sat(m.a)*.55)+m.rgb;}
 c+=texture(uB,u).rgb*uGlow;vec2 v=u-.5;c*=1.-dot(v,v)*.62;c=tone(c)*uFade;c=pow(max(c,0.),vec3(1./2.2));
 float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+mod(floor(uTime*60.),64.)*5.588,vec2(.06711056,.00583715))));o=vec4(c+(n-.5)/255.*1.4,1.);}`

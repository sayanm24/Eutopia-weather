// GLSL for the water show. Every drop and every column is the same water: it left a nozzle at some moment and has fallen
// freely since. The moment it left is looked up in the history of that nozzle, so nothing needs to be stored per drop.
import { FALL, G, JETS, LEDGE, VALVES } from './director.js'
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
 float m=max(s.r,max(s.g,s.b)),g=dot(s,vec3(.33));return max(vec3(0.),mix(vec3(g),s,1.32))*(1./(1.+m*.30));}
vec3 lampAt(vec2 p){vec2 q=p;for(int i=0;i<3;i++){float f=float(i);q+=.34*vec2(sin(q.y*1.3+uTime*.21+f*2.1),cos(q.x*1.1-uTime*.17+f*1.3));}return lampRaw(q,1.);}
`
/* The world around the pool. The sky is live; the town, the rock and the speaker wall were rendered with ray tracing and real
   scanned surfaces (public/water/plates). They stand in the scene as a plane, so they shift with the camera, are lit by the
   lamps and mirror in the water. A picture costs one read per pixel: lighter for a weak phone than drawing it with noise. */
const SKY = `uniform vec3 uSkyA,uSkyB,uMoon;uniform float uCover,uStars;
uniform sampler2D uPA,uPB;uniform vec4 uPR;uniform float uPZ,uPOn,uLod,uPar;uniform int uKind;uniform vec4 uEq[2],uCone[2],uBeam[8];uniform vec3 uWet;
vec3 night(vec3 d){float y=max(d.y,0.);vec3 c=mix(uSkyB,uSkyA,pow(sat(y*1.9),.55));
 vec2 q=d.xz/(y+.12);float cl=tn(q*.9+uTime*.01)*.6+tn(q*2.1-uTime*.013)*.3+tn(q*4.3)*.1;cl=smoothstep(1.-uCover*.95,1.35-uCover*.6,cl+.18);
 c=mix(c,uSkyB*1.5+uMoon*.02,cl*.55*smoothstep(0.,.2,y));
 vec3 md=normalize(vec3(uMoon.xy,-1.));float m=dot(d,md);float disc=smoothstep(.99990,.99994,m);if(disc>0.)disc*=.62+.5*tn(d.xy*190.);
 c+=vec3(.8,.88,1.)*uMoon.z*(disc*1.1*(1.-cl*.8)+pow(sat(m),700.)*.07+pow(sat(m),40.)*.008);
 vec2 sg=vec2(atan(d.x,-d.z)*70.,y*80.);float s=H2(sg);vec2 sf=fract(sg)-.5;c+=vec3(.8,.9,1.)*step(.985,s)*smoothstep(.22,.0,length(sf))*uStars*(1.-cl)*smoothstep(.05,.3,y)*(.5+.5*sin(uTime*(1.+s*3.)+s*90.))*.7;return c;}
vec3 dec(vec3 c){return c/(1.02-c);}
vec3 led(float x){vec3 L=lampRaw(vec2(x*.55,-1.2),1.5);return L/(max(L.r,max(L.g,L.b))+.02);}
float flowNear(float x){return max(smoothstep(1.9,1.4,abs(x)),max(smoothstep(.6,.3,abs(x+2.55)),smoothstep(.6,.3,abs(x-2.75))));}
vec2 onPlate(vec2 X){float u=(X.x-uPR.x)/(uPR.y-uPR.x);return vec2(abs(mod(u+1.,2.)-1.),1.-sat((X.y-uPR.z)/(uPR.w-uPR.z)));}
// Stage lights: a beam is seen from where the ray passes closest to it, so it stands in the room, also in the mirror of the water.
vec3 beams(vec3 ro,vec3 rd,float far){vec3 c=vec3(0.);for(int i=0;i<8;i++){float I=uBeam[i].w;if(I<.02)continue;vec3 S=uBeam[i].xyz,D=vec3(uLP[i].x,0.,uLP[i].y)-S;float l=length(D);D/=l;vec3 w=ro-S;float b=dot(rd,D),d=dot(rd,w),e=dot(D,w),q=max(1.-b*b,.03);
  float a=clamp((b*e-d)/q,0.,far),t=clamp(e+b*a,0.,l);vec3 v=w+rd*a-D*t;float R=.05+t*.050;float g=exp(-dot(v,v)/(R*R)*2.2);c+=uLC[i]*I*g*.066/(R*sqrt(q))*(.30+.70*exp(-t*.17));
  if(-d<far&&d<0.){vec3 h=w-rd*d;float z=dot(h,h);c+=(uLC[i]*.8+.2)*I*(exp(-z*150.)*7.+exp(-z*9.)*.10);}}
 return c*(.72+.5*tn(vec2(rd.x*7.+uTime*.12,rd.y*5.-uTime*.2)));}
vec3 bg(vec3 ro,vec3 rd,float blur){if(uPOn<.01||rd.z>-.02)return night(rd);
 vec2 X=ro.xy+rd.xy*(uPZ-ro.z)/rd.z;vec2 uv=onPlate(X);float lod=uLod+blur;vec3 c;float al;
 if(uKind==2){X.x=uPR.x+uv.x*(uPR.y-uPR.x);
  // Speakers: the cones really move (the picture of a cone is pushed towards us), light rings and meters follow the song.
  float cl=floor(X.x/1.5+.5),row=floor((X.y-.35)/1.3);vec2 ce=vec2(cl*1.5,.995+row*1.3+.05);vec2 q=X-ce;float r=length(q);
  int b=int(mod(abs(cl)*3.+(cl<0.?5.:0.),8.));float lv=uEq[b/4][b%4],bass=uEq[0].x;float ex=mix(uCone[b/4][b%4],uCone[0].x,row<1.5?.8:.35)*step(.35,X.y),rim=smoothstep(.13,.0,abs(r-.40));float pump=ex*(1.-smoothstep(.27,.45,r));
  // the cone is thrown out by the stroke, springs back past its rest and settles; the whole box trembles with it
  q+=vec2(sin(uTime*71.+cl*2.),cos(uTime*83.+row*3.))*.0065*abs(uCone[0].x);uv=onPlate(ce+q*(1.-pump*.30));vec4 A=textureLod(uPA,uv,lod);vec3 B=dec(textureLod(uPB,uv,lod).rgb);al=A.a;vec3 L=led(X.x);
  float up=(X.y-.35)/1.3;float meter=smoothstep(.3,-.3,up-lv*5.4),ring=.05+.95*sat(lv*1.25+bass*.35-.06*row);
  c=dec(A.rgb);c=c*(.40+c*1.1)*(1.+pump*1.7)*(1.-.55*max(ex,0.)*rim)+(L+.1)*max(ex,0.)*exp(-dot(q-vec2(-.09,.12),q-vec2(-.09,.12))*46.)*.26+(L*.75+.25)*sat(dec(A.rgb)*3.+.015)*step(r,.42)*step(.35,X.y)*(.16+1.5*max(pump,0.))*(.35+bass)+(L+.08)*(B.r*ring*ring*2.6+B.g*meter*(.25+lv)*2.4+B.b*uPar*1.5);c=mix(c,L*.06*(.2+bass)+uSkyB,.06);
  c=mix(night(rd),c,al*uPOn);
  // Far rain, seen as a veil of streaks in the stage light; how fast it runs and how dense it is are the song's.
  if(uWet.y>.02){float sx=X.x+X.y*uWet.z,v=tn(vec2(sx*8.,X.y*.42+uWet.x*.42))*.6+tn(vec2(sx*21.,X.y*.7+uWet.x*.7+7.))*.4;c+=(L*.10+vec3(.010,.013,.018))*smoothstep(.62-.18*uWet.y,.86,v)*uWet.y*1.3;}
  c+=beams(ro,rd,1e3);
  return c;}
 vec4 A=textureLod(uPA,uv,lod);al=A.a*smoothstep(uPR.w,uPR.w*.9,X.y)*uPOn;c=dec(A.rgb);
 if(uKind==1){vec3 B=dec(textureLod(uPB,uv,lod).rgb);vec3 L=lampRaw(vec2(X.x,.2),1.7);L=mix(L,tintAt(X.x,uNow-fallT(3.7-X.y,.4))*1.2,.6*smoothstep(4.6,3.2,X.y));L=mix(L,vec3(dot(L,vec3(.33))),.22);c=c*.80+B*L*1.15*(.16+1.1*exp(-X.y*.55));float wet=flowNear(X.x);c*=1.-.45*wet;c=mix(c,L*.05+uSkyB*1.2,.05+.16*exp(-X.y*1.3));}
 else c+=lampRaw(vec2(X.x*.16,-1.),2.)*.020*exp(-X.y*.16);
 return al>.997?c:mix(night(rd),c,al);}
`
/* Water that left nozzle j at time te: where from, how fast, and was there any? */
const FLIGHT = `uniform sampler2D uHist;uniform float uNow;uniform vec3 uWind;uniform mat4 uVP;uniform float uFlip;uniform vec3 uCam;
bool leave(int j,float te,out vec3 p,out vec3 v,out float on,out float rad){float s=te*60.;if(te<=0.||uNow-te>4.1){on=0.;return false;}
 float f=floor(s);int a=int(mod(f,${HIST}.)),b=int(mod(f+1.,${HIST}.));float k=s-f;if((f+1.)/60.>uNow)b=a;
 vec4 A=texelFetch(uHist,ivec2(a,j*2),0),B=texelFetch(uHist,ivec2(a,j*2+1),0),C=texelFetch(uHist,ivec2(b,j*2),0),D=texelFetch(uHist,ivec2(b,j*2+1),0);
 on=B.y;rad=B.z;p=vec3(A.x,0.,A.y);bool same=distance(A.xy,C.xy)<.01&&D.y>0.&&abs(D.z-B.z)<.01;v=same?mix(vec3(A.z,A.w,B.x),vec3(C.z,C.w,D.x),k):vec3(A.z,A.w,B.x);float gs=te*7.+float(j)*13.7,g0=floor(gs),gk=smoothstep(0.,1.,gs-g0);v*=1.-.15*mix(H1(g0),H1(g0+1.),gk);return on>.001;}
// Small drops are slowed by the air (k) and carried by the wind; big ones hardly notice either.
vec3 fly(vec3 p,vec3 v,float k,float t){float e=(1.-exp(-k*t))/k;vec3 w=uWind*(1.-exp(-k*t*.8));return p+vec3(v.x*e+w.x*(t-e),(v.y+GR/k)*e-GR*t/k,v.z*e+w.z*(t-e));}
vec3 speed(vec3 v,float k,float t){float e=exp(-k*t);return vec3(mix(uWind.x,v.x,e),(v.y+GR/k)*e-GR/k,mix(uWind.z,v.z,e));}
float landAt(float y0,float vy,float k){float t=(vy+sqrt(max(0.,vy*vy+2.*GR*y0)))/GR;for(int i=0;i<3;i++){float e=exp(-k*t);float y=y0+(vy+GR/k)*(1.-e)/k-GR*t/k,d=(vy+GR/k)*e-GR/k;t-=y/min(d,-.2);}return max(t,.02);}
`
/* Shelves in the rock: x, half width, height. The same numbers built the rendered cliff.
   flow(): how much water left the lip at x at that moment. fallT(): seconds to fall h, starting with speed v, at the song's pace. */
const LEDGES = `uniform sampler2D uTint;const float FALL=${FALL.toFixed(2)};const vec4 LEDGE[5]=vec4[5](${LEDGE.map((l) => `vec4(${l.map((v) => v.toFixed(3)).join(',')},0.)`).join(',')});
uniform float uPace;float fallT(float h,float v){return(-v+sqrt(v*v+2.*GR*max(h,0.)))/(GR*uPace);}
float flow(float x,float te){if(te<=0.||abs(x)>FALL)return 0.;float X=(x/FALL*.5+.5)*${VALVES}.-.5;int c=int(mod(floor(te*60.),${HIST}.)),i=int(floor(X));return mix(texelFetch(uValve,ivec2(c,clamp(i,0,${VALVES - 1})),0).r,texelFetch(uValve,ivec2(c,clamp(i+1,0,${VALVES - 1})),0).r,fract(X));}
// The colour the water was given when it left the lip.
vec3 tintAt(float x,float te){float X=sat(x/FALL*.5+.5)*7.;int c=int(mod(floor(max(te,0.)*60.),${HIST}.)),i=int(X);vec3 v=mix(texelFetch(uTint,ivec2(c,i),0).rgb,texelFetch(uTint,ivec2(c,min(i+1,7)),0).rgb,fract(X));return v*v*1.3;}`
/* All drops. uMode 0 flowing jets · 1 thrown jets and crowns (event list) · 2 rain · 3 curtain. */
const DROPS = `uniform int uMode,uPer;uniform sampler2D uEvent,uValve;uniform float uHigh,uBody,uOver;
${LEDGES}
float wetRow(int c,int row,float u){float X=sat(u*.5+.5)*15.;int i=int(X);return mix(texelFetch(uValve,ivec2(c,row+i),0).r,texelFetch(uValve,ivec2(c,row+min(i+1,15)),0).r,fract(X));}
struct Drop{vec3 p,v;float r,a,land,mist,age,k,te;vec2 at;};
bool drop(int id,out Drop d){float n=float(id);float r1=H1(n+.5),r2=H1(n*1.7+9.),r3=H1(n*2.3+31.),r4=H1(n*3.1+77.),r5=H1(n*4.7+5.);
 vec3 p,v;float on,rad,age,life;d.mist=step(.86,r4);d.a=1.;
 float th=r2*6.2831853,sp=pow(r3,1.5)*1.25;vec3 J=vec3(cos(th)*sp,(r5-.5)*1.1,sin(th)*sp);
 if(uMode==0){int j=id%${JETS};life=3.9;age=mod(uNow+r1*life,life);float te=uNow-age;if(!leave(j,te,p,v,on,rad))return false;if(r2*.999>on)return false;
  float s=(mix(.034,.125,d.mist)+.06*r5*r5)*uBody;v+=J*length(v)*s;v.y*=1.-.26*sp*sp*r5-.17*r2*r2;p.xz+=J.xz*.05*rad;d.k=mix(.05,.16,r5)+d.mist*.75;d.r=mix(.0027,.0092,r5*r5*r5)*mix(1.,.55,d.mist);}
 else if(uMode==1){int e=id/uPer;vec4 A=texelFetch(uEvent,ivec2(0,e),0),B=texelFetch(uEvent,ivec2(1,e),0),C=texelFetch(uEvent,ivec2(2,e),0);
  float te=A.w+r1*C.x;age=uNow-te;if(age<0.||age>4.5||A.w<=0.)return false;p=vec3(A.x,A.z,A.y);v=B.xyz;
  if(B.w<.5){float q=r1;v*=1.-.3*q*q;v+=J*length(v)*C.y*uBody*mix(.8,2.1,d.mist);v.y*=1.-.34*sp*sp*r5-.05*r4;p.xz+=J.xz*.06*C.z;d.k=mix(.03,.12,r5)+d.mist*.7;d.r=mix(.0030,.0108,r5*r5*r5)*mix(1.,.5,d.mist)*mix(.85,1.15,C.z*.6);}
  else{float ring=C.y;float a=th;float sp2=B.y*(.55+.6*r5)*(1.+.22*sin(a*floor(9.+C.w*7.)+C.w*40.));v=vec3(cos(a)*sp2*.52,sp2,sin(a)*sp2*.52)+vec3(B.x,0.,B.z)*.12;p.xz+=vec2(cos(a),sin(a))*ring;d.k=.12+d.mist*.8;d.r=mix(.0024,.0080,r5*r5*r5)*C.z*mix(1.,.5,d.mist);}}
 // Rain falls at a steady speed along the slant and the bend it was given. Rows of the table: 0 thickness, 16 slant, 32 bend (across), 48 speed, 64 size, 80 share that slides the other way.
 else if(uMode==2){life=3.7;float cyc=floor((uNow+r1*life)/life);age=mod(uNow+r1*life,life);float te=uNow-age;if(te<=0.)return false;int c=int(mod(floor(te*60.),${HIST}.));
  float a=H1(n+cyc*17.),b=H1(n*1.3+cyc*29.),u=a*2.-1.;if(r5>wetRow(c,0,u))return false;
  float V=texelFetch(uValve,ivec2(c,56),0).r*18.*(.88+.24*r4),big=texelFetch(uValve,ivec2(c,72),0).r,sl=(wetRow(c,16,u)-.5)*1.6,cv=(wetRow(c,32,u)-.5)*1.6;if(H1(n*2.9+cyc*7.)<texelFetch(uValve,ivec2(c,88),0).r){sl=-sl;cv=-cv;}sl+=(r3-.5)*.05;
  float z=mix(-HP.y*.93,HP.y*.62,b*b*.35+b*.65),y0=clamp(uCam.y+(uCam.z-z)*uOver+.35,2.,11.),T=y0/max(V,.5);d.mist=0.;d.r=mix(.0026,.0052,big)+mix(.0020,.0062,big)*r2*r2*r2;d.k=.1;d.at=vec2(u*HP.x*.8,z);d.land=age-T;d.age=age/T;
  if(age<T){float q=age/T;d.p=vec3(d.at.x-y0*(sl-(sl-cv)*q-cv*q*q),y0*(1.-q),z);d.v=vec3(V*(sl+cv*(2.*q-1.)),-V,0.);return true;}
  // a small crown jumps up inside the first ring, only from the bigger drops
  float q=age-T,up=(.35+.6*r3)*(.5+.6*big)*min(1.25,.45+V*.06);if(r4>.10+.30*big)return false;vec3 w=vec3(cos(th)*up*.45,up,sin(th)*up*.45);if(q>2.*w.y/GR)return false;d.p=vec3(d.at.x,0.,z)+w*q-vec3(0.,.5*GR*q*q,0.);d.v=w-vec3(0.,GR*q,0.);d.r*=.55;return true;}
 else{life=3.;float per=1.5+.9*r2;age=mod(uNow+r2*per*3.1+r3*per,per);float te=uNow-age;if(te<=0.)return false;float w;
  if(r4<.42){float u=r1*2.-1.;p=vec3(u*FALL,uHigh,.03);d.te=te;w=flow(p.x,te);if(w<.12+r5*.5)return false;v=vec3(J.x*.10,-.35-.3*r3,.12+.5*r3*r3+J.z*.12);d.k=.08+.6*step(.6,r5);d.r=mix(.003,.0095,r5*r5*r5);}
  // Water that meets a shelf of rock is thrown out from it; what reaches the foot throws the pool up.
  else if(r4<.72){int i=int(r1*4.999);vec4 S=LEDGE[i];float x=S.x+(r2*2.-1.)*S.y*.95;d.te=te-fallT(uHigh-S.z,.4);w=flow(x,d.te);if(w<.15+r5*.45)return false;p=vec3(x,S.z+.03,.10);float e=.5+.5*w;v=vec3(J.x*1.1+(x-S.x)/S.y*.55,(.25+1.35*r3*r3)*e,(.25+1.0*abs(J.z))*e);d.k=.18+.8*step(.5,r5);d.mist=step(.7,r5);d.r=mix(.0028,.0085,r3*r3*r3);}
  else{float x=(r1*2.-1.)*3.3;d.te=te-fallT(uHigh,.4);w=flow(x,d.te);if(w<.12+r5*.4)return false;p=vec3(x,.02,.06);v=vec3(J.x*.8,(.5+2.*r3*r3)*(.45+.65*w),.15+.95*abs(J.z));d.k=.2+.7*step(.5,r5);d.mist=step(.55,r5);d.r=mix(.003,.0095,r3*r3*r3);}}
 float T=landAt(p.y,v.y,d.k);vec3 l=fly(p,v,d.k,T);d.at=l.xz;d.land=age-T;d.age=age/T;
 if(age<T){d.p=fly(p,v,d.k,age);d.v=speed(v,d.k,age);}
 else{float q=age-T;float up=(.55+.9*r3)*min(1.6,abs(speed(v,d.k,T).y)*.24);vec3 w=vec3(cos(th)*up*.55,up,sin(th)*up*.55);float E=2.*w.y/GR;if(q>E||r4>.62)return false;d.p=l+w*q-vec3(0.,.5*GR*q*q,0.);d.v=w-vec3(0.,GR*q,0.);d.r*=.62;d.a=1.-q/E*.4;}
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
 float up=(.46*exp(-h*.40)+.17)*(d.land>0.?.8:1.);vec3 col=mix(L,near,.35);col=mix(col,vec3(dot(col,vec3(.33))),.10)*up;if(uMode==2)col=lampRaw(vec2(p.x,p.z*.5-.6),1.5)*(.30+.45*exp(-h*.5))+vec3(.034,.043,.058);if(uMode==3)col=mix(col*.7,tintAt(d.at.x,d.te)*(.42+.55*exp(-h*.4)),.65)+vec3(.030,.038,.052);
 if(uSoft==1){float R=(uMode==3?.30+.34*H1(float(gl_InstanceID)*1.9):.16+.2*H1(float(gl_InstanceID)*1.9))*uPx/A.w;gl_Position=vec4(a+c*R/asp,.0,1.);vC=vec4(col,sat(d.age*1.6)*(d.land>0.?.3:1.));vN=vec3(0.);vS=0.;return;}
 float R=r*1.35;vec2 n=vec2(-dir.y,dir.x);vec2 o=(dir*c.y*(R+len*.5)+n*c.x*R)/asp-dir*len*.5/asp;gl_Position=vec4(a+o,0.,1.);
 float hidden=mix(.12,1.,smoothstep(.04,.34,d.age));// close to the nozzle the water is still one body
 float tw=H1(float(gl_InstanceID)*5.1);float spark=pow(sat(sin(uTime*(9.+tw*14.)+tw*70.)),24.)*step(.93,tw)*big*.14;
 vC=vec4(col,fade*d.a*hidden*mix(1.,.5,d.mist));vN=vec3(dir,len/(R+1e-5));vS=spark;}
`
export const DROP_FS = HEAD + `uniform int uSoft;uniform vec3 uKey;in vec2 q;in vec4 vC;in vec3 vN;flat in float vS;out vec4 o;
void main(){if(uSoft==1){float g=exp(-dot(q,q)*3.2)-.04;if(g<=0.)discard;o=vec4(vC.rgb*g*.0062*vC.a,g*.0030*vC.a);return;}
 float e=1.+vN.z*.5;vec2 p=vec2(q.x,q.y*e);p.y=sign(p.y)*max(0.,abs(p.y)-(e-1.));float r2=dot(p,p);if(r2>1.)discard;float z=sqrt(1.-r2);
 // The lamp stands below, so its light is gathered in the upper half of a drop; the rim bends in the sky.
 vec2 w=vN.xy*q.y+vec2(-vN.y,vN.x)*q.x;float lens=.45+.95*smoothstep(-.6,.9,w.y)*z;float rim=pow(1.-z,2.4);float hi=smoothstep(.55,.0,length(p-vec2(-.32,.38)));
 float a=smoothstep(1.,mix(.72,.30,sat(vN.z*.12)),r2)*vC.a;vec3 c=vC.rgb*(lens*1.45+rim*.9)+uKey*(rim*.10+hi*.34)+(vC.rgb*1.6+max(vC.r,max(vC.g,vC.b))*1.5+uKey*1.5)*vS*(hi+.25)*5.;
 o=vec4(c*a,a*.38);}
`
/* ── The same drops, met by the pool: only those that land in this very step leave a mark ── */
export const HIT_VS = HEAD + FLIGHT + DROPS + `uniform float uStep,uTex,uGain;out float vP;
void main(){Drop d;d.land=0.;d.at=vec2(0.);d.r=.01;drop(gl_VertexID,d);
 if(d.land<=0.||d.land>uStep||d.at!=d.at){${OUT}vP=0.;return;}
 vec2 u=d.at/HP;if(abs(u.x)>.99||abs(u.y)>.99){${OUT}vP=0.;return;}gl_Position=vec4(u,0.,1.);gl_PointSize=clamp((.05+d.r*3.2)*uTex,1.5,9.);vP=uGain*(d.r/.02)*(d.r/.02)*(uMode==2?2.2:uMode==3?.8:1.);}
`
export const HIT_FS = HEAD + `in float vP;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float g=exp(-dot(q,q)*3.);o=vec4(0.,-vP*g,abs(vP)*g*2.6,0.);}`

/* ── The circle a drop leaves: a short train of waves that runs out from where the drop came down, wider and flatter with time.
   r g = slope of the water · b = how steep it is there. ── */
export const RING_VS = HEAD + FLIGHT + DROPS + `uniform float uFine2;out vec2 q;flat out vec4 vR;
void main(){Drop d;d.land=0.;d.at=vec2(0.);d.r=.006;d.mist=0.;drop(gl_InstanceID,d);float n=float(gl_InstanceID);float s=clamp(d.r/.0085,.35,1.7),life=mix(.75,1.45,min(s,1.2)/1.2)*(.8+.4*H1(n+2.));
 vec2 u=d.at/HP;if(d.land<=0.||d.land>life||d.at!=d.at||abs(u.x)>.99||abs(u.y)>.99){${OUT}q=vec2(0.);vR=vec4(0.);return;}
 float t=d.land,R=.02+(.50+.16*s)*t*(1.-.20*t),L=max(.060+.040*s+.050*t,uFine2*3.6),size=R+L*1.5;vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;q=c*size;
 float k=t/life;vR=vec4(R,L,s*(uMode==2?1.:.5)*smoothstep(0.,.05,t)*(1.-k)*sqrt(1.-k)/(1.+R*1.3),size);gl_Position=vec4((d.at+q)/HP,0.,1.);}
`
export const RING_FS = HEAD + `in vec2 q;flat in vec4 vR;out vec4 o;
void main(){float r=length(q);if(r>vR.w)discard;float x=(r-vR.x)/vR.y;float env=exp(-x*x*(x>0.?2.6:.42))*smoothstep(0.,vR.y*.5,r);float g=cos(x*6.2832)*env*vR.z;o=vec4(q/max(r,1e-4)*g,abs(g),0.);}`

/* ── The foot of the waterfall. What left the lip a second ago comes down along this line: every surge drives the pool down there and
   sends a wave out across it, steady water keeps it swelling, and where nothing falls the pool lies still. ── */
export const FOOT_FS = HEAD + TEXTURE_NOISE + `uniform sampler2D uValve;uniform float uNow,uHigh,uStep;${LEDGES}out vec4 o;
void main(){vec2 p=(gl_FragCoord.xy/uRes*2.-1.)*HP;if(abs(p.x)>FALL+.3||p.y<-.5||p.y>.9){o=vec4(0.);return;}
 float T=fallT(uHigh,.4),te=uNow-T;float w=flow(p.x,te),w0=flow(p.x,te-.10);float line=exp(-pow((p.y-.14)/.17,2.));
 float swell=sin(uNow*8.6+tn(vec2(p.x*.55,uNow*.16))*9.)*.6+sin(uNow*13.7+tn(vec2(p.x*1.3+7.,uNow*.23))*11.)*.4;
 float boil=tn(vec2(p.x*7.,uNow*9.+p.y*5.))-.5;
 float v=-(w-w0)*.13+w*sqrt(w)*swell*.030+w*boil*.02;o=vec4(0.,v*line,w*exp(-pow((p.y-.16)/.22,2.))*(.05+.22*boil*boil*4.),0.);}`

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
 if(ok){float f=${(1 / 60).toFixed(5)};vec3 J=vec3(cos(th),(H1(n+3.)-.5)*.6,sin(th))*(s==0?0.:sp);v+=J*length(v);v.y*=1.-.20*H1(n+9.)*float(min(s,1));}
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
 float fade=1.-smoothstep(.42,1.02,vM.x+(n-.5)*.35);float al=body*fade*smoothstep(.0,.25,vC.a)*mix(.92,.6,br);if(al<.004)discard;
 vec3 N=normalize(vec3(x+(b-.5)*.8,(a-.5)*.9,z+.12));float F=.04+.96*pow(1.-sat(N.z),3.);
 // Light climbs inside the column and leaks out where the surface is rough; edges pick up the night.
 float core=.16+.62*pow(z,1.5)*(.35+1.3*a*a);float thread=pow(sat(1.-abs(2.*b-1.)),5.)*(.3+.9*c);float s1=pow(sat(dot(N,normalize(vec3(-.55,.5,.66)))),46.),s2=pow(sat(dot(N,normalize(vec3(.7,-.2,.68)))),30.);
 float hot=exp(-vM.x*5.);float pk=max(vC.r,max(vC.g,vC.b));
 vec3 lc=mix(vC.rgb,vec3(dot(vC.rgb,vec3(.33))),.10);vec3 col=lc*(core+thread*1.5+F*.55+hot*.8)+(vC.rgb*.7+pk*.3)*(s1*3.+thread*b*1.+hot*.25*z)+uKey*(s1*2.2+s2*.8+F*.3);
 float alpha=mix(.80,.46,br);o=vec4(col*al,al*alpha);}
`
/* ── Mist: thrown off by the drops, then carried by the wind and its own small eddies ── */
export const MIST_FS = HEAD + TEXTURE_NOISE + `uniform sampler2D uM;uniform vec2 uMove;uniform float uKeep;out vec4 o;
void main(){vec2 u=gl_FragCoord.xy/uRes;vec2 p=u*vec2(uRes.x/uRes.y,1.)*5.;float e=.05;float t=uTime*.35;
 #define PSI(a) (tn((a)+vec2(0.,t))*.65+tn((a)*2.3-vec2(t,0.))*.35)
 float a=PSI(p+vec2(0.,e)),b=PSI(p-vec2(0.,e)),c=PSI(p+vec2(e,0.)),d=PSI(p-vec2(e,0.));vec2 v=vec2(a-b,(d-c)*.4)/(2.*e)*.0009+uMove;
 vec4 m=texture(uM,u-v)*uKeep;vec2 s=1./uRes;m=mix(m,(texture(uM,u-v+vec2(s.x,0.))+texture(uM,u-v-vec2(s.x,0.))+texture(uM,u-v+vec2(0.,s.y))+texture(uM,u-v-vec2(0.,s.y)))*.25*uKeep,.35);o=max(m-1e-4,0.);}`

/* ── Everything behind the jets: sky, far bank and the pool with what it reflects and what shines in it ── */
export const POOL_FS = HEAD + TEXTURE_NOISE + LAMPS + `uniform sampler2D uValve;uniform float uNow;${LEDGES}` + SKY + `uniform sampler2D uW,uRefl,uRing;uniform vec3 uCam,uF,uR,uU;uniform vec2 uTan;uniform vec2 uTexel;uniform float uDeep,uWindy,uFine,uBack,uRingK,uWaveK;out vec4 o;
vec2 slope(vec2 u,float w){vec2 e=uTexel*w;float l=texture(uW,u-vec2(e.x,0.)).r,r=texture(uW,u+vec2(e.x,0.)).r,d=texture(uW,u-vec2(0.,e.y)).r,t=texture(uW,u+vec2(0.,e.y)).r;return vec2(r-l,t-d)/(4.*HP*e);}
float ripple(vec2 p){return tn(p*2.3+vec2(uTime*.23,uTime*.11))*.55+tn(p*5.1-vec2(uTime*.31,-uTime*.2))*.3+tn(p*11.+vec2(-uTime*.5,uTime*.42))*.15;}
float caustic(vec2 p){p+=.18*vec2(tn(p*2.+uTime*.3),tn(p*2.+9.-uTime*.26));float a=1.-abs(2.*tn(p*2.6+vec2(uTime*.22,0.))-1.),b=1.-abs(2.*tn(p*3.4-vec2(.3,uTime*.25))-1.);return pow(sat(min(a,b)*1.12),5.)*2.6;}
void main(){vec2 s=gl_FragCoord.xy/uRes;vec2 n=(s*2.-1.)*uTan;vec3 d=normalize(uF+uR*n.x+uU*n.y);
 float t=d.y<-.0005?-uCam.y/d.y:1e4;vec3 P=uCam+d*t;
 if(t>400.||P.z<uBack){o=vec4(max(bg(uCam,d,0.),0.),1.);return;}
 float ins=smoothstep(HP.y,HP.y-1.2,-P.z)*smoothstep(HP.x,HP.x-1.,abs(P.x));
 vec2 u=P.xz/(2.*HP)+.5;float dist=t;float w=1.+dist*.05;vec2 g=slope(u,w)*ins;g/=1.+length(g)*7.5;vec3 rg=texture(uRing,u).rgb*ins;rg/=1.+length(rg.xy)*.55;rg*=1./(1.+dist*.035);vec2 rs=rg.xy*uRingK;vec2 g_=g+rs;g+=rs*.74;float foam=texture(uW,u).b*ins;float hgt=texture(uW,u).r;
 vec2 e=vec2(.03,0.);float r0=ripple(P.xz);vec2 fine=vec2(ripple(P.xz+e.xy)-r0,ripple(P.xz+e.yx)-r0)/e.x*(.020+.03*uWindy)*uFine;
 float far=1./(1.+dist*dist*.012);vec3 N=normalize(vec3(-(g*1.35+fine*far).x,1.,-(g*1.35+fine*far).y));
 float cosv=max(dot(N,-d),.02);float F=.02+.98*pow(1.-cosv,5.);
 vec3 r=reflect(d,N);r.y=abs(r.y)+.002;r.z=min(r.z,-.2);vec3 S=bg(P,r,1.2);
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
 // A ring is a thin bright line because its far slope leans towards us and its near slope towards the lights.
 {vec3 Lr=lampRaw(P.xz,1.8);float m=max(Lr.r,max(Lr.g,Lr.b));float face=-rs.y*.8+rs.x*.35*sign(-P.x)+uWaveK*(.5*g_.y+.2*g_.x*sign(P.x)-.5*rs.y-.2*rs.x*sign(P.x));col+=(Lr*.75+m*.25+uSkyB*3.+.03)*(min(max(face,0.)*1.05,.75)-min(max(-face,0.)*.34,.16));}
 float ft=sat(foam*1.1)*(.45+.75*tn(P.xz*9.+hgt*6.)*tn(P.xz*23.));vec3 fl=mix(lampAt(P.xz),lampRaw(P.xz,1.6),.5)*.62+uSkyB*.6+.006;col=mix(col,fl,sat(ft)*.72);
 vec3 key=normalize(vec3(uMoon.xy,-1.));float sp=pow(sat(dot(r,key)),900.)*uMoon.z*.35;col+=vec3(.85,.92,1.)*sp;
 // Where a beam meets the water: a lit patch, broken up by the waves and the rings of the rain.
 if(uKind==2){for(int i=0;i<8;i++){vec2 v=(P.xz-uLP[i].xy)*vec2(1.,.8);float g=exp(-dot(v,v)*1.3);if(g>.01)col+=uLC[i]*uBeam[i].w*g*(.055+1.5*sat(length(g_)*.9+length(fine)*far*.6)+.16*ca);}col+=beams(uCam,d,t);}
 o=vec4(max(col,0.),1.);}
`
/* ── The waterfall. Every bit of water left the lip at some moment (its flow was written down then) and has fallen freely since,
   so its streaks stretch as it speeds up. Shelves of rock stop it, spread it and let it fall again. ── */
export const CURTAIN_FS = HEAD + TEXTURE_NOISE + LAMPS + `uniform sampler2D uValve;uniform vec3 uCam,uF,uR,uU,uKey;uniform vec2 uTan;uniform float uNow,uHigh,uFlip,uDeepC2;uniform int uLayers;out vec4 o;
${LEDGES}
float f0(int i){return float(i)*7.3;}
vec4 water(vec3 P,float seed,float share){float x=P.x,y=P.y;float lip=uHigh+.16*tn(vec2(x*2.6,seed))+.05*tn(vec2(x*11.,uTime*2.))-.10;if(y>lip||y<0.||abs(x)>FALL)return vec4(0.);
 float T=fallT(lip-y,.4),hit=0.,xs=x+(x-.0)*-.02*T;
 for(int i=0;i<5;i++){vec4 S=LEDGE[i];float below=S.z+(tn(vec2(x*4.3+f0(i),seed))-.5)*.20-(x-S.x)*(x-S.x)*.22-y;float wide=S.y*(1.+.30*sqrt(max(below,0.)));float edge=abs(x-S.x)/wide+(tn(vec2(x*7.+seed,y*2.+uTime*.7))-.5)*.35;if(edge<1.&&below>-.10){float k=smoothstep(1.,.7,edge);hit=max(hit,k*exp(-abs(below-.02)*(below<0.?26.:7.)));if(below>0.){float a=fallT(uHigh-S.z,.4)+.05;T=a+fallT(below,.75);xs=S.x+(x-S.x)/(1.+.30*sqrt(below));}}}
 float te=uNow-T;float w=flow(xs,te)*share;if(w<.02)return vec4(0.);
 xs+=(tn(vec2(x*5.+seed*3.,te*2.2))-.5)*.05*T;float v=.4+GR*T;
 float a=tn(vec2(xs*11.+seed*17.,te*2.6)),b=tn(vec2(xs*31.+seed*5.,te*6.5)),c=tn(vec2(xs*83.+seed,te*15.)),e=tn(vec2(xs*190.+seed*9.,te*34.));
 // the same water gets thinner as it runs faster: veil, ropes, then rags and spray
 float thin=sat(T/1.25);float body=a*.42+b*.32+c*.18+e*.08*(1.+thin);float need=mix(.60,.27,w)+.10*thin-.30*hit;float al=smoothstep(need-.10,need+.24-.08*thin,body);al=mix(al,sat(al*1.25+.12*w),smoothstep(.55,1.,w));
 float comet=smoothstep(.60,.86,tn(vec2(xs*7.+seed*31.,te*5.2)))*w;al=sat(al*(.55+.75*w)+comet*.35*b*2.+hit*.42*w*(.25+b));
 float gx=tn(vec2(xs*31.+.6+seed*5.,te*6.5))-b,gy=tn(vec2(xs*31.+seed*5.,te*6.5+.6))-b;vec3 N=normalize(vec3(-gx*1.8,gy*.7,.8));
 vec3 L=mix(lampAt(vec2(x,.35)),lampRaw(vec2(x+N.x*1.2,.1),1.4),.55);L=mix(L,vec3(dot(L,vec3(.33))),.16);vec3 K=tintAt(xs,te);L=mix(L*.55,K*1.25,.74);float up=1.15*exp(-y*.36)+.26;
 float white=.34+1.75*body*body+.9*hit+.7*comet;float moon=sat(dot(N,normalize(vec3(-.55,.62,.55))));
 float pure=sat(smoothstep(.50,.78,body)*.55+hit*.45+comet*.5);L=mix(L,vec3(max(L.r,max(L.g,L.b)))*vec3(.90,.95,1.),pure*mix(.74,.26,uDeepC2));L*=mix(1.,1.18,uDeepC2);vec3 col=L*up*mix(.22,1.,smoothstep(.34,.66,body))*white*(.7+.6*c)+uKey*(.16+.62*moon*moon)*white*mix(1.,.42,uDeepC2)+L*pow(moon,12.)*.35;
 al*=smoothstep(lip,lip-.05,y)*smoothstep(0.,.05,y)*.25+.75*smoothstep(lip,lip-.02,y);return vec4(col,al*mix(.90,.62,thin));}
void main(){vec2 s=gl_FragCoord.xy/uRes;vec2 n=(s*2.-1.)*uTan;vec3 d=normalize(uF+uR*n.x+uU*n.y);vec4 A=vec4(0.);
 for(int i=0;i<uLayers;i++){float f=float(i);vec3 P=uCam+d*((.16-f*.17-uCam.z)/d.z);P.y*=uFlip;vec4 w=water(P,f+1.,f<.5?.86:1.05);w.a*=f<.5?.62:1.;A+=vec4(w.rgb*w.a,w.a)*(1.-A.a);if(A.a>.97)break;}
 if(A.a<.004)discard;o=A;}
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

import { HEAD } from './common.js'

// ── Volumetric clouds at reduced size. Each frame shoots slightly different rays and folds them into the last
//    result, so a full-quality cloud builds up over several frames. rgb = light, a = how much sky shows through. ──
export const CLOUDS = (steps, light) => HEAD + `
#define STEPS ${steps}
#define LSTEPS ${light}
uniform sampler3D uN3;uniform sampler2D uLut,uHist;
uniform vec3 uL,uLCol,uAmb;uniform float uCover,uDense,uFrame,uKeep,uNight,uHaze,uStorm;uniform vec2 uWindOff;uniform vec3 uFlash;
out vec4 o;
const float H0=1.35,H1=4.1;
float hg(float c,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
float dens(vec3 p,float lod,bool fine){
 float top=mix(.62,1.,uCover);float h=(p.y-H0)/((H1-H0)*top);if(h<0.||h>1.)return 0.;
 vec3 q=p*.17;q.xz+=uWindOff;q.x+=h*.05*sign(uWindOff.x+.001);
 vec4 n=textureLod(uN3,q,lod);
 float broad=textureLod(uN3,vec3(p.xz*.019+uWindOff*.4,.37),0.).b;
 float c=sat(uCover*1.02+(broad-.5)*mix(1.05,.1,smoothstep(.7,1.,uCover)));
 float sh=smoothstep(0.,.1,h)*(1.-smoothstep(mix(.25,.62,c),1.,h));
 float d=remap(n.r*mix(.62,1.,sh),1.-c*mix(.82,1.3,smoothstep(.72,1.,uCover)),1.,0.,1.)*sh;
 if(d<=0.)return 0.;
 if(fine){vec3 e=p*.86;e.xz+=uWindOff*3.2;float w=textureLod(uN3,e,lod).g;d=remap(d,(1.-w)*.52*(1.-d*.6),1.,0.,1.);}
 return d*mix(8.5,15.,uDense)*mix(.75,1.3,h);}
void main(){vec2 uv=gl_FragCoord.xy/uRes;
 float j=fract(ign(gl_FragCoord.xy)+uFrame*.61803399);
 vec2 jit=(vec2(fract(uFrame*.7548777),fract(uFrame*.5698403))-.5)/uRes;
 vec3 v=rayDir(uv+jit);vec4 hist=texture(uHist,uv);
 if(v.y<.012){o=vec4(0.,0.,0.,1.);return;}
 float R=900.;// gentle curvature so the deck meets the horizon
 float y=v.y+.012;float t0=min(H0/y,60.),t1=min(H1/y,78.);
 vec3 T=vec3(1.),S=vec3(0.);float ds=(t1-t0)/float(STEPS),t=t0+ds*j,md=0.,ms=0.;
 float c=dot(v,uL);float ph=min(mix(hg(c,.6),hg(c,-.2),.5)+.1*hg(c,.9),.62);
 vec3 aT=textureLod(uLut,vec2(uv.x,.97),0.).rgb,aH=textureLod(uLut,vec2(uv.x,uHz+.06),0.).rgb;
 vec3 aTop=aT*.72+aH*.13,aBot=aH*.17+aT*.12;
 float grey=mix(1.,.6,uDense);
 // a closed deck still has folds and darker bellies: broad and fine relief on its underside
 vec2 bp=v.xz*t0;float deck=smoothstep(.6,.95,uCover);float fold=textureLod(uN3,vec3(bp*.055+uWindOff*.8,.62),0.).b*.62+textureLod(uN3,vec3(bp*vec2(.13,.17)+uWindOff*1.5,.21),0.).r*.38;
 float belly=mix(1.,mix(.42,1.6,smoothstep(.28,.72,fold)),deck);
 // a low sun reaches deep into fair-weather clouds from the side, so they glow even away from it
 float lowSun=1.+1.1*(1.-smoothstep(.12,.5,uL.y))*(1.-uDense)*(1.-uNight);
 float tr=1.;
 for(int i=0;i<STEPS;i++){if(tr<.02)break;vec3 p=v*t;p.y=y*t;float far=t/70.;float lod=clamp(t*.05,0.,2.);
  float d=dens(p,lod,true);
  if(d>.002){float od=0.,lt=.12;vec3 q=p;for(int k=0;k<LSTEPS;k++){q+=uL*lt;od+=dens(q,lod+1.,k<2)*lt;lt*=1.75;}
   float h=sat((p.y-H0)/(H1-H0));
   // three scattering orders, each softer and dimmer: bright rims, shaded cores, no black undersides
   float b=exp(-od*.95)*ph*2.2+(exp(-od*.36)*.062+exp(-od*.12)*.024)*lowSun;
   float pw=1.-exp(-d*1.6);
   vec3 li=uLCol*b*mix(1.,pw*1.6,.45)*.92;
   li+=(mix(aBot,aTop,h*.8+.2)*mix(.92,.62,d*.06)*grey+uAmb*(.55+.75*h))*belly;
   vec2 fd=dirUv(normalize(p))-uFlash.xy;fd.x*=uAspect;li+=vec3(.75,.82,1.)*uFlash.z*exp(-dot(fd,fd)*26.)*(.2+1.2*(1.-h))*.1;
   float ext=exp(-d*ds*1.0);S+=tr*(1.-ext)*li;md+=tr*(1.-ext)*t;ms+=tr*(1.-ext);tr*=ext;}
  t+=ds;}
 // distance: far clouds sink into the colour of the air
 float dist=ms>0.?md/ms:t0;float air=1.-exp(-dist*mix(.021,.06,uHaze));vec3 sky=textureLod(uLut,vec2(uv.x,max(uv.y,uHz+.01)),0.).rgb+uAmb*.8*mix(1.,belly,.6);
 S=mix(S,sky*(1.-tr),air);float f=smoothstep(.012,.05,v.y);S*=f;tr=mix(1.,tr,f);
 vec4 now=vec4(clamp(S,0.,64.),sat(tr));
 // a broken pixel in the last frame is dropped, not mixed in
 bool good=hist.a>=0.&&hist.a<=1.01&&hist.r>=0.&&hist.r<=65.&&hist.g>=0.&&hist.g<=65.&&hist.b>=0.&&hist.b<=65.;
 o=good?mix(now,hist,uKeep):now;}`

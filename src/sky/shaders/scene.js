import { HEAD, PARTICLES, SMOOTH } from './common.js'

// ── The picture: sky + stars + sun and moon + clouds + relit land + water + fog, in linear light ──
export const SCENE = (q) => HEAD + `
#define REFLECT ${q.reflect ? 1 : 0}
uniform sampler2D uLut,uCloud,uG0,uG1,uSh;uniform sampler3D uN3;
uniform vec3 uSunDir,uMoonDir,uSunCol,uL,uLCol,uFlash,uAmb;uniform vec2 uSun,uMoon,uPar;
uniform float uGap,uSunSize,uMoonSize,uSunUp,uMoonUp,uPhase,uFlip,uNight,uFog,uHaze,uRain,uSnow,uSettle,uWet,uCirrus,uWind,uCover,uLights,uSceneId,uSea,uStarRot,uMist,uDust;
uniform vec4 uBolt[24];uniform float uBoltN,uBoltA;
out vec4 o;
vec3 stars(vec2 uv,vec3 d){vec3 c=vec3(0.);float cr=cos(uStarRot),sr=sin(uStarRot);vec2 p=mat2(cr,-sr,sr,cr)*vec2((uv.x-.5)*uAspect,uv.y-uHz-.2);
 for(int L=0;L<3;L++){float s=L==0?34.:L==1?72.:135.;vec2 g=p*s+float(L)*19.;vec2 i=floor(g),f=fract(g)-.5;vec2 r=h22(i);float m=h21(i+71.);vec2 q=f-(r-.5)*.72;
  float px=s/uRes.y;float mag=pow(m,L==0?16.:L==1?13.:9.)*(L==0?2.4:L==1?1.2:.5);float tw=1.-.38*sat(sin(uTime*(1.1+r.x*2.6)+r.y*40.))*(1.3-d.y);
  float d2=dot(q,q);float k=max(px*px*.7,.0002);vec3 tint=mix(vec3(1.,.82,.66),vec3(.72,.83,1.),r.x);c+=tint*mag*tw*(exp(-d2/k)+(L==0?.0009/(d2+.004)*step(.965,m):0.));}
 // the Milky Way: a tilted band of unresolved stars with dust lanes
 vec2 b=mat2(.8,.6,-.6,.8)*p;float band=exp(-pow(b.y*3.3+.1*sin(b.x*3.),2.));vec3 n1=texture(uN3,vec3(b*.62,.21)).rgb;float n2=texture(uN3,vec3(b*1.9+.3,.63)).g;
 float mw=band*(.25+.95*n1.b)*smoothstep(.28,.75,n1.r+n2*.35);c+=mix(vec3(.36,.42,.66),vec3(.75,.6,.5),n1.b*band)*mw*.115;
 c+=step(.992,h21(floor(p*300.)))*band*n1.b*.22;return c*smoothstep(.01,.2,d.y);}
vec4 moon(vec2 uv){vec2 p=vec2((uv.x-uMoon.x)*uAspect,uv.y-uMoon.y)/uMoonSize;float r2=dot(p,p);if(r2>1.06)return vec4(0.);float a=smoothstep(1.03,.97,sqrt(r2));
 float ro=-.42+uFlip;p=mat2(cos(ro),-sin(ro),sin(ro),cos(ro))*p;vec3 n=vec3(p,sqrt(max(0.,1.-r2)));
 float ph=uPhase*2.*PI;vec3 l=vec3(sin(ph),0.,-cos(ph));float d=dot(n,l);
 // seas roughly where the near side has them
 float m=0.;vec4 S[7]=vec4[7](vec4(-.42,.36,.36,.3),vec4(.2,.42,.23,.2),vec4(.36,.14,.27,.22),vec4(-.5,-.02,.34,.42),vec4(.62,.2,.13,.15),vec4(-.2,-.34,.24,.2),vec4(.52,-.1,.2,.2));
 vec3 w=texture(uN3,vec3(p*.55+.5,.4)).rgb;for(int i=0;i<7;i++){vec2 q=(p-S[i].xy)/S[i].zw;m=max(m,smoothstep(1.25,.45,length(q)+(w.b-.5)*1.3));}
 float cr=texture(uN3,vec3(p*1.5,.7)).g;float fine=texture(uN3,vec3(p*3.3,.2)).g;
 float ray=exp(-length(p-vec2(-.05,-.72))*5.)*.4;vec3 al=mix(vec3(.96,.93,.87),vec3(.47,.47,.49),m*.85)*(.72+.42*cr+.14*(fine-.5))+ray;
 float li=smoothstep(-.03,.2,d+(cr-.5)*.12*(1.-abs(d)))*pow(sat(d+.12),.35);
 return vec4(al*(li*1.5+vec3(.022,.028,.04)),a);}
vec3 bolt(vec2 uv){vec3 c=vec3(0.);float g=0.;vec2 a=vec2(uAspect,1.);for(int i=0;i<int(uBoltN);i++){vec2 p=uBolt[i].xy*a,q=uBolt[i].zw*a,x=uv*a;vec2 pa=x-p,ba=q-p;float h=sat(dot(pa,ba)/dot(ba,ba));float d=length(pa-ba*h);float w=i<12?1.:.45;g+=w*(.0000016/(d*d+.0000012)+.00011/(d+.012));}
 return vec3(.72,.8,1.)*g*uBoltA;}
// everything beyond the land, at a screen position
vec3 heavens(vec2 uv,bool disc){vec2 u=uv+uPar*.25;u.y=max(u.y,uHz+.0015);vec3 d=rayDir(u);vec3 c=texture(uLut,u).rgb;vec4 k=texture(uCloud,u);
 if(uGap>.01){vec2 a=vec2((uv.x-uSun.x)*uAspect,uv.y-uSun.y)/uSunSize,b=vec2((uv.x-uMoon.x)*uAspect,uv.y-uMoon.y)/uMoonSize;float g=uGap*max(uSunUp*exp(-dot(a,a)*.07),uNight*uMoonUp*exp(-dot(b,b)*.2));
  float t=pow(max(k.a,.03),1.-g);k=vec4(k.rgb*(1.-t)/max(1.-k.a,.02),t);}
 float clear=1.-uHaze*.55;
 if(uNight>.02)c+=stars(u,d)*pow(uNight,6.)*clear*(1.-uMoonUp*.45);
 // thin high ice clouds
 if(uCirrus>.01&&d.y>.02){vec2 p=d.xz/(d.y+.12);vec2 q=vec2(p.x*.09+uTime*.0006*sign(uWind+.01),p.y*.3);float n=texture(uN3,vec3(q,.13)).b*texture(uN3,vec3(q*vec2(2.6,4.),.57)).r;n=smoothstep(.22,.62,n)*smoothstep(.02,.3,d.y);
  float s=max(dot(d,uL),0.);c=mix(c,c*.8+uLCol*(.1+.35*pow(s,16.))+texture(uLut,vec2(u.x,uHz+.1)).rgb*.12,n*uCirrus*.75);}
 if(disc){vec2 p=vec2((uv.x-uSun.x)*uAspect,uv.y-uSun.y);float r=length(p)/uSunSize;float dk=sqrt(max(0.,1.-min(r*r,1.)));float e=fwidth(r)+.01;
  c+=uSunCol*uSunUp*(.25+.75*k.a)*k.a*(smoothstep(1.+e,1.-e,r)*(.55+.45*dk)*9.+.55*exp(-r*.62)+.09*exp(-r*.13)+uGap*(1.5*exp(-r*.75)+.12*exp(-r*.24)));
  vec4 m=moon(uv);float mr=length(vec2((uv.x-uMoon.x)*uAspect,uv.y-uMoon.y))/uMoonSize;float vis=uMoonUp*smoothstep(.03,.35,k.a);
  // by day the moon is only the part brighter than the blue in front of it
  c=mix(c,c*(1.-.9*uNight)+m.rgb*mix(.34,1.25,uNight)*mix(vec3(1.),vec3(1.05,.86,.62),smoothstep(.16,.02,uMoon.y-uHz)),m.a*vis);
  c+=vec3(.42,.52,.72)*uNight*vis*(.11*exp(-max(mr-1.,0.)*.55)+.03*exp(-mr*.13))*(1.-m.a)*clamp(1.-abs(uPhase-.5)*1.7,.12,1.);}
 c=c*k.a+k.rgb;
 if(uBoltN>0.)c+=bolt(uv)*step(uHz,uv.y)*1.6;
 vec2 fd=vec2((uv.x-uFlash.x)*uAspect,uv.y-uFlash.y);c+=vec3(.5,.62,1.)*uFlash.z*(.012+.16*exp(-dot(fd,fd)*16.))*(1.-k.a*.8)*.6;
 return c;}
vec3 airAt(vec2 uv){float y=uHz+.05;vec3 b=vec3(0.);vec4 k=vec4(0.);for(int i=0;i<4;i++){float x=.08+.28*float(i);b+=min(texture(uLut,vec2(x,y)).rgb,vec3(1.4));k+=texture(uCloud,vec2(x,uHz+.1));}b*=.25;k*=.25;
 vec3 a=mix(b,min(texture(uLut,vec2(uv.x,y)).rgb,b*1.8),.45);return mix(a,a*k.a+k.rgb,.6)*.82+uAmb*.35;}
vec3 land(vec2 uv,vec4 g,vec4 a,vec3 air){float m=floor(g.w+.01);float s=fract(g.w+.01)>.2?-1.:1.;vec3 n=vec3(g.xy,s*sqrt(max(0.,1.-dot(g.xy,g.xy))));vec2 sh=texture(uSh,uv).rg;a.rgb=mix(a.rgb,lum(a.rgb)*vec3(.9,1.,1.12)*(m>4.5?.42:1.),uNight*(m>4.5?.85:.6*step(m,2.5))); // eyes see little colour at night
 vec3 l=normalize(vec3(uL.x*1.4,max(uL.y,.03),uL.z*.35));float cs=mix(1.,texture(uCloud,vec2(uv.x,mix(uHz,1.,.55))).a,.75);float nl=max(dot(n,l),0.);
 float wrap=m>1.5&&m<2.5?.28:0.;nl=mix(nl,sat((dot(n,l)+wrap)/(1.+wrap)),step(.01,wrap));
 vec3 up=texture(uLut,vec2(uv.x,.96)).rgb;vec3 amb=(up*.62+air*.42)*mix(.55,1.,n.y*.5+.5)*sh.g;amb=mix(amb,(air+up)*.36*mix(1.,sh.g,.6),uCover*.5);
 // soft light from the brighter side of the sky: slopes stay readable under cloud and at night, when no sun or moon models them
 float key=sat(dot(n,normalize(vec3(-.62,.5,-.45)))*.62+.38);float soft=max(uCover*uCover,uNight);amb*=mix(1.,.3+1.45*key,soft*.85);amb+=uAmb*(.35+3.6*key*key)*mix(.45,1.,sh.g);
 vec3 al=a.rgb;float sn=(m<2.5?a.w:0.);float settle=uSettle*smoothstep(.25,.75,n.y+(h21(gl_FragCoord.xy)-.5)*.12);if(m>2.5&&m<3.5)settle*=.35;else settle*=mix(.42,1.,smoothstep(.035,.13,lum(a.rgb)));al=mix(al,vec3(.82,.86,.92),max(sn*.95,settle));
 al*=mix(1.,.72,uWet*(1.-max(sn,settle)));
 vec3 c=al*(uLCol*nl*sh.r*cs*1.05+amb*1.05);
 c+=al*vec3(.62,.74,1.)*uFlash.z*(.1+.5*key)*sh.g; // lightning shows the hills for a moment
 // plants glow when the light is behind them
 if(m>1.5&&m<2.5)c+=al*uLCol*pow(max(dot(rayDir(uv),l),0.),5.)*.9*cs*sh.r;
 vec3 r=reflect(rayDir(uv),n);if(uWet>.02||m>2.5){vec3 sk=texture(uLut,vec2(uv.x,clamp(uHz+abs(r.y)*.6,uHz,.98))).rgb;float fr=.04+.55*pow(1.-sat(dot(-rayDir(uv),n)),4.);c+=sk*fr*(m>2.5&&m<3.5&&a.w>0.?.85:uWet*.7);}
 if(m>2.5&&m<3.5&&a.w>0.){float on=step(a.w,uLights*.62+.02*step(.001,uLights));float fl=h11(a.w*917.);vec3 lc=mix(vec3(1.,.62,.26),mix(vec3(1.,.84,.6),vec3(.72,.86,1.),step(.86,fl)),fl);c+=lc*on*(.5+1.5*fl)*uLights*1.05;}
 float d=g.z;float dens=mix(.0,.05,uHaze)+uFog*.2+uRain*.008+uSnow*.012+uMist*.014;float f=1.-exp(-d*dens*(1.+uMist*sat(1.-(uv.y-uHz)*4.)));
 float sg=pow(max(dot(rayDir(uv),normalize(uSunDir)),0.),6.);vec3 fogc=air*(1.+uFog*.05)+uSunCol*uSunUp*sg*.12*(1.-uCover*.8);return mix(c,fogc,sat(f));}
vec2 shift(vec2 uv){return vec2((uv.x-.5)*.984+.5,uv.y)+uPar;}
vec3 world(vec2 uv,bool disc){vec2 u=shift(uv);vec4 g=texture(uG0,u);if(g.w<.5||(g.w>3.9&&g.w<4.6))return heavens(uv,disc);return land(u,g,texture(uG1,u),airAt(uv));}
float wave(vec2 p){float t=uTime;float s=0.;s+=sin(p.x*1.7+p.y*2.3+t*1.1)*.5;s+=sin(p.x*-2.9+p.y*3.7+t*1.6)*.3;vec3 n=texture(uN3,vec3(p*.09+t*.012,fract(t*.021))).rgb;s+=(n.r-.5)*2.2+(texture(uN3,vec3(p*.31-t*.02,.4)).g-.5)*1.1;return s;}
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec2 u=shift(uv);vec4 g=texture(uG0,u);vec3 air=airAt(uv);vec3 c;
 if(g.w>3.9&&g.w<4.6){// water
  vec3 rd=rayDir(uv);float t=min(g.z,40.);vec2 p=rd.xz/rd.z*t;float amp=(.18+.8*abs(uWind)+uRain*.35)*mix(1.,2.6,uSea);vec2 q=p*mix(vec2(46.,30.),vec2(24.,17.),uSea);float e=.09;
  float h=wave(q);vec2 gr=vec2(wave(q+vec2(e,0.))-h,wave(q+vec2(0.,e))-h)/e;float fade=1./(1.+t*mix(.55,.16,uSea));
  // rings where rain lands
  if(uRain>.02){for(int L=0;L<2;L++){vec2 rp=p*(26.+float(L)*17.);vec2 id=floor(rp),f=fract(rp)-.5;vec2 r=h22(id+float(L)*7.);float ph=fract(uTime*(.9+r.x*.5)+r.y);float d=length(f-(r-.5)*.4);float ring=sin((d-ph*.42)*48.)*exp(-pow((d-ph*.42)*16.,2.))*(1.-ph)*step(r.x,uRain);gr+=normalize(f+.001)*ring*3.2*exp(-t*.7);}}
  vec2 off=vec2(gr.x*.011,abs(gr.y)*.019+gr.y*.006)*amp*(.35+fade*1.5);
  vec2 ru=vec2(uv.x+off.x,2.*uHz-uv.y+off.y+.002);ru.y=clamp(ru.y,uHz+.001,.995);
  vec3 r;
#if REFLECT
  r=world(ru,true);
#else
  r=heavens(ru,false);
#endif
  float cosv=sat(-rd.y+abs(gr.y)*.035*amp);float fr=.03+.97*pow(1.-cosv,5.);fr=mix(fr,.94,.35);vec3 deep=mix(vec3(.006,.03,.04),vec3(.012,.07,.085),uSea)*(lum(texture(uLut,vec2(.5,.9)).rgb)*4.+.05);
  c=mix(deep,r*.94,fr);
  // glitter under the sun or moon
  vec3 l=normalize(uL);vec3 nn=normalize(vec3(-gr.x*.14*amp,1.,-gr.y*.2*amp));vec3 rl=reflect(rd,nn);vec2 az=normalize(rl.xz)-normalize(l.xz);float sp=exp(-az.x*az.x*mix(420.,130.,uSea))*pow(sat(1.-abs(rl.y-max(l.y,.02))*1.1),mix(14.,9.,uSea))*smoothstep(.1,.9,gr.y*.6+gr.x*.3)*.9;float cs=texture(uCloud,vec2(clamp(uL.x/(uL.z*uAspect*uFov)+.5,0.,1.),clamp(uL.y/(uL.z*uFov)+uHz,uHz+.02,.99))).a;c+=uLCol*sp*2.6*cs;
  if(uSea>.5){float cap=smoothstep(1.35-abs(uWind)*.5,2.4,h+amp*.4)*fade;c=mix(c,(air+uLCol*.2)*.9,cap*.55);
  }
  float f=1.-exp(-t*(mix(.012,.09,uHaze)+uFog*.5+uRain*.06+uSnow*.05));c=mix(c,air,f*smoothstep(0.,.09,abs(uv.y-uHz)*.3+f*.2));
 }else if(g.w<.5)c=heavens(uv,true);else c=land(u,g,texture(uG1,u),air);
 // drifting fog: two banks sliding at different speeds, thickest near the ground
 float fg=max(uFog,uMist*.8);if(fg>.01){float y=uv.y-uHz;for(int i=0;i<3;i++){float f=float(i);vec2 p=vec2((uv.x*uAspect)*(1.1+f*.8)+uTime*(.008+.006*f)*(uWind>=0.?1.:-1.),y*(3.2-f*.6)+f*.7);float n=texture(uN3,vec3(p*.3,.2+f*.27+uTime*.0022)).b*.62+texture(uN3,vec3(p*.85,.5+f*.1)).r*.45;float b=exp(-pow((y-(.02-f*.075))*(uMist>uFog?5.2:3.1),2.));float a=smoothstep(.34,.86,n)*b;if(g.w>.5&&g.z<.95+f)a*=.55;c=mix(c,air*(1.04+.12*uNight)+uLCol*.05,a*fg*.62);}
  c=mix(c,air*mix(.86,1.08,sat((uv.y-uHz)*1.6+.4)),uFog*(g.w<.5?.62:.2));}
 if(uDust>.01){float n=texture(uN3,vec3(uv.x*uAspect*.5-uTime*.05*sign(uWind+.01),uv.y*1.4,uTime*.02)).b;c=mix(c,air*vec3(1.05,.86,.62),uDust*(.25+.5*n)*smoothstep(.75,.0,uv.y-uHz));}
 o=vec4(clamp(c,0.,200.),1.);}`

// ── Bloom and light rays ──
export const DOWN = HEAD + `uniform sampler2D uT;uniform float uCut;out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy/uRes,e=.5/uRes;vec3 c=vec3(0.);for(int i=0;i<4;i++){vec3 s=min(texture(uT,uv+e*vec2(i&1,i>>1)*2.-e).rgb,vec3(12.));c+=s*.25;}
 if(uCut>0.){float l=lum(c);c*=smoothstep(uCut,uCut*2.2,l);}o=vec4(c,1.);}`
export const BLUR = HEAD + `uniform sampler2D uT,uAdd;uniform vec2 uDir;uniform float uMix;out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec3 c=texture(uT,uv).rgb*.227;float w[4]=float[4](.194,.121,.054,.016);for(int i=0;i<4;i++){vec2 d=uDir*(float(i)+1.)/uRes;c+=(texture(uT,uv+d).rgb+texture(uT,uv-d).rgb)*w[i];}
 o=vec4(c+(uMix>0.?texture(uAdd,uv).rgb*uMix:vec3(0.)),1.);}`
export const RAYS = HEAD + `uniform sampler2D uCloud,uG0;uniform vec2 uSun;uniform vec3 uCol;uniform float uFrame;out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec2 d=(uSun-uv)/28.;float j=fract(ign(gl_FragCoord.xy)+uFrame*.618);vec2 p=uv+d*j;float a=0.,w=1.,s=0.;
 for(int i=0;i<28;i++){vec2 q=vec2((p.x-uSun.x)*uAspect,p.y-uSun.y);float open=texture(uCloud,p).a*step(texture(uG0,p).w,.5)*step(uHz,p.y)*exp(-dot(q,q)*9.);a+=open*w;s+=w;w*=.965;p+=d;}
 vec2 q=vec2((uv.x-uSun.x)*uAspect,uv.y-uSun.y);o=vec4(uCol*a/s*exp(-length(q)*1.5),1.);}`

// ── Lens and film: rain, snow, leaves, drops on glass, bloom, colour grade, grain, dither ──
export const FINAL = (q) => HEAD + `
#define RAIN_LAYERS ${q.rainLayers}
#define GLASS ${q.glass}
uniform sampler2D uT,uBloom,uRays;uniform float uRain,uSnow,uWind,uNight,uGlass,uGrain,uBloomA,uRaysA,uLeaves,uFrame,uSat,uVig,uContrast,uBeat;uniform vec3 uTint,uLCol;uniform float uLevels,uLift,uDim;
out vec4 o;
${SMOOTH}// beads that sit on the pane, and heavier ones that run down it leaving a trail
vec3 pane(vec2 uv,float t,float amt){vec2 off=vec2(0.);float clear=0.;
 {vec2 p=uv*34.;vec2 id=floor(p),f=fract(p)-.5;vec2 r=h22(id);float life=fract(t*.045+r.x);float sz=(.1+.24*r.y)*S(0.,.05,life)*(1.-S(.7,1.,life))*step(h21(id+9.),amt*.62);vec2 q=f-(r-.5)*.5;float d=length(q);float m=sz>.01?1.-S(sz*.55,sz,d):0.;off+=q*m*1.9;clear=max(clear,m);}
 for(int L=0;L<GLASS;L++){vec2 a=vec2(7.,1.15);vec2 p=uv*(1.+float(L)*.65)+float(L)*3.7;float c=floor(p.x*a.x);p.y+=t*(.05+.03*float(L))+h11(c+float(L)*9.);vec2 g=p*a;vec2 id=floor(g),f=fract(g)-vec2(.5,0.);vec3 r=vec3(h22(id),h21(id+33.));if(r.z>amt*.9)continue;
  float ti=fract(t*.13+r.x);float y=1.-(ti<.72?S(0.,.72,ti)*.24+ti*.35:.49+S(.72,1.,ti)*.46);float w=uv.y*11.;float x=(r.y-.5)*.62+sin(w+sin(w)*1.3)*.07*(.5-abs(r.y-.5));
  vec2 dp=(f-vec2(x,y))/a*7.;float d=length(dp*vec2(1.,.82));float m=1.-S(.055,.115,d);
  float tr=S(-.01,.03,f.y-y)*(1.-S(y,1.001,f.y));float tw=(1.-S(0.,.02+.05*sqrt(tr),abs(f.x-x)))*tr;vec2 b=vec2((f.x-x)/a.x*7.,(fract(f.y*9.+r.y)-.5)*.62);float bz=.012+.065*tr;float bd=(1.-S(bz*.45,bz,length(b)))*S(-.01,.03,f.y-y)*step(.02,tr);
  off+=dp*m*3.4+b*bd*2.;clear=max(clear,max(m,max(bd,tw*.8)));}
 return vec3(off,clear);}
${PARTICLES}
vec4 leaves(vec2 uv,float t){vec4 c=vec4(0.);for(int i=0;i<14;i++){float f=float(i);vec3 r=vec3(h11(f*3.1),h11(f*7.7),h11(f*1.3));float sp=.05+.09*r.x;float dir=uWind<0.?-1.:1.;float k=fract(t*sp+r.y);vec2 p=vec2(dir>0.?k*1.3-.15:1.15-k*1.3,.95-r.z*.75-k*.35+.05*sin(k*17.+f));vec2 d=(uv-p*vec2(uAspect,1.));float a=t*(1.5+3.*r.x)+f;float cs=cos(a),sn=sin(a);d=mat2(cs,-sn,sn,cs)*d;float tilt=.35+.65*abs(sin(t*(2.+r.y*3.)+f));d.y/=tilt;float sz=.0085+.0085*r.y;float w=abs(d.y)-sz*.42*(1.-pow(abs(d.x)/sz,2.));if(w<0.&&abs(d.x)<sz){vec3 lc=mix(vec3(.55,.24,.05),vec3(.5,.42,.09),r.z);c=vec4(lc*(.6+.5*tilt)*(1.-.3*step(abs(d.y),.0008)),1.);}}return c;}
vec3 aces(vec3 x){return sat((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14));}
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec2 su=uv;vec2 q=vec2(uv.x*uAspect,uv.y);float fogp=0.;vec3 c;
#if GLASS>0
 if(uGlass>.01){vec3 d=pane(q,uTime,uGlass);su=uv-d.xy*vec2(1./uAspect,1.)*.055;fogp=(1.-d.z)*uGlass;c=texture(uT,su).rgb;vec3 b=textureLod(uBloom,su,0.).rgb*0.;
  // a breath of condensation: the scene is softer where no drop has wiped the pane
  vec3 bl=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*2.399+ign(gl_FragCoord.xy)*6.28;bl+=texture(uT,su+vec2(cos(a)/uAspect,sin(a))*sqrt(float(i)+.5)*.0042).rgb;}c=mix(c,bl/8.,fogp*.3);c+=d.z*length(d.xy)*lum(c)*.22;}else
#endif
 c=texture(uT,su).rgb;
 float L=lum(texture(uBloom,vec2(.5,.62)).rgb)*0.+uLevels;
 if(uRain>.01){float s=streaks(q,uTime);c=mix(c,c*1.12+vec3(.8,.88,1.)*L*.34+vec3(.018,.022,.03),sat(s*.55));}
 if(uSnow>.01){float s=flakes(q,uTime);c=mix(c,vec3(.93,.96,1.)*(L*1.2+.05)+uLCol*.1,sat(s*.92));}
 if(uLeaves>.01){vec4 l=leaves(q,uTime);c=mix(c,l.rgb*(L*2.+.03),l.a*uLeaves);}
 c+=texture(uBloom,su).rgb*uBloomA+texture(uRays,su).rgb*uRaysA;
 c=aces(c*.86*uDim);
 // grade: cool shadows, warm light, gentle S-curve, a little extra colour
 float g=lum(c);c=mix(vec3(g),c,uSat);c=mix(c,c*c*(3.-2.*c),uContrast);c=mix(c*uTint,c,.5);c+=vec3(-.004,.0,.010)*(1.-g)*(1.-g);
 vec2 v=(uv-.5)*vec2(min(uAspect,1.25),1.);c*=1.-uVig*dot(v,v);
 c=pow(max(c,0.),vec3(1./2.2));c=mix(c,vec3(1.,.97,.98),uLift*(1.-g*.6));
 float n=h21(gl_FragCoord.xy+fract(uFrame*.317)*971.),n2=h21(gl_FragCoord.yx+fract(uFrame*.731)*613.);c+=(n-.5)*uGrain*(1.-.5*g)+(n+n2-1.)/255.;
 o=vec4(c,1.);}`

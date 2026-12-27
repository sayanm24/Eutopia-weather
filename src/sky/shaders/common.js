// Shared GLSL. Every pass uses one camera: the horizon at uHz (0 bottom … 1 top) and rays spread by uFov, so the
// sky, clouds, land, water and light rays always line up.
export const VERT = `#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`

export const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
uniform vec2 uRes;
uniform float uAspect,uHz,uFov,uTime;
vec3 rayDir(vec2 uv){return normalize(vec3((uv.x-.5)*uAspect*uFov,(uv.y-uHz)*uFov,1.));}
vec2 dirUv(vec3 d){return vec2(d.x/(d.z*uAspect*uFov)+.5,d.y/(d.z*uFov)+uHz);}
/* a may meet b (no cloud at all): never divide by nothing, one bad pixel would live on in the cloud history */
float remap(float v,float a,float b,float c,float d){a=min(a,b-1e-4);return c+(clamp(v,a,b)-a)/(b-a)*(d-c);}
uint uh(uint x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return x;}
float h11(float p){return float(uh(floatBitsToUint(p+.137)))/4294967295.;}
float h21(vec2 p){ivec2 i=ivec2(floor(p));return float(uh(uint(i.x*374761393+i.y*668265263)))/4294967295.;}
vec2 h22(vec2 p){ivec2 i=ivec2(floor(p));uint n=uh(uint(i.x*374761393+i.y*668265263));return vec2(n&0xffffU,n>>16)/65535.;}
float h31(vec3 p){ivec3 i=ivec3(floor(p));return float(uh(uint(i.x*374761393+i.y*668265263)^uint(i.z*1274126177)))/4294967295.;}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
`

// ── Tileable 3D noise: r = puffy Perlin–Worley (cloud shapes), g = fine Worley (edges), b = broad variation ──
export const NOISE3D = HEAD + `
uniform float uSlice,uSize;out vec4 o;
vec3 g3(vec3 p,float n){p=mod(p,n);float a=h31(p)*6.2832,b=h31(p+37.)*2.-1.;float r=sqrt(max(0.,1.-b*b));return vec3(cos(a)*r,sin(a)*r,b);}
float perlin(vec3 p,float n){p*=n;vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);float v[8];
 for(int k=0;k<8;k++){vec3 c=vec3(k&1,(k>>1)&1,k>>2);v[k]=dot(g3(i+c,n),f-c);}
 return mix(mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y),mix(mix(v[4],v[5],u.x),mix(v[6],v[7],u.x),u.y),u.z);}
float worley(vec3 p,float n){p*=n;vec3 i=floor(p),f=p-i;float d=1.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 c=vec3(x,y,z),q=mod(i+c,n);
  vec3 r=c+vec3(h31(q),h31(q+91.),h31(q+173.))-f;d=min(d,dot(r,r));}
 return 1.-sqrt(d);}
void main(){vec3 p=vec3(gl_FragCoord.xy/uSize,uSlice);
 float pf=0.,a=1.,n=4.;for(int i=0;i<4;i++){pf+=a*perlin(p,n);a*=.55;n*=2.;}
 pf=pf*.62+.5;
 float w=worley(p,4.)*.625+worley(p,8.)*.25+worley(p,16.)*.125;
 float pw=remap(pf,w*.0+(1.-w)*.62,1.,0.,1.);
 float d=worley(p,10.)*.6+worley(p,20.)*.28+worley(p,32.)*.12;
 o=vec4(sat((mix(w,pw,.55)*1.12-.2)/.52),sat((d-.28)/.42),sat(perlin(p,3.)*.9+perlin(p,6.)*.4+.5),sat(pf));}`

// ── Atmosphere: single scattering + ozone, with the real sun height and the on-screen direction ──
export const ATMOS = HEAD + `
uniform vec3 uSunDir;uniform float uSunAlt,uHaze,uExpo,uNight,uMoonUp,uDense;uniform vec3 uMoonDir;out vec4 o;
const float Rg=6360.,Rt=6460.;
vec2 sph(vec3 p,vec3 d,float r){float b=dot(p,d),c=dot(p,p)-r*r,h=b*b-c;if(h<0.)return vec2(-1.);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));}
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec3 v=rayDir(uv);
 float el=max(v.y,.0015);v=normalize(vec3(v.x,el,v.z));
 float a=uSunAlt*PI/180.;vec3 az=normalize(vec3(uSunDir.x,0.,uSunDir.z));vec3 s=vec3(az.x*cos(a),sin(a),az.z*cos(a));
 vec3 bR=vec3(5.8,13.5,33.1)*1e-3,bO=vec3(.65,1.88,.085)*1e-3;float bM=3.1e-3*(1.+uHaze*8.);
 vec3 p0=vec3(0.,Rg+.4,0.);float tm=sph(p0,v,Rt).y;const int N=22;vec3 od=vec3(0.),R=vec3(0.),M=vec3(0.),MS=vec3(0.);float pt=0.;
 for(int i=0;i<N;i++){float k=(float(i)+.6)/float(N);float t=tm*k*k;float dt=t-pt;pt=t;vec3 p=p0+v*t;float h=length(p)-Rg;
  vec3 d=dens(h)*dt;od+=d;
  float lt=sph(p,s,Rt).y;vec3 ol=vec3(0.);for(int j=0;j<6;j++){vec3 q=p+s*lt*(float(j)+.5)/6.;ol+=dens(max(length(q)-Rg,0.))*lt/6.;}
  float mu=dot(normalize(p),s),hz=-sqrt(max(0.,1.-Rg*Rg/dot(p,p)));float sh=smoothstep(hz-.012,hz+.03,mu);
  vec3 tau=bR*(od.x+ol.x)+bM*1.1*(od.y+ol.y)+bO*(od.z+ol.z);vec3 T=exp(-tau)*sh;
  R+=d.x*T;M+=d.y*T;
  // light that bounced more than once: soft, direction-free, and what keeps twilight blue
  MS+=(d.x*bR+d.y*bM)*exp(-(bR*od.x+bM*od.y+bO*(od.z+22.)))*smoothstep(-.17,.12,mu)*mix(vec3(.5,.72,1.),vec3(1.),smoothstep(-.02,.25,mu));}
 float c=dot(v,normalize(uSunDir)),g=.78;float pR=.0597*(1.+c*c),pM=.0796*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5);
 vec3 col=(R*bR*pR+M*bM*pM*.55)*12.5+MS*.3;
 col*=uExpo;
 // night: airglow, moonlit air, and a little city warmth on the horizon
 float up=sat(v.y*1.6);vec3 ng=mix(vec3(.022,.035,.068),vec3(.0045,.0085,.024),pow(up,.5));
 float mc=max(dot(v,normalize(uMoonDir)),0.);ng+=uMoonUp*(vec3(.018,.03,.06)*(1.-.5*up)+vec3(.05,.06,.085)*pow(mc,24.)*.6);
 ng+=vec3(.05,.03,.017)*exp(-v.y*15.)*uHaze;
 col+=ng*uNight;
 // haze whitens the low sky and dims the blue; storms go slate
 float gy=lum(col);col=mix(col,vec3(gy)*vec3(1.05,1.,.93),uHaze*.5*exp(-v.y*3.));
 col=mix(col,vec3(gy)*vec3(.78,.88,1.)*.55,uDense*.72);
 o=vec4(clamp(col,0.,64.),1.);}`

export const SMOOTH = `float S(float a,float b,float t){return smoothstep(a,b,t);}
`
// Falling rain and snow in screen space; needs RAIN_LAYERS and uRain, uSnow, uWind.
export const PARTICLES = `float streaks(vec2 uv,float t){float a=0.;for(int L=0;L<RAIN_LAYERS;L++){float f=float(L);float z=1.+f*.75;vec2 p=uv;p.x+=p.y*uWind*(.34-.03*f);p*=vec2(26.*z,1.65*z);float c=floor(p.x);p.y+=t*(4.6-f*.28)+h11(c+f*41.)*17.;vec2 id=vec2(c,floor(p.y)),q=fract(p);float r=h21(id+f*13.);if(r>.16+uRain*.6)continue;float x=q.x-.5-(r-.4)*.9;float len=.3+.4*r;
  float s=S(.052+.012*f,.0,abs(x))*S(0.,len*.7,q.y)*S(len,len*.72,q.y);a+=s*(.62-.1*f);}return a;}
float flakes(vec2 uv,float t){float a=0.;for(int L=0;L<6;L++){float f=float(L);float z=4.5+f*f*1.15+f*2.;vec2 p=uv*z;p.y+=t*(.62+.1*f);p.x+=sin(t*.35+f*1.7)*.35-uWind*t*(.55+.12*f)+p.y*uWind*.35;vec2 id=floor(p),q=fract(p)-.5;vec2 r=h22(id+f*29.);if(r.x>.25+uSnow*.62)continue;vec2 c=(h22(id+f*7.+3.)-.5)*.62+.1*vec2(sin(t*(.6+r.y)+r.x*30.),cos(t*.5+r.y*20.));float d=length(q-c);float sz=.045+.055*r.y;float blur=f<1.?.7:.32;a+=S(sz,sz*(1.-blur)*.6,d)*(f<1.?.42:.85-f*.075);}return a;}`

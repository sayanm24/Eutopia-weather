from common import *
bpy.ops.wm.read_factory_settings(use_empty=True)
online(); import numpy as np, terrain_texture as tt
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as gf, zoom
from terrain_texture import world, textures as tx
W,spp,TX=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
s=bpy.context.scene; S=3.; R=np.random.default_rng(11)
RECT=(-9.,9.,0.,6.6); LEDGE=[(-.95,.62,2.42,1.),(.95,.78,1.62,1.1),(-2.55,.42,1.25,.9),(2.75,.42,2.15,.9),(.05,.35,2.95,.7)]   # x, half width, y, how far out: the same list is in shaders.js
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def fbm(X,Y,f,o=5,seed=0):
    r=np.random.default_rng(seed); out=0; a=.5
    for i in range(o):
        g=r.random((256,256)); x=X*f; y=Y*f; xi=np.floor(x).astype(int); yi=np.floor(y).astype(int); u=x-xi; v=y-yi; u=u*u*(3-2*u); v=v*v*(3-2*v); G=lambda p,q:g[q&255,p&255]
        out=out+a*((G(xi,yi)*(1-u)+G(xi+1,yi)*u)*(1-v)+(G(xi,yi+1)*(1-u)+G(xi+1,yi+1)*u)*v); f*=2.03; a*=.5
    return out*2-1
def facets(X,Y,size,sx,tilt,off,seed):
    """broken rock: every cell is a flat face with its own lean and depth"""
    r=np.random.default_rng(seed); n=int((34/size/sx)*(30/size)); P=np.stack([r.uniform(-32,32,n*2),r.uniform(-6,26,n*2)],1); T=cKDTree(P*(1/sx,1)); d,i=T.query(np.stack([X.ravel()/sx,Y.ravel()],1),k=2)
    c=P[i[:,0]]; t=r.normal(0,tilt,(n*2,2)); o=r.normal(0,off,n*2); z=o[i[:,0]]+(X.ravel()-c[:,0])*t[i[:,0],0]+(Y.ravel()-c[:,1])*(t[i[:,0],1]-tilt*.5); return (z-.35*size*.3*np.exp(-(d[:,1]-d[:,0])/(size*.05))).reshape(X.shape)
nx,ny=1500,700; x=np.linspace(-31,31,nx); v=np.linspace(-.12,1.5,ny); X,Vv=np.meshgrid(x,v)
LIP=3.75*S; bank=ss(1.55,2.1,np.abs(x/S+.02))*(1-np.exp(-((x/S+2.55)/.42)**4))*(1-np.exp(-((x/S-2.75)/.42)**4)); H=LIP+bank*(1.5+1.1*fbm(x,x*0,.16,4,3)+1.4*ss(3.4,8,np.abs(x/S)))
Y=Vv*H[None]; wx=X+.9*fbm(X,Y,.35,3,5); wy=Y+.7*fbm(X,Y,.4,3,6)+.12*X
Z=facets(wx,wy,3.4,1.5,.20,.55,1)+facets(wx,wy,1.25,1.7,.24,.2,2)*.8+facets(wx,wy,.42,1.5,.25,.05,3)*.7+.10*fbm(X,Y,2.2,5,7)
front=ss(1.7,4.2,np.abs(X/S))
Z+=-2.5+front*(1.5+1.3*(1-np.clip(Vv,0,1)))+1.0*(1-np.clip(Vv,0,1))**2
for lx,lw,ly,lo in LEDGE:
    n=.12*fbm(X,Y,.9,3,8); q=ss(1.35,.8,np.abs(X/S-lx+n*.5)/lw)*ss(ly+.03,ly-.05,Y/S+n*.35)*ss(ly-1.25,ly-.35,Y/S); Z+=q*lo*2.9
top=ss(1.,1.06,Vv); back=np.clip(Vv-1,0,1)/.5
Z=Z*(1-top*.7)-top*back**1.3*46; Y=np.where(Vv>1,H[None]+back*(2.2*bank[None]+.35)*2.4+.35*fbm(X,Z,.35,4,9)*back,Y)
P=np.stack([X,-Z,Y],-1).reshape(-1,3); i=np.arange((ny-1)*nx).reshape(ny-1,nx)[:,:-1].ravel(); F=np.stack([i,i+1,i+nx+1,i+nx],1)
m=bpy.data.meshes.new('cliff'); m.from_pydata(P,[],F.tolist()); m.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); ob=bpy.data.objects.new('cliff',m); s.collection.objects.link(ob)
tt.apply([ob],sys.argv[4] if len(sys.argv)>4 else 'cliff_side',res=TX,scale=5.,moss=.42,wet=.32,bump=1.6)
def surf(px,py):  # height field at x (m), y (m): z
    j=int(np.clip((px+31)/62*(nx-1),0,nx-1)); c=Y[:,j]; k=int(np.argmin(np.abs(c-py)+ (Vv[:,j]>1)*9)); return Z[k,j]
def put(kind,L):
    L=np.array(L,float); world.scatter('c '+kind,world.proto(kind),np.stack([L[:,0],-L[:,2],L[:,1]],1),L[:,3],L[:,4],tilt=None)
rocks={'mrock1':[],'mrock2':[],'boulder1':[],'boulder2':[],'mrock3':[]}; K=list(rocks)
for q in range(120):  # fallen blocks along the foot, larger towards the sides
    px=R.uniform(-27,27); a=abs(px)/S; inner=a<3.; sz=R.uniform(.35,.8)*(1. if inner else R.uniform(1.,2.3)); pz=R.uniform(-1.6,.1) if inner else R.uniform(-1.,2.6); rocks[K[q%5]].append((px,R.uniform(-.5,-.05)*sz,pz,R.uniform(0,6.28),sz))
for k,L in rocks.items(): put(k,L)
ferns=[]
for q in range(420):
    px=R.uniform(-27,27); a=abs(px)/S
    if a<1.75 and R.random()<.93: continue
    py=R.uniform(.6,LIP*1.02); ferns.append((px,py,surf(px,py)+.02,R.uniform(0,6.28),R.uniform(.8,1.9)))
put('fern_a',ferns[::2]); put('fern_c',ferns[1::2])
def topz(px,b): j=int(np.clip((px+31)/62*(nx-1),0,nx-1)); k=int(np.argmin(np.abs(Vv[:,j]-1-b))); return Y[k,j],Z[k,j]
for kind,n,lo,hi,a,b in (('fir_a',30,.42,.7,.05,.4),('fir_b',26,.4,.65,.05,.4),('oak',14,.4,.62,.03,.2),('shrub_a',90,1.1,2.1,.02,.2),('shrub_b',80,1.1,2.1,.02,.2),('fern_a',80,.8,1.4,.015,.08)):
    L=[]
    for q in range(n):
        px=R.uniform(-29,29)
        if abs(px)/S<(2.1 if 'fir' in kind or kind=='oak' else 1.75): px+=np.sign(px)*6.5
        yy,zz=topz(px,R.uniform(a,b)); L.append((px,yy-.1,zz,R.uniform(0,6.28),R.uniform(lo,hi)))
    put(kind,L)
wd=bpy.data.worlds.new('n'); wd.use_nodes=True; B=wd.node_tree.nodes['Background']; B.inputs[0].default_value=(.20,.31,.55,1); B.inputs[1].default_value=.30; s.world=wd
sn=bpy.data.lights.new('moon','SUN'); sn.energy=2.1; sn.color=(.66,.79,1); sn.angle=.02; o=bpy.data.objects.new('moon',sn); o.rotation_euler=(math.radians(50),0,math.radians(38)); s.collection.objects.link(o)
plate_cam((0,1.25,9.2),-.4,RECT,S); cycles(W,round(W*6.6/18),spp); shoot('/root/plates/cliffA.exr')
if len(sys.argv)<6:
    B.inputs[1].default_value=0; sn.energy=0
    for k in range(9):
        a=bpy.data.lights.new('lamp','AREA'); a.energy=2100; a.size=1.2; q=bpy.data.objects.new('lamp',a); q.location=((k-4)*6.2,-(6.5 if k%2 else 4.2),.35); q.rotation_euler=(math.radians(112),0,0); s.collection.objects.link(q)
    s.cycles.seed=3; shoot('/root/plates/cliffB.exr')

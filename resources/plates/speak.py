from common import *
bpy.ops.wm.read_factory_settings(use_empty=True); online()
import numpy as np, terrain_texture as tt
from terrain_texture import textures as tx
W,spp=int(sys.argv[1]),int(sys.argv[2]); s=bpy.context.scene; R=np.random.default_rng(3)
RECT=(-14.,14.,0.,11.); ZP=-7.2; CP,CH,Y0=1.5,1.3,.35; HEI=[5,4,5,3,4,2,3,2,2,1]     # cabinets in column |c|: the same numbers are in shaders.js
def mat(n,col,rough,metal=0,emit=None,st=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=st
    return m
paint=tx.material('black_painted_planks',res='1k',scale=1.6,wet=.55,name='Cab',bump=.5); steel=tx.material('metal_plate',res='1k',scale=1.2,wet=.5,name='Steel',bump=.5); floor=tx.material('rubber_tiles',res='1k',scale=1.4,wet=.8,name='Floor')
cone=mat('cone',(.035,.035,.04),.42); surr=mat('surround',(.012,.012,.013),.28); cap=mat('cap',(.05,.05,.055),.18,.4); rim=mat('rim',(.30,.31,.34),.26,1.); mesh=mat('grille',(.16,.16,.18),.34,.9)
ring=mat('ring',(.8,.8,.8),.3,0,(1,1,1),0.); strip=mat('strip',(.8,.8,.8),.3,0,(1,1,1),0.); par=mat('par',(1,1,1),.3,0,(1,1,1),0.)
def add(o,m): o.data.materials.clear(); o.data.materials.append(m); return o
def cube(x,y,z,w,h,d,m,bev=.02):
    bpy.ops.mesh.primitive_cube_add(size=1,location=V(x,y,z)); o=bpy.context.object; o.scale=(w,d,h); bpy.ops.object.transform_apply(location=False,scale=True)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3
    return add(o,m)
def lathe(prof,m,n=64):
    P=[];F=[]
    for r,z in prof:
        for k in range(n): a=2*math.pi*k/n; P.append((r*math.cos(a),-z,r*math.sin(a)))
    for i in range(len(prof)-1):
        for k in range(n): F.append((i*n+k,i*n+(k+1)%n,(i+1)*n+(k+1)%n,(i+1)*n+k))
    me=bpy.data.meshes.new('l'); me.from_pydata(P,[],F); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.materials.append(m); return me
# one cabinet, built once and copied: box, woofer, light ring, two horns, corners, screws, handles
parts=[]
def keep(o): parts.append((o.data,o.matrix_world.copy(),[ (x.width,) for x in o.modifiers])); return o
box=cube(0,CH/2,-.68,1.42,CH-.03,.92,paint,.035); parts.append(box)
wf=.02; cy=CH*.5+.045
def baffle():   # the front board, with a round hole for the woofer
    n=96; P=[];F=[]; hw,y0,y1=.71,.015,CH-.015
    for k in range(n):
        a=2*math.pi*k/n; c,q=math.cos(a),math.sin(a); t=min(hw/abs(c) if abs(c)>1e-6 else 9,((y1-cy) if q>0 else (cy-y0))/abs(q) if abs(q)>1e-6 else 9)
        for r,z in ((.555,-.22),(.555,0.),(t-.02,0.),(t,-.02),(t,-.24)): P.append((r*c,-z,cy+r*q))
    for k in range(n):
        for i in range(4): a,b=k*5+i,((k+1)%n)*5+i; F.append((a,b,b+1,a+1))
    m=bpy.data.meshes.new('b'); m.from_pydata(P,[],F); m.materials.append(paint); o=bpy.data.objects.new('p',m); s.collection.objects.link(o); parts.append(o)
baffle()
def disk(me,x,y,z):
    o=bpy.data.objects.new('p',me); o.location=V(x,y,z); s.collection.objects.link(o); parts.append(o); return o
disk(lathe([(.56,.0),(.56,.035),(.515,.045),(.50,.02)],rim),0,cy,wf)
disk(lathe([(.50,.005),(.485,.03),(.455,.045),(.425,.03),(.41,.0)],surr),0,cy,wf)
disk(lathe([(.41,.0),(.36,-.035),(.28,-.09),(.18,-.15),(.13,-.17)],cone),0,cy,wf)
disk(lathe([(.15,-.165),(.14,-.13),(.10,-.10),(.05,-.088),(.0005,-.085)],cap),0,cy,wf)
disk(lathe([(.585,.0),(.585,.03),(.605,.03),(.605,.0)],ring,96),0,cy,wf)
for k in range(8): a=k*math.pi/4+.39; disk(lathe([(.016,.0),(.016,.012),(.0005,.014)],rim,12),.532*math.cos(a),cy+.532*math.sin(a),wf+.03)
for sx in (-1,1):
    parts.append(cube(sx*.672,CH/2,.012,.022,CH*.86,.03,strip,.004))
    for sy in (0,1): parts.append(cube(sx*.655,.075+sy*(CH-.15),.0,.13,.13,.05,steel,.02))
for k in (-1,1): disk(lathe([(.085,.0),(.085,.02),(.07,.022),(.045,-.05),(.0005,-.055)],mesh,32),k*.53,.13,.02); disk(lathe([(.06,.0),(.06,.02),(.05,.022),(.0005,-.03)],mesh,32),k*.53,CH-.11,.02)
cab=bpy.data.collections.new('cab')
for o in parts: s.collection.objects.unlink(o); cab.objects.link(o)
for c in range(-9,10):
    for r in range(HEI[abs(c)]):
        o=bpy.data.objects.new('cab',None); o.instance_type='COLLECTION'; o.instance_collection=cab; o.location=V(c*CP+R.normal(0,.008),Y0+r*CH,ZP+R.normal(0,.02)); o.rotation_euler=(0,0,R.normal(0,.008)); s.collection.objects.link(o)
cube(0,Y0/2-.4,ZP-2.2,60,Y0+.8,5.6,floor,.03); cube(0,.10,ZP+.62,60,.05,.02,steel,.0)
# the roof truss with its lamps
def tube(a,b,r,m=steel):
    a,b=V(*a),V(*b); d=b-a; bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=d.length,location=(a+b)/2,vertices=12); o=bpy.context.object; o.rotation_euler=d.to_track_quat('Z','Y').to_euler(); add(o,m); bpy.ops.object.shade_smooth(); return o
TY=9.3
for yy,zz in ((TY,0),(TY+.62,0),(TY,-.62),(TY+.62,-.62)): tube((-20,yy,ZP+zz-.3),(20,yy,ZP+zz-.3),.045)
for k in range(-26,26): x=k*.75; tube((x,TY,ZP-.3),(x+.375,TY+.62,ZP-.3),.022); tube((x+.375,TY+.62,ZP-.3),(x+.75,TY,ZP-.3),.022); tube((x,TY,ZP-.92),(x+.75,TY+.62,ZP-.92),.02)
for c in range(-4,5):
    x=c*3.; tube((x,TY,ZP-.3),(x,TY-.28,ZP-.2),.03); can=tube((x,TY-.25,ZP-.25),(x,TY-.78,ZP+.0),.20,mat('can',(.02,.02,.022),.3,.6)); tube((x,TY-.775,ZP+.0),(x,TY-.79,ZP+.007),.165,par)
for x in (-13.2,13.2):
    for a,b in ((0,0),(.5,0),(0,-.5),(.5,-.5)): tube((x+a,0,ZP-1+b),(x+a,TY+.6,ZP-1+b),.04)
wd=bpy.data.worlds.new('n'); wd.use_nodes=True; B=wd.node_tree.nodes['Background']; B.inputs[0].default_value=(.24,.33,.52,1); B.inputs[1].default_value=.22; s.world=wd
def area(x,y,z,tx_,ty,tz,e,size,col):
    a=bpy.data.lights.new('a','AREA'); a.energy=e; a.size=size; a.color=col; o=bpy.data.objects.new('a',a); o.location=V(x,y,z); o.rotation_euler=(V(tx_,ty,tz)-V(x,y,z)).to_track_quat('-Z','Y').to_euler(); s.collection.objects.link(o); return a
K=[area(-9,11,2,0,2,ZP,900,3,(.70,.82,1)),area(10,9,1,0,2,ZP,420,3,(.80,.88,1)),area(0,9,ZP-4,0,2,ZP,700,6,(.65,.78,1))]
plate_cam((0,1.35,6.6),ZP,RECT); cycles(W,round(W*11/28),spp); h='/root/plates/'
def emi(m,v): m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=v
shoot(h+'spA.exr'); B.inputs[1].default_value=0
for a in K: a.energy=0
emi(ring,5.); s.cycles.use_adaptive_sampling=True; shoot(h+'spB.exr'); emi(ring,0); emi(strip,7.); shoot(h+'spC.exr'); emi(strip,0); emi(par,12); 
for c in range(-4,5): area(c*3.,TY-.85,ZP+.05,c*3.*.8,0,ZP+3.2,260,.3,(1,1,1)).spread=math.radians(50)
shoot(h+'spD.exr')

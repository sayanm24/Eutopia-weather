from common import *
bpy.ops.wm.open_mainfile(filepath='/root/plates/city.blend')
import numpy as np, terrain_texture as tt
from terrain_texture import world, textures as tx
w,spp=int(sys.argv[1]),int(sys.argv[2])
s=bpy.context.scene
keep=bpy.data.collections['TT City']; ks=set(keep.all_objects)
print([ (c.name,len(c.objects)) for c in bpy.data.collections])
for o in list(bpy.data.objects):
    if o not in ks: o.hide_render=True
for o in ks: o.hide_render=False
G=46.; S=9.; X=690.; Q=672.   # ground, metres per unit, centre line, quay (city z; the viewer stands at smaller z)
# turn the town round: the viewer looks along +z, engine looks along -z  => rotate 180 about up
root=bpy.data.objects.new('root',None); s.collection.objects.link(root)
for o in ks:
    if o.parent is None: o.parent=root
root.rotation_euler=(0,0,math.pi); root.location=(X,-(Q),-G+1.6)  # x' = X-x , z' = Q - z
ZP=-32.
root.location=(X,-(Q+ZP*S),-G+1.6)
def box(n,x0,x1,y0,y1,z0,z1,mat):
    bpy.ops.mesh.primitive_cube_add(size=1); o=bpy.context.object; o.name=n; a=V(x0,y0,z0); b=V(x1,y1,z1); o.location=(a+b)/2; o.scale=[abs(q) for q in (b-a)]; o.data.materials.append(mat); return o
st=tx.material('concrete_wall_008',res='1k',scale=6.,wet=.5,name='Quay')
box('quay',-900,900,-2,1.6,ZP*S-30,ZP*S,st)
box('land',-3000,3000,-2,1.5,ZP*S-3000,ZP*S-30,st)
rng=np.random.default_rng(4)
xs=np.arange(-640,640,15.); n=len(xs)
lamp=world.proto('lamp')
P=np.stack([xs,-(np.full(n,ZP*S-4.)),np.full(n,1.6)],1); world.scatter('q lamps',lamp,P,np.full(n,math.pi/2),np.full(n,1.25))
for m in bpy.data.materials:
    if m.name.startswith('TT Facade'):
        for q in m.node_tree.nodes:
            if q.type=='MATH' and q.operation=='MAXIMUM' and not q.inputs[0].is_linked and abs(q.inputs[0].default_value-.46)<.01: q.inputs[0].default_value=.15
            if q.type=='MATH' and q.operation=='MULTIPLY' and not q.inputs[1].is_linked and abs(q.inputs[1].default_value-2.55)<.01: q.inputs[1].default_value=.62
    if m.name=='TT Neon': [n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0].inputs['Emission Strength'].default_value=2.2
tops=sorted([(max(v.co.z for v in o.data.vertices),o) for o in ks if o.name.endswith('trim')],key=lambda t:-t[0])[:16]
red=bpy.data.materials.new('red'); red.use_nodes=True; b=red.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,.05,.02,1); b.inputs['Emission Strength'].default_value=14
bpy.context.view_layer.update()
for zt,o in tops:
    v=max(o.data.vertices,key=lambda v:v.co.z); p=o.matrix_world@v.co; bpy.ops.mesh.primitive_uv_sphere_add(radius=.7,location=(p.x,p.y,p.z+.7),segments=8,ring_count=6); bpy.context.object.data.materials.append(red)
for i in range(18): # the glow of the streets between the towers
    a=bpy.data.lights.new('street','POINT'); a.color=(1,.66,.40); a.energy=90000; a.shadow_soft_size=6; q=bpy.data.objects.new('street',a); q.location=(-400+800*(i+.5)/18,-(ZP*S-26-(i%3)*86-34),14+8*(i%2)); s.collection.objects.link(q)
ld=bpy.data.lights.new('ql','POINT'); ld.color=(1,.60,.28); ld.energy=5200; ld.shadow_soft_size=.3
em=bpy.data.materials.new('bulb'); em.use_nodes=True; b=em.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,.62,.3,1); b.inputs['Emission Strength'].default_value=60
bpy.ops.mesh.primitive_uv_sphere_add(radius=.42,segments=12,ring_count=8); bm=bpy.context.object.data; bm.materials.append(em); bpy.data.objects.remove(bpy.context.object)
for x in xs:
    for d,e in ((ld,None),(bm,1)): o=bpy.data.objects.new('ql',d); o.location=(x,-(ZP*S-3.4),6.3); s.collection.objects.link(o)
for k,m,sc in (('jacaranda',60,1.5),('ash',46,1.7),('oak',34,1.3)):
    x=rng.uniform(-650,650,m); z=ZP*S-rng.uniform(9,24,m); world.scatter('q '+k,world.proto(k),np.stack([x,-z,np.full(m,1.6)],1),rng.uniform(0,6.28,m),sc*rng.uniform(.75,1.25,m))
# light: a blue night, a low moon from the left, glow of the town in the haze
wd=bpy.data.worlds.new('n'); wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.16,.26,.52,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.42; s.world=wd
sn=bpy.data.lights.new('moon','SUN'); sn.energy=1.1; sn.color=(.62,.76,1); sn.angle=.03; o=bpy.data.objects.new('moon',sn); o.rotation_euler=(math.radians(52),0,math.radians(-48)); s.collection.objects.link(o)
rect=(-40.,40.,0.,21.)
plate_cam((0,1.35,8.5),ZP,rect,S)
cycles(w,round(w*21/80),spp); s.view_layers[0].use_pass_z=True; s.render.image_settings.media_type='MULTI_LAYER_IMAGE'; s.render.image_settings.file_format='OPEN_EXR_MULTILAYER'; shoot('/root/plates/city.exr')

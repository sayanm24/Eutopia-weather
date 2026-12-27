import sys,os,math
sys.path.insert(0,'/root/tt/blender')
import bpy
def online(): bpy.context.preferences.system.use_online_access=True
online()
from mathutils import Vector
def V(x,y,z): return Vector((x,-z,y))   # engine axes (y up, z to the viewer) -> Blender
def plate_cam(eye,zp,rect,S=1.,O=(0,0,0)):
    """camera whose picture is exactly the rectangle [x0,x1,y0,y1] of the plane z=zp"""
    x0,x1,y0,y1=rect; W=x1-x0; D=eye[2]-zp
    c=bpy.data.cameras.new('plate'); o=bpy.data.objects.new('plate',c); bpy.context.scene.collection.objects.link(o)
    o.location=V(eye[0]*S+O[0],eye[1]*S+O[1],eye[2]*S+O[2]); o.rotation_euler=(math.pi/2,0,0)
    c.sensor_fit='HORIZONTAL'; c.sensor_width=36; c.lens=36*D/W; c.shift_x=((x0+x1)/2-eye[0])/W; c.shift_y=((y0+y1)/2-eye[1])/W; c.clip_end=20000; c.clip_start=.05
    bpy.context.scene.camera=o; return o
def cycles(w,h,spp,thr=.03,transparent=True):
    s=bpy.context.scene; r=s.render; r.engine='CYCLES'; r.resolution_x=w; r.resolution_y=h; r.resolution_percentage=100; r.film_transparent=transparent
    c=s.cycles; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=thr; c.use_denoising=True; c.max_bounces=5; c.device='CPU'; c.sample_clamp_indirect=4
    s.view_settings.view_transform='Raw'; s.view_settings.look='None'; s.view_settings.exposure=0; r.image_settings.file_format='OPEN_EXR'; r.image_settings.color_mode='RGBA'; r.image_settings.color_depth='16'; r.use_persistent_data=True
def shoot(p): r=bpy.context.scene.render; r.filepath=p; bpy.ops.render.render(write_still=True)

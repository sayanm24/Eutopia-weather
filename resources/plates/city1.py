import sys,os,math
sys.path.insert(0,'/root/tt/blender'); os.environ['TT_ONLINE']='1'
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
try: bpy.context.preferences.system.use_online_access=True
except Exception as e: print(e)
import terrain_texture as tt; tt.register()
L=tt.build("alpine_lake",seed=0,time="night",city=True,res=512,tex="1k",quality="preview")
import numpy as np
cam=bpy.context.scene.camera; print('CAM',cam.location,cam.rotation_euler,L.view_yaw, 'water',getattr(L,'water',None), [k for k in dir(L) if not k.startswith('_')])
bpy.ops.wm.save_as_mainfile(filepath='/root/plates/city.blend')
tt.render('/root/plates/city0.png',(960,400))

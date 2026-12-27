from view import *
import sys
a=rd('city.exr'); d=depth('city.exr'); c,al=a[...,:3].copy(),a[...,3:]
m=al[...,0]>.02; d=np.where(m,d,1e5); f=1-np.exp(-np.clip(d-330,0,900)/700.); h,w=d.shape
y=np.linspace(21,0,h)[:,None]; f=f*np.clip(1.15-y/26,0.25,1)
haze=np.array([.030,.036,.052])+np.array([.075,.050,.034])*np.exp(-y/3.2)[...,None]
c=np.where(al>.001,c/np.maximum(al,.001),0); hdr=c
c=c*(1-f[...,None])+haze*f[...,None]
g=cv2.GaussianBlur((c*al).astype('f4'),(0,0),w/260); g2=cv2.GaussianBlur((c*al).astype('f4'),(0,0),w/60); c=c+g*.16+g2*.10   # lens glow of the lamps
e=1-np.clip(al,0,1); 
c=np.clip(c*float(sys.argv[2]) if len(sys.argv)>2 else c,0,None); np.save('city_lin.npy',np.concatenate([c,al],-1).astype('f4'))
v=c*al+(1-al)*np.array([.004,.007,.016]); v=v/(1+v*.55); cv2.imwrite(sys.argv[1],(np.clip(v,0,1)**(1/2.2)*255).astype('uint8')[...,::-1])

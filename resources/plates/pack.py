from view import *
import os
from PIL import Image
O='/root/w/public/water/plates/'; os.makedirs(O,exist_ok=True)
def enc(v): v=np.clip(v,0,None); s=1.02*v/(1+v); s=np.clip(s,0,.985); return np.where(s<=.0031308,s*12.92,1.055*np.power(np.maximum(s,1e-6),1/2.4)-.055)
def out(n,rgb,a=None,q=86,small=.5):
    x=enc(rgb); x=x+(np.random.default_rng(1).random(x.shape[:2])[...,None]-.5)/255*1.2   # fine grain: no bands in the dark
    x=(np.clip(x,0,1)*255+.5).astype('uint8')
    if a is not None: x=np.dstack([x,(np.clip(a,0,1)*255+.5).astype('uint8')])
    im=Image.fromarray(x); im.save(O+n+'.webp',quality=q,method=6,alpha_quality=88,exact=True); im.resize((round(im.width*small),round(im.height*small)),Image.LANCZOS).save(O+n+'-s.webp',quality=q-4,method=6,alpha_quality=85,exact=True)
    print(n,im.size,os.path.getsize(O+n+'.webp')//1024,os.path.getsize(O+n+'-s.webp')//1024)
def un(a): al=a[...,3:]; c=np.where(al>.01,a[...,:3]/np.maximum(al,.01),0); return c,al[...,0]
def fill(c,al):  # colour runs on under the cut edge, so no dark fringe
    m=(al>.5).astype('f4')[...,None]; b=cv2.GaussianBlur((c*m).astype('f4'),(0,0),4)/np.maximum(cv2.GaussianBlur(m[...,0],(0,0),4)[...,None],1e-3); return np.where(al[...,None]>.5,c,b)
def city():
    a=np.load('city_lin.npy'); c,al=a[...,:3],a[...,3]; c=fill(c,al)*np.array([1.,.97,.95]); lum=c.mean(-1,keepdims=True); c=c*np.clip(lum/.16,.0,1.)**.55*1.25; out('city-a',c,al,84)
def cliff():
    a=rd('cliffA.exr'); c,al=un(a); g=c.mean(-1,keepdims=True); c=(g*.40+c*.60)*np.array([.80,1.0,1.10]); out('cliff-a',fill(c,al)*1.05,al,82)
    if os.path.exists('cliffB.exr') and rd('cliffB.exr').shape==a.shape: b,_=un(rd('cliffB.exr')); g=b.mean(-1,keepdims=True); b=(g*.35+b*.65)*np.array([.86,1.,1.02])
    else: b=c*1.4
    l=b.max(-1,keepdims=True); b=b*.62/(1+l*1.7)
    print('B',np.percentile(b,[50,90,99])); out('cliff-b',fill(b,al),None,78)
def stage():
    a=rd('spA.exr'); c,al=un(a); out('stage-a',fill(c,al)*1.0,al,84)
    f=lambda k:rd(f'sp{k}.exr')[...,:3].mean(-1); b=np.stack([f('B'),f('C'),f('D')],-1); b=np.maximum(b-np.percentile(b,3),0); g=cv2.GaussianBlur(np.clip(b,0,8).astype('f4'),(0,0),b.shape[1]/150); g2=cv2.GaussianBlur(np.clip(b,0,8).astype('f4'),(0,0),b.shape[1]/50); b=b+g*.10+g2*.07; print('B',np.percentile(b,[50,90,99])); out('stage-b',b,None,84)
if __name__=='__main__':
    for n in sys.argv[1:]: globals()[n]()

import sys,OpenEXR,cv2,numpy as np
def depth(p):
    ch={k:v for q in OpenEXR.File(p).parts for k,v in q.channels.items()}; k=[c for c in ch if 'Depth' in c or c.endswith('.Z')][0]; a=np.asarray(ch[k].pixels,dtype='f4'); return a if a.ndim==2 else a[...,0]
def rd(p):
    ch={k:v for q in OpenEXR.File(p).parts for k,v in q.channels.items()}; m=[c for c in ch if 'Combined' in c]
    if len(m)==1: return np.asarray(ch[m[0]].pixels,dtype='f4')
    if m: return np.stack([np.asarray(ch[[c for c in m if c.endswith('.'+q)][0]].pixels,dtype='f4') for q in 'RGBA'],-1)
    ch=ch; k='RGBA' if 'RGBA' in ch else None
    return np.asarray(ch[k].pixels,dtype='f4') if k else np.stack([np.asarray(ch[c].pixels,dtype='f4') for c in 'RGBA'],-1)
if __name__=='__main__':
    a=rd(sys.argv[1]); e=float(sys.argv[3]) if len(sys.argv)>3 else 1
    print(a.shape,np.percentile(a[...,:3],[50,90,99,99.9]).round(3),a[...,3].mean())
    c=a[...,:3]*e+(1-a[...,3:])*np.array([.006,.012,.03]); c=np.clip(c/(1+c*.6),0,1)**(1/2.2); cv2.imwrite(sys.argv[2],(np.clip(c,0,1)*255).astype('uint8')[...,::-1])

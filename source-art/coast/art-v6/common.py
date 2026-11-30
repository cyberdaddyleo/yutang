import numpy as np, cv2, json
from PIL import Image
from scipy import ndimage as ndi
OW,OH=3200,1800
rng=np.random.default_rng(7)
def noise(shape,sigma,seed=None,octaves=1):
    r=np.random.default_rng(seed) if seed is not None else rng
    out=np.zeros(shape,np.float32);amp=1;tot=0
    for o in range(octaves):
        n=r.standard_normal(shape).astype(np.float32)
        n=cv2.GaussianBlur(n,(0,0),sigma/(2**o)) if sigma/(2**o)>0.3 else n
        n/= (n.std()+1e-6)
        out+=n*amp;tot+=amp;amp*=0.5
    return out/tot
def smoothstep(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def lerp(a,b,t):
    a=np.asarray(a,np.float32);b=np.asarray(b,np.float32)
    if np.ndim(t)==2: t=t[...,None]
    return a+(b-a)*t
def save(arr,path,q=None):
    arr=np.clip(arr,0,255).astype(np.uint8);im=Image.fromarray(arr)
    if path.endswith('.webp'): im.save(path,quality=q or 90,method=6)
    else: im.save(path)
def load_geo():
    import os
    return json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'geo.json')))
def poly_mask(points,scale=2.0,shape=(OH,OW)):
    m=np.zeros(shape,np.uint8);pts=np.array([[p['x']*scale,p['y']*scale] for p in points],np.float32)
    cv2.fillPoly(m,[np.round(pts*4).astype(np.int32)],255,lineType=cv2.LINE_AA,shift=2);return m.astype(np.float32)/255

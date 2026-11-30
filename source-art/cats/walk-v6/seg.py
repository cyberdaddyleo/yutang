import numpy as np, cv2, json, sys
from PIL import Image
from scipy import ndimage as ndi
import os
HERE=os.path.dirname(os.path.abspath(__file__))
ROOT=os.path.join(HERE,'..','..','..','public','assets','cats','actions-v2')+os.sep
# exact crops of each 4x4 action atlas, mirrored from src/themes/cats/action-source-rects.js
RECTS=json.load(open(os.path.join(HERE,'source_rects.json')))
BREEDS=['abyssinian','american-shorthair','bengal','british-shorthair','chinchilla','domestic-calico','domestic-orange-white','domestic-tabby','domestic-tuxedo','exotic-shorthair','maine-coon','norwegian-forest','persian','ragdoll','russian-blue','siamese']
def cell(breed,i,pad=24):
    im=Image.open(ROOT+breed+'.webp').convert('RGBA');x,y,w,h=RECTS[breed]['sourceRects'][i]
    c=np.array(im.crop((x,y,x+w,y+h)))
    out=np.zeros((h+2*pad,w+2*pad,4),np.uint8);out[pad:pad+h,pad:pad+w]=c
    return out
def protrusions(rgba,frac=.105):
    a=rgba[...,3]>110
    a=ndi.binary_fill_holes(a)
    # keep the largest component only (drop stray specks)
    lab,n=ndi.label(a)
    if n>1:
        sizes=ndi.sum(a,lab,range(1,n+1));a=lab==(1+int(np.argmax(sizes)))
    H,W=a.shape;R=int(round(max(H,W)*frac))
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*R+1,2*R+1))
    core=cv2.morphologyEx(a.astype(np.uint8),cv2.MORPH_OPEN,k)>0
    lab,n=ndi.label(core)
    if n>1:
        sizes=ndi.sum(core,lab,range(1,n+1));core=lab==(1+int(np.argmax(sizes)))
    prot=a&~cv2.dilate(core.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))>0
    prot=a&~(cv2.dilate(core.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))>0)
    lab,n=ndi.label(prot)
    comps=[]
    for i in range(1,n+1):
        m=lab==i;area=int(m.sum())
        if area<60:continue
        ys,xs=np.nonzero(m);comps.append(dict(id=i,area=area,cx=float(xs.mean()),cy=float(ys.mean()),x0=int(xs.min()),x1=int(xs.max()),y0=int(ys.min()),y1=int(ys.max())))
    return a,core,lab,comps
if __name__=='__main__':
    view=int(sys.argv[1]) if len(sys.argv)>1 else 0
    cw=330;sh=Image.new('RGB',(cw*8,cw*2),(40,40,40))
    for k,b in enumerate(BREEDS):
        c=cell(b,view);a,core,lab,comps=protrusions(c)
        vis=np.zeros(c.shape[:2]+(3,),np.uint8);vis[a]=(110,110,110);vis[core]=(200,200,200)
        cols=[(255,80,80),(80,255,80),(80,160,255),(255,220,60),(255,90,255),(60,240,240),(255,150,60)]
        for j,cm in enumerate(sorted(comps,key=lambda d:-d['area'])):vis[lab==cm['id']]=cols[j%len(cols)]
        im=Image.fromarray(vis);s=min(cw/im.width,cw/im.height);im=im.resize((int(im.width*s),int(im.height*s)))
        sh.paste(im,((k%8)*cw,(k//8)*cw))
        print(b,[(cm['area'],int(cm['cx']),int(cm['cy'])) for cm in sorted(comps,key=lambda d:-d['area'])])
    sh.save(f'seg_view{view}.png')

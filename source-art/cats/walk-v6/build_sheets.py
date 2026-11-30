"""Bake the v6 walk sheets: 2 rows (toward / away) x 16 frames per breed, from rig.py."""
import sys,os,json,time
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from rig import *
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','..','public','assets','cats','walk-v6')+os.sep;os.makedirs(OUT,exist_ok=True)
N=16;PAD=24
only=sys.argv[1:] or BREEDS
manifest=json.load(open('walk_manifest.json')) if os.path.exists('walk_manifest.json') else {}
qa=[]
for breed in only:
    t=time.time();rects=RECTS[breed]['sourceRects']
    side=max(max(r[2],r[3]) for r in rects)+8
    rows=[];meta={}
    for view,ci in (('toward',0),('away',4)):
        rgba,info,L=build(breed,view)
        x,y,w,h=rects[ci];ox=(side-w)//2-PAD;oy=side-h-3-PAD
        frames=[]
        for i in range(N):
            f=frame(L,info,i/N);cellimg=np.zeros((side,side,4),np.float32)
            H,W=f.shape[:2];x0=max(0,ox);y0=max(0,oy);x1=min(side,ox+W);y1=min(side,oy+H)
            cellimg[y0:y1,x0:x1]=f[y0-oy:y1-oy,x0-ox:x1-ox]
            frames.append(cellimg)
        key=frames[0];ys,xs=np.nonzero(key[...,3]>22/255)
        # anchor under the standing body: the key pose's silhouette, as in v5
        base=np.zeros((side,side),bool);a=(rgba[...,3]>22);H,W=a.shape
        x0=max(0,ox);y0=max(0,oy);x1=min(side,ox+W);y1=min(side,oy+H);base[y0:y1,x0:x1]=a[y0-oy:y1-oy,x0-ox:x1-ox]
        bys,bxs=np.nonzero(base)
        meta[view]={'anchor':{'x':round(float((bxs.min()+bxs.max()+1)/2)/side,4),'y':round(float(bys.max()+1)/side-.012,4)},
                    'referenceWidth':round(float(bxs.max()+1-bxs.min())/side,4),
                    'cycle':round(float(info['legs']['fore' if view=='toward' else 'hind']['S']/BETA/side),4),
                    'heading':[round(float(v),3) for v in info['heading']]}
        rows.append(np.concatenate(frames,1));qa.append([frames[k] for k in (0,4,8,12)])
    sheet_=np.concatenate(rows,0)
    Image.fromarray((np.clip(sheet_,0,1)*255).astype(np.uint8),'RGBA').save(OUT+breed+'.webp',quality=88,method=6)
    manifest[breed]={'image':f'assets/cats/walk-v6/{breed}.webp','side':int(side),'frames':N,'keyEvery':64,**meta}
    print(breed,side,os.path.getsize(OUT+breed+'.webp')//1024,'KB',round(time.time()-t,1),'s',flush=True)
json.dump(manifest,open('walk_manifest.json','w'),indent=1)
# QA sheets: per breed one row = 4 toward + 4 away frames
cw=170
for part in range(0,len(qa)//2,8):
    rows=[qa[2*b]+qa[2*b+1] for b in range(part,min(part+8,len(qa)//2))]
    sh=Image.new('RGB',(cw*8,cw*len(rows)),(70,95,75))
    for r,fr in enumerate(rows):
        for c,f in enumerate(fr):
            rgb=f[...,:3]*f[...,3:4]+np.array([70,95,75],np.float32)/255*(1-f[...,3:4])
            im=Image.fromarray((np.clip(rgb,0,1)*255).astype(np.uint8)).resize((cw,cw),Image.LANCZOS);sh.paste(im,(c*cw,r*cw))
    sh.save(f'qa_sheet_{part//8}.png')

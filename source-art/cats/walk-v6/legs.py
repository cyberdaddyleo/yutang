"""Find each protruding leg as the silhouette peninsula between its two 'armpit' concavities."""
import numpy as np, cv2, json, sys, os
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seg import cell,BREEDS

def silhouette(rgba):
    a=rgba[...,3]>110;a=ndi.binary_fill_holes(a)
    lab,n=ndi.label(a)
    if n>1:a=lab==(1+int(np.argmax(ndi.sum(a,lab,range(1,n+1)))))
    # shave whiskers / single fur strands so they do not create fake concavities
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7))
    s=cv2.morphologyEx(a.astype(np.uint8),cv2.MORPH_OPEN,k)
    lab,n=ndi.label(s)
    if n>1:s=(lab==(1+int(np.argmax(ndi.sum(s,lab,range(1,n+1)))))).astype(np.uint8)
    return a,s>0

def contour_of(mask):
    cs,_=cv2.findContours(mask.astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    c=max(cs,key=len)[:,0,:].astype(np.float32)
    return c

def concavities(c,min_depth=5.0):
    hull=cv2.convexHull(c.astype(np.int32),returnPoints=False)
    hull=np.sort(hull[:,0])
    d=cv2.convexityDefects(c.astype(np.int32),hull.reshape(-1,1))
    out=[]
    if d is None:return out
    for s,e,f,depth in np.asarray(d).reshape(-1,4):
        if depth/256.0>=min_depth:out.append(dict(start=int(s),end=int(e),far=int(f),depth=depth/256.0))
    return out

def side_armpit(c,tip_idx,step,axis,limit,stop_idx):
    """Walk up one side of the leg; the armpit is where the outline leaves the limb."""
    n=len(c);tip=c[tip_idx];perp=np.array([-axis[1],axis[0]],np.float32)
    i=tip_idx;run=[]
    for _ in range(n):
        i=(i+step)%n;q=c[i]-tip;t=-float(q@axis);w=abs(float(q@perp));run.append((i,t,w))
        if t>limit or i==stop_idx:break
    if not run:return stop_idx
    ts=np.array([r[1] for r in run]);ws=np.array([r[2] for r in run])
    ref=ws[(ts>limit*.22)&(ts<limit*.55)]
    wref=float(np.median(ref)) if len(ref) else float(np.median(ws))
    thr=wref+max(5.0,.38*wref)
    for (i,t,w) in run:
        if t>limit*.35 and w>thr:return i
    return run[-1][0]

def peninsula(mask,c,tip_idx,defs,max_len=None):
    """Leg = contour run through the tip between its two armpits (see side_armpit)."""
    n=len(c)
    def fwd(i,j):return (j-i)%n
    left=None;right=None
    for d in defs:
        f=d['far'];df=fwd(tip_idx,f);db=fwd(f,tip_idx)
        if df<db:
            if right is None or df<fwd(tip_idx,right['far']):right=d
        else:
            if left is None or db<fwd(left['far'],tip_idx):left=d
    if left is None or right is None:return None
    tip=c[tip_idx]
    # the nearer concavity is the notch beside the limb; it fixes the limb's length and axis
    dl=np.linalg.norm(c[left['far']]-tip);dr=np.linalg.norm(c[right['far']]-tip)
    near,far_side=(left,right) if dl<dr else (right,left)
    notch=c[near['far']];L=float(np.linalg.norm(notch-tip))
    # axis: from the tip toward the middle of the limb root (notch pushed half a limb-width inward)
    axis=(tip-notch)/max(L,1e-3)
    for _ in range(2):
        perp=np.array([-axis[1],axis[0]],np.float32)
        # width of the limb half-way up
        mid=tip-axis*L*.5;ws=[]
        for sgn in (1,-1):
            k=0
            while k<80:
                p=mid+perp*sgn*k;x,y=int(round(p[0])),int(round(p[1]))
                if not(0<=x<mask.shape[1] and 0<=y<mask.shape[0]) or not mask[y,x]:break
                k+=1
            ws.append(k)
        centre=mid+perp*(ws[0]-ws[1])/2
        axis=(tip-centre);axis/=max(1e-3,np.linalg.norm(axis))
    limit=L*1.25
    iR=side_armpit(c,tip_idx,+1,axis,limit,right['far'])
    iL=side_armpit(c,tip_idx,-1,axis,limit,left['far'])
    idx=[(iL+k)%n for k in range(fwd(iL,iR)+1)]
    poly=c[idx]
    m=np.zeros(mask.shape,np.uint8);cv2.fillPoly(m,[np.round(poly).astype(np.int32)],1)
    return dict(mask=(m>0)&mask,a=c[iL],b=c[iR],tip=tip,axis=axis,length=L,depths=(left['depth'],right['depth']))

def find_tip(c,centre,direction,within=None):
    p=(c-centre)@np.asarray(direction,np.float32)
    if within is not None:
        ok=np.array([within(q) for q in c]);p=np.where(ok,p,-1e9)
    return int(np.argmax(p))

def profile_leg(mask,tip,axis,max_t=120):
    """Fallback: follow the limb up its axis until its cross-section widens into the body."""
    perp=np.array([-axis[1],axis[0]],np.float32);H,W=mask.shape;ws=[];cs=[]
    centre=tip.copy()
    for t in range(2,max_t):
        p=centre-axis*1.0;k=[0,0]
        for j,sgn in enumerate((1,-1)):
            while k[j]<90:
                q=p+perp*sgn*(k[j]+1);x,y=int(round(q[0])),int(round(q[1]))
                if not(0<=x<W and 0<=y<H) or not mask[y,x]:break
                k[j]+=1
        centre=p+perp*(k[0]-k[1])/2*.5
        ws.append(k[0]+k[1]+1);cs.append(centre.copy())
        if t>30:
            ref=np.median(ws[8:28])
            if ws[-1]>ref*1.55+4:break
    n=len(ws);root=cs[max(0,n-4)]
    ax=(tip-root);L=float(np.linalg.norm(ax));ax/=max(L,1e-3);perp=np.array([-ax[1],ax[0]],np.float32)
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    proj=(xx-root[0])*ax[0]+(yy-root[1])*ax[1]
    side=np.abs((xx-root[0])*perp[0]+(yy-root[1])*perp[1])
    m=mask&(proj>0)&(side<np.median(ws[8:28])*.95+6)
    lab,nl=ndi.label(m)
    if nl>1:
        tl=lab[int(np.clip(round(tip[1]-ax[1]*4),0,H-1)),int(np.clip(round(tip[0]-ax[0]*4),0,W-1))]
        if tl>0:m=lab==tl
    half=np.median(ws[8:28])/2+3
    return dict(mask=m,a=root+perp*half,b=root-perp*half,tip=tip,axis=ax,length=L,depths=(0,0),fallback=True)

LIMBS={
 'toward':{'fore':dict(dir=(-.5,.87),where=None),'hind':dict(dir=(.35,.94),where=lambda q,c,W,H:q[0]>c[0]+.06*W)},
 'away':{'hind':dict(dir=(.08,1.0),where=None),'fore':dict(dir=(-.92,.38),where=lambda q,c,W,H:q[0]<c[0]-.10*W and q[1]>c[1]-.12*H)},
}
def find_limbs(rgba,view):
    a,s=silhouette(rgba);c=contour_of(s);defs=concavities(c)
    ys,xs=np.nonzero(s);centre=np.array([xs.mean(),ys.mean()],np.float32);H,W=s.shape;area=float(s.sum())
    out={}
    for name,spec in LIMBS[view].items():
        within=(lambda q,f=spec['where']:f(q,centre,W,H)) if spec['where'] else None
        tip=find_tip(c,centre,spec['dir'],within)
        if within is not None and not within(c[tip]):continue
        pen=peninsula(s,c,tip,defs)
        big=.085 if name==('fore' if view=='toward' else 'hind') else .05
        if pen is None or pen['mask'].sum()>area*big or pen['length']>np.sqrt(area)*.40 or pen['mask'].sum()<60:
            d=np.asarray(spec['dir'],np.float32);d/=np.linalg.norm(d)
            pen=profile_leg(s,c[tip].copy(),d)
            if pen['mask'].sum()>area*big*1.2 or pen['mask'].sum()<60:continue
        out[name]=pen
    return dict(alpha=a,sil=s,contour=c,centre=centre,area=area,limbs=out)

if __name__=='__main__':
    view=sys.argv[1] if len(sys.argv)>1 else 'toward'
    ci=0 if view=='toward' else 4
    cw=330;sh=Image.new('RGB',(cw*8,cw*2),(40,40,40))
    for k,b in enumerate(BREEDS):
        rgba=cell(b,ci);info=find_limbs(rgba,view);s=info['sil']
        vis=np.zeros(s.shape+(3,),np.uint8);vis[info['alpha']]=(90,90,90);vis[s]=(170,170,170)
        for name,pen in info['limbs'].items():
            vis[pen['mask']]=(80,230,90) if name==('fore' if view=='toward' else 'hind') else (90,160,255)
            cv2.line(vis,tuple(int(v) for v in pen['a']),tuple(int(v) for v in pen['b']),(255,60,60),2)
            cv2.circle(vis,tuple(int(v) for v in pen['tip']),4,(255,255,255),-1)
        im=Image.fromarray(vis);sc=min(cw/im.width,cw/im.height);im=im.resize((int(im.width*sc),int(im.height*sc)))
        sh.paste(im,((k%8)*cw,(k//8)*cw))
        print(b,{n:(int(p['mask'].sum()),round(p['length']),'fb' if p.get('fallback') else '') for n,p in info['limbs'].items()})
    sh.save(f'legs_{view}.png')

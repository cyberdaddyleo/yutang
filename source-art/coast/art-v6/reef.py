"""Reference-style reef generator (v6).

Fills the registered rock footprint (the habitat mask used by the game) with
overlapping scalloped reef plates seen from directly above, like the coral
heads in the "Ocean Shallows" reference: flat dusky bodies, pale radial
spokes or web patterns, a dark rim, a soft shadow on the seabed.

Outputs (numpy, 3200x1800):
  reef_rgb   float32 HxWx3   un-tinted reef colour (as seen in air / film)
  reef_a     float32 HxW     coverage 0..1
  reef_h     float32 HxW     height above the sand in optical units
  reef_shadow float32 HxW    shadow amount cast on the sand
  plates     list of dicts   (for anemone placement)
"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
from scipy import ndimage as ndi
from geo import G,SC,rock_alpha,world_poly_mask

TAU=2*np.pi

def footprint():
    a=rock_alpha()
    a=cv2.GaussianBlur(a,(0,0),1.6)
    return a

def pack(mask,seed=11,rmax=150,rmin=52,q=4,free=None,classes=((1.0,.3),(.8,.35),(.62,.35)),cover=.80):
    """Greedy disc packing on a 1/q grid. Returns (discs [(cx,cy,r)] in full px, remaining free mask)."""
    r=np.random.default_rng(seed)
    if free is None:free=cv2.resize(mask,(mask.shape[1]//q,mask.shape[0]//q),interpolation=cv2.INTER_AREA)>0.5
    free=free.copy();out=[]
    H,W=free.shape;yy,xx=np.mgrid[0:H,0:W]
    while True:
        d=ndi.distance_transform_edt(free)
        i=int(np.argmax(d));cy,cx=divmod(i,W);rad=d[cy,cx]*q
        if rad<rmin:break
        u=r.random();acc=0;cap=1.0
        for c,p in classes:
            acc+=p
            if u<=acc:cap=c;break
        rr=min(rad,rmax*cap*r.uniform(.92,1.08))
        rr=max(rr,min(rad,rmin))
        slack=max(0,rad-rr)
        ang=r.uniform(0,TAU);jx=np.cos(ang)*slack*r.uniform(0,.7);jy=np.sin(ang)*slack*r.uniform(0,.7)
        px,py=cx*q+q/2+jx,cy*q+q/2+jy
        out.append((px,py,rr))
        cov=rr*cover/q
        x0,x1=int(max(0,px/q-cov-2)),int(min(W,px/q+cov+3));y0,y1=int(max(0,py/q-cov-2)),int(min(H,py/q+cov+3))
        sub=(xx[y0:y1,x0:x1]+.5-px/q)**2+(yy[y0:y1,x0:x1]+.5-py/q)**2<=cov*cov
        free[y0:y1,x0:x1]&=~sub
    return out,free

# --- palettes: (body, spoke) per outcrop, muted like the reference ----------
PAL={
 'deep':[((62,72,124),(126,156,210)),((50,62,112),(118,150,206)),((78,92,138),(146,180,218)),((86,76,128),(160,156,216)),((56,80,116),(122,180,198))],
 'mid':[((78,108,118),(150,198,200)),((112,92,112),(188,170,198)),((90,98,134),(160,174,214)),((108,112,90),(184,190,156)),((120,100,110),(196,176,188))],
 'beach':[((150,134,124),(212,202,190)),((140,132,126),(204,198,192)),((132,134,110),(198,200,166)),((122,128,134),(184,194,202)),((134,140,124),(196,206,184)),((156,140,118),(216,204,180)),((148,128,130),(212,196,198))],
}
PAL['dry']=[((168,156,140),(214,206,192)),((158,152,144),(206,202,194)),((150,150,136),(200,202,184)),((172,160,148),(220,210,198)),((146,148,150),(196,200,202))]
FAMS=['beach','mid','deep']

def plate_shape(r,rad):
    n=int(r.integers(7,11));amp=r.uniform(.12,.24);pointed=r.random()<.4
    return dict(n=n,amp=amp,pointed=pointed,rot=r.uniform(0,TAU),ecc=r.uniform(.74,1.0),erot=r.uniform(0,np.pi),
                h2=r.uniform(0,.09),p2=r.uniform(0,TAU),h3=r.uniform(0,.07),p3=r.uniform(0,TAU))

def render(mask,zone,seed=5,light=(-0.55,-0.83),dry=None):
    """zone: float HxW in [0,1] (0 beach .. 1 deep sea), used for palette choice."""
    r=np.random.default_rng(seed)
    H,W=mask.shape;q=4
    small=cv2.resize(mask,(W//q,H//q),interpolation=cv2.INTER_AREA)>0.5
    lab,nlab=ndi.label(small)
    big,free=pack(mask,seed=seed+3,rmax=150,rmin=50,q=q,free=small,classes=((1.0,.34),(.82,.33),(.64,.33)),cover=.78)
    fringe,_=pack(mask,seed=seed+4,rmax=46,rmin=13,q=q,free=free,classes=((1.0,.25),(.7,.35),(.45,.4)),cover=.86)
    # outcrop palettes
    pal={}
    def outcrop(cx,cy):
        l=int(lab[int(np.clip(cy/q,0,H//q-1)),int(np.clip(cx/q,0,W//q-1))])
        if l==0:
            d,idx=ndi.distance_transform_edt(lab==0,return_indices=True) if 'idx' not in outcrop.__dict__ else (None,outcrop.idx)
            outcrop.idx=idx
            yy,xx=int(np.clip(cy/q,0,H//q-1)),int(np.clip(cx/q,0,W//q-1));l=int(lab[idx[0][yy,xx],idx[1][yy,xx]])
        return l
    def palette(l,z):
        if l not in pal:
            fi=2 if z>.55 else 1 if z>.12 else 0
            fam='dry' if z<0 else FAMS[fi];opts=PAL[fam];i=int(r.integers(len(opts)));j=int(r.integers(len(opts)))
            pal[l]=(opts[i],opts[j] if j!=i else opts[(i+1)%len(opts)])
        return pal[l]
    rgb=np.zeros((H,W,3),np.float32);alpha=np.zeros((H,W),np.float32);height=np.zeros((H,W),np.float32)
    plates=[]
    # dark rubble base that glues the plates of one outcrop together
    base_a=smoothstep(0.40,0.62,cv2.GaussianBlur(mask,(0,0),2.2))
    base_n=noise((H,W),6,seed=seed+9,octaves=3)
    zc=np.clip(zone,0,1)[...,None]
    base_col=lerp(lerp(np.array([98,88,90],np.float32),np.array([64,78,92],np.float32),smoothstep(0,.3,zc)),np.array([40,50,90],np.float32),smoothstep(.4,1,zc))
    base_col=base_col*(1+0.12*base_n[...,None])
    rgb[:]=base_col;alpha[:]=base_a;height[:]=base_a*6
    def draw(cx,cy,rad,tier,k):
        z=float(zone[int(np.clip(cy,0,H-1)),int(np.clip(cx,0,W-1))])
        if dry is not None and dry[int(np.clip(cy,0,H-1)),int(np.clip(cx,0,W-1))]>.5:z=-1.0   # above the high-water line
        l=outcrop(cx,cy);main,accent=palette(l,z)
        body,spoke=(accent if (tier==1 and r.random()<.22) or (tier==2 and r.random()<.12) else main)
        body=np.array(body,np.float32)*r.uniform(.90,1.08)+r.uniform(-5,5,3).astype(np.float32);spoke=np.array(spoke,np.float32)
        sp=plate_shape(r,rad)
        pattern=('web' if r.random()<.24 else 'spokes') if tier==1 else ('spokes' if r.random()<.55 else 'plain')
        m_sp=int(r.integers(14,22)) if rad>70 else int(r.integers(10,15)) if rad>30 else int(r.integers(7,11))
        R=rad*(r.uniform(1.12,1.24) if tier==1 else r.uniform(1.16,1.34))
        pad=int(R*1.35+16)
        x0,x1=int(max(0,cx-pad)),int(min(W,cx+pad));y0,y1=int(max(0,cy-pad)),int(min(H,cy+pad))
        if x1<=x0 or y1<=y0:return
        yy,xx=np.mgrid[y0:y1,x0:x1].astype(np.float32)
        dx=xx-cx;dy=yy-cy
        ce,se=np.cos(sp['erot']),np.sin(sp['erot'])
        ex=(dx*ce+dy*se);ey=(-dx*se+dy*ce)/sp['ecc']
        rho=np.hypot(ex,ey);th=np.arctan2(ey,ex)
        lob=np.abs(np.cos(sp['n']*(th-sp['rot'])/2))
        lob=lob**(0.5 if not sp['pointed'] else 1.7)
        wob=sp['h2']*np.sin(2*th+sp['p2'])+sp['h3']*np.sin(3*th+sp['p3'])
        Rth=R*(1-sp['amp']+sp['amp']*lob+wob)
        u=rho/np.maximum(Rth,1e-3)
        a=np.clip((1-u)*Rth/1.5,0,1)
        if a.max()<=0:return
        hp=(8+rad*0.30)*np.clip(1-u**3,0,1)**0.55
        mott=noise(a.shape,5,seed=seed*31+k,octaves=2)
        col=np.broadcast_to(body,a.shape+(3,)).copy()
        col*=(0.95+0.08*np.clip(1-u,0,1)**1.3+0.05*mott)[...,None]
        rimk=.26 if tier==1 else .16
        rim=smoothstep(.60,1.0,u);col*=(1-rimk*rim)[...,None]
        edge=smoothstep(.90,.985,u);col*=(1-(.24 if tier==1 else .14)*edge)[...,None]
        ang=(th-sp['rot'])/TAU*m_sp+0.07*np.sin(u*6+sp['rot'])
        fr=np.abs(ang-np.round(ang))
        if pattern in('spokes','web'):
            u0,u1=.12,.90
            env=np.sin(np.pi*np.clip((u-u0)/(u1-u0),0,1))**0.75
            width=(0.075+0.055*env)*(1.0 if pattern=='spokes' else .5)
            s=np.clip(1-fr/np.maximum(width,1e-3),0,1)**1.3*env
            s*=0.78+0.22*np.sin(ang*TAU*0.5+k)**2
            k_s=(.72 if tier==1 else .5)*(.55 if z<0 else 1)
            col=col*(1-s[...,None]*k_s)+spoke*s[...,None]*k_s
            hp*=1+0.10*s
        if pattern=='web':
            qn=int(r.integers(4,7))
            ring=np.abs(u*qn-np.round(u*qn))
            w=np.clip(1-ring/0.08,0,1)**1.5*smoothstep(.12,.25,u)*(1-smoothstep(.9,1,u))
            col=col*(1-w[...,None]*.55)+spoke*w[...,None]*.55
        if pattern=='plain':
            fl=0.5+0.5*np.cos(ang*TAU);col*=(0.94+0.09*fl*smoothstep(.25,.8,u))[...,None]
        cen=1-smoothstep(.06,.14,u);cc=spoke*0.5+np.array([24,70,72],np.float32)*.5
        col=col*(1-cen[...,None]*.75)+cc*cen[...,None]*.75
        off=max(3,int(3+rad*0.05))
        sa=np.zeros_like(a)
        if off<a.shape[0] and off<a.shape[1]:sa[off:,off:]=a[:-off,:-off]
        sa=cv2.GaussianBlur(sa,(0,0),2+rad*0.03)
        under=np.clip(sa*(.40 if tier==1 else .26),0,.42)*(1-a)
        rgb[y0:y1,x0:x1]*=(1-under[...,None]*.9)
        A=a[...,None]
        rgb[y0:y1,x0:x1]=rgb[y0:y1,x0:x1]*(1-A)+col*A
        alpha[y0:y1,x0:x1]=alpha[y0:y1,x0:x1]*(1-a)+a
        z0=4+(1-min(1,rad/150))*5
        height[y0:y1,x0:x1]=np.maximum(height[y0:y1,x0:x1],(z0+hp)*a)
        plates.append(dict(x=float(cx),y=float(cy),r=float(rad),R=float(R),tier=tier,pattern=pattern,body=body.tolist(),spoke=spoke.tolist(),zone=z,outcrop=l))
    k=0
    # fringe first (lowest), then big plates largest-first so smaller big plates overlap
    for cx,cy,rad in sorted(fringe,key=lambda d:-d[2]):draw(cx,cy,rad,2,k);k+=1
    for cx,cy,rad in sorted(big,key=lambda d:-d[2]):draw(cx,cy,rad,1,k);k+=1
    hs=cv2.GaussianBlur(height,(0,0),1.6)
    gx=cv2.Sobel(hs,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(hs,cv2.CV_32F,0,1,ksize=3)/8
    lam=-(gx*light[0]+gy*light[1])
    rgb*=(1+np.clip(lam*0.10,-.18,.20))[...,None]
    M=np.float32([[1,0,10],[0,1,13]])
    sh=cv2.warpAffine(alpha,M,(W,H));sh=cv2.GaussianBlur(sh,(0,0),7)
    ao=cv2.GaussianBlur(alpha,(0,0),4)
    sand_shadow=np.clip(sh*0.40+ao*0.22,0,.5)*(1-alpha)
    return rgb,alpha,height,sand_shadow,plates

if __name__=='__main__':
    import time,json;t=time.time()
    mask=footprint()
    low=world_poly_mask(G['levels']['0'])
    dl=ndi.distance_transform_edt(low>0.5).astype(np.float32)/SC
    zone=np.clip(dl/420,0,1)
    rgb,a,h,sh,plates=render(mask,zone)
    print('plates',len(plates),'big',sum(p['tier']==1 for p in plates),'t',time.time()-t,'hmax',h.max())
    np.save('reef_rgb.npy',rgb);np.save('reef_a.npy',a);np.save('reef_h.npy',h);np.save('reef_sh.npy',sh)
    json.dump(plates,open('plates.json','w'))
    sand=np.array([246,233,204],np.float32)
    img=sand*(1-sh[...,None]*np.array([.30,.26,.16],np.float32))
    img=img*(1-a[...,None])+rgb*a[...,None]
    save(img,'reef_preview.png')
    Image.fromarray(np.clip(img,0,255).astype(np.uint8)).resize((1600,900),Image.LANCZOS).save('reef_preview_small.jpg',quality=90)

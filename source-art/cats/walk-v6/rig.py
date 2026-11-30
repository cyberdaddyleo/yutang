"""Painted-cat walk rig (v6).

Each breed's own key drawing is split into a torso layer and the legs that
protrude from it (cut at the 'armpits' of the silhouette). The legs then step
in a real four-beat walk: a paw reaches forward, plants, stays on the ground
while the body passes over it, lifts and swings forward again. Each limb
swings from a joint hidden inside the body, so its upper part is always
covered by the torso. The far leg of a visible pair is the same painted leg,
drawn behind the body half a cycle later.

Nothing is redrawn: every pixel comes from the breed's original artwork.
"""
import numpy as np, cv2, json, sys, os
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from seg import cell,BREEDS,RECTS
from legs import find_limbs

TAU=2*np.pi
BETA=.62                                   # duty factor of a relaxed walk
HEADING={'toward':np.array([-.78,.62]),'away':np.array([-.66,-.75])}
for k in HEADING:HEADING[k]=HEADING[k]/np.linalg.norm(HEADING[k])

def over(dst,src):
    sa=src[...,3:4];da=dst[...,3:4];oa=sa+da*(1-sa)
    rgb=(src[...,:3]*sa+dst[...,:3]*da*(1-sa))/np.maximum(oa,1e-6)
    return np.concatenate([rgb,oa],-1)

def place(layer,dx,dy,rot=0,pivot=(0,0),scale=1.0,dark=1.0):
    H,W=layer.shape[:2]
    M=cv2.getRotationMatrix2D((float(pivot[0]),float(pivot[1])),-np.degrees(rot),scale)
    M[0,2]+=dx;M[1,2]+=dy
    pre=layer.copy();pre[...,:3]*=pre[...,3:4]
    w=cv2.warpAffine(pre,M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=0)
    a=w[...,3:4];rgb=np.where(a>1e-4,w[...,:3]/np.maximum(a,1e-4),0)*dark
    return np.concatenate([np.clip(rgb,0,1),a],-1)

def inside(mask,p,margin=4):
    x,y=int(round(p[0])),int(round(p[1]));H,W=mask.shape
    if not(margin<=x<W-margin and margin<=y<H-margin):return False
    return bool(mask[y-margin:y+margin+1,x-margin:x+margin+1].all())

def stride_px(info):
    """How far the body passes over a planted paw, in sprite px.

    A strolling cat covers about three quarters of its body per full cycle
    (the reference clip steps at ~0.7 cycles per second). These painted cats
    have much shorter legs, so their stride is shorter and a little quicker:
    about one cycle per second at strolling speed."""
    return info['body']*.36

def analyse(rgba,view):
    found=find_limbs(rgba,view);legs={}
    for name,p in found['limbs'].items():
        if view=='away' and name=='fore':continue          # small, unreliable stubs stay painted
        m=p['mask'];L=float(p['length'])
        if name=='hind' and view=='toward' and (L<26 or m.sum()<350):continue
        a=np.asarray(p['a'],np.float32);b=np.asarray(p['b'],np.float32);root=(a+b)/2
        tip=np.asarray(p['tip'],np.float32)
        legs[name]=dict(mask=m,root=root,tip=tip,a=a,b=b,length=float(np.linalg.norm(tip-root)))
    info=dict(alpha=found['alpha'],legs=legs,centre=found['centre'],heading=HEADING[view],body=float(np.sqrt(found['area'])),view=view)
    u=info['heading'];S=stride_px(info);body=info['body']
    cut=np.zeros(info['alpha'].shape,bool)
    for leg in legs.values():cut|=leg['mask']
    torso=info['alpha']&~cut;info['torso_mask']=torso
    ys,xs=np.nonzero(torso);centre=np.array([xs.mean(),ys.mean()],np.float32)
    for name,leg in legs.items():
        main=(name=='fore')==(view=='toward')
        if main:
            # painted pose = one end of the stance; the limb hangs straight down mid-stance
            r0=1.0 if view=='toward' else 0.0;Sl=S;hs=body*.20
            for _ in range(24):
                J=leg['tip']-u*Sl*(r0-.5)-np.array([0,hs])
                if inside(torso,J):break
                hs+=body*.012
        else:
            # partly hidden limb, painted mid-stance: same pendulum, pivot above its mid-stance point
            r0=.42;Sl=S;hs=body*.22
            for _ in range(24):
                J=leg['tip']-u*Sl*(r0-.5)-np.array([0,hs])
                if inside(torso,J):break
                hs+=body*.012
        d=leg['tip']-J;ln=float(np.linalg.norm(d))
        leg.update(J=J.astype(np.float32),S=float(Sl),r0=float(r0),dir0=d/max(ln,1e-3),len0=ln,main=main)
    return info

def far_offset(info,name,tuck=5.0):
    """Where the far-side twin of a painted leg emerges: its cut end tucked just under the body edge."""
    leg=info['legs'][name];torso=info['torso_mask'];body=info['body'];view=info['view'];u=info['heading']
    perp=np.array([u[1],-u[0]]);perp=perp if perp[1]<0 else -perp
    base=perp*body*.12 if view=='toward' else np.array([body*.20,-body*.045])
    depth=ndi.distance_transform_edt(torso)
    H,W=torso.shape;best=None;bestCost=1e9
    for dy in range(-int(body*.22),int(body*.22)+1,2):
        for dx in range(-int(body*.22),int(body*.22)+1,2):
            off=base+np.array([dx,dy],np.float32);ok=True
            for p in (leg['root'],(leg['root']+leg['a'])/2,(leg['root']+leg['b'])/2):
                q=p+off;x,y=int(round(q[0])),int(round(q[1]))
                if not(0<=x<W and 0<=y<H) or depth[y,x]<tuck:ok=False;break
            if not ok:continue
            # stay on the far side: never drift across the near leg
            cost=dx*dx+dy*dy
            if cost<bestCost:best,bestCost=off,cost
    return best if best is not None else base

def layers(rgba,info):
    img=rgba.astype(np.float32)/255;A=img[...,3]
    cut=np.zeros(A.shape,bool)
    for leg in info['legs'].values():cut|=leg['mask']
    # the fine fur fringe around a leg (outside the cleaned silhouette) travels with it
    near=ndi.distance_transform_edt(~cut)<4
    fringe=(A>0.02)&near&~info['alpha']
    d=ndi.distance_transform_edt(~(cut|fringe))
    torso=img.copy();torso[...,3]=A*np.clip(d/2.2,0,1)
    out={'torso':torso}
    yy,xx=np.mgrid[0:A.shape[0],0:A.shape[1]].astype(np.float32)
    for name,leg in info['legs'].items():
        own=leg['mask']|(fringe&(ndi.distance_transform_edt(~leg['mask'])<4))
        L=img.copy();L[...,3]=A*own
        # A short hidden continuation above the cut, mirrored from the limb's own
        # fur, so a swinging limb never shows a hard end under the body.
        ab=leg['b']-leg['a'];ab/=max(1e-3,np.linalg.norm(ab));nrm=np.array([-ab[1],ab[0]],np.float32)
        if np.dot(nrm,leg['tip']-leg['root'])<0:nrm=-nrm              # normal points down the limb
        dist=(xx-leg['root'][0])*nrm[0]+(yy-leg['root'][1])*nrm[1]     # >0 on the limb side of the cut
        sx=xx-2*np.minimum(dist,0)*nrm[0];sy=yy-2*np.minimum(dist,0)*nrm[1]
        pre=L.copy();pre[...,:3]*=pre[...,3:4]
        mir=cv2.remap(pre,sx.astype(np.float32),sy.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=0)
        margin=max(14.0,leg['length']*.85);fade=np.clip((1+dist/margin)*3,0,1)
        ma=mir[...,3]*np.where(dist<0,fade,1.0)
        rgb=np.where(mir[...,3:4]>1e-4,mir[...,:3]/np.maximum(mir[...,3:4],1e-4),0)
        full=np.concatenate([rgb,ma[...,None]],-1)
        proj=(xx-leg['J'][0])*leg['dir0'][0]+(yy-leg['J'][1])*leg['dir0'][1]
        shade=1-0.13*np.clip(1.25-proj/max(leg['len0'],1),0,1)       # darker where it tucks under the body
        full[...,:3]*=shade[...,None]
        out[name]=full
        out[name+'_cut']=np.clip(dist,-40,40).astype(np.float32)
    return out

def foot(psi):
    """psi in [0,1): 0 = touch-down at full reach. Returns (reach 1..0, lift 0..1)."""
    psi%=1
    if psi<BETA:return 1-psi/BETA,0.0
    t=(psi-BETA)/(1-BETA);e=t*t*(3-2*t)
    return e,float(np.sin(np.pi*t)**1.1)

def pose(leg,u,reach,lift,offset=(0,0)):
    """Rigid placement of a limb layer: swing about its joint so the paw follows the ground track."""
    J=leg['J'];P=leg['tip']+u*leg['S']*(reach-leg['r0'])-np.array([0,leg['S']*.10*lift])
    d=P-J;ln=float(np.linalg.norm(d));d=d/max(ln,1e-3)
    rot=np.arctan2(d[1],d[0])-np.arctan2(leg['dir0'][1],leg['dir0'][0])
    slide=min(0.0,ln-leg['len0'])        # never pull the limb out further than it was painted
    return dict(rot=rot,dx=d[0]*slide+offset[0],dy=d[1]*slide+offset[1],pivot=J)

def frame(L,info,phi):
    u=info['heading'];view=info['view'];legs=info['legs']
    canvas=np.zeros_like(L['torso']);TA=L['torso'][...,3]
    def put(name,reach,lift,offset=(0,0),scale=1,dark=1,far=False):
        nonlocal canvas
        p=pose(legs[name],u,reach,lift,offset)
        layer=place(L[name],p['dx'],p['dy'],rot=p['rot'],pivot=p['pivot'],scale=scale,dark=dark)
        # hidden continuation shows only beneath the torso; an exposed cut end fades like fur
        H,W=TA.shape;M=cv2.getRotationMatrix2D((float(p['pivot'][0]),float(p['pivot'][1])),-np.degrees(p['rot']),scale);M[0,2]+=p['dx'];M[1,2]+=p['dy']
        cutd=cv2.warpAffine(L[name+'_cut'],M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=40)
        if far:
            # the twin's hidden end shows only beneath the torso; an exposed cut fades like fur
            vis=np.where(cutd<0,TA,TA+(1-TA)*np.clip(cutd/5.0,0,1));layer[...,3]*=vis
        canvas=over(canvas,layer)
    if view=='toward':
        rB,lB=foot(phi+.5);rA,lA=foot(phi)
        put('fore',rB,lB,offset=info['far']['fore'],dark=.90,far=True)      # far fore leg
        if 'hind' in legs:
            rC,lC=foot(phi+.25)          # lateral sequence: near hind lands a quarter cycle before near fore
            put('hind',rC,lC)
        put('fore',rA,lA)
    else:
        rA,lA=foot(phi);rB,lB=foot(phi+.5)
        put('hind',rB,lB,offset=info['far']['hind'],dark=.90,far=True)      # far hind leg
        put('hind',rA,lA)
    canvas=over(canvas,L['torso'])
    return canvas

def clean(rgba):
    """Drop export dust that is not attached to the cat (whiskers stay: they touch the face)."""
    a=rgba[...,3]>22;lab,n=ndi.label(cv2.dilate(a.astype(np.uint8),np.ones((5,5),np.uint8))>0)
    if n<=1:return rgba
    keep=1+int(np.argmax(ndi.sum(a,lab,range(1,n+1))));out=rgba.copy();out[...,3]=np.where(lab==keep,rgba[...,3],0);return out

def build(breed,view):
    rgba=clean(cell(breed,0 if view=='toward' else 4));info=analyse(rgba,view)
    main='fore' if view=='toward' else 'hind'
    info['far']={main:far_offset(info,main)}
    return rgba,info,layers(rgba,info)

def sheet(frames,cols,bg=(70,95,75),scale=1):
    H,W=frames[0].shape[:2];rows=(len(frames)+cols-1)//cols
    sh=np.zeros((H*rows,W*cols,4),np.float32)
    for i,f in enumerate(frames):sh[(i//cols)*H:(i//cols+1)*H,(i%cols)*W:(i%cols+1)*W]=f
    b=np.array(bg,np.float32)/255;rgb=sh[...,:3]*sh[...,3:4]+b*(1-sh[...,3:4])
    im=Image.fromarray((np.clip(rgb,0,1)*255).astype(np.uint8))
    return im if scale==1 else im.resize((int(im.width*scale),int(im.height*scale)),Image.LANCZOS)

if __name__=='__main__':
    breed=sys.argv[1] if len(sys.argv)>1 else 'british-shorthair'
    for view in ('toward','away'):
        rgba,info,L=build(breed,view)
        print(breed,view,'body',round(info['body']),'S',round(stride_px(info)),'far',{k:v.round(0).tolist() for k,v in info['far'].items()},{k:(round(v['length']),v['J'].round(0).tolist(),v['tip'].round(0).tolist()) for k,v in info['legs'].items()})
        n=12;fr=[frame(L,info,i/n) for i in range(n)]
        sheet(fr[::2],6,scale=1.0).save(f'proto_{breed}_{view}.png')

"""Coast v6 bed plate: dry sand + reference-style reefs + anemones + palm shadows.

The same image is the dry background AND the seabed refracted by the water
shader, so nothing is baked that depends on the tide.
"""
import sys,os,json,time
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
from scipy import ndimage as ndi
from geo import G,SC,world_poly_mask
import reef as RF
from palm import frond

TAU=2*np.pi
H,W=OH,OW
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)

def sand_layer():
    base=np.array([247,233,203],np.float32)
    lo=noise((H,W),260,seed=201,octaves=2)
    sand=np.broadcast_to(base,(H,W,3)).copy()
    sand*=(1+0.022*lo)[...,None]
    # warm / cool drift
    wc=noise((H,W),180,seed=202)
    sand*=(1+np.array([.010,.0,-.018],np.float32)*wc[...,None])
    # broad soft wind bands (the reference beach has pale diagonal streaks)
    warp=noise((H,W),90,seed=203)*30+noise((H,W),28,seed=204)*7
    th=np.deg2rad(-24)
    ph=(xx*np.cos(th)+yy*np.sin(th)+warp)/118*TAU
    band=np.sin(ph)+0.4*np.sin(ph*2.1+1.1)
    sand*=(1+0.020*band*smoothstep(-.6,1.0,noise((H,W),150,seed=205)))[...,None]
    # fine ripple marks
    th2=np.deg2rad(-31)
    ph2=(xx*np.cos(th2)+yy*np.sin(th2)+warp*.55)/23*TAU
    rip=np.sin(ph2)+0.3*np.sin(ph2*2+.7)
    sand*=(1+0.011*rip*smoothstep(-.3,1.2,noise((H,W),110,seed=206)))[...,None]
    # grain and a few bright / dark specks
    sand*=(1+0.014*noise((H,W),0.8,seed=207)+0.010*noise((H,W),2.4,seed=208))[...,None]
    spk=smoothstep(3.1,3.5,noise((H,W),1.0,seed=209));sand=lerp(sand,np.array([255,252,244],np.float32),spk*.7)
    spk2=smoothstep(3.2,3.6,noise((H,W),1.0,seed=210));sand=lerp(sand,np.array([196,168,130],np.float32),spk2*.55)
    return sand

def seabed_marks(sand,low):
    """Small dimples and shell grit that only read under water (reference)."""
    dl=ndi.distance_transform_edt(low>0.5).astype(np.float32)/SC
    r=np.random.default_rng(31)
    n=900;out=sand.copy()
    m=np.zeros((H,W),np.float32);hl=np.zeros((H,W),np.float32)
    for _ in range(n):
        x=r.uniform(0,W);y=r.uniform(0,H)
        w=r.uniform(5,13);h=w*r.uniform(.45,.75);a=r.uniform(0,np.pi)
        cv2.ellipse(m,(int(x*4),int(y*4)),(int(w*4),int(h*4)),np.degrees(a),0,360,float(r.uniform(.35,1)),-1,cv2.LINE_AA,2)
        cv2.ellipse(hl,(int((x-1.6)*4),int((y-2.0)*4)),(int(w*4),int(h*4)),np.degrees(a),200,330,1.0,max(1,int(1.2)),cv2.LINE_AA,2)
    m=cv2.GaussianBlur(m,(0,0),1.3);hl=cv2.GaussianBlur(hl,(0,0),.9)
    vis=0.35+0.65*smoothstep(0,90,dl)
    out*=(1-0.085*m*vis)[...,None]
    out=lerp(out,np.array([255,250,238],np.float32),hl*0.10*vis)
    return out

def palm_mask():
    m=np.zeros((H,W),np.uint8)
    # crown 1: on the open beach at the right (world ~1440,470)
    cx,cy=2890,930
    angs=np.linspace(0,TAU,10)[:-1]+0.21
    r=np.random.default_rng(5)
    for i,a in enumerate(angs):frond(m,cx,cy,a+r.uniform(-.12,.12),r.uniform(300,370),r.uniform(96,120),seed=40+i)
    cv2.circle(m,(cx*4,cy*4),26*4,255,-1,cv2.LINE_AA,2)
    trunk=np.array([[cx,cy],[cx+150,cy-36],[cx+330,cy-60],[cx+520,cy-70]],np.float32)
    for i in range(len(trunk)-1):
        cv2.line(m,tuple(np.round(trunk[i]*4).astype(int)),tuple(np.round(trunk[i+1]*4).astype(int)),255,int(30-i*3),cv2.LINE_AA,2)
    # crown 2: only its tips enter from the lower edge
    cx,cy=1930,1905
    for i,a in enumerate([-2.5,-2.15,-1.8,-1.45,-1.1,-.75,-.4]):frond(m,cx,cy,a+r.uniform(-.08,.08),r.uniform(290,350),r.uniform(92,112),seed=70+i)
    f=m.astype(np.float32)/255
    return cv2.GaussianBlur(f,(0,0),2.2)*0.72+cv2.GaussianBlur(f,(0,0),9)*0.28

ANEM=[((196,58,128),(255,206,226),(118,206,196)),((206,74,150),(255,220,236),(126,214,204)),((150,120,214),(236,226,255),(120,208,206)),
      ((168,140,226),(244,236,255),(140,214,200)),((120,196,190),(232,255,248),(74,150,150)),((228,128,96),(255,226,206),(250,206,150))]
def draw_anemone(rgb,cx,cy,Ra,seed):
    r=np.random.default_rng(seed);S=3
    pad=int(Ra*1.25+8);x0,y0=int(cx-pad),int(cy-pad);x1,y1=x0+2*pad,y0+2*pad
    if x0<0 or y0<0 or x1>W or y1>H:return False
    edge,core,cen=ANEM[int(r.choice(len(ANEM),p=[.24,.22,.16,.14,.14,.10]))]
    n=int(r.integers(15,21));sz=2*pad*S
    A=np.zeros((sz,sz),np.float32);C=np.zeros((sz,sz),np.float32)
    c0=pad*S
    def strip(mask,a0,r0,r1,w0,curve,val):
        pts=[];k=14
        for j in range(k+1):
            u=j/k;rr=r0+(r1-r0)*u;a=a0+curve*u*u
            pts.append((c0+np.cos(a)*rr*S,c0+np.sin(a)*rr*S,a,u))
        left=[];right=[]
        for x,y,a,u in pts:
            w=w0*S*(np.sin(np.pi*min(1,u*1.15+.12))**.8)*(1-.55*u)
            left.append((x-np.sin(a)*w,y+np.cos(a)*w));right.append((x+np.sin(a)*w,y-np.cos(a)*w))
        poly=np.array(left+right[::-1],np.float32)
        cv2.fillPoly(mask,[np.round(poly*4).astype(np.int32)],val,cv2.LINE_AA,2)
    order=r.permutation(n)
    for i in order:
        a0=i/n*TAU+r.uniform(-.09,.09);L=Ra*r.uniform(.78,1.04);curve=r.uniform(-.22,.22);w0=Ra*r.uniform(.085,.112)
        strip(A,a0,Ra*.13,L,w0,curve,1.0);strip(C,a0,Ra*.22,L*.92,w0*.40,curve,1.0)
    A=cv2.resize(A,(2*pad,2*pad),interpolation=cv2.INTER_AREA);C=cv2.resize(C,(2*pad,2*pad),interpolation=cv2.INTER_AREA)
    yy2,xx2=np.mgrid[0:2*pad,0:2*pad].astype(np.float32);rho=np.hypot(xx2-pad,yy2-pad)
    sub=rgb[y0:y1,x0:x1]
    # soft contact shadow under the tentacle crown
    sh=cv2.GaussianBlur(np.roll(np.roll(A,3,0),3,1),(0,0),3.2)
    sub*=(1-0.36*sh*(1-A))[...,None]
    grad=np.clip(rho/Ra,0,1)[...,None]
    ecol=np.array(edge,np.float32)*(1-.18*grad)+np.array(core,np.float32)*.18*grad
    sub[:]=sub*(1-A[...,None])+ecol*A[...,None]
    sub[:]=sub*(1-C[...,None]*.82)+np.array(core,np.float32)*C[...,None]*.82
    # oral disc
    d1=np.clip((Ra*.21-rho)/1.5,0,1);d2=np.clip((Ra*.12-rho)/1.5,0,1)
    sub[:]=sub*(1-d1[...,None])+np.array(edge,np.float32)*.62*d1[...,None]
    sub[:]=sub*(1-d2[...,None])+np.array(cen,np.float32)*d2[...,None]
    return True

def build():
    t=time.time()
    low=world_poly_mask(G['levels']['0'])
    dl=ndi.distance_transform_edt(low>0.5).astype(np.float32)/SC
    zone=np.clip(dl/420,0,1)
    mask=RF.footprint()
    high=world_poly_mask(G['levels']['1']);mid=world_poly_mask(G['levels']['0.5'])
    rrgb,ra,rh,rsh,plates=RF.render(mask,zone,dry=1-high)
    print('reef',time.time()-t)
    sand=sand_layer();sand=seabed_marks(sand,low)
    shade=np.array([.30,.24,.13],np.float32)
    sand=sand*(1-rsh[...,None]*shade*2.0)
    bed=sand*(1-ra[...,None])+rrgb*ra[...,None]
    # anemones on some large plates
    r=np.random.default_rng(77);count=0
    for k,p in enumerate(plates):
        if p['tier']!=1:continue
        # anemones only live where the sea covers the reef for most of the tide
        if mid[int(np.clip(p['y'],0,H-1)),int(np.clip(p['x'],0,W-1))]<.5:continue
        if r.random()>.50:continue
        Ra=p['r']*r.uniform(.60,.80)
        ox,oy=r.uniform(-.12,.12,2)*p['r']
        if draw_anemone(bed,p['x']+ox,p['y']+oy,Ra,seed=900+k):count+=1
    # a few small ones on the fringe
    for k,p in enumerate(plates):
        if p['tier']!=2 or p['r']<28 or mid[int(np.clip(p['y'],0,H-1)),int(np.clip(p['x'],0,W-1))]<.5 or r.random()>.10:continue
        if draw_anemone(bed,p['x'],p['y'],p['r']*r.uniform(.62,.8),seed=1900+k):count+=1
    print('anemones',count)
    palm=palm_mask()
    bed=bed*(1-palm[...,None]*np.array([.235,.215,.175],np.float32))
    # ---- relief data: R reef height (0..64 units), G bathymetry hollows, B reef coverage
    # broad, soft offshore hollows (world-px scale; the shader only uses them in deeper water)
    bath=noise((900,1600),150,seed=301,octaves=1)*.8+noise((900,1600),70,seed=302)*.35
    bath=smoothstep(-.6,1.6,bath)
    out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'out');os.makedirs(out,exist_ok=True)   # copy bed.webp + relief.png to public/assets/coast/art-v6/
    save(bed,out+'/bed.png')
    save(bed,out+'/bed.webp',q=90)
    small=lambda a:cv2.resize(a.astype(np.float32),(1600,900),interpolation=cv2.INTER_AREA)
    rel=np.clip(np.stack([small(np.clip(rh/64,0,1)),bath,small(np.clip(ra,0,1))],-1)*255,0,255).astype(np.uint8)
    Image.fromarray(rel).save(out+'/relief.png',optimize=True)
    Image.fromarray(np.clip(bed,0,255).astype(np.uint8)).resize((1600,900),Image.LANCZOS).save(out+'/bed_preview.jpg',quality=90)
    json.dump(plates,open(out+'/plates.json','w'))
    for f in sorted(os.listdir(out)):print(f,os.path.getsize(out+'/'+f))
    print('total',time.time()-t)

if __name__=='__main__':build()

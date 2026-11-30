import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
def frond(m,cx,cy,angle,length,width,seed):
    r=np.random.default_rng(seed);S=4
    curve=r.uniform(-0.35,0.35);droop=r.uniform(0.0,0.25)
    n=90;pts=[]
    for i in range(n):
        u=i/(n-1);a=angle+curve*u*u
        pts.append((cx+np.cos(a)*length*u - np.sin(a)*droop*length*u*u, cy+np.sin(a)*length*u + np.cos(a)*droop*length*u*u, a))
    arr=np.array([[p[0]*S,p[1]*S] for p in pts],np.int32)
    cv2.polylines(m,[arr],False,255,thickness=S*4,lineType=cv2.LINE_AA,shift=2)
    step=3
    for j in range(8,n-2,step):
        x,y,a=pts[j];u=j/(n-1)
        L=width*(0.25+0.95*np.sin(np.pi*min(1,u*1.05))**0.7)*(1-0.35*u)
        for side in (-1,1):
            b=a+side*(0.62+0.25*u)+r.uniform(-.08,.08)
            # tapered leaflet polygon slightly curved toward the tip
            tip=(x+np.cos(b)*L,y+np.sin(b)*L);mid=(x+np.cos(b-side*0.12)*L*0.55,y+np.sin(b-side*0.12)*L*0.55)
            w=max(2.2,5.0*(1-u*0.5))
            nx,ny=-np.sin(b),np.cos(b)
            poly=np.array([[x+nx*w*0.5,y+ny*w*0.5],[mid[0]+nx*w*0.6,mid[1]+ny*w*0.6],tip,[mid[0]-nx*w*0.6,mid[1]-ny*w*0.6],[x-nx*w*0.5,y-ny*w*0.5]])
            cv2.fillPoly(m,[np.round(poly*S).astype(np.int32)],255,lineType=cv2.LINE_AA,shift=2)
def palm_shadow(shape):
    m=np.zeros(shape,np.uint8)
    for i,(ang,ln) in enumerate([(3.05,640),(2.6,590),(3.5,560),(2.2,500),(3.9,450),(1.85,400)]):frond(m,3330,560,ang,ln,150,seed=i)
    for i,(ang,ln) in enumerate([(-0.5,600),(-0.92,560),(-0.1,500),(-1.32,450)]):frond(m,-140,1960,ang,ln,140,seed=20+i)
    return m.astype(np.float32)/255
if __name__=='__main__':
    p=palm_shadow((OH,OW));Image.fromarray((255-p*120).astype(np.uint8)).crop((2300,0,3200,1100)).resize((720,880)).save('palm_test.jpg')

import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from common import *
from scipy import ndimage as ndi
G=load_geo()
SC=OW/1600.0
def world_poly_mask(points):
    return poly_mask(points,scale=SC)
def level_mask(i):
    # geo 'levels' stores boundaries in world px at levels 0,.25,.5,.75,1
    return world_poly_mask(G['levels'][i])
def rock_alpha():
    # registered rock alpha of art-reference-v2/terrain-clean.webp, exactly as the game derives it
    a=np.array(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'rock-footprint.png')).convert('L')).astype(np.float32)/255
    return cv2.resize(a,(OW,OH),interpolation=cv2.INTER_CUBIC)
if __name__=='__main__':
    print(G['w'],G['h'],type(G['levels']),len(G['levels']),type(G['levels'][0]),len(G['levels'][0]),G['levels'][0][:2])
    print(G['shore'] if not isinstance(G['shore'],list) else [len(s) for s in G['shore']])

"""Turn the raw renders into the files the app ships:

  public/assets/tank/scenery/<name>.webp          the piece, trimmed
  public/assets/tank/scenery/<name>-shadow.webp   its shadow on the sand, as its own sprite
  public/assets/tank/sand/<kind>.webp             floor strips, fading out toward the back
  src/themes/tank/art-manifest.js                 sizes, standing points, floor height map

usage: python3 post.py [raw dir] [project root]
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'out', 'raw')
ROOT = sys.argv[2] if len(sys.argv) > 2 else os.path.abspath(os.path.join(HERE, '..', '..'))
SCENERY = os.path.join(ROOT, 'public', 'assets', 'tank', 'scenery')
SAND = os.path.join(ROOT, 'public', 'assets', 'tank', 'sand')
os.makedirs(SCENERY, exist_ok=True); os.makedirs(SAND, exist_ok=True)

PIECES = ['seiryu-peak', 'seiryu-ridge', 'seiryu-low', 'seiryu-small', 'taihu-tall', 'taihu-arch', 'layered-cliff', 'layered-low',
          'pebbles', 'moon-gate', 'bridge', 'pavilion', 'pagoda', 'jar', 'vase', 'wood-reach', 'wood-stump']
MAX_EDGE = 1100          # longest side kept; enough for a 4K desktop at the sizes pieces are shown


def bbox(mask, pad=2):
    ys, xs = np.where(mask)
    if not len(xs): return None
    h, w = mask.shape
    return max(0, xs.min() - pad), max(0, ys.min() - pad), min(w, xs.max() + 1 + pad), min(h, ys.max() + 1 + pad)


def piece(name):
    p = os.path.join(RAW, name + '.png'); sp = os.path.join(RAW, name + '.shadow.png'); jp = os.path.join(RAW, name + '.json')
    if not (os.path.exists(p) and os.path.exists(sp) and os.path.exists(jp)): return None
    meta = json.load(open(jp))
    if 'px_per_unit' not in meta or len(meta.get('foot', [])) != 2: return None
    img = Image.open(p).convert('RGBA'); W, H = img.size
    a = np.asarray(img).astype(np.float32) / 255
    alpha = a[..., 3]
    box = bbox(alpha > .03)
    if not box: return None
    foot = (meta['foot'][0] * W, meta['foot'][1] * H); ppu = meta['px_per_unit']
    # shadow = what the catcher pass adds beyond the piece itself
    sh = np.asarray(Image.open(sp).convert('RGBA').resize((W, H), Image.BILINEAR)).astype(np.float32) / 255
    solid = ndimage.binary_dilation(alpha > .5, iterations=3)
    s = np.clip((sh[..., 3] - alpha) / np.maximum(1e-3, 1 - alpha), 0, 1)
    s[alpha > .97] = 0
    # under the piece the catcher pass cannot be told apart from it: continue the shadow there
    filled = ndimage.gaussian_filter(np.where(solid, 0, s), 6) / np.maximum(1e-3, ndimage.gaussian_filter((~solid).astype(np.float32), 6))
    s = np.where(solid, np.minimum(filled, 1), s)
    s = ndimage.gaussian_filter(s, 1.5); s[s < .02] = 0
    sbox = bbox(s > .03, 4)
    x0, y0, x1, y1 = box
    crop = img.crop(box); scale = min(1.0, MAX_EDGE / max(crop.size))
    if scale < 1: crop = crop.resize((round(crop.width * scale), round(crop.height * scale)), Image.LANCZOS)
    crop.save(os.path.join(SCENERY, name + '.webp'), quality=92, method=6)
    entry = dict(file=f'assets/tank/scenery/{name}.webp', w=crop.width, h=crop.height, ppu=round(ppu * scale, 3),
                 foot=[round((foot[0] - x0) * scale, 1), round((foot[1] - y0) * scale, 1)])
    if sbox:
        sx0, sy0, sx1, sy1 = sbox
        sc = scale * .5                                   # shadows are soft: half the resolution is plenty
        sa = Image.fromarray((np.clip(s[sy0:sy1, sx0:sx1], 0, 1) * 255).astype(np.uint8))
        sa = sa.resize((max(1, round(sa.width * sc)), max(1, round(sa.height * sc))), Image.BILINEAR)
        simg = Image.merge('RGBA', [Image.new('L', sa.size, 0)] * 3 + [sa])
        simg.save(os.path.join(SCENERY, name + '-shadow.webp'), quality=80, method=6)
        entry['shadow'] = dict(file=f'assets/tank/scenery/{name}-shadow.webp', w=sa.width, h=sa.height, scale=round(1 / .5, 3),
                               dx=round((sx0 - x0) * scale, 1), dy=round((sy0 - y0) * scale, 1))
    # coarse alpha mask for picking: 1 bit per cell, 48 columns
    mw = 48; mh = max(1, round(mw * crop.height / crop.width))
    m = np.asarray(crop.split()[3].resize((mw, mh), Image.BILINEAR)) > 60
    entry['mask'] = dict(w=mw, h=mh, rows=[''.join('1' if v else '0' for v in row) for row in m])
    return entry


def sand(kind, meta):
    p = os.path.join(RAW, f'sand-{kind}.png')
    if not os.path.exists(p): return None
    img = Image.open(p).convert('RGBA'); W, H = img.size
    a = np.asarray(img).astype(np.float32)
    # the back of the bed dissolves into the water: a soft, slightly uneven fade over the top of the strip
    rng = np.random.default_rng(3)
    wob = ndimage.gaussian_filter1d(rng.normal(size=W), 60) * 26
    yy = np.arange(H)[:, None] - wob[None, :] * (H / 512)
    fade = np.clip((yy - .02 * H) / (.2 * H), 0, 1) ** 1.3
    a[..., 3] *= fade
    Image.fromarray(a.astype(np.uint8)).save(os.path.join(SAND, kind + '.webp'), quality=88, method=6)
    return f'assets/tank/sand/{kind}.webp'


def main():
    art = {}
    for name in PIECES:
        e = piece(name)
        if e: art[name] = e; print('piece', name, e['w'], e['h'], 'ppu', e['ppu'])
        else: print('skip ', name)
    sm = json.load(open(os.path.join(RAW, 'sand.json')))
    floors = {}
    for kind in ('white', 'gold', 'dark', 'pebble'):
        f = sand(kind, sm)
        if f: floors[kind] = f; print('sand ', kind)
    floor = dict(w=sm['res'][0], h=sm['res'][1], ppu=round(sm['px_per_unit'], 3), width=sm['width'], depth=sm['depth'], rise=sm['rise'],
                 pitch=sm['pitch'], front=round(sm['front'][1], 5), back=round(sm['back'][1], 5), origin=round(sm['origin'][1], 5),
                 files=floors, heights=sm['heights'])
    out = os.path.join(ROOT, 'src', 'themes', 'tank', 'art-manifest.js')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w') as f:
        f.write('// Generated by source-art/tank/post.py from the Blender renders. Do not edit by hand.\n')
        f.write('export const TANK_ART = ' + json.dumps(art, ensure_ascii=False, separators=(',', ':')) + ';\n')
        f.write('export const TANK_FLOOR = ' + json.dumps(floor, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('manifest', out, len(art), 'pieces')


if __name__ == '__main__':
    main()

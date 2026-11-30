"""The tank floor: a wide bed of sand seen by the same camera as the scenery, with
the cut-away front edge (sand over dark soil) that you see through aquarium glass.

usage: python3 sand.py <white|gold|dark|pebble|all> [--draft]
Outputs <name>.png plus one shared sand.json describing how the floor maps to the picture.
"""
import sys, os, math, json, time
import numpy as np
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C, sdf as S
from ornaments import Mat

DRAFT = '--draft' in sys.argv
WIDTH, DEPTH = 34.0, 6.0            # world units: left-right, front-back
RISE = .55                          # the bed banks up toward the back, as aquascapers lay it
RES = (4096, 512)
ORTHO = 17.6                        # world units across the picture

KINDS = {
    #          grain cells/unit, colours (dark, mid, light), bump, speck contrast, top-layer colour of the cut
    'white':  dict(scale=46, cols=((.34, .34, .32), (.66, .65, .61), (.93, .92, .88)), bump=1.0, rough=.9),
    'gold':   dict(scale=50, cols=((.26, .17, .08), (.60, .44, .23), (.86, .72, .46)), bump=1.0, rough=.88),
    'dark':   dict(scale=42, cols=((.008, .009, .011), (.045, .05, .056), (.20, .21, .22)), bump=1.0, rough=.55),
    'pebble': dict(scale=8.5, cols=((.10, .09, .08), (.42, .36, .28), (.80, .78, .72)), bump=1.0, rough=.42, pebble=True),
}


def height(x, y, nz):
    """Dune height of the bed at world (x, y).  y = -DEPTH/2 is the glass."""
    p = np.stack([x * .16, y * .22, np.zeros_like(x) + .37])
    t = (y + DEPTH / 2) / DEPTH
    return RISE * t ** 1.25 + nz.fbm(p, 3) * .17 * (.3 + .7 * t) + nz.fbm(p * 3.4 + 5, 3) * .04


def build_mesh(nz):
    nx, ny = (700, 150) if not DRAFT else (360, 80)
    xs = np.linspace(-WIDTH / 2, WIDTH / 2, nx); ys = np.linspace(-DEPTH / 2, DEPTH / 2 + 3.0, ny)
    X, Y = np.meshgrid(xs, ys, indexing='xy'); Z = height(X, Y, nz)
    verts = np.stack([X, Y, Z], -1).reshape(-1, 3); depth = np.zeros(len(verts), 'f'); front = np.zeros(len(verts), 'f')
    faces = [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)]
    # the cut face behind the glass: rows straight down from the front edge
    rows = 14; base = len(verts); skirt = []; sd = []
    for r in range(1, rows + 1):
        dz = 1.5 * r / rows
        skirt.append(np.stack([xs, np.full(nx, -DEPTH / 2), Z[0] - dz], -1)); sd.append(np.full(nx, dz))
    verts = np.concatenate([verts] + skirt); depth = np.concatenate([depth] + sd); front = np.concatenate([front, np.ones(nx * rows, 'f')])
    def idx(r, i): return i if r == 0 else base + (r - 1) * nx + i
    for r in range(rows):
        for i in range(nx - 1): faces.append((idx(r, i), idx(r + 1, i), idx(r + 1, i + 1), idx(r, i + 1)))
    o = C.new_object('bed', verts, faces, smooth=True)
    for key, val in (('cutdepth', depth), ('cutface', front)):
        a = o.data.attributes.new(key, 'FLOAT', 'POINT'); a.data.foreach_set('value', val.astype('f'))
    # keep the top/skirt edge hard
    C.modifier(o, 'EDGE_SPLIT', split_angle=math.radians(50))
    return o, Z, xs, ys


def material(kind):
    k = KINDS[kind]; M = Mat('sand-' + kind)
    vor = M.N.new('ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = k['scale']; vor.inputs['Randomness'].default_value = 1
    M.L.new(M.tc.outputs['Object'], vor.inputs['Vector'])
    rnd = M.xyz(vor.outputs['Color'])[0]
    col = M.ramp(rnd, [(.0, k['cols'][0]), (.45, k['cols'][1]), (1.0, k['cols'][2])])
    if k.get('pebble'):                                    # river stones: a few rust, slate and milk-white ones
        hue = M.xyz(vor.outputs['Color'])[1]
        col = M.mix(M.ramp(hue, [(.62, (0, 0, 0)), (.66, (1, 1, 1))]), col, M.ramp(M.xyz(vor.outputs['Color'])[2], [(.0, (.40, .20, .11)), (.5, (.16, .19, .22)), (1.0, (.86, .84, .78))]))
    else:                                                  # the odd dark or glassy grain
        col = M.mix(M.ramp(M.xyz(vor.outputs['Color'])[1], [(.93, (0, 0, 0)), (.95, (1, 1, 1))]), col, tuple(v * .25 for v in k['cols'][1]))
    col = M.mix(M.math('MULTIPLY', M.noise(.5, 3, .5), .1), col, k['cols'][1])            # broad, soft unevenness
    if k.get('pebble'):
        dome = M.math('SUBTRACT', 1.0, M.math('MULTIPLY', vor.outputs['Distance'], 1.7), clamp=True)
        hgt = M.math('POWER', dome, .6)
        col = M.mix(M.math('MULTIPLY', M.math('SUBTRACT', 1.0, dome, clamp=True), .8), col, (.03, .03, .03))   # dark gaps
    else:
        hgt = M.math('ADD', M.math('MULTIPLY', rnd, 1.0), M.math('MULTIPLY', M.noise(k['scale'] * 2.2, 2, .5), .5))
    # --- the cut: a band of the same sand, then soil
    cd = M.N.new('ShaderNodeAttribute'); cd.attribute_name = 'cutdepth'
    cf = M.N.new('ShaderNodeAttribute'); cf.attribute_name = 'cutface'
    wob = M.noise(.55, 4, .55, vec=M.coord('Object', (1, 0, 0)))
    edge = M.math('ADD', M.math('MULTIPLY', wob, .34), .06)                                 # sand thickness varies along the glass
    soil_f = M.ramp(M.math('SUBTRACT', cd.outputs['Fac'], edge), [(.0, (0, 0, 0)), (.035, (1, 1, 1))])
    soilv = M.N.new('ShaderNodeTexVoronoi'); soilv.inputs['Scale'].default_value = 26; M.L.new(M.tc.outputs['Object'], soilv.inputs['Vector'])
    soil = M.ramp(M.xyz(soilv.outputs['Color'])[0], [(.0, (.008, .007, .006)), (.6, (.03, .024, .018)), (1.0, (.075, .058, .042))])
    fade = M.ramp(cd.outputs['Fac'], [(.5, (1, 1, 1)), (1.3, (.25, .25, .25))])
    soil = M.mix(1.0, soil, fade, 'MULTIPLY')
    cut = M.mix(soil_f, M.mix(.25, col, (.3, .3, .3), 'MULTIPLY'), soil)
    final = M.mix(cf.outputs['Fac'], col, cut)
    M.set('Emission Color', cut); M.set('Emission Strength', M.math('MULTIPLY', cf.outputs['Fac'], .75))   # the cut is seen against the room light
    M.set('Base Color', final); M.set('Roughness', k['rough']); M.set('Specular IOR Level', .35 if k.get('pebble') or kind == 'dark' else .2)
    M.bump(M.math('ADD', hgt, M.math('MULTIPLY', soilv.outputs['Distance'], M.math('MULTIPLY', cf.outputs['Fac'], 1.2))), k['bump'], .03 if not k.get('pebble') else .09)
    return M.m


def build(kind, meta_only=False):
    t = time.time(); res = RES if not DRAFT else (2048, 256)
    C.reset(res=res, samples=40 if not DRAFT else 24, ortho_scale=ORTHO, look_z=0)
    nz = S.Noise(77)
    o, Z, xs, ys = build_mesh(nz)
    C.assign(o, material(kind))
    # even, directional light: the pool of lamp-light is added live in the tank
    C.light('sun', 'SUN', (0, 0, 10), 2.75, (1.0, .96, .9), size=6, rot=(math.radians(-10), math.radians(-34), 0))
    C.light('fill', 'AREA', (0, -12, 3), 500, (.78, .9, 1.0), size=30)
    s = bpy.context.scene; co = s.camera; p = math.radians(C.PITCH)
    # frame: glass edge of the bed a little above the bottom of the picture
    front_top = Vector((0, -DEPTH / 2, 0)); back = Vector((0, DEPTH / 2, RISE))
    def screen_y(v): return v.y * math.sin(p) + v.z * math.cos(p)
    view_h = ORTHO * res[1] / res[0]
    centre = screen_y(front_top) - .2 * view_h + view_h / 2          # 20% of the picture below the glass edge = the cut
    co.location = Vector((0, -30 * math.cos(p), 30 * math.sin(p))) + Vector((0, math.sin(p), math.cos(p))) * centre
    bpy.context.view_layer.update()
    def img(v):
        q = world_to_camera_view(s, co, v); return [float(q.x), float(1 - q.y)]
    hx = np.linspace(-WIDTH / 2, WIDTH / 2, 137); hy = np.linspace(-DEPTH / 2, DEPTH / 2, 25)
    HX, HY = np.meshgrid(hx, hy, indexing='xy'); H = height(HX, HY, nz)
    meta = dict(res=list(res), ortho=ORTHO, px_per_unit=res[0] / ORTHO, width=WIDTH, depth=DEPTH, rise=RISE, pitch=C.PITCH,
                front=img(front_top), back=img(back), origin=img(Vector((0, 0, 0))),
                heights=dict(nx=len(hx), ny=len(hy), x0=float(hx[0]), x1=float(hx[-1]), y0=float(hy[0]), y1=float(hy[-1]),
                             z=[round(float(v), 4) for v in H.ravel()]))
    json.dump(meta, open(os.path.join(C.OUT, 'raw', 'sand.json'), 'w'))
    if meta_only: return
    C.render(os.path.join(C.OUT, 'raw', 'sand-' + kind + '.png'))
    print('RENDERED sand', kind, round(time.time() - t, 1), 's')


if __name__ == '__main__':
    names = [a for a in sys.argv[1:] if not a.startswith('--')]
    if names == ['all']: names = list(KINDS)
    for nme in names: build(nme)

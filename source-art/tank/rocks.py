"""Rendered stones for the tank: Seiryu-style peaks, Taihu stones with holes, warm boulders.

usage: python3 rocks.py <name|all> [--draft]
"""
import sys, os, math, json, time
import numpy as np
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C, sdf as S

DRAFT = '--draft' in sys.argv


def to_object(name, verts, faces, cav, extra=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts.tolist(), [], faces.tolist()); me.update()
    for i, key in enumerate(('cav', 'cavwide')):
        a = me.attributes.new(key, 'FLOAT', 'POINT'); a.data.foreach_set('value', cav[:, i].astype('f'))
    for key, values in (extra or {}).items():
        a = me.attributes.new(key, 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(values, 'f'))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    return o


# ---------------------------------------------------------------- materials
def principled(m):
    return m.node_tree.nodes['Principled BSDF']


def set_in(b, name, value):
    if name in b.inputs: b.inputs[name].default_value = value


def stone_material(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True
    t = m.node_tree; N = t.nodes; L = t.links; b = principled(m)
    set_in(b, 'Roughness', .82); set_in(b, 'Specular IOR Level', .25)
    geo = N.new('ShaderNodeNewGeometry'); tc = N.new('ShaderNodeTexCoord')
    cav = N.new('ShaderNodeAttribute'); cav.attribute_name = 'cav'
    cavw = N.new('ShaderNodeAttribute'); cavw.attribute_name = 'cavwide'

    def noise_tex(scale, detail=8, rough=.6, dist=0.0, kind=None):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist
        if kind and hasattr(n, 'noise_type'): n.noise_type = kind
        L.new(tc.outputs['Object'], n.inputs['Vector']); return n

    def ramp(src, stops, interp='LINEAR'):
        r = N.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = interp
        el = r.color_ramp.elements
        while len(el) > 1: el.remove(el[-1])
        el[0].position = stops[0][0]; el[0].color = (*stops[0][1], 1)
        for pos, col in stops[1:]:
            e = el.new(pos); e.color = (*col, 1)
        L.new(src, r.inputs['Fac']); return r

    def mix(fac, a, bcol, blend='MIX'):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = blend
        for sock, val in ((x.inputs[0], fac), (x.inputs[6], a), (x.inputs[7], bcol)):
            if hasattr(val, 'links'): L.new(val, sock)
            else: sock.default_value = val if not isinstance(val, tuple) else (*val, 1)
        return x.outputs[2]

    def math_(op, a, bval=None, clamp=False):
        x = N.new('ShaderNodeMath'); x.operation = op; x.use_clamp = clamp
        for sock, val in ((x.inputs[0], a), (x.inputs[1], bval)):
            if val is None: continue
            if hasattr(val, 'links'): L.new(val, sock)
            else: sock.default_value = val
        return x.outputs[0]

    sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'], sep.inputs[0])
    up = math_('MULTIPLY_ADD', sep.outputs['Z'], .5); N[-1 if False else up.node.name].inputs[2].default_value = .5

    big = noise_tex(1.3, 6, .55, .4)
    mid = noise_tex(5.5, 8, .65, .2)
    fine = noise_tex(26, 10, .7)
    if kind == 'seiryu':
        base = ramp(big.outputs['Fac'], [(.25, (.060, .078, .098)), (.5, (.135, .165, .195)), (.78, (.25, .285, .31))])
        col = mix(math_('MULTIPLY', mid.outputs['Fac'], .55), base.outputs['Color'], (.33, .36, .375), 'MIX')
        # crevices stay dark, worn ridges go pale
        cavr = ramp(cav.outputs['Fac'], [(.30, (1, 1, 1)), (.5, (.5, .5, .5)), (.72, (0, 0, 0))])
        col = mix(.85, col, cavr.outputs['Color'], 'OVERLAY')
        # white calcite veins: two sets of warped bands
        for rot, scale, width in (((.5, .2, .3), .5, .992), ((1.3, .9, 2.0), .72, .995)):
            mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = rot
            L.new(tc.outputs['Object'], mp.inputs[0])
            w = N.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.inputs['Scale'].default_value = scale
            w.inputs['Distortion'].default_value = 5; w.inputs['Detail'].default_value = 5; w.inputs['Detail Scale'].default_value = 1.4
            L.new(mp.outputs[0], w.inputs['Vector'])
            line = ramp(w.outputs['Fac'], [(width - .006, (0, 0, 0)), (width, (1, 1, 1))])
            gate = ramp(big.outputs['Fac'], [(.38, (0, 0, 0)), (.6, (1, 1, 1))])
            f = math_('MULTIPLY', line.outputs['Color'], gate.outputs['Color'])
            brk = ramp(mid.outputs['Fac'], [(.36, (0, 0, 0)), (.52, (1, 1, 1))])
            f = math_('MULTIPLY', f, brk.outputs['Color'])
            col = mix(math_('MULTIPLY', f, .9), col, (.80, .82, .80))
        # pale dust settles on upward faces
        dust = ramp(up, [(.72, (0, 0, 0)), (.97, (1, 1, 1))])
        col = mix(math_('MULTIPLY', dust.outputs['Color'], .34), col, (.52, .54, .52))
        bump_strength = .42
    elif kind == 'taihu':
        base = ramp(big.outputs['Fac'], [(.2, (.42, .43, .40)), (.5, (.60, .61, .57)), (.8, (.74, .74, .69))])
        col = mix(math_('MULTIPLY', mid.outputs['Fac'], .35), base.outputs['Color'], (.50, .50, .47))
        cavr = ramp(cav.outputs['Fac'], [(.28, (1, 1, 1)), (.5, (.5, .5, .5)), (.75, (.02, .02, .02))])
        col = mix(.8, col, cavr.outputs['Color'], 'OVERLAY')
        wide = ramp(cavw.outputs['Fac'], [(.45, (1, 1, 1)), (.8, (.35, .37, .34))])
        col = mix(1.0, col, wide.outputs['Color'], 'MULTIPLY')
        bump_strength = .25
    elif kind == 'pebble':
        # every pebble its own colour: a random value per island of the mesh
        rnd = N.new('ShaderNodeAttribute'); rnd.attribute_name = 'island'
        base = ramp(rnd.outputs['Fac'], [(.0, (.10, .11, .12)), (.25, (.42, .40, .36)), (.5, (.64, .60, .52)), (.72, (.34, .24, .17)), (1.0, (.78, .77, .72))])
        col = mix(math_('MULTIPLY', mid.outputs['Fac'], .28), base.outputs['Color'], (.5, .48, .44))
        bump_strength = .06
        set_in(b, 'Roughness', .42); set_in(b, 'Specular IOR Level', .5)
    else:  # layered stone
        bedc = N.new('ShaderNodeAttribute'); bedc.attribute_name = 'bed'
        base = ramp(bedc.outputs['Fac'], [(.0, (.13, .085, .055)), (.25, (.40, .27, .16)), (.5, (.22, .16, .12)), (.75, (.52, .40, .27)), (1.0, (.30, .24, .19))], 'CONSTANT')
        col = mix(math_('MULTIPLY', mid.outputs['Fac'], .4), base.outputs['Color'], (.50, .42, .33))
        cavr = ramp(cav.outputs['Fac'], [(.3, (1, 1, 1)), (.5, (.5, .5, .5)), (.72, (.05, .05, .05))])
        col = mix(.75, col, cavr.outputs['Color'], 'OVERLAY')
        dust = ramp(up, [(.7, (0, 0, 0)), (.98, (1, 1, 1))])
        col = mix(math_('MULTIPLY', dust.outputs['Color'], .4), col, (.72, .66, .55))
        bump_strength = .32
    speck = ramp(fine.outputs['Fac'], [(.3, (.62, .62, .62)), (.5, (1, 1, 1)), (.72, (1.22, 1.22, 1.22))])
    col = mix(1.0, col, speck.outputs['Color'], 'MULTIPLY')
    L.new(col, b.inputs['Base Color'])
    # micro relief
    vor = N.new('ShaderNodeTexVoronoi'); vor.inputs['Scale'].default_value = 11; L.new(tc.outputs['Object'], vor.inputs['Vector'])
    h = math_('ADD', math_('MULTIPLY', fine.outputs['Fac'], .6), math_('MULTIPLY', vor.outputs['Distance'], .5))
    h = math_('ADD', h, math_('MULTIPLY', mid.outputs['Fac'], .8))
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = bump_strength * 1.6; bump.inputs['Distance'].default_value = .12
    L.new(h, bump.inputs['Height']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


# ---------------------------------------------------------------- shapes
def seiryu(seed, size=(1.5, 1.0, 2.2), shards=4, lean=.25, n=232, spread=1.0):
    """青龙石: tilted, sharp-edged strata, fluted by water, shot through with white veins."""
    rng = np.random.default_rng(seed); nz = S.Noise(seed + 5)
    sx, sy, sz = size
    P, h, lo = S.grid((-sx * 1.45, -sy * 1.35, -.25), (sx * 1.45, sy * 1.35, sz * 1.3), n if not DRAFT else 120)
    warp = np.stack([nz.fbm(P * .55 + 7.1 * i, 3) for i in range(3)]) * .06
    Q = P + warp
    peak = .3 + .4 * rng.random()
    def block(Qx, c, radii, faces, jitter):
        planes = []
        for _ in range(faces):
            nrm = rng.normal(size=3); nrm /= np.linalg.norm(nrm)
            planes.append((nrm, np.linalg.norm(nrm * np.asarray(radii)) * (1 - jitter * rng.random())))
        # keep the facets: only a loose ellipsoid stops an open facet running away
        return S.smax(S.polytope(Qx, c, planes), S.ellipsoid(Qx, c, [v * 1.3 for v in radii]), .02)
    D = block(Q, (0, 0, min(.3, sz * .1)), (sx * .9, sy * .8, min(.5, sz * .2)), 14, .25)
    for i in range(shards):
        t = i / max(1, shards - 1)
        cx = (t - .5) * sx * 1.05 * spread + rng.normal() * .08 * sx
        height = sz * max(.38, 1 - 1.15 * abs(t - peak) - .12 * rng.random())
        radii = (sx * (.34 + .2 * rng.random()), sy * (.6 + .3 * rng.random()), height * .64)
        c = (cx, rng.normal() * .1 * sy, height * .44)
        Ql = Q.copy(); Ql[0] = Q[0] - (Q[2] - c[2]) * lean * (1 + .4 * rng.normal())
        D = np.minimum(D, block(Ql, c, radii, 18, .3))
    # water-cut flutes run down the stone; a finer set gives the razor edges
    A = P.copy(); A[2] *= .34
    rid = nz.fbm(A * 1.9 + 3.3, 4, ridged=True)
    rid2 = nz.fbm(A * 4.6 + 9.1, 3, ridged=True)
    D = D + (.55 - rid) * .125 + (.5 - rid2) * .045
    f1, f2 = S.cellular(P, rng, density=5.0 / (sx * sy * sz) * 9, half=DRAFT)
    D = D + (.16 - np.minimum(f2 - f1, .16)) * .42            # cracks where blocks have parted
    D = D + nz.fbm(P * 3.6, 4) * .022
    return D, h, lo


def taihu(seed, size=(1.2, .9, 2.4), holes=7, n=176, sway=.25):
    rng = np.random.default_rng(seed); nz = S.Noise(seed + 9)
    sx, sy, sz = size
    P, h, lo = S.grid((-sx * 1.5, -sy * 1.45, -.25), (sx * 1.5, sy * 1.45, sz * 1.32), n if not DRAFT else 110)
    Q = P + np.stack([nz.fbm(P * .7 + 5.2 * i, 3) for i in range(3)]) * .2
    D = None
    k = 6
    for i in range(k):                                   # a swaying stack of lumps: 瘦
        t = i / (k - 1)
        c = (math.sin(t * 2.6 + seed) * sway * sx + rng.normal() * .1 * sx, rng.normal() * .08 * sy, sz * (.1 + .86 * t))
        w = (1 - .25 * t) * (.72 + .3 * rng.random()) * (1.25 if i == 0 else 1)
        r = (sx * w, sy * (.7 + .25 * rng.random()), sz * (.2 + .06 * rng.random()))
        e = S.ellipsoid(Q, c, r)
        D = e if D is None else S.smin(D, e, .3)
    for i in range(holes):                               # 漏 and 透: hollows and holes right through
        z = sz * (.2 + .68 * rng.random()); x = rng.normal() * .38 * sx
        r = (.09 + .1 * rng.random()) * min(1.15, sx)
        ang = rng.normal() * .45
        a = (x - math.sin(ang) * .25, -sy * 1.6, z + rng.normal() * .12)
        b = (x + math.sin(ang) * .25, sy * 1.6, z + rng.normal() * .12)
        if rng.random() < .5: b = (x + rng.normal() * .1, rng.normal() * .15, z)
        D = S.smax(D, -S.capsule(Q, a, b, r), .1)
    D = D + nz.fbm(P * 1.6, 4, ridged=True) * -.045         # 皱: wrinkled skin
    f1, f2 = S.cellular(P, rng, density=60)
    D = D + np.maximum(0, .07 - f1) * .7                     # pitted like eroded limestone
    D = D + nz.fbm(P * 4.5, 3) * .018
    return D, h, lo


def layered(seed, size=(1.5, 1.0, 1.6), blocks=3, n=176, layers=14):
    """千层石: bedded stone whose soft layers have weathered back, leaving thin hard ledges."""
    rng = np.random.default_rng(seed); nz = S.Noise(seed + 2)
    sx, sy, sz = size
    P, h, lo = S.grid((-sx * 1.4, -sy * 1.4, -.25), (sx * 1.4, sy * 1.4, sz * 1.3), n if not DRAFT else 110)
    Q = P + np.stack([nz.fbm(P * .6 + 4.4 * i, 3) for i in range(3)]) * .07
    D = None
    for i in range(blocks):
        t = i / max(1, blocks - 1)
        hgt = sz * (1 - .55 * abs(t - .4) - .15 * rng.random())
        c = ((t - .5) * sx * .95 + rng.normal() * .06, rng.normal() * .08 * sy, hgt * .46)
        r = (sx * (.42 + .16 * rng.random()), sy * (.62 + .2 * rng.random()), hgt * .58)
        blk = S.random_block(rng, Q, c, r, faces=10, jitter=.14)
        D = blk if D is None else S.smin(D, blk, .04)
    bed = P[2] + P[0] * .12 + P[1] * .04 + nz.fbm(P * .45 + 2.2, 3) * .14     # gently dipping, slightly folded beds
    phase = bed * layers / sz
    k = np.floor(phase); f = phase - k
    hard = nz(np.stack([k * 3.7 + 11.1, k * 1.3, k * 0 + 2.5]))                  # each bed has its own hardness
    width = .32 + .22 * (nz(np.stack([k * 2.1, k * 5.3 + 1.7, k * 0])) * .5 + .5) # and its own share of soft rock
    soft = np.clip((np.abs(f - .5) * 2 - (1 - width)) / .12, 0, 1)              # 1 inside the recessed band
    edge = nz.fbm(P * np.array([2.2, 2.2, .3], 'f')[:, None, None, None] + k * 9.1, 3)   # ragged, chipped ledges
    D = D + soft * (.045 + .02 * hard + .02 * edge) + (1 - soft) * (.02 * hard + .025 * np.maximum(edge, 0))
    f1, f2 = S.cellular(P, rng, density=3.0)
    D = D + (.1 - np.minimum(f2 - f1, .1)) * .3                                 # a few vertical joints
    D = D + nz.fbm(P * 3.0, 3) * .014
    return D, h, lo


def pebbles(seed, count=7, spread=(1.3, .7), n=176):
    rng = np.random.default_rng(seed); nz = S.Noise(seed + 4)
    P, h, lo = S.grid((-spread[0] * 1.5, -spread[1] * 1.7, -.2), (spread[0] * 1.5, spread[1] * 1.7, .85), n if not DRAFT else 110)
    D = None; placed = []
    for i in range(count * 12):
        if len(placed) >= count: break
        r = .22 + .26 * rng.random() ** 1.4
        c = np.array([rng.normal() * spread[0] * .42, rng.normal() * spread[1] * .42])
        if any(np.linalg.norm(c - q[0]) < (r + q[1]) * .7 for q in placed): continue
        placed.append((c, r))
        rr = (r * (1 + .35 * rng.random()), r * (.8 + .3 * rng.random()), r * (.5 + .22 * rng.random()))
        ang = rng.random() * math.pi
        X = (P[0] - c[0]) * math.cos(ang) + (P[1] - c[1]) * math.sin(ang)
        Y = -(P[0] - c[0]) * math.sin(ang) + (P[1] - c[1]) * math.cos(ang)
        e = (np.sqrt((X / rr[0]) ** 2 + (Y / rr[1]) ** 2 + ((P[2] - rr[2] * .55) / rr[2]) ** 2) - 1) * rr[2]
        D = e if D is None else np.minimum(D, e)
    D = D + nz.fbm(P * 1.2, 3) * .012
    pebbles.centres = np.array([q[0] for q in placed]); pebbles.radii = np.array([q[1] for q in placed])
    return D, h, lo


ROCKS = {
    # name: (builder, kwargs, material, ortho scale, look height)
    'seiryu-peak':  (seiryu, dict(seed=11, size=(.85, .8, 3.3), shards=3, lean=.13, spread=.62), 'seiryu', 5.2, 1.6),
    'seiryu-ridge': (seiryu, dict(seed=23, size=(1.9, 1.0, 1.9), shards=5, lean=.34), 'seiryu', 5.6, .95),
    'seiryu-low':   (seiryu, dict(seed=37, size=(1.7, 1.0, 1.0), shards=4, lean=.42), 'seiryu', 5.0, .5),
    'seiryu-small': (seiryu, dict(seed=41, size=(.8, .65, .8), shards=3, lean=.3, n=150), 'seiryu', 2.8, .4),
    'taihu-tall':   (taihu, dict(seed=5, size=(1.0, .8, 2.7), holes=7), 'taihu', 5.2, 1.5),
    'taihu-arch':   (taihu, dict(seed=17, size=(1.5, .85, 1.7), holes=6, sway=.5), 'taihu', 5.2, .95),
    'layered-cliff': (layered, dict(seed=3, size=(1.45, 1.0, 2.1), blocks=3, layers=15, n=224), 'layered', 5.0, 1.0),
    'layered-low':  (layered, dict(seed=8, size=(1.75, 1.0, 1.0), blocks=3, layers=8, n=224), 'layered', 5.0, .5),
    'pebbles':      (pebbles, dict(seed=6, count=10), 'pebble', 4.0, .3),
}


def build(name):
    fn, kw, mat, ortho, look = ROCKS[name]
    t = time.time()
    res = (800, 600) if DRAFT else (1280, 960)
    C.reset(res=res, samples=48 if DRAFT else 128, ortho_scale=ortho, look_z=look)
    D, h, lo = fn(**kw)
    verts, faces, cav = S.mesh(D, h, lo, keep_islands=(mat == 'pebble'))
    extra = {}
    if mat == 'layered':                                   # colour follows the same beds as the ledges
        nz = S.Noise(kw['seed'] + 2); V = verts.T[:, :, None, None]
        bed = verts[:, 2] + verts[:, 0] * .10 + nz.fbm(V * .5 + 2.2, 3)[:, 0, 0] * .16
        ph = (verts[:, 2] + verts[:, 0] * .12 + verts[:, 1] * .04 + nz.fbm(V * .45 + 2.2, 3)[:, 0, 0] * .14) * kw.get('layers', 14) / kw['size'][2]
        extra['bed'] = (np.sin(np.floor(ph) * 12.9898) * 43758.5453) % 1.0
    if mat == 'pebble':
        d = np.linalg.norm(verts[:, None, :2] - pebbles.centres[None], axis=2) / pebbles.radii[None]
        lab = d.argmin(1)
        extra['island'] = (np.sin((lab + 1) * 78.233 + kw['seed']) * 43758.5453) % 1.0
    o = to_object(name, verts, faces, cav, extra)
    C.cut_ground(o, 0.0)
    o.data.materials.append(stone_material(mat))
    bpy.context.view_layer.update()
    ppu, foot = C.fit_camera([o], res)
    plane = C.catcher(); C.tank_lights()
    path = C.render_pair(os.path.join(C.OUT, 'raw', name + '.png'), plane)
    meta = dict(name=name, res=res, foot=foot, px_per_unit=ppu, verts=len(verts))
    json.dump(meta, open(os.path.join(C.OUT, 'raw', name + '.json'), 'w'))
    print('RENDERED', name, len(verts), 'verts', round(time.time() - t, 1), 's')


if __name__ == '__main__':
    names = [a for a in sys.argv[1:] if not a.startswith('--')]
    if names == ['all']: names = list(ROCKS)
    for nme in names: build(nme)

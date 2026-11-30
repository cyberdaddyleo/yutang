"""Rendered ornaments for the tank: moon gate, arch bridge, pavilion, pagoda, jar, porcelain vase, driftwood.

usage: python3 ornaments.py <name|all> [--draft]
"""
import sys, os, math, json, time
import numpy as np
import bpy, bmesh
from mathutils import Vector
from scipy.interpolate import CubicSpline
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common as C

DRAFT = '--draft' in sys.argv


# ------------------------------------------------------------------ materials
class Mat:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name); self.m.use_nodes = True
        self.t = self.m.node_tree; self.N = self.t.nodes; self.L = self.t.links
        self.b = self.N['Principled BSDF']
        self.tc = self.N.new('ShaderNodeTexCoord'); self.geo = self.N.new('ShaderNodeNewGeometry')

    def put(self, sock, val):
        if hasattr(val, 'is_linked'): self.L.new(val, sock)
        elif isinstance(val, tuple) and len(val) == 3 and sock.type == 'RGBA': sock.default_value = (*val, 1)
        else: sock.default_value = val

    def set(self, name, val):
        if name in self.b.inputs: self.put(self.b.inputs[name], val)

    def coord(self, kind='Object', scale=(1, 1, 1), rot=(0, 0, 0)):
        mp = self.N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale; mp.inputs['Rotation'].default_value = rot
        self.L.new(self.tc.outputs[kind], mp.inputs[0]); return mp.outputs[0]

    def noise(self, scale, detail=6, rough=.6, dist=0.0, vec=None):
        n = self.N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist
        self.L.new(vec if vec is not None else self.tc.outputs['Object'], n.inputs['Vector']); return n.outputs['Fac']

    def voronoi(self, scale, vec=None, feature='F1'):
        n = self.N.new('ShaderNodeTexVoronoi'); n.inputs['Scale'].default_value = scale; n.feature = feature
        self.L.new(vec if vec is not None else self.tc.outputs['Object'], n.inputs['Vector']); return n.outputs['Distance']

    def ramp(self, src, stops, interp='LINEAR'):
        r = self.N.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = interp; el = r.color_ramp.elements
        while len(el) > 1: el.remove(el[-1])
        el[0].position = stops[0][0]; el[0].color = (*stops[0][1], 1)
        for pos, col in stops[1:]:
            e = el.new(pos); e.color = (*col, 1)
        self.L.new(src, r.inputs['Fac']); return r.outputs['Color']

    def mix(self, fac, a, b, blend='MIX'):
        x = self.N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = blend
        self.put(x.inputs[0], fac); self.put(x.inputs[6], a); self.put(x.inputs[7], b); return x.outputs[2]

    def math(self, op, a, b=None, c=None, clamp=False):
        x = self.N.new('ShaderNodeMath'); x.operation = op; x.use_clamp = clamp
        for sock, val in zip(x.inputs, (a, b, c)):
            if val is not None: self.put(sock, val)
        return x.outputs[0]

    def xyz(self, vec):
        s = self.N.new('ShaderNodeSeparateXYZ'); self.L.new(vec, s.inputs[0]); return s.outputs

    def ao(self, distance=.5):
        a = self.N.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = distance; a.samples = 8
        return a.outputs['AO']

    def bump(self, height, strength=.3, distance=.05):
        bn = self.N.new('ShaderNodeBump'); bn.inputs['Strength'].default_value = strength; bn.inputs['Distance'].default_value = distance
        self.L.new(height, bn.inputs['Height']); self.L.new(bn.outputs['Normal'], self.b.inputs['Normal'])

    def moss(self, col, amount=.5, top=2.5):
        """Green algae in sheltered creases and near the sand, as on anything that has sat in a tank."""
        z = self.xyz(self.geo.outputs['Position'])[2]
        low = self.math('SUBTRACT', 1.0, self.math('DIVIDE', z, top), clamp=True)
        crease = self.math('SUBTRACT', 1.0, self.ao(.35), clamp=True)
        f = self.math('ADD', self.math('MULTIPLY', crease, 1.6), self.math('MULTIPLY', low, .35))
        f = self.math('MULTIPLY', f, self.ramp(self.noise(2.6, 5, .7), [(.38, (0, 0, 0)), (.62, (1, 1, 1))]))
        f = self.math('MULTIPLY', f, amount, clamp=True)
        return self.mix(f, col, (.10, .17, .07))


def stone(name='stone', tint=(.46, .45, .42), dark=(.24, .24, .23), moss=.5, block=None):
    M = Mat(name)
    big = M.noise(1.6, 5, .6, .3); fine = M.noise(42, 6, .7)
    col = M.mix(big, dark, tint)
    col = M.mix(1.0, col, M.ramp(fine, [(.3, (.7, .7, .7)), (.5, (1, 1, 1)), (.72, (1.18, 1.18, 1.18))]), 'MULTIPLY')
    streak = M.noise(3.0, 4, .6, vec=M.coord('Object', (9, 9, .7)))                      # rain-run stains
    col = M.mix(M.math('MULTIPLY', M.ramp(streak, [(.45, (0, 0, 0)), (.7, (1, 1, 1))]), .45), col, tuple(v * .5 for v in dark))
    h = M.math('ADD', M.math('MULTIPLY', fine, .5), M.math('MULTIPLY', M.noise(9, 6, .6), .8))
    if block:                                                                           # dressed-stone joints
        br = M.N.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = block; br.inputs['Mortar Size'].default_value = .012
        br.inputs['Color1'].default_value = (1, 1, 1, 1); br.inputs['Color2'].default_value = (.86, .86, .86, 1); br.inputs['Mortar'].default_value = (.35, .35, .35, 1)
        br.offset = .5
        M.L.new(M.coord('Object', (1, 1, 1), (math.pi / 2, 0, 0)), br.inputs['Vector'])
        col = M.mix(1.0, col, br.outputs['Color'], 'MULTIPLY')
        h = M.math('ADD', h, M.math('MULTIPLY', br.outputs['Fac'], -2.2))
    col = M.mix(M.math('MULTIPLY', M.math('SUBTRACT', 1.0, M.ao(.4), clamp=True), .8), col, (.05, .05, .05))
    if moss: col = M.moss(col, moss)
    M.set('Base Color', col); M.set('Roughness', .86); M.set('Specular IOR Level', .2)
    M.bump(h, .5, .05)
    return M.m


def plaster():
    M = Mat('plaster')
    col = M.mix(M.noise(1.2, 4, .6), (.66, .67, .64), (.80, .80, .77))
    streak = M.noise(2.2, 5, .65, vec=M.coord('Object', (7, 7, .45)))
    z = M.xyz(M.geo.outputs['Position'])[2]
    col = M.mix(M.math('MULTIPLY', M.ramp(streak, [(.42, (0, 0, 0)), (.75, (1, 1, 1))]), .42), col, (.34, .36, .34))
    col = M.mix(M.math('MULTIPLY', M.ramp(z, [(.15, (1, 1, 1)), (.75, (0, 0, 0))]), .55), col, (.30, .34, .27))   # damp, greened foot of the wall
    col = M.moss(col, .4, 1.4)
    M.set('Base Color', col); M.set('Roughness', .9)
    M.bump(M.math('ADD', M.noise(30, 5, .7), M.math('MULTIPLY', M.noise(4, 4, .6), 1.5)), .25, .03)
    return M.m


def tiles(color=(.02, .026, .032)):
    M = Mat('tiles')
    col = M.mix(M.noise(5, 4, .6), tuple(v * .7 for v in color), tuple(v * 1.6 for v in color))
    col = M.moss(col, .35, 4.0)
    M.set('Base Color', col); M.set('Roughness', .48); M.set('Specular IOR Level', .45)
    M.bump(M.noise(25, 4, .6), .2, .02)
    return M.m


def lacquer(color=(.50, .055, .04), rough=.32):
    M = Mat('lacquer')
    col = M.mix(M.noise(6, 4, .6), tuple(v * .75 for v in color), color)
    col = M.mix(M.math('MULTIPLY', M.math('SUBTRACT', 1.0, M.ao(.25), clamp=True), .7), col, tuple(v * .25 for v in color))
    M.set('Base Color', col); M.set('Roughness', rough); M.set('Specular IOR Level', .5)
    return M.m


def clay(glaze=(.035, .02, .012), body=(.42, .22, .12)):
    """Coarse pot: bare terracotta below, a dark glaze poured over the shoulder and running down."""
    M = Mat('clay')
    uv = M.xyz(M.tc.outputs['UV'])
    run = M.math('ADD', uv[1], M.math('MULTIPLY', M.noise(9, 3, .5, vec=M.coord('UV', (26, 1.5, 1))), .22))
    f = M.ramp(run, [(.50, (0, 0, 0)), (.53, (1, 1, 1))])
    col = M.mix(f, M.mix(M.noise(18, 5, .7), tuple(v * .8 for v in body), body), M.mix(M.noise(7, 4, .6), glaze, tuple(v * 2.2 for v in glaze)))
    col = M.moss(col, .3, 1.2)
    M.set('Base Color', col)
    M.set('Roughness', M.mix(f, (.85, .85, .85), (.16, .16, .16)))
    M.bump(M.math('ADD', M.noise(40, 4, .7), M.math('MULTIPLY', M.noise(3.0, 3, .5, vec=M.coord('UV', (1, 60, 1))), 1.2)), .22, .03)
    return M.m


def porcelain(image_path):
    M = Mat('porcelain')
    img = M.N.new('ShaderNodeTexImage'); img.image = bpy.data.images.load(image_path); img.extension = 'REPEAT'
    M.L.new(M.tc.outputs['UV'], img.inputs['Vector'])
    M.set('Base Color', img.outputs['Color']); M.set('Roughness', .1); M.set('Specular IOR Level', .6)
    M.set('Coat Weight', .6); M.set('Coat Roughness', .05)
    return M.m


def wood():
    M = Mat('wood')
    grain = M.noise(3.2, 6, .65, .6, vec=M.coord('UV', (16, 1.3, 1)))
    knots = M.noise(1.4, 4, .6)
    col = M.ramp(grain, [(.25, (.016, .011, .008)), (.5, (.075, .047, .03)), (.72, (.16, .11, .075)), (.9, (.30, .24, .18))])
    col = M.mix(M.math('MULTIPLY', knots, .5), col, (.05, .032, .022))
    col = M.mix(M.math('MULTIPLY', M.math('SUBTRACT', 1.0, M.ao(.3), clamp=True), .8), col, (.012, .008, .005))
    col = M.moss(col, .4, 2.0)
    M.set('Base Color', col); M.set('Roughness', .7); M.set('Specular IOR Level', .3)
    M.bump(M.math('ADD', M.math('MULTIPLY', grain, 1.6), M.math('MULTIPLY', M.noise(30, 4, .7), .3)), .95, .1)
    return M.m


def painted(color=(.05, .25, .28)):
    M = Mat('painted')
    band = M.N.new('ShaderNodeTexWave'); band.inputs['Scale'].default_value = 9; band.inputs['Distortion'].default_value = 0
    M.L.new(M.coord('Object', (1, 1, 1), (0, math.pi / 2, 0)), band.inputs['Vector'])
    col = M.mix(M.ramp(band.outputs['Fac'], [(.86, (0, 0, 0)), (.9, (1, 1, 1))]), color, (.62, .46, .14))
    M.set('Base Color', col); M.set('Roughness', .4)
    return M.m


# ------------------------------------------------------------------ parts
def hex_roof(name, R, H, lift=.3, flare=.16, sides=6, nt=22, per=14, z0=0.0, curve=1.9):
    def P(theta, t):
        w = 2 * math.pi / sides; local = (theta % w) - w / 2
        hexf = math.cos(w / 2) / math.cos(local); corner = abs(local) / (w / 2)
        c = corner ** 2.6
        r = R * (t ** .85) * hexf * (1 + flare * t ** 3 * c)
        z = z0 + H * (1 - t) ** curve + lift * (t ** 4) * c
        return Vector((r * math.cos(theta), r * math.sin(theta), z))
    n = sides * per; verts = []; faces = []
    for i in range(nt + 1):
        t = i / nt
        for j in range(n): verts.append(P(2 * math.pi * j / n + math.pi / sides, max(t, .002)))
    for i in range(nt):
        for j in range(n):
            a = i * n + j; b = i * n + (j + 1) % n
            faces.append((a, b, b + n, a + n))
    o = C.new_object(name, verts, faces)
    C.modifier(o, 'SOLIDIFY', thickness=.06, offset=-1)
    parts = [o]
    for s in range(sides):                                  # hip ridges ending in an up-turned tip
        th = 2 * math.pi * s / sides
        pts = [P(th + math.pi / sides + 1e-4 - math.pi / sides, 1e-9)] if False else []
        ang = th                                            # corners sit at multiples of w (after the pi/sides shift)
        pts = [P(ang, t) + Vector((0, 0, .035)) for t in np.linspace(.04, 1.0, 16)]
        tip = pts[-1] + (pts[-1] - pts[-2]).normalized() * R * .06 + Vector((0, 0, R * .03)); pts.append(tip)
        radii = list(np.linspace(R * .034, R * .026, len(pts) - 1)) + [R * .012]
        parts.append(C.tube(name + 'hip', pts, radii, 8))
        for k in range(1, per // 2):                        # tile rolls between two hips
            for sgn in (-1, 1):
                a2 = ang + sgn * (2 * math.pi / sides) * k / per
                rows = [P(a2, t) + Vector((0, 0, .012)) for t in np.linspace(.14 + .09 * k, 1.0, 10)]
                parts.append(C.tube(name + 'roll', rows, R * .021, 6))
    return parts


def finial(name, z, s=1.0):
    prof = [(0, 0), (.16, 0), (.19, .05), (.12, .11), (.10, .16), (.17, .24), (.19, .32), (.14, .41), (.07, .47), (.05, .56), (.09, .62), (.06, .7), (.0, .78)]
    o = C.lathe(name, [(r * s, z + h * s) for r, h in prof], 24)
    return o


def prism(name, radius, height, z=0.0, sides=6, rot=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=height, location=(0, 0, z + height / 2),
                                        rotation=(0, 0, math.pi / sides if rot is None else rot))
    o = bpy.context.object; o.name = name
    for p in o.data.polygons: p.use_smooth = False
    return o


def smooth_profile(points, samples=64):
    pts = np.asarray(points, 'f'); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    cs = CubicSpline(d, pts, bc_type='natural'); u = np.linspace(0, d[-1], samples)
    out = cs(u); out[:, 0] = np.maximum(out[:, 0], 0); return out


def turn(parts, degrees):
    """Rotate a whole model about the vertical axis so its depth shows."""
    from mathutils import Matrix
    R = Matrix.Rotation(math.radians(degrees), 4, 'Z')
    for o in parts: o.matrix_world = R @ o.matrix_world
    bpy.context.view_layer.update()
    return parts


# ------------------------------------------------------------------ models
def moon_gate():
    W, H, T, r, cz = 3.0, 2.2, .34, .8, 1.06
    wall = C.box('wall', (W, T, H), (0, 0, H / 2))
    C.apply_scale(wall)
    wall = C.boolean(wall, C.cylinder('cut', r, 2, (0, 0, cz), (math.pi / 2, 0, 0), 96))
    C.modifier(wall, 'BEVEL', width=.02, segments=2)
    C.assign(wall, plaster())
    ring = C.cylinder('ring', r + .13, T + .07, (0, 0, cz), (math.pi / 2, 0, 0), 96)
    ring = C.boolean(ring, C.cylinder('cut', r - .005, 2, (0, 0, cz), (math.pi / 2, 0, 0), 96))
    ringcut = C.box('cut', (4, 2, 1), (0, 0, -.5)); C.apply_scale(ringcut); ring = C.boolean(ring, ringcut)
    C.assign(ring, stone('brick', (.36, .37, .37), (.2, .21, .22), .4))
    foot = C.box('foot', (W + .1, T + .1, .2), (0, 0, .1)); C.apply_scale(foot)
    footcut = C.cylinder('cut', r - .005, 2, (0, 0, cz), (math.pi / 2, 0, 0), 96); foot = C.boolean(foot, footcut)
    C.assign(foot, stone('footing', (.40, .41, .40), (.22, .23, .23), .7))
    parts = [wall, ring, foot]
    # 黛瓦: a little two-sided tiled coping
    tile = tiles(); eave = T / 2 + .2; rise = .3
    under = C.new_object('coping', [(-W / 2 - .06, -eave, H), (W / 2 + .06, -eave, H), (W / 2 + .06, 0, H + rise), (-W / 2 - .06, 0, H + rise),
                                    (-W / 2 - .06, eave, H), (W / 2 + .06, eave, H)],
                         [(0, 1, 2, 3), (3, 2, 5, 4), (0, 3, 4), (1, 5, 2), (0, 4, 5, 1)], smooth=False)
    C.assign(under, tile); parts.append(under)
    xs = np.arange(-W / 2, W / 2 + .01, .125)
    for x in xs:
        for sgn in (-1, 1):
            pts = [(x, sgn * eave * t, H + rise * (1 - t) + .012 + .02 * t * t) for t in np.linspace(0, 1.06, 7)]
            parts.append(C.assign(C.tube('roll', pts, .042, 8), tile))
    ridge = C.tube('ridge', [(-W / 2 - .14, 0, H + rise + .1), (-W / 2 - .02, 0, H + rise + .04), (W / 2 + .02, 0, H + rise + .04), (W / 2 + .14, 0, H + rise + .1)], .07, 10)
    parts.append(C.assign(ridge, tile))
    return turn(parts, 13)


def bridge():
    L, Wd, r, cz = 3.5, 1.0, .82, .08
    steps = 9; top = 1.34; end = .30
    def ztop(x):
        u = min(1, abs(x) / (L / 2)); smooth = end + (top - end) * (1 - u ** 1.7)
        return smooth
    xs = np.linspace(-L / 2, L / 2, 81)
    outer = [(x, ztop(x)) for x in xs]
    arch = [(r * math.cos(a), cz + r * math.sin(a)) for a in np.linspace(0, math.pi, 41)]
    poly = [(-L / 2, 0)] + outer + [(L / 2, 0), (r, 0)] + arch[1:-1] + [(-r, 0)]
    def extrude(name, poly2, y0, y1):
        bm = bmesh.new(); a = [bm.verts.new((x, y0, z)) for x, z in poly2]; b = [bm.verts.new((x, y1, z)) for x, z in poly2]
        bm.faces.new(a); bm.faces.new(list(reversed(b)))
        n = len(poly2)
        for i in range(n): bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
        me = bpy.data.meshes.new(name); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
    body = extrude('bridge', poly, -Wd / 2, Wd / 2)
    C.assign(body, stone('bridge', (.50, .49, .45), (.28, .28, .27), .7, block=3.2))
    ringp = [(rr * math.cos(a), cz + rr * math.sin(a)) for rr, sweep in ((r + .16, np.linspace(0, math.pi, 41)), (r, np.linspace(math.pi, 0, 41))) for a in sweep]
    ring = extrude('voussoir', ringp, -Wd / 2 - .025, Wd / 2 + .025)
    cutb = C.box('cut', (5, 3, 1), (0, 0, -.5)); C.apply_scale(cutb); ring = C.boolean(ring, cutb)
    C.assign(ring, stone('voussoir', (.60, .59, .55), (.36, .36, .34), .5))
    parts = [body, ring]
    rail = stone('rail', (.56, .55, .51), (.32, .32, .31), .45)
    for sgn in (-1, 1):
        y = sgn * (Wd / 2 - .07)
        px = np.linspace(-L / 2 + .12, L / 2 - .12, 9)
        for x in px:
            post = C.box('post', (.1, .1, .5), (x, y, ztop(x) + .23)); C.apply_scale(post)
            cap = C.lathe('cap', [(0, 0), (.05, 0), (.07, .04), (.045, .09), (0, .12)], 12); cap.location = (x, y, ztop(x) + .48)
            parts += [C.assign(post, rail), C.assign(cap, rail)]
        for hgt, rad in ((.40, .035), (.2, .028)):
            pts = [(x, y, ztop(x) + hgt) for x in np.linspace(px[0], px[-1], 40)]
            parts.append(C.assign(C.tube('rail', pts, rad, 8), rail))
    return turn(parts, -15)


def pavilion():
    parts = []
    base = stone('base', (.52, .51, .47), (.30, .30, .29), .7, block=2.5)
    parts.append(C.assign(prism('base1', 1.42, .16, 0), base)); parts.append(C.assign(prism('base2', 1.28, .14, .16), base))
    red = lacquer(); teal = painted(); z0 = .30; colh = 1.28; cr = 1.0
    for s in range(6):
        a = 2 * math.pi * s / 6 + math.pi / 6 - math.pi / 6
        x, y = cr * math.cos(a), cr * math.sin(a)
        col = C.cylinder('col', .075, colh, (x, y, z0 + colh / 2), verts=20)
        drum = C.lathe('drum', [(0, 0), (.12, 0), (.13, .04), (.1, .08), (0, .08)], 16); drum.location = (x, y, z0)
        parts += [C.assign(col, red), C.assign(drum, base)]
        a2 = 2 * math.pi * (s + 1) / 6; x2, y2 = cr * math.cos(a2), cr * math.sin(a2)
        mid = ((x + x2) / 2, (y + y2) / 2); ln = math.hypot(x2 - x, y2 - y); ang = math.atan2(y2 - y, x2 - x)
        beam = C.box('beam', (ln, .08, .17), (mid[0], mid[1], z0 + colh - .1), (0, 0, ang)); parts.append(C.assign(beam, teal))
        tie = C.box('tie', (ln, .05, .06), (mid[0], mid[1], z0 + colh - .3), (0, 0, ang)); parts.append(C.assign(tie, red))
        if mid[1] > -.2:                                    # bench rail on the back and sides, open to the front
            seat = C.box('seat', (ln - .12, .16, .05), (mid[0], mid[1], z0 + .3), (0, 0, ang)); parts.append(C.assign(seat, red))
            for k in np.linspace(-.5, .5, 6)[1:-1]:
                p = (mid[0] + math.cos(ang) * ln * k, mid[1] + math.sin(ang) * ln * k)
                parts.append(C.assign(C.box('bal', (.035, .035, .3), (p[0], p[1], z0 + .15)), red))
    tile = tiles()
    for p in hex_roof('roof', 1.62, .92, lift=.34, flare=.2, z0=z0 + colh - .02): parts.append(C.assign(p, tile))
    parts.append(C.assign(finial('finial', z0 + colh + .88, .62), lacquer((.55, .40, .10), .25)))
    return parts


def pagoda():
    parts = []; st = stone('pagoda', (.47, .47, .44), (.25, .26, .25), .8); dark = stone('pagodaroof', (.30, .31, .31), (.16, .17, .17), .9)
    parts.append(C.assign(prism('plinth', .92, .2, 0), st)); z = .2
    for k in range(5):
        s = 1 - .135 * k
        parts.append(C.assign(prism('body', .52 * s, .46 * s, z), st))
        for side in range(6):                               # a dark niche on every face
            a = 2 * math.pi * side / 6
            n = C.box('niche', (.2 * s, .04, .24 * s), (.52 * s * math.cos(math.pi / 6) * math.cos(a), .52 * s * math.cos(math.pi / 6) * math.sin(a), z + .22 * s), (0, 0, a + math.pi / 2))
            parts.append(C.assign(n, lacquer((.02, .02, .02), .8)))
        z += .46 * s
        for p in hex_roof('eave', .9 * s, .2 * s, lift=.13 * s, flare=.16, z0=z, per=8, nt=12, curve=1.5): parts.append(C.assign(p, dark))
        z += .2 * s
    parts.append(C.assign(finial('spire', z - .02, .5), st))
    return parts


def jar():
    outer = smooth_profile([(0, 0), (.34, 0), (.52, .1), (.76, .46), (.8, .8), (.69, 1.14), (.5, 1.36), (.4, 1.47), (.44, 1.56), (.5, 1.6)], 60)
    inner = smooth_profile([(.5, 1.6), (.44, 1.6), (.36, 1.5), (.44, 1.36), (.62, 1.12), (.72, .8), (.68, .47), (.46, .16), (0, .1)], 40)
    o = C.lathe('jar', outer, 64); i = C.lathe('jarin', inner, 64)
    C.assign(o, clay()); C.assign(i, lacquer((.03, .02, .015), .7))
    for part in (o, i):
        part.rotation_euler = (math.radians(0), math.radians(74), math.radians(-152)); part.location = (.35, 0, .52)
    bpy.context.view_layer.update()
    for part in (o, i):
        C.apply_scale(part); C.cut_ground(part, 0.0)
    return [o, i]


def vase_texture(path, size=1536):
    """Blue-and-white decoration, painted flat: u runs round the vase, v from foot (0) to lip (1)."""
    from PIL import Image, ImageDraw
    S = 3; W = size * S; img = Image.new('RGB', (W, W), (233, 238, 238)); d = ImageDraw.Draw(img)
    blue = (24, 50, 128); wash = (92, 126, 190); pale = (170, 194, 226)
    Y = lambda v: W * (1 - v)
    def line(v, w=2, col=blue): d.line([0, Y(v), W, Y(v)], fill=col, width=w * S)
    for v in (.03, .042, .215, .228, .30, .312, .70, .712, .79, .802, .905, .915, .975): line(v)

    def petals(v0, v1, n, up=True):
        for k in range(n):
            cx = (k + .5) * W / n; w = W / n * .47; base, tip = (Y(v0), Y(v1)) if up else (Y(v1), Y(v0))
            f = lambda q, s: [(cx - s * w * (1 - (i / 13) ** 2.4), base + (tip - base) * (i / 13) * q) for i in range(14)] + \
                             [(cx + s * w * (1 - (i / 13) ** 2.4), base + (tip - base) * (i / 13) * q) for i in range(13, -1, -1)]
            d.polygon(f(1, 1), fill=pale); d.line(f(1, 1) + [f(1, 1)[0]], fill=blue, width=2 * S)
            d.polygon(f(.8, .55), fill=wash); d.line([(cx, base), (cx, base + (tip - base) * .9)], fill=blue, width=S)
    petals(.05, .205, 18, True); petals(.72, .785, 22, False)

    def wave(v0, v1, n):                                  # 海水纹: rows of little crested waves
        for row in range(3):
            vy = v0 + (v1 - v0) * (row + .5) / 3
            for k in range(n):
                cx = (k + (.5 if row % 2 else 0)) * W / n; rx = W / n * .5; ry = (Y(v0) - Y(v1)) / 3 * .9
                d.arc([cx - rx, Y(vy) - ry, cx + rx, Y(vy) + ry], 180, 360, fill=blue, width=2 * S)
                d.arc([cx - rx * .55, Y(vy) - ry * .5, cx + rx * .55, Y(vy) + ry * .6], 180, 360, fill=wash, width=2 * S)
    wave(.232, .297, 30); wave(.806, .9, 34)

    # 缠枝莲: a scrolling stem round the belly, a blossom in every bend, leaves along the way
    midv, amp, periods = .505, .085, 7
    def stem_at(u): return (u * W, Y(midv + amp * math.sin(u * periods * 2 * math.pi)))
    d.line([stem_at(u) for u in np.linspace(0, 1, 900)], fill=blue, width=4 * S)
    for k in range(periods * 2):
        u = (k + .5) / (periods * 2); up = k % 2 == 0; sg = 1 if up else -1
        cx = u * W; cy = Y(midv - sg * amp * .15); R = W * .033
        for ring, (rr, n, col) in enumerate(((1.0, 10, pale), (.66, 8, wash))):
            for i in range(n):
                a = i * 2 * math.pi / n + ring * .3; px, py = cx + R * rr * .72 * math.cos(a), cy + R * rr * .72 * math.sin(a)
                d.ellipse([px - R * rr * .4, py - R * rr * .4, px + R * rr * .4, py + R * rr * .4], fill=col, outline=blue, width=S)
        d.ellipse([cx - R * .3, cy - R * .3, cx + R * .3, cy + R * .3], fill=blue)
        d.ellipse([cx - R * .1, cy - R * .1, cx + R * .1, cy + R * .1], fill=pale)
        for j in range(5):                                  # leaves sprouting from the stem either side of it
            uu = u + (j - 2) / (periods * 2) * .42
            sx, sy = stem_at(uu); ang = math.atan2(-sg, (j - 2) * .9 + .01) + (0 if j != 2 else 9)
            if j == 2: continue
            ln = R * 1.5; wd = R * .42; tx, ty = sx + ln * math.cos(ang), sy + ln * math.sin(ang)
            nx, ny = -math.sin(ang), math.cos(ang); mx, my = (sx + tx) / 2, (sy + ty) / 2
            leaf = [(sx, sy), (mx + nx * wd, my + ny * wd), (tx, ty), (mx - nx * wd, my - ny * wd)]
            d.polygon(leaf, fill=wash, outline=blue); d.line([(sx, sy), (tx, ty)], fill=blue, width=S)
            cu = [(tx + R * .5 * (1 - t / 5) * math.cos(ang + t * 1.6 * (1 if j < 2 else -1)), ty + R * .5 * (1 - t / 5) * math.sin(ang + t * 1.6 * (1 if j < 2 else -1))) for t in np.linspace(0, 4, 24)]
            d.line(cu, fill=blue, width=S)
    for band, cnt in ((.33, 40), (.685, 40)):                # a row of beads either side of the scroll
        for k in range(cnt):
            cx = (k + .5) * W / cnt; r0 = W * .0045
            d.ellipse([cx - r0, Y(band) - r0, cx + r0, Y(band) + r0], fill=blue)
    for k in range(40):                                     # key-fret round the neck
        x = k * W / 40; y = Y(.945); s = W / 40; q = s * .7
        d.line([(x + s * .15, y + q), (x + s * .15, y - q), (x + s * .85, y - q), (x + s * .85, y + q * .3), (x + s * .45, y + q * .3)], fill=blue, width=2 * S)
    img = img.resize((size, size), Image.LANCZOS); img.save(path); return path


def vase():
    outer = smooth_profile([(0, 0), (.3, 0), (.33, .04), (.35, .35), (.47, .95), (.64, 1.5), (.68, 1.78), (.57, 2.0), (.34, 2.12), (.2, 2.16), (.185, 2.26), (.25, 2.33)], 72)
    inner = smooth_profile([(.25, 2.33), (.2, 2.33), (.14, 2.24), (.15, 2.1), (0, 2.0)], 16)
    tex = vase_texture(os.path.join(C.OUT, 'raw', 'vase-pattern.png'))
    o = C.lathe('vase', outer, 96); i = C.lathe('vasein', inner, 48)
    C.assign(o, porcelain(tex)); C.assign(i, lacquer((.05, .05, .06), .5))
    for part in (o, i):
        part.rotation_euler = (math.radians(-5), math.radians(9), math.radians(40)); part.location = (0, 0, -.1)
    bpy.context.view_layer.update()
    for part in (o, i):
        C.apply_scale(part); C.cut_ground(part, 0.0)
    return [o, i]


def driftwood(seed=4, kind='reach'):
    rng = np.random.default_rng(seed); parts = []; mat = wood()
    def limb(start, direction, length, r0, r1, wander=.5, n=30, droop=0.0):
        p = Vector(start); d = Vector(direction).normalized(); pts = [p.copy()]; step = length / n
        drift = Vector(rng.normal(size=3)) * .0
        for i in range(n):
            drift = drift * .86 + Vector(rng.normal(size=3)) * wander * .34
            d = (d + drift * step * 3 + Vector((0, 0, -droop * step))).normalized(); p = p + d * step
            if p.z < .04: p.z = .04; d.z = abs(d.z) * .5
            pts.append(p.copy())
        t = np.linspace(0, 1, n + 1)
        lump = np.convolve(rng.normal(size=n + 9), np.ones(5) / 5, 'same')[4:n + 5]
        radii = (r0 + (r1 - r0) * t ** .7) * (1 + .22 * np.sin(t * 17 + rng.random() * 6) * (1 - t * .6) + .32 * lump)
        parts.append(C.assign(C.tube('limb', pts, list(np.maximum(radii, .022)), 14, twist=2.6), mat))
        return pts
    if kind == 'reach':                                   # a root rising from the sand and reaching across
        main = limb((-1.5, .1, .1), (.8, 0, .55), 3.4, .26, .07, .5, 34, droop=.25)
        for idx, (dirv, ln, r) in zip((7, 13, 19, 24, 28), (((.2, -.3, 1), 1.5, .13), ((.5, .4, .9), 1.2, .11), ((.9, -.2, .5), 1.1, .09), ((.3, .3, 1), .8, .07), ((.8, .2, -.2), .7, .06))):
            limb(main[idx], dirv, ln, r, .04, .8, 20)
        for dirv in ((-.6, -.5, -.5), (-.2, .6, -.6), (-.9, .2, -.3)): limb(main[2], dirv, .9, .15, .05, .5, 12)
    else:                                                 # an upright stump with a crown of broken branches
        main = limb((0, 0, .05), (.12, 0, 1), 2.1, .3, .12, .35, 26)
        for idx, dirv, ln, r in ((14, (-1, -.2, .7), 1.3, .12), (19, (1, .1, .8), 1.5, .12), (23, (-.4, .3, 1), 1.0, .09), (25, (.5, -.3, 1), .9, .08), (10, (.9, -.3, .3), .8, .08)):
            limb(main[idx], dirv, ln, r, .04, .85, 18)
        for dirv in ((-1, -.3, -.25), (1, -.4, -.25), (.3, .9, -.25), (-.5, .7, -.25)): limb(main[1], dirv, .8, .2, .06, .4, 10)
    return parts


MODELS = {
    'moon-gate': moon_gate, 'bridge': bridge, 'pavilion': pavilion, 'pagoda': pagoda, 'jar': jar, 'vase': vase,
    'wood-reach': lambda: driftwood(4, 'reach'), 'wood-stump': lambda: driftwood(9, 'stump'),
}


def build(name):
    t = time.time(); res = (800, 800) if DRAFT else (1280, 1280)
    C.reset(res=res, samples=40 if DRAFT else 144)
    parts = MODELS[name]()
    for o in parts:
        if not any(m.type == 'EDGE_SPLIT' for m in o.modifiers) and name not in ('jar', 'vase'):
            C.modifier(o, 'EDGE_SPLIT', split_angle=math.radians(42))
    bpy.context.view_layer.update()
    ppu, foot = C.fit_camera(parts, res)
    plane = C.catcher(); C.tank_lights()
    C.render_pair(os.path.join(C.OUT, 'raw', name + '.png'), plane)
    json.dump(dict(name=name, res=res, foot=foot, px_per_unit=ppu), open(os.path.join(C.OUT, 'raw', name + '.json'), 'w'))
    print('RENDERED', name, round(time.time() - t, 1), 's')


if __name__ == '__main__':
    names = [a for a in sys.argv[1:] if not a.startswith('--')]
    if names == ['all']: names = list(MODELS)
    for nme in names: build(nme)

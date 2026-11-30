"""Shared Blender (bpy) scene set-up for the tank theme's rendered scenery.

Every piece is rendered by the same orthographic camera and lights, so rocks,
wood and ornaments can be freely re-arranged in the 2D tank and still agree
about where the light comes from and how the sand recedes.
"""
import bpy, bmesh, math, os, random
import numpy as np
from mathutils import Vector, noise

PITCH = 12.0          # camera looks down by this many degrees
OUT = os.environ.get('TANK_ART_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out'))


def reset(res=(1024, 768), samples=128, ortho_scale=4.0, look_z=0.9, transparent=True, seed=0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.seed = seed
    s.cycles.max_bounces = 6
    s.cycles.diffuse_bounces = 3
    s.cycles.glossy_bounces = 3
    s.cycles.caustics_reflective = False
    s.cycles.caustics_refractive = False
    s.render.film_transparent = transparent
    s.render.resolution_x, s.render.resolution_y = res
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = os.environ.get('TANK_VIEW', 'AgX')
    try: s.view_settings.look = os.environ.get('TANK_LOOK', 'AgX - Medium High Contrast')
    except Exception as e: print('look', e)
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.ortho_scale = ortho_scale
    co = bpy.data.objects.new('cam', cam); s.collection.objects.link(co); s.camera = co
    p = math.radians(PITCH); dist = 30
    co.location = (0, -dist * math.cos(p), look_z + dist * math.sin(p))
    co.rotation_euler = (math.pi / 2 - p, 0, 0)
    cam.clip_start = .1; cam.clip_end = 100
    world = bpy.data.worlds.new('world'); s.world = world; world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.62, .80, .86, 1)      # water-scattered fill
    bg.inputs[1].default_value = .10
    return s


def light(name, kind, loc, energy, color=(1, 1, 1), size=4.0, rot=None, target=(0, 0, .6)):
    l = bpy.data.lights.new(name, kind); l.energy = energy; l.color = color
    if kind == 'AREA': l.size = size
    if kind == 'SUN': l.angle = math.radians(size)
    o = bpy.data.objects.new(name, l); bpy.context.scene.collection.objects.link(o); o.location = loc
    if rot is not None: o.rotation_euler = rot
    else:
        d = Vector(target) - Vector(loc)
        o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return o


def tank_lights(strength=1.0):
    """Lamp over the tank (warm, slightly in front), a cool back rim and a soft front fill."""
    light('key', 'AREA', (-2.6, -1.5, 9.0), 1150 * strength, (1.0, .94, .84), size=3.2)
    light('rim', 'AREA', (5.0, 4.5, 5.0), 170 * strength, (.66, .86, 1.0), size=6.0)
    light('fill', 'AREA', (2.5, -9.0, 1.2), 30 * strength, (.74, .90, 1.0), size=9.0)


def catcher(color=(.86, .84, .78, 1), size=40):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, 0))
    o = bpy.context.object; o.name = 'catcher'
    o.is_shadow_catcher = True
    m = bpy.data.materials.new('sandcatch'); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = color; b.inputs['Roughness'].default_value = .9
    o.data.materials.append(m)
    return o


def remesh(o, voxel=.03, smooth=True):
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    o.data.remesh_voxel_size = voxel
    o.data.remesh_voxel_adaptivity = 0
    bpy.ops.object.voxel_remesh()
    if smooth: bpy.ops.object.shade_smooth()
    return o


def cut_ground(o, z=0.0):
    """Remove everything under the sand so the catcher shows a clean footprint."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    inv = o.matrix_world.inverted()
    co = inv @ Vector((0, 0, z)); no = (inv.to_3x3().transposed().inverted() @ Vector((0, 0, 1))).normalized() if False else Vector((0, 0, 1))
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_inner=True)
    bm.to_mesh(o.data); bm.free(); o.data.update()


def displace(o, fn, iterations=1):
    """Move every vertex along its normal by fn(co) -- co in object space."""
    me = o.data
    for _ in range(iterations):
        me.calc_loop_triangles() if False else None
        n = len(me.vertices)
        cos = np.empty(n * 3, 'f'); me.vertices.foreach_get('co', cos); cos = cos.reshape(-1, 3)
        nor = np.empty(n * 3, 'f'); me.vertices.foreach_get('normal', nor); nor = nor.reshape(-1, 3)
        d = np.fromiter((fn(Vector(c)) for c in cos), 'f', n)
        cos += nor * d[:, None]
        me.vertices.foreach_set('co', cos.ravel()); me.update()


def apply_scale(o):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def render(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def render_pair(path, plane):
    """The piece on its own (the sand plane still bounces light on to it but is not seen),
    then a quick half-size pass with the plane catching its shadow.  post.py turns the
    difference into a separate shadow sprite, so a pavilion set on top of a rock does
    not drag a patch of ground shadow into mid-water."""
    s = bpy.context.scene
    plane.is_shadow_catcher = False; plane.visible_camera = False
    render(path)
    plane.is_shadow_catcher = True; plane.visible_camera = True
    full = s.cycles.samples
    s.render.resolution_percentage = 50; s.cycles.samples = max(24, full // 3)
    render(path[:-4] + '.shadow.png')
    s.render.resolution_percentage = 100; s.cycles.samples = full
    return path


def node(tree, kind, **props):
    n = tree.nodes.new(kind)
    for k, v in props.items(): setattr(n, k, v)
    return n


# ------------------------------------------------------------------ framing
def fit_camera(objs, res, margin=1.12, shadow=(.55, .22)):
    """Centre the orthographic camera on the given objects (plus room for their shadow).

    Returns (px_per_unit, foot) where foot is the image position (0..1, y down)
    of the world origin: the point the piece stands on.
    """
    from bpy_extras.object_utils import world_to_camera_view
    s = bpy.context.scene; co = s.camera; p = math.radians(PITCH)
    dg = bpy.context.evaluated_depsgraph_get()
    xs = []; ys = []; hmax = 0
    for o in objs:
        ev = o.evaluated_get(dg); me = ev.to_mesh()
        n = len(me.vertices); a = np.empty(n * 3, 'f'); me.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
        M = np.array(o.matrix_world); a = a @ M[:3, :3].T + M[:3, 3]
        a = a[a[:, 2] >= -1e-4]
        xs += [a[:, 0].min(), a[:, 0].max()]
        ys += [(a[:, 1] * math.sin(p) + a[:, 2] * math.cos(p)).min(), (a[:, 1] * math.sin(p) + a[:, 2] * math.cos(p)).max()]
        hmax = max(hmax, a[:, 2].max()); ev.to_mesh_clear()
    x0, x1 = min(xs), max(xs) + hmax * shadow[0]
    y0, y1 = min(ys) - shadow[1], max(ys)
    w = (x1 - x0) * margin; h = (y1 - y0) * margin
    scale = max(w, h * res[0] / res[1])
    co.data.ortho_scale = scale
    cx = (x0 + x1) / 2; cy = (y0 + y1) / 2
    dist = 30
    base = Vector((0, -dist * math.cos(p), dist * math.sin(p)))
    co.location = base + Vector((1, 0, 0)) * cx + Vector((0, math.sin(p), math.cos(p))) * cy
    bpy.context.view_layer.update()
    foot = world_to_camera_view(s, co, Vector((0, 0, 0)))
    return float(res[0] / scale), [float(foot.x), float(1 - foot.y)]


# ------------------------------------------------------------------ meshes
def new_object(name, verts, faces, uvs=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.update()
    if uvs is not None:
        layer = me.uv_layers.new(name='UVMap')
        for poly in me.polygons:
            for li in poly.loop_indices:
                layer.data[li].uv = uvs[me.loops[li].vertex_index]
    for poly in me.polygons: poly.use_smooth = smooth
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def lathe(name, profile, segments=64, cap=True):
    """Revolve [(radius, z), ...] around the Z axis.  UV: u around, v along the profile."""
    prof = np.asarray(profile, 'f'); k = len(prof)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]; seg = seg / seg[-1]
    verts = []; uvs = []; faces = []
    for j in range(segments + 1):
        a = 2 * math.pi * j / segments
        for i in range(k):
            verts.append((prof[i, 0] * math.cos(a), prof[i, 0] * math.sin(a), prof[i, 1])); uvs.append((j / segments, seg[i]))
    for j in range(segments):
        for i in range(k - 1):
            a = j * k + i; b = (j + 1) * k + i
            faces.append((a, b, b + 1, a + 1))
    return new_object(name, verts, faces, uvs)


def tube(name, points, radii, segments=10, twist=0.0, closed_ends=True):
    """Sweep a circle along a polyline.  UV: u around, v = distance along (world units)."""
    pts = [Vector(p) for p in points]; n = len(pts)
    radii = [radii] * n if np.isscalar(radii) else list(radii)
    verts = []; uvs = []; faces = []
    up = Vector((0, 0, 1)); dist = 0; prev_n = None
    for i in range(n):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        if prev_n is None:
            ref = up if abs(t.dot(up)) < .9 else Vector((1, 0, 0))
            nrm = t.cross(ref).normalized()
        else:
            nrm = (prev_n - t * prev_n.dot(t)).normalized()
        prev_n = nrm; bin_ = t.cross(nrm)
        if i: dist += (pts[i] - pts[i - 1]).length
        for j in range(segments + 1):
            a = 2 * math.pi * j / segments + twist * dist
            v = pts[i] + (nrm * math.cos(a) + bin_ * math.sin(a)) * radii[i]
            verts.append(v); uvs.append((j / segments, dist))
    k = segments + 1
    for i in range(n - 1):
        for j in range(segments):
            a = i * k + j; b = (i + 1) * k + j
            faces.append((a, a + 1, b + 1, b))
    if closed_ends:
        for i, flip in ((0, True), (n - 1, False)):
            c = len(verts); verts.append(pts[i]); uvs.append((.5, 0 if i == 0 else dist))
            for j in range(segments):
                a = i * k + j
                faces.append((c, a + 1, a) if flip else (c, a, a + 1))
    return new_object(name, verts, faces, uvs)


def box(name, size, loc=(0, 0, 0), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name; o.scale = size
    return o


def cylinder(name, r, depth, loc=(0, 0, 0), rot=(0, 0, 0), verts=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object; o.name = name
    for poly in o.data.polygons: poly.use_smooth = len(poly.vertices) == 4
    return o


def boolean(target, cutter, op='DIFFERENCE'):
    m = target.modifiers.new('bool', 'BOOLEAN'); m.operation = op; m.object = cutter
    try: m.solver = 'EXACT'
    except Exception: pass
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter, do_unlink=True)
    return target


def modifier(o, kind, apply=False, **props):
    m = o.modifiers.new(kind.lower(), kind)
    for k, v in props.items(): setattr(m, k, v)
    if apply:
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=m.name)
    return m


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def assign(o, mat):
    o.data.materials.clear(); o.data.materials.append(mat); return o

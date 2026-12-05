"""
MentorshipMatch: original 3D assets, modeled procedurally with Blender's Python API.

Every object here is built from code (no downloaded models), so the team can
change sizes and colors and rebuild.

Run headless (Blender 4.2 or newer):

  blender -b --factory-startup -P tools/blender/build_scene.py -- . [--fast]
          [--only=glb,hero,steps,icons,safety] [--fonts=<folder with Figtree.ttf>]

Outputs
  public/models/desk.glb   real-time desk scene for the home page (three.js)
  public/img/3d/*.webp     Cycles renders: hero poster, story stills,
                           industry icons and the safety shield
"""
import bpy, bmesh, math, os, sys, time, random
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion

# ---------------------------------------------------------------- arguments
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ROOT = os.path.abspath(argv[0]) if argv and not argv[0].startswith('--') else os.getcwd()
FLAGS = [a for a in argv if a.startswith('--')]
FAST = '--fast' in FLAGS


def flag(name):
    for a in FLAGS:
        if a.startswith('--' + name + '='):
            return a.split('=', 1)[1]
    return None


ONLY = set(flag('only').split(',')) if flag('only') else None
FONTS = flag('fonts')


def want(key):
    return ONLY is None or key in ONLY


IMG_DIR = os.path.join(ROOT, 'public', 'img', '3d')
GLB = os.path.join(ROOT, 'public', 'models', 'desk.glb')
os.makedirs(IMG_DIR, exist_ok=True)
os.makedirs(os.path.dirname(GLB), exist_ok=True)
T0 = time.time()


def log(*a):
    print('[%6.1fs]' % (time.time() - T0), *a, flush=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
SCENE = bpy.context.scene

# ---------------------------------------------------------------- colors + materials
def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(h, a=1.0):
    h = h.lstrip('#')
    return (lin(int(h[0:2], 16) / 255), lin(int(h[2:4], 16) / 255), lin(int(h[4:6], 16) / 255), a)


def principled(m):
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        nt.links.new(b.outputs[0], out.inputs['Surface'])
    return b


MATS = {}


def mat(name, hexc, rough=0.5, metal=0.0, emit=None, strength=0.0, trans=0.0, ior=1.45,
        coat=0.0, two_sided=False, alpha=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    b = principled(m)
    b.inputs['Base Color'].default_value = rgb(hexc)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if trans:
        b.inputs['Transmission Weight'].default_value = trans
        b.inputs['IOR'].default_value = ior
    if coat:
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Coat Roughness'].default_value = 0.2
    if emit:
        b.inputs['Emission Color'].default_value = rgb(emit)
        b.inputs['Emission Strength'].default_value = strength
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    m.diffuse_color = rgb(hexc)
    m.use_backface_culling = not two_sided
    MATS[name] = m
    return m


# ---------------------------------------------------------------- collections
COLLS = {}


def collection(name, parent=None):
    if name not in COLLS:
        c = bpy.data.collections.new(name)
        (parent or SCENE.collection).children.link(c)
        COLLS[name] = c
    return COLLS[name]


ACTIVE = {'c': None}


def use(name, parent=None):
    ACTIVE['c'] = collection(name, parent)
    return ACTIVE['c']


# ---------------------------------------------------------------- mesh helpers
def finish(name, me, material, loc, rot, parent, smooth):
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    ACTIVE['c'].objects.link(ob)
    if material is not None:
        for m in (material if isinstance(material, (list, tuple)) else [material]):
            me.materials.append(m)
    ob.parent = parent
    ob.location = loc
    if isinstance(rot, Quaternion):
        ob.rotation_mode = 'QUATERNION'
        ob.rotation_quaternion = rot
    else:
        ob.rotation_euler = rot
    return ob


def from_bm(name, bm, material=None, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return finish(name, me, material, loc, rot, parent, smooth)


def bevel(ob, w=0.003, segs=2, angle=35):
    if w and w > 0:
        m = ob.modifiers.new('Bevel', 'BEVEL')
        m.width = w
        m.segments = segs
        m.limit_method = 'ANGLE'
        m.angle_limit = math.radians(angle)
        m.harden_normals = True
    return ob


def solidify(ob, t):
    m = ob.modifiers.new('Solidify', 'SOLIDIFY')
    m.thickness = t
    m.offset = 0
    return ob


def empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    ob = bpy.data.objects.new(name, None)
    ACTIVE['c'].objects.link(ob)
    ob.empty_display_size = 0.04
    ob.parent = parent
    ob.location = loc
    if isinstance(rot, Quaternion):
        ob.rotation_mode = 'QUATERNION'
        ob.rotation_quaternion = rot
    else:
        ob.rotation_euler = rot
    return ob


def box(name, size, material=None, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, b=0.003, segs=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    ob = from_bm(name, bm, material, loc, rot, parent, smooth=b > 0)
    return bevel(ob, min(b, min(size) * 0.45), segs) if b else ob


def boxes(name, parts, mats, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, b=0.002, segs=2):
    """Several boxes merged into one mesh. parts: (size, center, material index[, euler])."""
    bm = bmesh.new()
    for part in parts:
        size, c, mi = part[0], part[1], part[2]
        r = Euler(part[3]).to_matrix().to_4x4() if len(part) > 3 else Matrix()
        m = Matrix.Translation(c) @ r @ Matrix.Diagonal((size[0], size[1], size[2], 1))
        res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
        for f in {f for v in res['verts'] for f in v.link_faces}:
            f.material_index = mi
    ob = from_bm(name, bm, mats, loc, rot, parent, smooth=b > 0)
    return bevel(ob, b, segs) if b else ob


def cyl(name, r, h, material=None, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, r2=None, seg=32,
        b=0.002, segs=2, base=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r,
                          radius2=r if r2 is None else r2, depth=h)
    if base:
        bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    ob = from_bm(name, bm, material, loc, rot, parent)
    w = min(b, h * 0.45, r * 0.45, (r2 if r2 else r) * 0.45 if (r2 or r) else b)
    return bevel(ob, w, segs) if b else ob


def sphere(name, r, material=None, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, u=32, v=16, scale=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
    if scale:
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return from_bm(name, bm, material, loc, rot, parent)


def rod(name, p0, p1, r, material=None, parent=None, seg=16, r2=None, b=None):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    ob = cyl(name, r, d.length, material, loc=p0, parent=parent, r2=r2, seg=seg,
             b=r * 0.25 if b is None else b)
    ob.rotation_mode = 'QUATERNION'
    ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return ob


def lathe(name, prof, material=None, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, steps=48, b=0.0015):
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in prof]
    es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=2 * math.pi,
                   steps=steps, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = from_bm(name, bm, material, loc, rot, parent)
    return bevel(ob, b, 2, 30) if b else ob


def torus(name, R, r, material=None, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, seg=40, rseg=12,
          arc=2 * math.pi, a0=0.0, scale=None):
    bm = bmesh.new()
    closed = abs(arc - 2 * math.pi) < 1e-6
    n = seg if closed else seg + 1
    rings = []
    for i in range(n):
        a = a0 + arc * i / seg
        ring = []
        for j in range(rseg):
            q = 2 * math.pi * j / rseg
            ring.append(bm.verts.new((math.cos(a) * (R + r * math.cos(q)), math.sin(a) * (R + r * math.cos(q)), r * math.sin(q))))
        rings.append(ring)
    for i in range(seg):
        A, B = rings[i], rings[(i + 1) % n]
        for j in range(rseg):
            bm.faces.new((A[j], B[j], B[(j + 1) % rseg], A[(j + 1) % rseg]))
    if not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    if scale:
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return from_bm(name, bm, material, loc, rot, parent)


def tube(name, pts, r, material=None, parent=None, seg=16, ref=(0, 1, 0), caps=True, joints=()):
    pts = [Vector(p) for p in pts]
    ref = Vector(ref)
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = t.cross(ref)
        if a.length < 1e-4:
            a = t.cross(Vector((1, 0, 0)))
        a.normalize()
        c = t.cross(a).normalized()
        rings.append([bm.verts.new(p + (a * math.cos(k * 2 * math.pi / seg) + c * math.sin(k * 2 * math.pi / seg)) * r)
                      for k in range(seg)])
    for A, B in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = from_bm(name, bm, material, parent=parent)
    ends = [0, len(pts) - 1] if caps else []
    for k, i in enumerate(list(ends) + list(joints)):
        sphere('%sJ%d' % (name, k), r, material, loc=pts[i], parent=parent, u=seg, v=max(8, seg // 2))
    return ob


def plane_xz(name, w, h, material=None, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    """A UV-mapped quad standing upright and facing -Y (toward the viewer)."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    vs = [bm.verts.new(p) for p in ((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2))]
    f = bm.faces.new(vs)
    for loop, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uv].uv = (u, v)
    return from_bm(name, bm, material, loc, rot, parent, smooth=False)


def outline_solid(name, pts2d, depth, material=None, loc=(0, 0, 0), rot=(0, 0, 0), parent=None,
                  holes=(), b=0.01, segs=3, plane='XZ'):
    """Extrude a 2D outline (with optional holes) into a solid."""
    bm = bmesh.new()
    loops = [pts2d] + list(holes)
    edges = []
    for loop in loops:
        vs = [bm.verts.new((x, 0, y) if plane == 'XZ' else (x, y, 0)) for x, y in loop]
        edges += [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=True, edges=edges)
    ob = from_bm(name, bm, material, loc, rot, parent)
    m = ob.modifiers.new('Solidify', 'SOLIDIFY')
    m.thickness = depth
    m.offset = 0
    return bevel(ob, b, segs, 30)


def qbez(p0, p1, p2, n):
    out = []
    for i in range(n + 1):
        t = i / n
        out.append(tuple((1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c for a, b, c in zip(p0, p1, p2)))
    return out


def line(p0, p1, n):
    return [tuple(a + (b - a) * i / n for a, b in zip(p0, p1)) for i in range(n + 1)]


def look_quat(src, dst, axis='-Z'):
    return (Vector(dst) - Vector(src)).to_track_quat(axis, 'Y')


def world_matrix(ob):
    return world_matrix(ob.parent) @ ob.matrix_basis if ob.parent else ob.matrix_basis.copy()


def descendants(ob):
    out = [ob]
    for c in ob.children:
        out += descendants(c)
    return out


def set_hidden(ob, hidden):
    for o in descendants(ob):
        o.hide_render = hidden
        o.hide_viewport = hidden


# ================================================================== MATERIALS
M = {
    'oak': mat('Oak', '#A8743F', rough=0.42, coat=0.25),
    'oakDark': mat('OakDark', '#6B4A30', rough=0.5),
    'wall': mat('Wall', '#E6DED2', rough=0.92),
    'trim': mat('Trim', '#F4F0E8', rough=0.55),
    'floor': mat('Floor', '#4A382C', rough=0.55),
    'rug': mat('Rug', '#2F3A5C', rough=1.0),
    'cork': mat('Cork', '#C39563', rough=0.95),
    'paper': mat('Paper', '#FBFAF6', rough=0.85, two_sided=True),
    'ink': mat('Ink', '#A3ABBA', rough=0.8),
    'grid': mat('Grid', '#D9DEE8', rough=0.8),
    'ice': mat('Ice', '#EEF4FF', rough=0.7),
    'ice2': mat('Ice2', '#DCE8FF', rough=0.7),
    'lime': mat('Lime', '#C6F432', rough=0.55),
    'cobalt': mat('Cobalt', '#1E4FD8', rough=0.42),
    'cobaltGlaze': mat('CobaltGlaze', '#1E4FD8', rough=0.18, coat=0.6),
    'iceCobalt': mat('IceCobalt', '#6E9BF5', rough=0.42),
    'navy': mat('Navy', '#0E2A78', rough=0.5),
    'charcoal': mat('Charcoal', '#1E2026', rough=0.55),
    'charcoal2': mat('Charcoal2', '#3A3D45', rough=0.5),
    'terracotta': mat('Terracotta', '#C8694A', rough=0.75),
    'cream': mat('Cream', '#F1E8D6', rough=0.85),
    'alu': mat('Aluminium', '#C5CAD1', rough=0.3, metal=1.0),
    'trackpad': mat('Trackpad', '#AEB4BD', rough=0.22, metal=0.8),
    'keyWell': mat('KeyWell', '#15171C', rough=0.6),
    'keys': mat('Keys', '#2C2F37', rough=0.55),
    'bezel': mat('Bezel', '#0B0C0F', rough=0.2),
    'screen': mat('Screen', '#0E1424', rough=0.15, emit='#0E1424', strength=1.0),
    'brass': mat('Brass', '#C8A15A', rough=0.28, metal=1.0),
    'shade': mat('Shade', '#232838', rough=0.45),
    'shadeIn': mat('ShadeInner', '#F6E9CC', rough=0.6, two_sided=True),
    'bulb': mat('Bulb', '#FFE6B8', rough=0.3, emit='#FFD596', strength=14.0),
    'leaf': mat('Leaf', '#3E7A4C', rough=0.45, two_sided=True),
    'leaf2': mat('LeafLight', '#6E9A4E', rough=0.45, two_sided=True),
    'soil': mat('Soil', '#3A2A1E', rough=1.0),
    'coffee': mat('Coffee', '#3B2416', rough=0.1),
    'pencil': mat('Pencil', '#F2B93B', rough=0.5),
    'woodRaw': mat('WoodRaw', '#E6C49A', rough=0.7),
    'graphite': mat('Graphite', '#3A3A3A', rough=0.4, metal=0.3),
    'eraser': mat('Eraser', '#E7908A', rough=0.8),
    'steel': mat('Steel', '#D5D9E0', rough=0.22, metal=1.0),
    'sky': mat('Sky', '#F2B48A', rough=1.0, emit='#F2B48A', strength=1.0, two_sided=True),
    'city': mat('City', '#34426A', rough=1.0),
    'cityLight': mat('CityLight', '#FFD9A0', rough=1.0, emit='#FFD9A0', strength=2.5),
    'pinRed': mat('PinRed', '#E2493B', rough=0.3),
    'white': mat('White', '#FFFFFF', rough=0.6),
    'photo': mat('Photo', '#3B6CF0', rough=0.3),
    'tape': mat('Tape', '#EFE3C2', rough=0.7),
    'label1': mat('Label1', '#EEF4FF', rough=0.7),
    'label2': mat('Label2', '#C6F432', rough=0.6),
    'label3': mat('Label3', '#FFFFFF', rough=0.7),
}

# ================================================================== THE DESK SCENE
# Blender units are meters, Z is up and the viewer looks toward +Y.
use('Desk')

# -- desk
box('DeskTop', (1.9, 0.86, 0.045), M['oak'], loc=(0, 0, -0.0225), b=0.006, segs=3)
box('DeskApron', (1.76, 0.03, 0.07), M['oak'], loc=(0, -0.39, -0.08), b=0.003)
for i, (x, y) in enumerate(((-0.86, -0.36), (0.86, -0.36), (-0.86, 0.36), (0.86, 0.36))):
    cyl('DeskLeg%d' % i, 0.026, 0.72, M['oakDark'], loc=(x, y, -0.045), rot=(math.pi, 0, 0), r2=0.016, seg=20)

# -- room: floor, rug, a wall with a real window opening, skyline outside
box('Floor', (10, 10, 0.02), M['floor'], loc=(0, 0, -0.775), b=0)
box('Rug', (2.6, 1.8, 0.012), M['rug'], loc=(0, -0.35, -0.759), b=0.004)
WY, WT = 0.56, 0.08               # wall front face and thickness
WX0, WX1, WZ0, WZ1 = 0.28, 0.98, 0.48, 1.38   # window opening
boxes('Wall', [
    ((WX0 + 5, WT, 4.0), ((WX0 - 5) / 2, WY + WT / 2, 1.23), 0),
    ((5 - WX1, WT, 4.0), ((WX1 + 5) / 2, WY + WT / 2, 1.23), 0),
    ((WX1 - WX0, WT, WZ0 + 0.77), ((WX0 + WX1) / 2, WY + WT / 2, (WZ0 - 0.77) / 2), 0),
    ((WX1 - WX0, WT, 3.23 - WZ1), ((WX0 + WX1) / 2, WY + WT / 2, (WZ1 + 3.23) / 2), 0),
], [M['wall']], b=0)
box('Baseboard', (10, 0.016, 0.09), M['trim'], loc=(0, WY - 0.008, -0.72), b=0.002)
fy, fw, mx, mz = WY + 0.035, 0.035, (WX0 + WX1) / 2, (WZ0 + WZ1) / 2
boxes('WindowFrame', [
    ((fw, 0.05, WZ1 - WZ0), (WX0 + fw / 2, fy, mz), 0),
    ((fw, 0.05, WZ1 - WZ0), (WX1 - fw / 2, fy, mz), 0),
    ((WX1 - WX0, 0.05, fw), (mx, fy, WZ1 - fw / 2), 0),
    ((WX1 - WX0, 0.05, fw), (mx, fy, WZ0 + fw / 2), 0),
    ((0.022, 0.04, WZ1 - WZ0), (mx, fy, mz), 0),
    ((WX1 - WX0, 0.04, 0.022), (mx, fy, WZ0 + (WZ1 - WZ0) * 0.62), 0),
    ((WX1 - WX0 + 0.1, 0.075, 0.025), (mx, WY - 0.02, WZ0 - 0.0125), 0),
], [M['trim']], b=0.003)
sky = plane_xz('WindowSky', 4.2, 3.6, M['sky'], loc=(0.6, 2.7, 1.1))
rnd = random.Random(7)
parts, x, k = [], -0.9, 0
while x < 2.2:
    w = rnd.uniform(0.14, 0.34)
    h = rnd.uniform(0.32, 0.72) + 0.77
    yc = 2.15 + rnd.uniform(0, 0.3)
    parts.append(((w, 0.16, h), (x + w / 2, yc, -0.77 + h / 2), 0))
    for _ in range(rnd.randint(1, 4)):
        lx = x + rnd.uniform(0.03, w - 0.03)
        lz = -0.77 + h - rnd.uniform(0.05, 0.3)
        parts.append(((0.022, 0.01, 0.03), (lx, yc - 0.085, lz), 1))
    x += w + rnd.uniform(0.0, 0.06)
    k += 1
boxes('City', parts, [M['city'], M['cityLight']], b=0)

# -- pinboard on the wall
PB = empty('Pinboard', loc=(-0.42, WY - 0.01, 0.86))
box('Cork', (0.9, 0.016, 0.56), M['cork'], parent=PB, b=0.002)
boxes('PinboardFrame', [
    ((0.94, 0.026, 0.022), (0, 0, 0.291), 0), ((0.94, 0.026, 0.022), (0, 0, -0.291), 0),
    ((0.022, 0.026, 0.6), (-0.459, 0, 0), 0), ((0.022, 0.026, 0.6), (0.459, 0, 0), 0),
], [M['oakDark']], parent=PB, b=0.003)
FY = -0.0095   # cork surface (local y)


def pin(name, loc, material, parent):
    return sphere(name, 0.0085, material, loc=loc, parent=parent, u=16, v=10, scale=(1, 0.7, 1))


# calendar sheet (static)
CAL = empty('Calendar', loc=(0.31, FY, 0.04), parent=PB)
cal = [((0.16, 0.002, 0.2), (0, -0.001, 0), 0), ((0.16, 0.0022, 0.036), (0, -0.0013, 0.082), 1)]
for r_ in range(4):
    for c_ in range(5):
        cal.append(((0.022, 0.0006, 0.02), (-0.056 + c_ * 0.028, -0.0024, 0.038 - r_ * 0.03), 2 if (r_, c_) != (1, 3) else 3))
boxes('CalendarSheet', cal, [M['paper'], M['cobalt'], M['grid'], M['lime']], parent=CAL, b=0)
pin('CalendarPin', (0, -0.006, 0.09), M['pinRed'], CAL)
# polaroid with tape (static)
POL = empty('Polaroid', loc=(-0.33, FY, -0.13), rot=(0, 0.1, 0), parent=PB)
boxes('PolaroidCard', [((0.11, 0.002, 0.13), (0, -0.001, 0), 0), ((0.092, 0.0006, 0.088), (0, -0.0023, 0.012), 1),
                       ((0.05, 0.0008, 0.018), (0, -0.0026, 0.064), 2, (0, 0.2, 0))],
      [M['white'], M['photo'], M['tape']], parent=POL, b=0)
# sticky note (static)
box('BoardSticky', (0.075, 0.0015, 0.075), M['lime'], loc=(0.31, FY - 0.001, -0.19), rot=(0, -0.14, 0), parent=PB, b=0)

# interest cards: these pop in on scroll (origin = pin, so they scale from the pin)
CARD_SPECS = [  # name, pin xz, size, tilt, card material, label material, pin material
    ('Card1', (-0.3, 0.2), (0.2, 0.13), -0.08, M['ice'], M['label1'], M['cobalt']),
    ('Card2', (-0.06, 0.085), (0.22, 0.145), 0.06, M['lime'], M['label2'], M['pinRed']),
    ('Card3', (0.08, 0.235), (0.2, 0.13), -0.04, M['white'], M['label3'], M['cobalt']),
]
CARDS = []
for name, (px, pz), (cw, ch), tilt, cm, lm, pm in CARD_SPECS:
    C = empty(name, loc=(px, FY - 0.002, pz), rot=(0, tilt, 0), parent=PB)
    box(name + 'Body', (cw, 0.002, ch), cm, loc=(0, 0, -ch / 2 + 0.016), parent=C, b=0)
    plane_xz(name + 'Label', cw * 0.86, ch * 0.56, lm, loc=(0, -0.0013, -ch / 2 + 0.008), parent=C)
    pin(name + 'Pin', (0, -0.006, 0), pm, C)
    CARDS.append(C)

# -- laptop (LidPivot rotates: open = -0.28 rad, closed = +pi/2)
LP = empty('Laptop', loc=(0.06, 0.05, 0), rot=(0, 0, -0.08))
box('LaptopBase', (0.34, 0.235, 0.012), M['alu'], loc=(0, 0, 0.006), parent=LP, b=0.004, segs=3)
box('KeyWell', (0.302, 0.112, 0.0008), M['keyWell'], loc=(0, 0.036, 0.0118), parent=LP, b=0)
kparts = []
for r_ in range(5):
    for c_ in range(13):
        if r_ == 4 and 4 <= c_ <= 8:
            continue
        kparts.append(((0.0188, 0.0168, 0.0014), (-0.1356 + c_ * 0.0226, 0.0817 - r_ * 0.0204, 0.0127), 0))
kparts.append(((0.11, 0.0168, 0.0014), (0, 0.0817 - 4 * 0.0204, 0.0127), 0))   # space bar
boxes('Keys', kparts, [M['keys']], parent=LP, b=0.0006, segs=1)
box('Trackpad', (0.11, 0.066, 0.0006), M['trackpad'], loc=(0, -0.072, 0.0121), parent=LP, b=0)
LID = empty('LidPivot', loc=(0, 0.1175, 0.012), rot=(-0.28, 0, 0), parent=LP)
box('Lid', (0.34, 0.007, 0.228), M['alu'], loc=(0, 0.0035, 0.116), parent=LID, b=0.003, segs=3)
plane_xz('Bezel', 0.334, 0.222, M['bezel'], loc=(0, -0.0002, 0.116), parent=LID)
SCREEN = plane_xz('Screen', 0.312, 0.195, M['screen'], loc=(0, -0.0005, 0.119), parent=LID)
OPEN_LID, CLOSED_LID = -0.28, math.pi / 2

# -- desk lamp (charcoal shade, brass arms); LampHead aims the light
LB = Vector((-0.66, 0.2, 0))
cyl('LampBase', 0.075, 0.02, M['charcoal'], loc=LB, b=0.004, seg=40)
cyl('LampBaseTrim', 0.0755, 0.004, M['brass'], loc=LB + Vector((0, 0, 0.014)), b=0.001, seg=40)
J0, J1, J2 = LB + Vector((0, 0, 0.035)), Vector((-0.71, 0.31, 0.43)), Vector((-0.47, 0.12, 0.56))
TARGET = Vector((-0.3, -0.04, 0.0))
sphere('LampJoint0', 0.016, M['brass'], loc=J0, u=20, v=10)
cyl('LampNeck', 0.012, 0.03, M['brass'], loc=LB + Vector((0, 0, 0.012)), seg=20)
for s_ in (-1, 1):
    off = Vector((0.011 * s_, 0, 0))
    rod('LampArmA%d' % (s_ + 1), J0 + off, J1 + off, 0.0055, M['brass'])
    rod('LampArmB%d' % (s_ + 1), J1 + off, J2 + off, 0.0055, M['brass'])
cyl('LampElbow', 0.017, 0.034, M['charcoal'], loc=J1 + Vector((-0.017, 0, 0)), rot=(0, math.pi / 2, 0), seg=24)
HEAD = empty('LampHead', loc=J2, rot=look_quat(J2, TARGET))
lathe('LampShade', [(0, 0.045), (0.02, 0.045), (0.026, 0.02), (0.03, 0.0), (0.088, -0.105), (0.091, -0.11),
                    (0.086, -0.108), (0.025, -0.002), (0.02, 0.03), (0, 0.035)], M['shade'], parent=HEAD, b=0.002)
lathe('LampShadeInner', [(0.084, -0.105), (0.026, -0.004)], M['shadeIn'], parent=HEAD, b=0)
cyl('LampSocket', 0.014, 0.03, M['brass'], loc=(0, 0, -0.015), parent=HEAD, seg=20)
BULB = sphere('Bulb', 0.024, M['bulb'], loc=(0, 0, -0.04), parent=HEAD, u=24, v=12)

# -- book stack with a graduation cap on top
def book(name, w, d, t, cover, z, rotz, parent, page=None):
    B = empty(name, loc=(0, 0, z), rot=(0, 0, rotz), parent=parent)
    ct = max(0.0028, t * 0.08)
    inset = ct * 2.8
    boxes(name + 'Mesh', [
        ((w, d, ct), (0, 0, ct / 2), 0), ((w, d, ct), (0, 0, t - ct / 2), 0),
        ((ct * 1.6, d, t), (-w / 2 + ct * 0.8, 0, t / 2), 0),
        ((w - inset, d - inset, t - 2 * ct + ct * 0.12), (inset * 0.28, 0, t / 2), 1),
    ], [cover, page or M['cream']], parent=B, b=ct * 0.38)
    return B


BS = empty('Books', loc=(0.58, 0.16, 0))
zz = 0
for i, (w, d, t, c, rz) in enumerate(((0.26, 0.19, 0.042, M['cobalt'], 0.06), (0.24, 0.175, 0.032, M['charcoal'], -0.1),
                                      (0.225, 0.16, 0.03, M['lime'], 0.16), (0.2, 0.15, 0.026, M['terracotta'], -0.05))):
    book('Book%d' % (i + 1), w, d, t, c, zz, rz, BS)
    zz += t


def grad_cap(name, parent, loc, rotz, scale=1.0):
    G = empty(name, loc=loc, rot=(0, 0, rotz), parent=parent)
    G.scale = (scale, scale, scale)
    lathe(name + 'Skull', [(0, 0), (0.054, 0), (0.057, 0.004), (0.06, 0.042), (0, 0.042)], M['charcoal'], parent=G, b=0.002)
    box(name + 'Board', (0.16, 0.16, 0.007), M['charcoal'], loc=(0, 0, 0.0455), parent=G, b=0.0015)
    cyl(name + 'Button', 0.009, 0.004, M['lime'], loc=(0, 0, 0.049), parent=G, seg=16, b=0.001)
    tube(name + 'Cord', [(0, 0, 0.0505), (0.04, -0.04, 0.0508), (0.076, -0.076, 0.0505), (0.082, -0.082, 0.04),
                         (0.083, -0.083, 0.012)], 0.0017, M['lime'], parent=G, seg=8, caps=False)
    cyl(name + 'Tassel', 0.01, 0.042, M['lime'], loc=(0.083, -0.083, -0.03), parent=G, r2=0.003, seg=16, b=0.001)
    return G


grad_cap('GradCap', BS, (0.0, 0.0, zz), 0.45)

# -- mug of coffee
MUG = empty('Mug', loc=(0.33, -0.2, 0), rot=(0, 0, -0.75))
lathe('MugBody', [(0, 0), (0.036, 0), (0.04, 0.004), (0.042, 0.096), (0.0375, 0.097), (0.0375, 0.012), (0, 0.012)],
      M['cobaltGlaze'], parent=MUG, b=0.0015)
cyl('Coffee', 0.0374, 0.002, M['coffee'], loc=(0, 0, 0.074), parent=MUG, b=0, seg=40)
torus('MugHandle', 0.026, 0.0068, M['cobaltGlaze'], loc=(0.04, 0, 0.052), rot=(math.pi / 2, 0, 0), parent=MUG,
      arc=math.pi * 1.1, a0=-math.pi * 0.55, seg=24, rseg=10, scale=(1, 1.25, 1))

# -- snake plant in a terracotta pot
PLANT = empty('Plant', loc=(0.81, 0.3, 0))
lathe('Pot', [(0, 0), (0.05, 0), (0.052, 0.003), (0.064, 0.118), (0.072, 0.121), (0.072, 0.136), (0.064, 0.136),
              (0.06, 0.124), (0, 0.124)], M['terracotta'], parent=PLANT, b=0.002)
cyl('Soil', 0.061, 0.004, M['soil'], loc=(0, 0, 0.119), parent=PLANT, b=0, seg=32)


def leaf(name, h, w, material, loc, rotz, tilt, parent, bend=0.22, n=9):
    bm = bmesh.new()
    rows = []
    for i in range(n):
        t = i / n
        hw = w / 2 * (1 - t ** 3) * (0.72 + 0.28 * math.sin(math.pi * t))
        y = bend * h * t * t
        rows.append((bm.verts.new((-hw, y, h * t)), bm.verts.new((0, y - 0.004, h * t)), bm.verts.new((hw, y, h * t))))
    tip = bm.verts.new((0, bend * h, h))
    for (l0, c0, r0), (l1, c1, r1) in zip(rows, rows[1:]):
        bm.faces.new((l0, c0, c1, l1))
        bm.faces.new((c0, r0, r1, c1))
    l, c, r = rows[-1]
    bm.faces.new((l, c, tip))
    bm.faces.new((c, r, tip))
    ob = from_bm(name, bm, material, loc=loc, rot=(tilt, 0, rotz), parent=parent)
    return solidify(ob, 0.0022)


for i in range(8):
    a = i * 2 * math.pi / 8 + rnd.uniform(-0.3, 0.3)
    hgt = rnd.uniform(0.26, 0.44)
    leaf('Leaf%d' % i, hgt, rnd.uniform(0.032, 0.046), M['leaf'] if i % 3 else M['leaf2'],
         (math.cos(a) * 0.014, math.sin(a) * 0.014, 0.115), a - math.pi / 2, -rnd.uniform(0.08, 0.26), PLANT,
         bend=rnd.uniform(0.12, 0.3))

# -- open notebook with a pencil
NB = empty('Notebook', loc=(-0.31, -0.2, 0), rot=(0, 0, 0.2))
box('NotebookCover', (0.322, 0.218, 0.004), M['cobalt'], loc=(0, 0, 0.002), parent=NB, b=0.0012)
for side in (-1, 1):
    PG = empty('Page%d' % (side + 1), loc=(side * 0.078, 0, 0.0086), rot=(0, -side * 0.035, 0), parent=NB)
    box('PageBlock%d' % (side + 1), (0.152, 0.2, 0.009), M['paper'], parent=PG, b=0.0015)
    lines = [((0.115, 0.0013, 0.0003), (0, 0.072 - j * 0.017, 0.0046), 0) for j in range(9)]
    if side > 0:
        lines.append(((0.07, 0.009, 0.0004), (-0.02, 0.055, 0.0047), 1))
    boxes('PageLines%d' % (side + 1), lines, [M['ink'], M['lime']], parent=PG, b=0)
PC = empty('Pencil', loc=(0.04, -0.06, 0.0178), rot=(0, 0, 0.75), parent=NB)
Y90 = (0, math.pi / 2, 0)
cyl('PencilBody', 0.0045, 0.15, M['pencil'], loc=(0, 0, 0), rot=Y90, parent=PC, seg=6, b=0.0006)
cyl('PencilTip', 0.0045, 0.018, M['woodRaw'], loc=(0.15, 0, 0), rot=Y90, parent=PC, r2=0.0012, seg=12, b=0)
cyl('PencilLead', 0.0012, 0.005, M['graphite'], loc=(0.168, 0, 0), rot=Y90, parent=PC, r2=0.0002, seg=8, b=0)
cyl('PencilFerrule', 0.0047, 0.012, M['steel'], loc=(-0.012, 0, 0), rot=Y90, parent=PC, seg=12, b=0.0005)
cyl('PencilEraser', 0.0045, 0.01, M['eraser'], loc=(-0.022, 0, 0), rot=Y90, parent=PC, seg=12, b=0.001)

# -- pen cup by the lamp
CUP = empty('PenCup', loc=(-0.47, 0.29, 0))
lathe('PenCupBody', [(0, 0), (0.033, 0), (0.034, 0.1), (0.03, 0.1), (0.03, 0.006), (0, 0.006)], M['lime'], parent=CUP, b=0.0015)
for i, (dx, dy, tx, ty, m_) in enumerate(((0.006, 0.0, 0.03, -0.01, M['pencil']), (-0.008, 0.006, -0.03, 0.02, M['cobalt']),
                                          (0.0, -0.009, 0.005, -0.04, M['charcoal']))):
    rod('Pen%d' % i, (dx, dy, 0.008), (dx + tx, dy + ty, 0.165 - i * 0.012), 0.0045, m_, parent=CUP, seg=8)

# -- sticky notes on the desk
box('Sticky1', (0.07, 0.07, 0.003), M['lime'], loc=(0.2, -0.31, 0.0015), rot=(0, 0, 0.3), b=0.0006)
box('Sticky2', (0.07, 0.07, 0.003), M['ice2'], loc=(0.215, -0.33, 0.0045), rot=(0, 0, -0.12), b=0.0006)

# -- paper airplane (flies to the laptop in step 2). Nose points +Y.
def paper_plane(name, loc, rot, parent=None):
    bm = bmesh.new()
    N, T, K = (0, 0.12, 0), (0, -0.07, 0), (0, -0.07, -0.026)
    L, R = (-0.074, -0.07, 0.008), (0.074, -0.07, 0.008)
    Lm, Rm = (-0.026, -0.07, 0.002), (0.026, -0.07, 0.002)
    V = {k: bm.verts.new(p) for k, p in dict(N=N, T=T, K=K, L=L, R=R, Lm=Lm, Rm=Rm).items()}
    for f in (('N', 'Lm', 'L'), ('N', 'T', 'Lm'), ('N', 'R', 'Rm'), ('N', 'Rm', 'T'), ('N', 'K', 'T')):
        bm.faces.new([V[k] for k in f])
    ob = from_bm(name, bm, M['paper'], loc=loc, rot=rot, parent=parent, smooth=False)
    return solidify(ob, 0.0008)


PLANE_REST = ((-0.1, -0.27, 0.027), (0, 0, 0.9))
PLANE = paper_plane('PaperPlane', *PLANE_REST)

# -- Em, the MentorshipMatch mascot, as a little desk figurine (built from the SVG's own coordinates)
EM = empty('Em', loc=(-0.22, 0.06, 0), rot=(0, 0, 0.22))
S = 0.0012


def P(x, y, dy=0.0):
    return ((x - 60) * S, dy, (98 - y) * S)


def em_path(mirror):
    fx = (lambda x: 120 - x) if mirror else (lambda x: x)
    pts = line((fx(13), 88), (fx(24), 56), 5) + qbez((fx(24), 56), (fx(28), 47), (fx(37), 48.5), 6)[1:] + \
        line((fx(37), 48.5), (fx(57), 69), 5)[1:]
    return [P(x, y) for x, y in pts]


tube('EmLimbA', em_path(False), 9.5 * S, M['cobalt'], parent=EM, ref=(0, 1, 0), seg=20, joints=(11,))
tube('EmLimbB', em_path(True), 9.5 * S, M['iceCobalt'], parent=EM, ref=(0, 1, 0), seg=20, joints=(11,))
d32 = (math.cos(math.radians(32)), math.sin(math.radians(32)))
tube('EmHand', [P(60 - 5.5 * d32[0], 68.5 - 5.5 * d32[1], -3 * S), P(60 + 5.5 * d32[0], 68.5 + 5.5 * d32[1], -3 * S)],
     7.5 * S, M['lime'], parent=EM, seg=20)
for side, cx, ring in (('L', 27, M['cobalt']), ('R', 93, M['iceCobalt'])):
    E = empty('EmEye' + side, loc=P(cx, 20), parent=EM)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=16 * S)
    bmesh.ops.scale(bm, vec=(1, 0.78, 1), verts=bm.verts)
    for f in bm.faces:
        f.material_index = 1 if f.calc_center_median().z > 0.42 * 16 * S else 0
    from_bm('EmEyeBall' + side, bm, [M['white'], ring], parent=E)
    torus('EmEyeRing' + side, 16 * S, 2.3 * S, ring, rot=(math.pi / 2, 0, 0), parent=E, seg=32, rseg=8)
    PUP = empty('EmPupil' + side, parent=E)
    front = -16 * S * 0.78
    sphere('EmIris' + side, 7 * S, M['charcoal'], loc=(0, front + 0.0008, -1 * S), parent=PUP, u=20, v=10, scale=(1, 0.35, 1))
    sphere('EmGlint' + side, 2.2 * S, M['white'], loc=(2.5 * S, front - 0.0012, 1.5 * S), parent=PUP, u=12, v=6, scale=(1, 0.4, 1))

# -- camera bookmarks (exported as empties; the web page reads their positions + "fov"/"shift")
CAMS = {
    'Hero':  ((0.12, -2.0, 0.8), (0.06, 0.2, 0.4), 34.0, -0.13),
    'Step1': ((-0.32, -0.86, 0.92), (-0.4, 0.55, 0.84), 34.0, -0.14),
    'Step2': ((0.48, -0.84, 0.46), (0.0, 0.12, 0.13), 34.0, 0.14),
}
for k, (pos, tgt, fov, shift) in CAMS.items():
    c = empty('Cam' + k, loc=pos)
    c['fov'] = fov
    c['shift'] = shift
    empty('Tgt' + k, loc=tgt)

log('scene built:', len([o for o in COLLS['Desk'].all_objects]), 'objects')

# ================================================================== EXPORT GLB
if want('glb'):
    LID.rotation_euler.x = OPEN_LID
    for o in bpy.data.objects:
        o.select_set(False)
    for o in COLLS['Desk'].all_objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_apply=True,
                              export_yup=True, export_extras=True, export_cameras=False, export_lights=False,
                              export_animations=False, export_texcoords=True, export_normals=True,
                              export_tangents=False, export_draco_mesh_compression_enable=False)
    log('GLB', GLB, '%.0f KB' % (os.path.getsize(GLB) / 1024))

# ================================================================== RENDER SETUP
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'METAL'
    prefs.refresh_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    SCENE.cycles.device = 'GPU'
except Exception as e:  # CPU fallback
    log('GPU unavailable, using CPU:', e)
SCENE.render.engine = 'CYCLES'
SCENE.cycles.use_denoising = True
SCENE.cycles.use_adaptive_sampling = True
SCENE.cycles.adaptive_threshold = 0.015
SCENE.cycles.max_bounces = 8
SCENE.cycles.caustics_reflective = False
SCENE.cycles.caustics_refractive = False
SCENE.view_settings.view_transform = 'Khronos PBR Neutral'
SCENE.view_settings.look = 'Medium High Contrast'
SCENE.render.image_settings.file_format = 'WEBP'
SCENE.render.image_settings.quality = 84
SCENE.render.resolution_percentage = 100


def node(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


# richer materials for the stills only (the GLB is already written)
def wood_grain(m, a, b, scale=14.0, coords='Object'):
    nt = m.node_tree
    bsdf = principled(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (1.0, 7.0, 7.0)
    wv = node(nt, 'ShaderNodeTexWave', Scale=scale, Distortion=6.0, Detail=4.0)
    wv.wave_type = 'BANDS'
    wv.bands_direction = 'Y'
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = rgb(a)
    ramp.color_ramp.elements[1].color = rgb(b)
    nt.links.new(tc.outputs[coords], mp.inputs['Vector'])
    nt.links.new(mp.outputs[0], wv.inputs['Vector'])
    nt.links.new(wv.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])


def speckle(m, a, b, scale=220.0, bump=0.25):
    nt = m.node_tree
    bsdf = principled(m)
    nz = node(nt, 'ShaderNodeTexNoise', Scale=scale, Detail=6.0)
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = rgb(a)
    ramp.color_ramp.elements[1].color = rgb(b)
    bp = node(nt, 'ShaderNodeBump', Strength=bump)
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], bsdf.inputs['Normal'])


def gradient_emission(m, stops, strength=1.0):
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = stops[0][0], rgb(stops[0][1])
    els[1].position, els[1].color = stops[-1][0], rgb(stops[-1][1])
    for pos, col in stops[1:-1]:
        e = els.new(pos)
        e.color = rgb(col)
    em = node(nt, 'ShaderNodeEmission', Strength=strength)
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])


SKY_STOPS = [(0.0, '#F6C39A'), (0.3, '#F0A98A'), (0.55, '#9C8DB4'), (1.0, '#3F5D9E')]
wood_grain(M['oak'], '#8E6845', '#B48B63')
wood_grain(M['oakDark'], '#5A3C25', '#7A5638', scale=10)
speckle(M['cork'], '#B07F4F', '#D2A673', scale=420, bump=0.35)
speckle(M['wall'], '#E1D8CB', '#EAE3D8', scale=60, bump=0.04)
speckle(M['rug'], '#2A3454', '#36426A', scale=500, bump=0.2)
gradient_emission(M['sky'], SKY_STOPS, 1.6)
sky.visible_shadow = False


def draw_screen(kind, W=1024, H=640):
    """Rasterize a simple app screen (signed-distance shapes) for the stills."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) + 0.5
    img = np.ones((H, W, 3), np.float32)

    def C(h):
        h = h.lstrip('#')
        return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)

    def put(sd, col, a=1.0):
        al = (np.clip(0.5 - sd, 0, 1) * a)[..., None]
        img[:] = img * (1 - al) + C(col) * al

    def rr(cx, cy, w, h, r):
        qx = np.abs(xx - cx) - (w / 2 - r)
        qy = np.abs(yy - cy) - (h / 2 - r)
        return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

    def ci(cx, cy, r):
        return np.hypot(xx - cx, yy - cy) - r

    if kind == 'call':
        img[:] = C('#14161B')
        t = np.clip((yy - 40) / 500, 0, 1)[..., None]
        grad = C('#3463E6') * (1 - t) + C('#0E2A78') * t
        al = np.clip(0.5 - rr(512, 296, 972, 528, 22), 0, 1)[..., None]
        img[:] = img * (1 - al) + grad * al
        put(rr(512, 540, 360, 250, 120), '#C6F432')
        put(rr(512, 420, 70, 60, 20), '#A86E4C')
        put(ci(512, 310, 84), '#B57A55')
        put(rr(512, 246, 190, 76, 38), '#2A1B14')
        put(rr(140, 520, 210, 40, 20), '#000000', 0.45)
        put(rr(118, 520, 130, 10, 5), '#FFFFFF', 0.9)
        put(rr(856, 455, 190, 128, 14), '#EEF4FF')
        put(rr(856, 502, 96, 56, 28), '#1E4FD8')
        put(ci(856, 446, 26), '#7A4E36')
        put(rr(512, 603, 1024, 74, 0), '#14161B')
        for x in (392, 452, 512, 572):
            put(ci(x, 604, 19), '#3A3D45')
        put(rr(652, 604, 70, 38, 19), '#E5484D')
    else:
        img[:] = C('#EEF4FF')
        put(rr(512, 28, 1100, 56, 0), '#FFFFFF')
        put(rr(52, 28, 26, 26, 8), '#1E4FD8')
        put(rr(150, 28, 140, 12, 6), '#1E2026')
        put(rr(512, 330, 660, 430, 28), '#FFFFFF')
        put(ci(352, 250, 66), '#1E4FD8')
        put(rr(540, 226, 240, 26, 13), '#1E2026')
        put(rr(510, 272, 180, 16, 8), '#5B6170')
        d = np.abs(ci(740, 250, 54)) - 9
        put(d, '#DCE8FF')
        ang = (np.arctan2(yy - 250, xx - 740) + np.pi / 2) % (2 * np.pi)
        put(np.where(ang < 0.96 * 2 * np.pi, d, 1e3), '#8DB40F')
        for i, col in enumerate(('#C6F432', '#DCE8FF', '#DCE8FF')):
            put(rr(330 + i * 160, 380, 140, 40, 20), col)
        put(rr(512, 470, 300, 56, 28), '#1E4FD8')
    rgba = np.concatenate([img, np.ones((H, W, 1), np.float32)], axis=2)
    im = bpy.data.images.new('Screen_' + kind, W, H, alpha=False)
    im.pixels.foreach_set(np.flipud(rgba).ravel())
    im.pack()
    return im


def screen_material(img):
    m = bpy.data.materials.new('ScreenStill_' + img.name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    em = node(nt, 'ShaderNodeEmission', Strength=1.25)
    gl = nt.nodes.new('ShaderNodeBsdfPrincipled')
    gl.inputs['Base Color'].default_value = (0, 0, 0, 1)
    gl.inputs['Roughness'].default_value = 0.12
    add = nt.nodes.new('ShaderNodeAddShader')
    nt.links.new(tex.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs[0], add.inputs[0])
    nt.links.new(gl.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs['Surface'])
    return m


SCREEN_MATS = {'off': M['screen'], 'match': screen_material(draw_screen('match')),
               'call': screen_material(draw_screen('call'))}

# -- lights for the stills (not exported)
use('DeskLights')


def light(name, kind, energy, color, loc, aim=None, size=0.1, **kw):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = rgb(color)[:3]
    if kind == 'AREA':
        ld.size = size
        ld.size_y = kw.get('size_y', size)
        ld.shape = 'RECTANGLE'
    elif kind in ('POINT', 'SPOT'):
        ld.shadow_soft_size = size
    elif kind == 'SUN':
        ld.angle = math.radians(kw.get('angle', 1.5))
    if kind == 'SPOT':
        ld.spot_size = math.radians(kw.get('spot', 110))
        ld.spot_blend = kw.get('blend', 0.8)
    ob = bpy.data.objects.new(name, ld)
    ACTIVE['c'].objects.link(ob)
    ob.location = loc
    if aim is not None:
        ob.rotation_mode = 'QUATERNION'
        ob.rotation_quaternion = look_quat(loc, aim)
    return ob


SUN_DIR = Vector((-0.36, -0.52, -0.78)).normalized()
light('Sun', 'SUN', 4.2, '#FFC58A', Vector((0, 0, 0)) - SUN_DIR * 5, aim=(0, 0, 0), angle=2.0)
bulb_pos = world_matrix(HEAD) @ Vector((0, 0, -0.04))
light('LampSpot', 'SPOT', 34, '#FFD08A', bulb_pos, aim=TARGET, size=0.02, spot=115, blend=0.85)
light('LampGlow', 'POINT', 2.5, '#FFD08A', bulb_pos + (TARGET - bulb_pos).normalized() * 0.03, size=0.02)
light('WindowFill', 'AREA', 22, '#FFD9BE', (mx, WY + 0.02, mz), aim=(mx, -1.0, 0.4), size=0.7, size_y=0.9)
light('CameraFill', 'AREA', 110, '#E8EEFF', (0.2, -2.6, 1.4), aim=(0, 0, 0.3), size=2.4)
SCREEN_LIGHT = light('ScreenGlow', 'AREA', 0.0, '#BFD3FF', (0, 0, 0), size=0.3, size_y=0.19)

world = bpy.data.worlds.new('Dusk')
SCENE.world = world
bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
bg.inputs['Color'].default_value = rgb('#C4CBE2')
bg.inputs['Strength'].default_value = 0.6

# -- text labels for the cards (stills only; the web page draws its own labels)
use('DeskText')
font = None
if FONTS and os.path.exists(os.path.join(FONTS, 'Figtree.ttf')):
    font = bpy.data.fonts.load(os.path.join(FONTS, 'Figtree.ttf'))
for C, word, lm in zip(CARDS, ('Robotics', 'Medicine', 'Design'), (M['ice'], M['lime'], M['white'])):
    lab = next(c for c in C.children if c.name.endswith('Label'))
    lab.data.materials[0] = lm
    if font:
        cu = bpy.data.curves.new(C.name + 'Text', 'FONT')
        cu.body = word
        cu.font = font
        cu.size = 0.03
        cu.align_x = 'CENTER'
        cu.align_y = 'CENTER'
        tob = bpy.data.objects.new(C.name + 'Text', cu)
        ACTIVE['c'].objects.link(tob)
        tob.parent = lab
        tob.location = (0, -0.0006, 0)
        tob.rotation_euler = (math.pi / 2, 0, 0)
        cu.materials.append(M['charcoal'])

CAM_DATA = bpy.data.cameras.new('Cam')
CAM = bpy.data.objects.new('Cam', CAM_DATA)
SCENE.collection.objects.link(CAM)
SCENE.camera = CAM


def aim_camera(pos, tgt, fov, shift, w, h):
    CAM.location = pos
    CAM.rotation_mode = 'QUATERNION'
    CAM.rotation_quaternion = look_quat(pos, tgt)
    CAM_DATA.sensor_fit = 'VERTICAL'
    CAM_DATA.sensor_height = 24
    CAM_DATA.lens = 12 / math.tan(math.radians(fov) / 2)
    CAM_DATA.shift_x = shift
    CAM_DATA.clip_start = 0.01
    SCENE.render.resolution_x, SCENE.render.resolution_y = w, h


def render(name, samples):
    SCENE.cycles.samples = max(8, samples // 8) if FAST else samples
    if FAST:
        SCENE.render.resolution_percentage = 40
    path = os.path.join(IMG_DIR, name + '.webp')
    SCENE.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    log('rendered', name, '%.0fs' % (time.time() - t), '%.0f KB' % (os.path.getsize(path) / 1024))


def desk_state(cards, lid, screen, plane=None):
    for C in CARDS:
        set_hidden(C, not cards)
    LID.rotation_euler.x = lid
    SCREEN.data.materials[0] = SCREEN_MATS[screen]
    if plane is None:
        set_hidden(PLANE, True)
    else:
        set_hidden(PLANE, False)
        PLANE.location, PLANE.rotation_euler = plane
    bpy.context.view_layer.update()
    sm = SCREEN.matrix_world
    center = sm @ Vector((0, 0, 0))
    normal = (sm.to_3x3() @ Vector((0, -1, 0))).normalized()
    SCREEN_LIGHT.location = center + normal * 0.01
    SCREEN_LIGHT.rotation_mode = 'QUATERNION'
    SCREEN_LIGHT.rotation_quaternion = look_quat(SCREEN_LIGHT.location, center + normal)
    SCREEN_LIGHT.data.energy = 0 if screen == 'off' else 3.0
    return center, normal


# ================================================================== DESK STILLS
if want('hero') or want('steps'):
    if want('hero'):
        desk_state(False, CLOSED_LID, 'off', PLANE_REST)
        p, t, f, s = CAMS['Hero']
        aim_camera(p, t, f, s, 1920, 1080)
        render('hero', 192)
    if want('steps'):
        desk_state(True, CLOSED_LID, 'off', PLANE_REST)
        p, t, f, s = CAMS['Step1']
        aim_camera(p, t, f, 0.0, 1280, 800)
        render('step-1', 128)
        desk_state(True, OPEN_LID, 'match', ((-0.06, -0.12, 0.3), (-0.35, 0.1, 0.35)))
        p, t, f, s = CAMS['Step2']
        aim_camera(p, t, f, 0.0, 1280, 800)
        render('step-2', 128)
        center, normal = desk_state(True, OPEN_LID, 'call', None)
        aim_camera(center + normal * 0.5 + Vector((0, 0, 0.03)), center, 34.0, 0.0, 1280, 800)
        render('step-3', 128)

# ================================================================== ICONS
if want('icons') or want('safety'):
    COLLS['Desk'].hide_render = True
    COLLS['DeskLights'].hide_render = True
    COLLS['DeskText'].hide_render = True
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icons.py')).read())

log('done')

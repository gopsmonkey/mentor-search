# Em (the MentorshipMatch mascot) and Em's rocket.
#
# Exec'd by build_scene.py, so it shares that script's helpers (box, sphere, tube,
# lathe, torus, outline_solid, empty, mat, M ...). Everything here goes in the
# 'EmRig' collection and is exported to public/models/em.glb.
#
# Em is 1 unit tall (feet at z=0) and faces -Y. The rocket is 1.7 units long with
# its nose on +X. The web page scales both to fit each scene.
#
# To keep Em from looking like separate shapes stuck together, parts that share
# a colour are fused into one surface (voxel remesh + smoothing): body and legs,
# each arm and its hand, each sprout's stalk and leaf, the scarf and its tail. The
# head is one mesh with the visor inset into it, and the rocket hull is one lathe
# with the nose and the band as colour zones.
#
# Named nodes the web page animates:
#   Em, EmHead, EmEyeL/R (blink, look), EmSmileL/R (happy eyes, hidden at first),
#   EmArmL/R (arms), EmCape (flutter)
#   Rocket, RocketSeat (where Em sits), Flame, FlameCore (flicker)
from mathutils.bvhtree import BVHTree

use('EmRig')
EM_M = {
    'white': mat('EmWhite', '#F2F4F9', rough=0.34, coat=0.5),
    'visor': mat('EmVisor', '#0C1838', rough=0.05, coat=1.0),
    'eye': mat('EmEye', '#5FF2D6', rough=0.4, emit='#5FF2D6', strength=4.0),
    'blue': mat('EmBlue', '#2C6CB0', rough=0.42, coat=0.3),
    'teal': mat('EmTeal', '#34C3A8', rough=0.5, coat=0.2),
    'navy': mat('EmNavy', '#13234D', rough=0.4),
    'mark': mat('EmMark', '#FFFFFF', rough=0.5),
    'rocketWhite': mat('RocketWhite', '#F4F1EA', rough=0.26, coat=0.8),
    'rocketBlue': mat('RocketBlue', '#2C6CB0', rough=0.28, coat=0.8),
    'rocketTeal': mat('RocketTeal', '#34C3A8', rough=0.3, coat=0.7),
    'glass': mat('RocketGlass', '#122A5C', rough=0.05, coat=1.0, emit='#3FD9C2', strength=0.25),
    'steel': mat('RocketSteel', '#454B58', rough=0.32, metal=1.0),
    'flame': mat('Flame', '#FF5A1A', rough=1.0, emit='#FF5A1A', strength=3.0),
    'flameCore': mat('FlameCore', '#FFC23D', rough=1.0, emit='#FFC23D', strength=5.0),
}


def subsurf(ob, levels=1, render=2):
    m = ob.modifiers.new('Subdivision', 'SUBSURF')
    m.levels, m.render_levels = levels, render
    return ob


def taper(name, pts, radii, material=None, parent=None, seg=18):
    """A tube whose radius changes along its points, closed at both ends."""
    pts = [Vector(p) for p in pts]
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = t.cross(Vector((0, 1, 0)))
        if a.length < 1e-4:
            a = t.cross(Vector((1, 0, 0)))
        a.normalize()
        c = t.cross(a).normalized()
        rings.append([bm.verts.new(p + (a * math.cos(k * 2 * math.pi / seg) + c * math.sin(k * 2 * math.pi / seg)) * radii[i])
                      for k in range(seg)])
    for A, B in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return from_bm(name, bm, material, parent=parent)


def fuse(name, objs, material, parent, voxel=0.008, smooth=(0.5, 5), ratio=None):
    """Union several objects (and their modifiers) into one smooth surface."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    inv = (parent.matrix_world if parent else Matrix()).inverted()
    bm = bmesh.new()
    for o in objs:
        oe = o.evaluated_get(dg)
        me = oe.to_mesh()
        mw = inv @ o.matrix_world
        vs = [bm.verts.new(mw @ v.co) for v in me.vertices]
        for p in me.polygons:
            try:
                bm.faces.new([vs[i] for i in p.vertices])
            except ValueError:
                pass
        oe.to_mesh_clear()
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    ob = from_bm(name, bm, material, parent=parent)
    r = ob.modifiers.new('Remesh', 'REMESH')
    r.mode, r.voxel_size, r.use_smooth_shade = 'VOXEL', voxel, True
    s = ob.modifiers.new('Smooth', 'SMOOTH')
    s.factor, s.iterations = smooth
    if ratio:
        d = ob.modifiers.new('Decimate', 'DECIMATE')
        d.ratio = ratio
    return ob


# ------------------------------------------------------------------ Em
EM = empty('Em')
body = lathe('EmBodyShell', [(0.0, 0.1), (0.12, 0.104), (0.19, 0.13), (0.226, 0.2), (0.236, 0.28), (0.226, 0.36),
                             (0.2, 0.43), (0.15, 0.48), (0.0, 0.5)], EM_M['white'], parent=EM, steps=48, b=0)
legs = []
for side in (-1, 1):
    nm = 'EmLeg' + ('L' if side < 0 else 'R')
    legs.append(taper(nm, [(side * 0.085, 0, 0.2), (side * 0.095, -0.005, 0.12), (side * 0.102, -0.012, 0.06)],
                      [0.07, 0.066, 0.06], EM_M['white'], parent=EM, seg=20))
    legs.append(sphere(nm + 'Foot', 1.0, EM_M['white'], loc=(side * 0.104, -0.03, 0.05), parent=EM, u=24, v=14,
                       scale=(0.072, 0.09, 0.055)))
fuse('EmBody', [body] + legs, EM_M['white'], EM, voxel=0.011, ratio=0.3)

# arms hang from shoulder pivots so the page can move them: a soft tapered arm with a round mitten hand
for side, nm in ((-1, 'L'), (1, 'R')):
    A = empty('EmArm' + nm, loc=(side * 0.2, 0, 0.385), parent=EM)
    arm = taper('EmArmTube' + nm, [(side * -0.02, 0, 0.02), (side * 0.04, -0.004, -0.06), (side * 0.09, -0.01, -0.13)],
                [0.05, 0.047, 0.045], EM_M['white'], parent=A, seg=18)
    hand = sphere('EmHand' + nm, 1.0, EM_M['white'], loc=(side * 0.104, -0.014, -0.16), parent=A, u=24, v=14,
                  scale=(0.06, 0.056, 0.064))
    fuse('EmArmMesh' + nm, [arm, hand], EM_M['white'], A, voxel=0.009, ratio=0.35)

# scarf with a short tail that flutters out the back, a badge with the M, and a short cape
ring = torus('EmScarfRing', 0.165, 0.052, EM_M['teal'], loc=(0, 0, 0.48), parent=EM, seg=40, rseg=14, scale=(1.0, 0.94, 0.82))
tail = taper('EmScarfTail', [(-0.11, 0.12, 0.47), (-0.15, 0.2, 0.42), (-0.17, 0.27, 0.35), (-0.16, 0.31, 0.3)],
             [0.04, 0.036, 0.032, 0.026], EM_M['teal'], parent=EM, seg=14)
fuse('EmScarf', [ring, tail], EM_M['teal'], EM, voxel=0.01, ratio=0.3)
BADGE = empty('EmBadge', loc=(0, -0.205, 0.43), rot=(math.radians(-12), 0, 0), parent=EM)
cyl('EmBadgeDisc', 0.07, 0.03, EM_M['blue'], loc=(0, 0.01, 0), rot=(math.pi / 2, 0, 0), parent=BADGE, seg=40, b=0.01)
M_SHAPE = [(-0.5, -0.5), (-0.5, 0.5), (-0.27, 0.5), (0, 0.1), (0.27, 0.5), (0.5, 0.5), (0.5, -0.5),
           (0.29, -0.5), (0.29, 0.12), (0.07, -0.2), (-0.07, -0.2), (-0.29, 0.12), (-0.29, -0.5)]
outline_solid('EmBadgeM', [(x * 0.064, z * 0.054) for x, z in M_SHAPE], 0.012, EM_M['mark'],
              loc=(0, -0.006, 0), parent=BADGE, b=0.002, segs=2)

CAPE = empty('EmCape', loc=(0, 0.02, 0.47), parent=EM)
bm = bmesh.new()
rows, cols = 12, 22
grid = []
for i in range(rows + 1):
    t = i / rows
    z = -t * 0.33
    rad = 0.19 + t * 0.09
    row = []
    for j in range(cols + 1):
        a = math.pi * (0.14 + 0.72 * j / cols)          # wraps around the back (+Y)
        hem = 0.018 * math.sin(j / cols * math.pi * 3) * t
        fold = 0.012 * math.sin(j / cols * math.pi * 5) * t   # soft folds
        row.append(bm.verts.new((math.cos(a) * (rad + fold), math.sin(a) * (rad + fold), z + hem)))
    grid.append(row)
for i in range(rows):
    for j in range(cols):
        bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
cape = from_bm('EmCapeMesh', bm, EM_M['blue'], parent=CAPE)
solidify(cape, 0.014)
bevel(cape, 0.004, 2, 40)

# head on a neck pivot: one rounded mesh, with the visor as an inset glossy panel
HEAD = empty('EmHead', loc=(0, 0, 0.5), parent=EM)
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=24, radius=0.3)
bmesh.ops.scale(bm, vec=(1.1, 0.98, 0.9), verts=bm.verts)
bmesh.ops.translate(bm, vec=(0, 0, 0.25), verts=bm.verts)
visor = [f for f in bm.faces if f.calc_center_median().y < -0.04
         and (f.calc_center_median().x / 0.25) ** 2 + ((f.calc_center_median().z - 0.235) / 0.19) ** 2 < 1]
bmesh.ops.inset_region(bm, faces=visor, thickness=0.016, depth=0.006, use_even_offset=True)
bmesh.ops.inset_region(bm, faces=visor, thickness=0.004, depth=0.0, use_even_offset=True)   # holds the edge crisp
for f in visor:
    f.material_index = 1
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
skull = from_bm('EmSkull', bm, [EM_M['white'], EM_M['visor']], parent=HEAD)
subsurf(skull, 1, 2)
bpy.context.view_layer.update()
_bvh = BVHTree.FromObject(skull, bpy.context.evaluated_depsgraph_get())


def on_visor(x, z, lift=0.003):
    """Point on the head's front surface at (x, z), and the rotation that faces its normal."""
    hit, n, _, _ = _bvh.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
    if hit is None:
        hit, n = Vector((x, -0.3, z)), Vector((0, -1, 0))
    return hit + n * lift, Vector((0, -1, 0)).rotation_difference(n)


for side, nm in ((-1, 'L'), (1, 'R')):
    p, q = on_visor(side * 0.088, 0.258)
    E = empty('EmEye' + nm, loc=p, rot=q, parent=HEAD)
    sphere('EmEyeGlow' + nm, 1.0, EM_M['eye'], parent=E, u=24, v=14, scale=(0.04, 0.016, 0.058))
    p2, q2 = on_visor(side * 0.088, 0.246, 0.004)
    S_ = empty('EmSmile' + nm, loc=p2, rot=q2, parent=HEAD)
    torus('EmSmileArc' + nm, 0.036, 0.011, EM_M['eye'], rot=(math.pi / 2, 0, 0), parent=S_, seg=20, rseg=8,
          arc=math.pi, a0=0.0)

# two sprouts on top: a curved stalk that swells into a leaf (one blue, one teal)
for side, m_ in ((-1, EM_M['blue']), (1, EM_M['teal'])):
    nm = 'L' if side < 0 else 'R'
    stalk = taper('EmStalk' + nm, [(side * 0.06, 0, 0.47), (side * 0.085, 0, 0.56), (side * 0.12, 0, 0.62),
                                   (side * 0.135, 0, 0.64)], [0.018, 0.014, 0.012, 0.012], m_, parent=HEAD, seg=14)
    leaf_ = sphere('EmSproutLeaf' + nm, 1.0, m_, loc=(side * 0.15, 0, 0.68), rot=(0, side * -0.55, 0), parent=HEAD,
                   u=24, v=14, scale=(0.048, 0.026, 0.078))
    fuse('EmSprout' + nm, [stalk, leaf_], m_, HEAD, voxel=0.007, ratio=0.35)

# ------------------------------------------------------------------ rocket
ROCKET = empty('Rocket')
RB = empty('RocketBody', rot=(0, math.pi / 2, 0), parent=ROCKET)     # lathe axis (Z) -> nose on +X
# one smooth hull from tail to nose tip; the teal band and blue nose are colour zones on it
HULL = [(0.0, -0.785), (0.16, -0.785), (0.19, -0.765), (0.212, -0.72), (0.236, -0.6), (0.25, -0.52),
        (0.254, -0.505), (0.264, -0.492), (0.268, -0.468), (0.268, -0.402), (0.264, -0.38), (0.257, -0.368),
        (0.262, -0.3), (0.27, -0.1), (0.268, 0.1), (0.26, 0.25), (0.248, 0.36), (0.236, 0.405),
        (0.229, 0.418), (0.227, 0.428), (0.233, 0.44), (0.229, 0.48), (0.21, 0.55), (0.176, 0.63),
        (0.13, 0.71), (0.08, 0.78), (0.036, 0.825), (0.0, 0.842)]
hull = lathe('RocketHull', HULL, [EM_M['rocketWhite'], EM_M['rocketBlue'], EM_M['rocketTeal']], parent=RB, steps=44, b=0)
for p in hull.data.polygons:
    z = p.center.z
    p.material_index = 1 if z > 0.426 else (2 if -0.5 < z < -0.37 else 0)
subsurf(hull, 0, 2)   # smooth enough in real time; subdivided for the stills
lathe('RocketNozzle', [(0.0, -0.77), (0.13, -0.77), (0.17, -0.91), (0.155, -0.915), (0.112, -0.8), (0.0, -0.8)],
      EM_M['steel'], parent=RB, steps=40, b=0.002)
# porthole facing the viewer (-Y)
PH = empty('Porthole', loc=(0, -0.262, 0.12), rot=(math.pi / 2, 0, 0), parent=RB)
torus('PortholeRim', 0.088, 0.02, EM_M['steel'], parent=PH, seg=48, rseg=12)
sphere('PortholeGlass', 0.09, EM_M['glass'], parent=PH, u=32, v=16, scale=(1, 1, 0.3))
# three swept fins with rounded edges; their roots sit inside the hull so there's no gap
FIN = [(0.18, -0.24), (0.26, -0.33), (0.4, -0.56), (0.49, -0.8), (0.495, -0.9), (0.42, -0.9), (0.3, -0.83), (0.17, -0.74)]
for k, phi in enumerate((0.0, 2 * math.pi / 3, 4 * math.pi / 3)):
    F = empty('FinPivot%d' % k, rot=(0, 0, phi), parent=RB)
    fin = outline_solid('Fin%d' % k, FIN, 0.04, EM_M['rocketTeal'] if k else EM_M['rocketBlue'], parent=F,
                        b=0.012, segs=3)
    subsurf(fin, 1, 1)
# flame: origin at the nozzle so scaling stretches it backward
FL = empty('Flame', loc=(0, 0, -0.88), parent=RB)
lathe('FlameOuter', [(0.0, 0.0), (0.14, 0.0), (0.15, -0.12), (0.1, -0.42), (0.0, -0.75)], EM_M['flame'],
      parent=FL, steps=32, b=0)
FC = empty('FlameCore', loc=(0, 0, -0.88), parent=RB)
lathe('FlameInner', [(0.0, 0.01), (0.09, 0.01), (0.09, -0.08), (0.05, -0.28), (0.0, -0.45)], EM_M['flameCore'],
      parent=FC, steps=24, b=0)
# where Em sits (on top of the hull, a little behind the middle)
SEAT = empty('RocketSeat', loc=(-0.08, 0, 0.215), parent=ROCKET)

EM_PARTS = {'Em': EM, 'Rocket': ROCKET, 'Seat': SEAT, 'Head': HEAD,
            'ArmL': bpy.data.objects['EmArmL'], 'ArmR': bpy.data.objects['EmArmR'],
            'SmileL': bpy.data.objects['EmSmileL'], 'SmileR': bpy.data.objects['EmSmileR'],
            'EyeL': bpy.data.objects['EmEyeL'], 'EyeR': bpy.data.objects['EmEyeR'],
            'Flame': FL, 'FlameCore': FC}
log('Em rig built:', len(COLLS['EmRig'].all_objects), 'objects')
